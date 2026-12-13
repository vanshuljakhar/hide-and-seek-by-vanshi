#!/usr/bin/env python3
"""
Hide and Seek by Vanshi — Real-Time Multiplayer & Static Web Server
Zero external dependencies (Python 3 standard library only).

Features:
- Serves the SPA from ./public
- Real-time multiplayer lobbies via Server-Sent Events (SSE) + JSON REST API
- Full authoritative game loop: head start, periodic blinks, multi-stage shrinking circle,
  sonar pings, missile pickups & radar strikes, camera mugshot claims & 10s dispute window,
  final 40s showdown, crew chat, clue photos, victory selfies, and auto location purge on round end.
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import math
import mimetypes
import os
import queue
import random
import threading
import time
import urllib.parse
import uuid
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

PUBLIC_DIR = Path(__file__).resolve().parent / "public"
STATIC_CACHE: dict[str, tuple[float, bytes, bytes, str]] = {}
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

FEELS = {
    "intense": {"room_m2": 10000, "round_min": 12},
    "standard": {"room_m2": 20000, "round_min": 20},
    "chill": {"room_m2": 40000, "round_min": 30},
}

DEFAULT_SETTINGS = {
    "feel": "standard",
    "variant": "infected",
    "blink_mode": "fixed",
    "blink_interval_s": 15,
    "blink_min_s": 20,
    "blink_max_s": 40,
    "blink_duration_s": 5,
    "headstart_s": 45,
    "round_min": 15,
    "radius_m": 250,
    "final_radius_m": 20,
    "stun_s": 12,
    "drain_hp_per_s": 2.0,
    "catch_max_m": 35,
    "powers_on": True,
    "seekers_count": 1,
}

HEADSTART_CHOICES = [10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300]
FINAL_SHOWDOWN_MS = 40_000
CLAIM_TIMEOUT_MS = 10_000
GRACE_OUTSIDE_MS = 12_000
MISSILE_SPAWN_MS = 60_000
MISSILE_RADAR_MS = 15_000
MAX_MISSILES_IN_PLAY = 3
DEFAULT_CENTER = {"lat": 28.6139, "lng": 77.2090}

BOT_NAMES = [
    "Zoya", "Kabir", "Ira", "Rohan", "Tara",
    "Neel", "Sana", "Arjun", "Pia", "Yash", "Anaya", "Vanshi",
]


def now_ms() -> int:
    return int(time.time() * 1000)


def fnv1a(text: str) -> int:
    h = 2166136261
    for ch in text.encode("utf-8"):
        h ^= ch
        h = (h * 16777619) & 0xFFFFFFFF
    return h


def offset_latlng(origin: dict[str, float], dx_m: float, dy_m: float) -> dict[str, float]:
    dlat = dy_m / 111_320.0
    cos_lat = max(0.05, math.cos(math.radians(origin["lat"])))
    dlng = dx_m / (111_320.0 * cos_lat)
    return {"lat": origin["lat"] + dlat, "lng": origin["lng"] + dlng}


def distance_m(a: dict[str, float], b: dict[str, float]) -> float:
    r = 6_371_000.0
    lat1, lat2 = math.radians(a["lat"]), math.radians(b["lat"])
    dlat = lat2 - lat1
    dlng = math.radians(b["lng"] - a["lng"])
    s = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlng / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(s)))


def feel_preset(feel_id: str, player_count: int) -> dict[str, Any]:
    spec = FEELS.get(feel_id, FEELS["standard"])
    n = max(player_count, 3)
    radius_m = int(round(math.sqrt(n * spec["room_m2"] / math.pi) / 10.0) * 10)
    radius_m = max(80, min(1500, radius_m))
    round_min = spec["round_min"]
    ideal_hs = (0.35 * radius_m) / 2.5
    headstart_s = min(HEADSTART_CHOICES, key=lambda x: (abs(x - ideal_hs), x))
    return {
        "feel": feel_id,
        "radius_m": radius_m,
        "round_min": round_min,
        "headstart_s": headstart_s,
        "final_radius_m": max(15, min(35, round(radius_m * 0.08))),
    }


def zone_schedule(radius_m: float, round_min: float, final_r: float) -> dict[str, Any]:
    stages = 4 if round_min >= 10 else 3
    radii = []
    for i in range(stages + 1):
        frac = i / stages
        r = radius_m * ((final_r / max(radius_m, 1.0)) ** frac)
        radii.append(round(r, 1))
    total_ms = round_min * 60_000
    step_ms = total_ms / stages
    hold_ms = step_ms * 0.58
    glide_ms = step_ms * 0.42
    return {"stages": stages, "radii": radii, "hold_ms": hold_ms, "glide_ms": glide_ms}


def zone_stage_center(room: dict[str, Any], stage_idx: int) -> dict[str, Any]:
    s = room["settings"]
    sched = zone_schedule(s["radius_m"], s["round_min"], s.get("final_radius_m", 20))
    radii = sched["radii"]
    idx = min(stage_idx, len(radii) - 1)
    c = dict(room["center"])
    for i in range(1, idx + 1):
        ang = (fnv1a(f"{room['seed']}:za:{i}") % 3600) / 3600.0 * 2.0 * math.pi
        dist = math.sqrt((fnv1a(f"{room['seed']}:zd:{i}") % 10000) / 10000.0) * max(radii[i - 1] - radii[i], 0.0) * 0.72
        c = offset_latlng(c, math.cos(ang) * dist, math.sin(ang) * dist)
    return {"center": c, "radius": radii[idx]}


def compute_circle(room: dict[str, Any], t_ms: int) -> dict[str, Any]:
    s = room["settings"]
    hunt_start = room["startedAt"] + s["headstart_s"] * 1000
    sched = zone_schedule(s["radius_m"], s["round_min"], s.get("final_radius_m", 20))
    stages = sched["stages"]
    hold_ms = sched["hold_ms"]
    glide_ms = sched["glide_ms"]
    step_ms = hold_ms + glide_ms

    if t_ms < hunt_start:
        cur = zone_stage_center(room, 0)
        nxt = zone_stage_center(room, 1)
        return {
            "center": cur["center"],
            "radius": cur["radius"],
            "nextCenter": nxt["center"],
            "nextRadius": nxt["radius"],
            "stage": 0,
            "shrinking": False,
            "nextChangeAt": int(hunt_start + hold_ms),
        }

    elapsed = t_ms - hunt_start
    stage = min(stages - 1, int(elapsed // step_ms))
    in_step = elapsed - stage * step_ms
    cur = zone_stage_center(room, stage)
    nxt = zone_stage_center(room, stage + 1)

    if elapsed >= stages * step_ms:
        final_z = zone_stage_center(room, stages)
        return {
            "center": final_z["center"],
            "radius": final_z["radius"],
            "nextCenter": None,
            "nextRadius": None,
            "stage": stages,
            "shrinking": False,
            "nextChangeAt": None,
        }

    if in_step < hold_ms:
        return {
            "center": cur["center"],
            "radius": cur["radius"],
            "nextCenter": nxt["center"],
            "nextRadius": nxt["radius"],
            "stage": stage,
            "shrinking": False,
            "nextChangeAt": int(hunt_start + stage * step_ms + hold_ms),
        }

    p = min(1.0, max(0.0, (in_step - hold_ms) / max(glide_ms, 1.0)))
    lat = cur["center"]["lat"] + (nxt["center"]["lat"] - cur["center"]["lat"]) * p
    lng = cur["center"]["lng"] + (nxt["center"]["lng"] - cur["center"]["lng"]) * p
    rad = cur["radius"] + (nxt["radius"] - cur["radius"]) * p
    return {
        "center": {"lat": lat, "lng": lng},
        "radius": round(rad, 1),
        "nextCenter": nxt["center"],
        "nextRadius": nxt["radius"],
        "stage": stage,
        "shrinking": True,
        "nextChangeAt": int(hunt_start + (stage + 1) * step_ms),
    }


def compute_blink(room: dict[str, Any], t_ms: int) -> dict[str, Any]:
    s = room["settings"]
    delay_ms = int(room.get("blinkDelayMs") or 0)
    hunt_start = room["startedAt"] + s["headstart_s"] * 1000
    eff_t = max(hunt_start, t_ms - delay_ms) if t_ms >= hunt_start else t_ms
    if t_ms < hunt_start:
        first_at = hunt_start + s["blink_interval_s"] * 1000 + delay_ms
        return {"active": False, "index": 0, "endsAt": None, "nextAt": first_at}

    prev = hunt_start
    idx = 0
    nxt = hunt_start
    while True:
        idx += 1
        if s.get("blink_mode") == "random":
            lo = max(8, int(s.get("blink_min_s", 15)))
            hi = max(lo + 1, int(s.get("blink_max_s", 35)))
            interval_s = lo + (fnv1a(f"{room['seed']}:b:{idx}") % (hi - lo + 1))
        else:
            interval_s = max(8, int(s.get("blink_interval_s", 15)))
        nxt = prev + interval_s * 1000
        if nxt > eff_t or idx > 2000:
            break
        prev = nxt

    dur_ms = max(2, int(s.get("blink_duration_s", 5))) * 1000
    ends_at = prev + dur_ms + delay_ms
    active = idx > 1 and t_ms < ends_at
    return {
        "active": active,
        "index": idx - 1,
        "endsAt": ends_at if idx > 1 else None,
        "nextAt": nxt + delay_ms,
    }


class GameHub:
    def __init__(self) -> None:
        self.lock = threading.RLock()
        self.rooms: dict[str, dict[str, Any]] = {}
        self.subscribers: dict[str, list[tuple[str, queue.Queue[str]]]] = {}
        self.stop_event = threading.Event()
        self.ticker = threading.Thread(target=self._tick_loop, daemon=True)
        self.ticker.start()

    def _gen_code(self) -> str:
        for _ in range(100):
            code = "".join(random.choice(CODE_ALPHABET) for _ in range(6))
            if code not in self.rooms:
                return code
        return uuid.uuid4().hex[:6].upper()

    def _add_event(
        self,
        room: dict[str, Any],
        kind: str,
        message: str,
        actor_id: str | None = None,
        target_id: str | None = None,
        extra: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        ev = {
            "id": room["nextEventId"],
            "kind": kind,
            "message": message,
            "actorId": actor_id,
            "targetId": target_id,
            "at": now_ms(),
        }
        if extra:
            ev.update(extra)
        room["nextEventId"] += 1
        room["events"].append(ev)
        if len(room["events"]) > 150:
            room["events"] = room["events"][-150:]
        return ev

    def create_room(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self.lock:
            uid = str(payload.get("playerId") or uuid.uuid4())
            name = str(payload.get("name") or "Player").strip()[:20] or "Player"
            avatar = payload.get("avatar") or {}
            frame = str(payload.get("frame") or "standard")
            bust_move = str(payload.get("bustMove") or "drop")
            rank = str(payload.get("rank") or "standard")
            loc = payload.get("loc")

            code = self._gen_code()
            settings = dict(DEFAULT_SETTINGS)
            settings.update(feel_preset("standard", 4))
            room = {
                "id": str(uuid.uuid4()),
                "code": code,
                "hostId": uid,
                "status": "lobby",
                "createdAt": now_ms(),
                "startedAt": None,
                "endedAt": None,
                "endReason": None,
                "finalAt": None,
                "seed": str(uuid.uuid4()),
                "center": loc if (isinstance(loc, dict) and "lat" in loc and "lng" in loc) else dict(DEFAULT_CENTER),
                "customZone": False,
                "settings": settings,
                "players": {},
                "events": [],
                "nextEventId": 1,
                "claims": [],
                "catches": [],
                "selfies": {},
                "winnerIds": [],
                "trails": {},
                "lastTrailAt": 0,
                "initialRunners": 0,
                "lastBlinkIdx": 0,
                "blinkDelayMs": 0,
                "smokeEndsAt": None,
                "taunt": None,
                "powers": {
                    "nextId": 1,
                    "pickups": [],
                    "carried": {},
                    "nextSpawnAt": None,
                    "strikes": [],
                    "decoys": [],
                },
                "sonarPulse": None,
            }
            room["players"][uid] = {
                "id": uid,
                "name": name,
                "avatar": avatar,
                "frame": frame,
                "bustMove": bust_move,
                "rank": rank,
                "role": "runner",
                "health": 100.0,
                "joinedAt": now_ms(),
                "activeAt": None,
                "becameSeekerAt": None,
                "loc": loc,
                "lastSeen": None,
                "heading": 0.0,
                "bot": False,
                "sonar": 0,
                "disputes": 0,
                "outSince": None,
                "ghost": False,
                "catches": 0,
                "caught": False,
            }
            self.rooms[code] = room
            self._add_event(room, "system", f"{name} opened lobby {code}.", actor_id=uid)
            return self.snapshot(code, uid)

    def join_room(self, code: str, payload: dict[str, Any]) -> dict[str, Any]:
        code = code.strip().upper()
        with self.lock:
            room = self.rooms.get(code)
            if not room:
                raise KeyError("Lobby not found")
            uid = str(payload.get("playerId") or uuid.uuid4())
            name = str(payload.get("name") or "Player").strip()[:20] or "Player"
            avatar = payload.get("avatar") or {}
            frame = str(payload.get("frame") or "standard")
            bust_move = str(payload.get("bustMove") or "drop")
            rank = str(payload.get("rank") or "standard")
            loc = payload.get("loc")

            if uid in room["players"]:
                p = room["players"][uid]
                p["name"] = name
                if avatar:
                    p["avatar"] = avatar
                p["frame"] = frame
                p["bustMove"] = bust_move
                p["rank"] = rank
                if loc:
                    p["loc"] = loc
            else:
                if room["status"] != "lobby":
                    raise ValueError("Round already in progress")
                if len(room["players"]) >= 30:
                    raise ValueError("Lobby is full (30 max)")
                room["players"][uid] = {
                    "id": uid,
                    "name": name,
                    "avatar": avatar,
                    "frame": frame,
                    "bustMove": bust_move,
                    "rank": rank,
                    "role": "runner",
                    "health": 100.0,
                    "joinedAt": now_ms(),
                    "activeAt": None,
                    "becameSeekerAt": None,
                    "loc": loc or offset_latlng(room["center"], random.uniform(-18, 18), random.uniform(-18, 18)),
                    "lastSeen": None,
                    "heading": 0.0,
                    "bot": False,
                    "sonar": 0,
                    "disputes": 0,
                    "outSince": None,
                    "ghost": False,
                    "catches": 0,
                    "caught": False,
                }
                self._add_event(room, "system", f"{name} joined the crew.", actor_id=uid)
            self._broadcast(code)
            return self.snapshot(code, uid)

    def add_bot(self, code: str, host_id: str) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room or room["hostId"] != host_id or room["status"] != "lobby":
                raise ValueError("Only host can add bots in lobby")
            if len(room["players"]) >= 20:
                raise ValueError("Too many players")
            used = {p["name"] for p in room["players"].values()}
            choices = [n for n in BOT_NAMES if n not in used]
            bot_name = random.choice(choices) if choices else f"Bot {len(room['players'])}"
            bot_id = f"bot-{uuid.uuid4().hex[:8]}"
            preset_idx = random.randint(0, 9)
            room["players"][bot_id] = {
                "id": bot_id,
                "name": bot_name,
                "avatar": {"preset": preset_idx},
                "frame": random.choice(["standard", "silver", "frame_holo", "frame_neon"]),
                "bustMove": random.choice(["drop", "throw", "stamp", "spotlight"]),
                "rank": random.choice(["standard", "silver", "gold"]),
                "role": "runner",
                "health": 100.0,
                "joinedAt": now_ms(),
                "activeAt": None,
                "becameSeekerAt": None,
                "loc": offset_latlng(room["center"], random.uniform(-20, 20), random.uniform(-20, 20)),
                "lastSeen": None,
                "heading": random.uniform(0, 360),
                "bot": True,
                "sonar": 0,
                "disputes": 0,
                "outSince": None,
                "ghost": False,
                "catches": 0,
                "caught": False,
            }
            self._broadcast(code)
            return self.snapshot(code, host_id)

    def remove_player(self, code: str, requester_id: str, target_id: str) -> dict[str, Any] | None:
        with self.lock:
            room = self.rooms.get(code)
            if not room:
                return None
            if requester_id != target_id and requester_id != room["hostId"]:
                raise ValueError("Not allowed")
            p = room["players"].pop(target_id, None)
            if p:
                self._add_event(room, "system", f"{p['name']} left the lobby.")
            if not [x for x in room["players"].values() if not x["bot"]]:
                self.rooms.pop(code, None)
                return None
            if room["hostId"] == target_id:
                humans = [x for x in room["players"].values() if not x["bot"]]
                room["hostId"] = humans[0]["id"]
            if room["status"] == "running":
                self._check_end(room)
            self._broadcast(code)
            return self.snapshot(code, requester_id)

    def update_settings(self, code: str, host_id: str, patch: dict[str, Any]) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room or room["hostId"] != host_id or room["status"] != "lobby":
                raise ValueError("Cannot update settings")
            s = room["settings"]
            feel = patch.get("feel")
            if feel in ("intense", "standard", "chill"):
                s.update(feel_preset(feel, len(room["players"])))
            elif feel == "custom":
                s["feel"] = "custom"
            for key, lo, hi in [
                ("radius_m", 60, 1500),
                ("round_min", 2, 40),
                ("headstart_s", 10, 300),
                ("blink_interval_s", 8, 60),
                ("blink_min_s", 10, 45),
                ("blink_max_s", 15, 75),
                ("blink_duration_s", 3, 12),
                ("catch_max_m", 15, 80),
                ("seekers_count", 1, 5),
            ]:
                if key in patch and patch[key] is not None:
                    s[key] = max(lo, min(hi, int(patch[key])))
            if "blink_mode" in patch and patch["blink_mode"] in ("fixed", "random"):
                s["blink_mode"] = patch["blink_mode"]
            if "variant" in patch and patch["variant"] in ("infected", "manhunt"):
                s["variant"] = patch["variant"]
            if "powers_on" in patch:
                s["powers_on"] = bool(patch["powers_on"])
            self._broadcast(code)
            return self.snapshot(code, host_id)

    def set_zone(self, code: str, host_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room or room["hostId"] != host_id or room["status"] != "lobby":
                raise ValueError("Only host can move the play zone in lobby")
            lat, lng = float(payload["lat"]), float(payload["lng"])
            room["center"] = {"lat": lat, "lng": lng}
            room["customZone"] = True
            if "radius_m" in payload and payload["radius_m"] is not None:
                room["settings"]["radius_m"] = max(60, min(1500, int(payload["radius_m"])))
            # Reposition AI bots around new zone center
            for p in room["players"].values():
                if p["bot"]:
                    p["loc"] = offset_latlng(room["center"], random.uniform(-20, 20), random.uniform(-20, 20))
                    p["lastSeen"] = dict(p["loc"])
            self._add_event(room, "system", f"Host pinned the Play Zone ({room['settings']['radius_m']}m ring) on the street map!", actor_id=host_id)
            self._broadcast(code)
            return self.snapshot(code, host_id)

    def start_round(self, code: str, host_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room or room["hostId"] != host_id:
                raise ValueError("Only host can start")
            players = list(room["players"].values())
            if len(players) < 2:
                raise ValueError("Need at least 2 players (add a bot or invite a friend!)")

            # Use host location if host did not pin a custom Play Zone
            host_loc = room["players"][host_id].get("loc")
            if host_loc and not room.get("customZone"):
                room["center"] = dict(host_loc)

            t = now_ms()
            room["status"] = "running"
            room["startedAt"] = t
            room["endedAt"] = None
            room["endReason"] = None
            room["finalAt"] = None
            room["seed"] = str(uuid.uuid4())
            room["claims"] = []
            room["catches"] = []
            room["selfies"] = {}
            room["winnerIds"] = []
            room["trails"] = {}
            room["lastTrailAt"] = 0
            room["lastBlinkIdx"] = 0
            room["blinkDelayMs"] = 0
            room["smokeEndsAt"] = None
            room["taunt"] = None
            room["sonarPulse"] = None
            room["powers"] = {
                "nextId": 1,
                "pickups": [],
                "carried": {},
                "nextSpawnAt": t + room["settings"]["headstart_s"] * 1000 + 18_000,
                "strikes": [],
                "decoys": [],
            }

            pref = payload.get("rolePreference", "random")
            seekers_wanted = min(max(1, int(room["settings"].get("seekers_count", 1))), len(players) - 1)
            shuffled = list(players)
            random.shuffle(shuffled)

            if pref == "seeker":
                seekers = [room["players"][host_id]] + [p for p in shuffled if p["id"] != host_id][: seekers_wanted - 1]
            elif pref == "runner":
                non_host = [p for p in shuffled if p["id"] != host_id]
                seekers = non_host[:seekers_wanted]
            else:
                seekers = shuffled[:seekers_wanted]
            seeker_ids = {p["id"] for p in seekers}

            hunt_at = t + room["settings"]["headstart_s"] * 1000
            for p in players:
                is_s = p["id"] in seeker_ids
                p["role"] = "seeker" if is_s else "runner"
                p["health"] = 100.0
                p["activeAt"] = hunt_at if is_s else None
                p["becameSeekerAt"] = t if is_s else None
                p["sonar"] = 1 if is_s else 0
                p["cloak"] = 0 if is_s else 1
                p["decoy"] = 0 if is_s else 1
                p["cloakEndsAt"] = None
                p["disputes"] = 0
                p["outSince"] = None
                p["ghost"] = False
                p["catches"] = 0
                p["caught"] = False
                if not p["loc"]:
                    p["loc"] = offset_latlng(room["center"], random.uniform(-15, 15), random.uniform(-15, 15))
                p["lastSeen"] = dict(p["loc"])
                room["trails"][p["id"]] = [{"lat": p["loc"]["lat"], "lng": p["loc"]["lng"], "t": t, "role": p["role"]}]

            room["initialRunners"] = sum(1 for p in players if p["role"] == "runner")
            seeker_names = ", ".join(p["name"] for p in seekers)
            mode_tag = "Classic Manhunt" if room["settings"].get("variant") == "manhunt" else "Infected"
            self._add_event(
                room,
                "start",
                f"{mode_tag} started! Seekers: {seeker_names}. Runners have {room['settings']['headstart_s']}s head start!",
                actor_id=seekers[0]["id"],
            )
            self._broadcast(code)
            return self.snapshot(code, host_id)

    def rematch(self, code: str, host_id: str) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room or room["hostId"] != host_id:
                raise ValueError("Only host can start rematch")
            room["status"] = "lobby"
            room["startedAt"] = None
            room["endedAt"] = None
            room["endReason"] = None
            room["finalAt"] = None
            room["claims"] = []
            room["catches"] = []
            room["selfies"] = {}
            room["winnerIds"] = []
            room["trails"] = {}
            room["blinkDelayMs"] = 0
            room["smokeEndsAt"] = None
            room["taunt"] = None
            for p in room["players"].values():
                p["role"] = "runner"
                p["health"] = 100.0
                p["activeAt"] = None
                p["becameSeekerAt"] = None
                p["sonar"] = 0
                p["cloak"] = 0
                p["decoy"] = 0
                p["cloakEndsAt"] = None
                p["disputes"] = 0
                p["outSince"] = None
                p["ghost"] = False
                p["catches"] = 0
                p["caught"] = False
            self._add_event(room, "system", "Back in the lobby for a rematch!")
            self._broadcast(code)
            return self.snapshot(code, host_id)

    def update_location(self, code: str, uid: str, payload: dict[str, Any]) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room or uid not in room["players"]:
                raise KeyError("Not in room")
            p = room["players"][uid]
            lat, lng = float(payload["lat"]), float(payload["lng"])
            p["loc"] = {"lat": lat, "lng": lng}
            if "heading" in payload and payload["heading"] is not None:
                p["heading"] = float(payload["heading"])
            if room["status"] == "lobby" and uid == room["hostId"] and payload.get("recenter") and not room.get("customZone"):
                room["center"] = {"lat": lat, "lng": lng}
            self._broadcast(code)
            return {"ok": True}

    def trigger_sonar(self, code: str, uid: str) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room or room["status"] != "running" or uid not in room["players"]:
                raise ValueError("Cannot use sonar")
            p = room["players"][uid]
            t = now_ms()
            if p["role"] != "seeker" or p["ghost"]:
                raise ValueError("Only active seekers can use Sonar")
            if p["activeAt"] and t < p["activeAt"]:
                raise ValueError("Wait until head start ends")
            if p["sonar"] < 1:
                raise ValueError("No Sonar charges left")
            p["sonar"] -= 1
            room["sonarPulse"] = {"by": uid, "byName": p["name"], "at": t, "endsAt": t + 6000}
            for other in room["players"].values():
                if other["role"] == "runner" and not other["ghost"] and other["loc"]:
                    if not (other.get("cloakEndsAt") and t < other["cloakEndsAt"]):
                        other["lastSeen"] = dict(other["loc"])
            self._add_event(room, "sonar", f"{p['name']} triggered SONAR! Runners' phones are ringing!", actor_id=uid)
            self._broadcast(code)
            return self.snapshot(code, uid)

    def trigger_cloak(self, code: str, uid: str) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room or room["status"] != "running" or uid not in room["players"]:
                raise ValueError("Cannot cloak right now")
            p = room["players"][uid]
            t = now_ms()
            if p["role"] != "runner" or p["ghost"]:
                raise ValueError("Only active runners can use Ghost Cloak")
            if p.get("cloak", 0) < 1:
                raise ValueError("No Ghost Cloak charges left")
            p["cloak"] -= 1
            p["cloakEndsAt"] = t + 18_000
            self._add_event(room, "power", f"👻 {p['name']} activated GHOST CLOAK (hidden from radar blinks for 18s)!", actor_id=uid)
            self._broadcast(code)
            return self.snapshot(code, uid)

    def drop_decoy(self, code: str, uid: str) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room or room["status"] != "running" or uid not in room["players"]:
                raise ValueError("Cannot drop decoy")
            p = room["players"][uid]
            t = now_ms()
            if p["role"] != "runner" or p["ghost"] or not p.get("loc"):
                raise ValueError("Only active runners can drop a Decoy")
            if p.get("decoy", 0) < 1:
                raise ValueError("No Decoy charges left")
            p["decoy"] -= 1
            pw = room["powers"]
            pw.setdefault("decoys", []).append({
                "id": pw["nextId"],
                "ownerId": uid,
                "ownerName": p["name"],
                "avatar": p["avatar"],
                "loc": dict(p["loc"]),
                "endsAt": t + 25_000,
            })
            pw["nextId"] += 1
            self._add_event(room, "power", f"🎭 Someone dropped a Decoy Ping on the radar!", actor_id=uid)
            self._broadcast(code)
            return self.snapshot(code, uid)

    def send_taunt(self, code: str, uid: str, kind: str) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room or uid not in room["players"]:
                raise KeyError("Not in room")
            p = room["players"][uid]
            valid = {
                "airhorn": "📣 blasted an AIRHORN!",
                "siren": "🚨 sounded the POLICE SIREN!",
                "crickets": "🦗 played AWKWARD CRICKETS…",
                "dhappa": "👻 yelled DHAPPA!!",
            }
            if kind not in valid:
                kind = "airhorn"
            t = now_ms()
            room["taunt"] = {
                "id": f"tnt-{uuid.uuid4().hex[:8]}",
                "kind": kind,
                "by": uid,
                "byName": p["name"],
                "at": t,
                "endsAt": t + 4500,
            }
            self._add_event(room, "taunt", f"{p['name']} {valid[kind]}", actor_id=uid)
            self._broadcast(code)
            return {"ok": True}

    def collect_pickup(self, code: str, uid: str, pickup_id: int) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room or room["status"] != "running" or uid not in room["players"]:
                raise ValueError("Invalid room")
            p = room["players"][uid]
            if p["ghost"]:
                raise ValueError("Eliminated players cannot collect crates")
            pw = room["powers"]
            found = None
            for idx, pk in enumerate(pw["pickups"]):
                if pk["id"] == pickup_id:
                    found = pk
                    break
            if not found:
                raise ValueError("Crate already claimed")
            kind = found.get("kind", "missile")
            seeker_crate = kind in ("missile", "sonar")
            if seeker_crate and p["role"] != "seeker":
                raise ValueError("Seeker crate only!")
            if not seeker_crate and p["role"] != "runner":
                raise ValueError("Runner crate only!")
            pw["pickups"] = [x for x in pw["pickups"] if x["id"] != pickup_id]
            t = now_ms()
            if kind == "missile":
                pw["carried"][uid] = pw["carried"].get(uid, 0) + 1
                self._add_event(room, "power", f"🚀 {p['name']} picked up a Tactical Missile!", actor_id=uid)
            elif kind == "sonar":
                p["sonar"] = p.get("sonar", 0) + 1
                room["sonarPulse"] = {"by": uid, "byName": p["name"], "at": t, "endsAt": t + 6000}
                for other in room["players"].values():
                    if other["role"] == "runner" and not other["ghost"] and other["loc"]:
                        if not (other.get("cloakEndsAt") and t < other["cloakEndsAt"]):
                            other["lastSeen"] = dict(other["loc"])
                self._add_event(room, "sonar", f"📡 {p['name']} grabbed SUPER SONAR (+1 charge & instant ping)!", actor_id=uid)
            elif kind == "smoke":
                room["smokeEndsAt"] = t + 8500
                self._add_event(room, "power", f"💨 {p['name']} popped a SMOKE BOMB! Seeker radars jammed for 8s!", actor_id=uid)
            elif kind == "jammer":
                room["blinkDelayMs"] = int(room.get("blinkDelayMs") or 0) + 12_000
                self._add_event(room, "power", f"⚡ {p['name']} triggered BLINK JAMMER (+12s before next blink)!", actor_id=uid)
            self._broadcast(code)
            return self.snapshot(code, uid)

    def fire_missile(self, code: str, uid: str, target_id: str) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room or room["status"] != "running":
                raise ValueError("Not running")
            p = room["players"].get(uid)
            target = room["players"].get(target_id)
            if not p or not target or p["role"] != "seeker" or target["role"] != "runner":
                raise ValueError("Invalid target")
            pw = room["powers"]
            if pw["carried"].get(uid, 0) < 1:
                raise ValueError("No missile carried")
            pw["carried"][uid] -= 1
            t = now_ms()
            target["health"] = max(15.0, target["health"] - 35.0)
            if target["loc"]:
                target["lastSeen"] = dict(target["loc"])
            strike = {
                "id": pw["nextId"],
                "fromId": uid,
                "fromName": p["name"],
                "targetId": target_id,
                "targetName": target["name"],
                "fromLoc": p["loc"] or room["center"],
                "toLoc": target["loc"] or room["center"],
                "at": t,
                "endsAt": t + 4500,
            }
            pw["nextId"] += 1
            pw["strikes"].append(strike)
            pw["strikes"] = pw["strikes"][-8:]
            self._add_event(
                room,
                "power",
                f"{p['name']} locked a Tactical Strike onto {target['name']} (-35 HP & revealed)!",
                actor_id=uid,
                target_id=target_id,
            )
            self._broadcast(code)
            return self.snapshot(code, uid)

    def submit_claim(self, code: str, uid: str, payload: dict[str, Any]) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room or room["status"] != "running":
                raise ValueError("Round not running")
            seeker = room["players"].get(uid)
            runner_id = str(payload.get("runnerId", ""))
            runner = room["players"].get(runner_id)
            if not seeker or not runner:
                raise ValueError("Player not found")
            if seeker["role"] != "seeker" or runner["role"] != "runner" or runner["ghost"]:
                raise ValueError("Invalid catch roles")
            t = now_ms()
            if seeker["activeAt"] and t < seeker["activeAt"]:
                raise ValueError("Seeker is waiting / stunned")

            # Cheat-proof server-side GPS proximity verification (with +15m real-world GPS jitter grace)
            catch_dist_m = None
            if seeker.get("loc") and runner.get("loc"):
                dist = distance_m(seeker["loc"], runner["loc"])
                catch_dist_m = round(dist)
                max_allowed = float(room["settings"].get("catch_max_m", 35)) + 15.0
                if not runner["bot"] and dist > max_allowed:
                    raise ValueError(f"Too far to verify catch ({catch_dist_m}m away — get within {int(room['settings'].get('catch_max_m', 35))}m)!")

            photo = str(payload.get("photo") or "")
            claim = {
                "id": f"clm-{uuid.uuid4().hex[:8]}",
                "seekerId": uid,
                "seekerName": seeker["name"],
                "runnerId": runner_id,
                "runnerName": runner["name"],
                "photo": photo,
                "catchDistM": catch_dist_m,
                "status": "pending",
                "createdAt": t,
                "expiresAt": t + CLAIM_TIMEOUT_MS,
                "caseNo": f"VNS-{len(room['catches']) + 1:03d}",
                "bustMove": seeker.get("bustMove", "drop"),
                "frame": runner.get("frame", "standard"),
            }
            room["claims"].append(claim)
            dist_txt = f" at {catch_dist_m}m" if catch_dist_m is not None else ""
            self._add_event(
                room,
                "claim",
                f"{seeker['name']} snapped a mugshot of {runner['name']}{dist_txt}! Awaiting confirmation…",
                actor_id=uid,
                target_id=runner_id,
            )
            if runner["bot"]:
                self._confirm_claim(room, claim)
            self._broadcast(code)
            return self.snapshot(code, uid)

    def resolve_claim(self, code: str, uid: str, claim_id: str, action: str) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room:
                raise KeyError("Room not found")
            claim = next((c for c in room["claims"] if c["id"] == claim_id), None)
            if not claim or claim["status"] != "pending":
                return self.snapshot(code, uid)
            if claim["runnerId"] != uid:
                raise ValueError("Only the claimed runner can respond")
            runner = room["players"].get(uid)
            if action == "dispute":
                if runner and runner["disputes"] >= 1:
                    raise ValueError("Dispute already used this round")
                claim["status"] = "disputed"
                if runner:
                    runner["disputes"] += 1
                self._add_event(
                    room,
                    "dispute",
                    f"{claim['runnerName']} disputed {claim['seekerName']}'s mugshot!",
                    actor_id=uid,
                    target_id=claim["seekerId"],
                )
            else:
                self._confirm_claim(room, claim)
            self._broadcast(code)
            return self.snapshot(code, uid)

    def _confirm_claim(self, room: dict[str, Any], claim: dict[str, Any]) -> None:
        if claim["status"] != "pending":
            return
        t = now_ms()
        claim["status"] = "confirmed"
        claim["confirmedAt"] = t
        seeker = room["players"].get(claim["seekerId"])
        runner = room["players"].get(claim["runnerId"])
        variant = room["settings"].get("variant", "infected")
        if runner:
            runner["health"] = 0.0
            runner["caught"] = True
            if variant == "manhunt":
                # Classic Manhunt: caught runners spectate as Ghosts; original Seeker(s) hunt solo!
                runner["ghost"] = True
            else:
                # Infected: caught runners join the Seeker team after stun!
                runner["role"] = "seeker"
                runner["becameSeekerAt"] = t
                runner["activeAt"] = t + int(room["settings"].get("stun_s", 12)) * 1000
        if seeker:
            seeker["sonar"] = seeker.get("sonar", 0) + 1
            seeker["catches"] = seeker.get("catches", 0) + 1
        catch_rec = {
            "id": claim["id"],
            "caseNo": claim["caseNo"],
            "seekerId": claim["seekerId"],
            "seekerName": claim["seekerName"],
            "runnerId": claim["runnerId"],
            "runnerName": claim["runnerName"],
            "runnerAvatar": runner["avatar"] if runner else {},
            "runnerRank": runner["rank"] if runner else "standard",
            "frame": claim["frame"],
            "bustMove": claim["bustMove"],
            "photo": claim["photo"],
            "catchDistM": claim.get("catchDistM"),
            "loc": dict(runner["loc"]) if (runner and runner.get("loc")) else None,
            "at": t,
            "optedOut": False,
        }
        room["catches"].append(catch_rec)
        self._add_event(
            room,
            "catch",
            f"BUSTED! {claim['runnerName']} was caught by {claim['seekerName']}!",
            actor_id=claim["seekerId"],
            target_id=claim["runnerId"],
            extra={"catchId": catch_rec["id"]},
        )
        self._check_end(room)

    def send_chat(self, code: str, uid: str, payload: dict[str, Any]) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room or uid not in room["players"]:
                raise KeyError("Not in room")
            p = room["players"][uid]
            text = str(payload.get("text") or "").strip()[:240]
            clue_photo = payload.get("cluePhoto")
            if not text and not clue_photo:
                return {"ok": True}
            extra: dict[str, Any] = {"senderName": p["name"], "senderRole": p["role"]}
            if clue_photo:
                extra["cluePhoto"] = str(clue_photo)
                extra["clueId"] = f"clue-{uuid.uuid4().hex[:8]}"
            self._add_event(
                room,
                "clue" if clue_photo else "chat",
                text or "Sent a 1-time Clue Photo",
                actor_id=uid,
                extra=extra,
            )
            self._broadcast(code)
            return {"ok": True}

    def save_selfie(self, code: str, uid: str, photo: str) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room or uid not in room["players"]:
                raise KeyError("Not in room")
            room["selfies"][uid] = photo
            self._broadcast(code)
            return {"ok": True}

    def toggle_optout(self, code: str, uid: str, catch_id: str) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room:
                raise KeyError("Room not found")
            for c in room["catches"]:
                if c["id"] == catch_id and c["runnerId"] == uid:
                    c["optedOut"] = not c.get("optedOut", False)
            self._broadcast(code)
            return {"ok": True}

    def _check_end(self, room: dict[str, Any]) -> None:
        if room["status"] != "running":
            return
        t = now_ms()
        s = room["settings"]
        round_end = room["startedAt"] + s["headstart_s"] * 1000 + s["round_min"] * 60_000
        runners = [p for p in room["players"].values() if p["role"] == "runner" and not p["ghost"]]
        seekers = [p for p in room["players"].values() if p["role"] == "seeker" and not p["ghost"]]

        reason = None
        if not seekers:
            reason = "no_seeker"
        elif not runners:
            reason = "all_caught"
        elif t >= round_end:
            reason = "time"
        elif len(runners) == 1 and room["initialRunners"] >= 2:
            if room["finalAt"] is None:
                room["finalAt"] = t
                # Wake all stunned seekers for final showdown!
                for p in room["players"].values():
                    if p["role"] == "seeker" and not p["ghost"]:
                        p["activeAt"] = t
                self._add_event(
                    room,
                    "final",
                    f"FINAL SHOWDOWN! 40 seconds to catch {runners[0]['name']}!",
                    target_id=runners[0]["id"],
                )
                return
            pending_last = any(
                c["status"] == "pending" and c["runnerId"] == runners[0]["id"]
                for c in room["claims"]
            )
            if t < room["finalAt"] + FINAL_SHOWDOWN_MS or pending_last:
                return
            reason = "last_runner"
        else:
            return

        if reason == "all_caught":
            # Top seeker(s) win
            best = max((p["catches"] for p in room["players"].values()), default=0)
            winners = [p for p in room["players"].values() if p["catches"] == best and best > 0]
            if not winners:
                winners = seekers[:1]
        else:
            winners = runners

        room["status"] = "ended"
        room["endedAt"] = t
        room["endReason"] = reason
        room["winnerIds"] = [w["id"] for w in winners]
        # Privacy: purge live locations at end of round!
        for p in room["players"].values():
            p["loc"] = None
            p["lastSeen"] = None
        names = ", ".join(w["name"] for w in winners) or "Nobody"
        msg = {
            "all_caught": f"CASE CLOSED! {names} caught every runner!",
            "last_runner": f"{names} survived the Final Showdown and wins!",
            "time": f"Time's up! Escaped runners win: {names}!",
            "no_seeker": f"Seekers left — Runners win: {names}!",
        }[reason]
        self._add_event(room, "end", msg)

    def _tick_loop(self) -> None:
        while not self.stop_event.is_set():
            time.sleep(1.0)
            with self.lock:
                t = now_ms()
                stale_codes = []
                for code, room in list(self.rooms.items()):
                    if t - room["createdAt"] > 4 * 3600_000 and room["status"] != "running":
                        stale_codes.append(code)
                        continue
                    if room["status"] != "running":
                        continue

                    changed = False
                    # 1. Auto-confirm expired claims
                    for cl in room["claims"]:
                        if cl["status"] == "pending" and t >= cl["expiresAt"]:
                            self._confirm_claim(room, cl)
                            changed = True

                    if room["status"] != "running":
                        self._broadcast(code)
                        continue

                    # 2. Check Blink refresh (cloaked runners skip blink reveal)
                    blink = compute_blink(room, t)
                    if blink["active"] and blink["index"] != room["lastBlinkIdx"]:
                        room["lastBlinkIdx"] = blink["index"]
                        for p in room["players"].values():
                            if p["role"] == "runner" and not p["ghost"] and p["loc"]:
                                if not (p.get("cloakEndsAt") and t < p["cloakEndsAt"]):
                                    p["lastSeen"] = dict(p["loc"])
                        self._add_event(room, "blink", f"BLINK #{blink['index']} — Runners flashed on the radar!")
                        changed = True

                    # 2b. Expire old decoys
                    pw = room["powers"]
                    active_decoys = [d for d in pw.get("decoys", []) if t < d["endsAt"]]
                    if len(active_decoys) != len(pw.get("decoys", [])):
                        pw["decoys"] = active_decoys
                        changed = True

                    # 3. Move any AI bots in multiplayer rooms
                    circle = compute_circle(room, t)
                    hunt_at = room["startedAt"] + room["settings"]["headstart_s"] * 1000
                    for p in room["players"].values():
                        if not p["bot"] or p["ghost"] or not p["loc"]:
                            continue
                        if p["role"] == "seeker" and p["activeAt"] and t < p["activeAt"]:
                            continue
                        d_center = distance_m(p["loc"], circle["center"])
                        if d_center > circle["radius"] * 0.85:
                            # Head back inside zone
                            ang = math.atan2(circle["center"]["lat"] - p["loc"]["lat"], circle["center"]["lng"] - p["loc"]["lng"])
                            p["heading"] = math.degrees(ang)
                        elif p["role"] == "seeker" and t >= hunt_at:
                            # Bots chase nearest uncloaked runner's lastSeen OR get fooled by active Decoy Pings!
                            target_locs = [d["loc"] for d in active_decoys if d.get("loc")]
                            for r in room["players"].values():
                                if r["role"] == "runner" and not r["ghost"]:
                                    if r.get("cloakEndsAt") and t < r["cloakEndsAt"] and room["finalAt"] is None:
                                        continue
                                    tl = r["lastSeen"] or r["loc"]
                                    if tl:
                                        target_locs.append(tl)
                            if target_locs:
                                nearest_loc = min(target_locs, key=lambda tl: distance_m(p["loc"], tl))
                                ang = math.atan2(nearest_loc["lat"] - p["loc"]["lat"], nearest_loc["lng"] - p["loc"]["lng"])
                                p["heading"] = math.degrees(ang)
                        else:
                            p["heading"] = (p["heading"] + random.uniform(-35, 35)) % 360
                        speed = 5.5 if p["role"] == "seeker" else 4.2
                        rad = math.radians(p["heading"])
                        p["loc"] = offset_latlng(p["loc"], math.cos(rad) * speed, math.sin(rad) * speed)
                        changed = True

                    # 4. Zone boundary HP drain for runners
                    if t >= hunt_at:
                        for p in room["players"].values():
                            if p["role"] != "runner" or p["ghost"] or not p["loc"]:
                                continue
                            d = distance_m(p["loc"], circle["center"])
                            if d > circle["radius"]:
                                if p["outSince"] is None:
                                    p["outSince"] = t
                                elif t - p["outSince"] >= GRACE_OUTSIDE_MS:
                                    p["health"] = max(0.0, p["health"] - float(room["settings"].get("drain_hp_per_s", 2.0)))
                                    changed = True
                                    if p["health"] <= 0:
                                        p["ghost"] = True
                                        self._add_event(room, "out", f"{p['name']} was eliminated by the shrinking zone!", target_id=p["id"])
                            else:
                                if p["outSince"] is not None:
                                    p["outSince"] = None
                                    changed = True

                    # 4b. Record lightweight GPS trail breadcrumbs every 3s for Post-Round Street Replay
                    if t - int(room.get("lastTrailAt") or 0) >= 3000:
                        room["lastTrailAt"] = t
                        trails = room.setdefault("trails", {})
                        for p in room["players"].values():
                            if not p["ghost"] and p.get("loc"):
                                pts = trails.setdefault(p["id"], [])
                                pts.append({"lat": round(p["loc"]["lat"], 6), "lng": round(p["loc"]["lng"], 6), "t": t, "role": p["role"]})
                                if len(pts) > 120:
                                    trails[p["id"]] = pts[-120:]

                    # 5. Spawn Street Power-Up Crates for BOTH teams (Missile, Super Sonar, Smoke Bomb, Blink Jammer)
                    round_end = hunt_at + room["settings"]["round_min"] * 60_000
                    if (
                        room["settings"].get("powers_on", True)
                        and t >= hunt_at
                        and t < round_end - 25_000
                        and pw["nextSpawnAt"]
                        and t >= pw["nextSpawnAt"]
                    ):
                        if len(pw["pickups"]) < 4:
                            ang = random.uniform(0, 2 * math.pi)
                            dist = random.uniform(0.15, 0.76) * circle["radius"]
                            loc = offset_latlng(circle["center"], math.cos(ang) * dist, math.sin(ang) * dist)
                            kind = random.choice(["missile", "sonar", "smoke", "jammer"])
                            pw["pickups"].append({"id": pw["nextId"], "kind": kind, "loc": loc, "spawnedAt": t})
                            pw["nextId"] += 1
                            changed = True
                        pw["nextSpawnAt"] = t + 32_000

                    # 5b. Auto-collect street crate if an eligible player physically walks within 18m!
                    if pw["pickups"] and t >= hunt_at:
                        for pk in list(pw["pickups"]):
                            seeker_only = pk.get("kind", "missile") in ("missile", "sonar")
                            for p in room["players"].values():
                                if p["ghost"] or not p.get("loc"):
                                    continue
                                if seeker_only and p["role"] != "seeker":
                                    continue
                                if not seeker_only and p["role"] != "runner":
                                    continue
                                if distance_m(p["loc"], pk["loc"]) <= 18.0:
                                    try:
                                        self.collect_pickup(code, p["id"], pk["id"])
                                        changed = True
                                    except Exception:
                                        pass
                                    break

                    self._check_end(room)
                    if changed or room["status"] == "ended":
                        self._broadcast(code)

                for c in stale_codes:
                    self.rooms.pop(c, None)

    def snapshot(self, code: str, viewer_id: str) -> dict[str, Any]:
        with self.lock:
            room = self.rooms.get(code)
            if not room:
                raise KeyError("Room not found")
            t = now_ms()
            me = room["players"].get(viewer_id)
            running = room["status"] == "running"
            blink = compute_blink(room, t) if running else None
            circle = compute_circle(room, t) if running else None
            hunt_at = (room["startedAt"] + room["settings"]["headstart_s"] * 1000) if room["startedAt"] else None
            ends_at = (hunt_at + room["settings"]["round_min"] * 60_000) if hunt_at else None

            # Compute Seeker Hot/Cold Proximity Radar
            proximity = None
            if running and me and me["role"] == "seeker" and not me["ghost"] and me.get("loc"):
                best_d = None
                for p in room["players"].values():
                    if p["role"] == "runner" and not p["ghost"] and p.get("loc"):
                        if p.get("cloakEndsAt") and t < p["cloakEndsAt"] and room["finalAt"] is None:
                            continue
                        d = distance_m(me["loc"], p["loc"])
                        if best_d is None or d < best_d:
                            best_d = d
                if best_d is not None:
                    catch_max = float(room["settings"].get("catch_max_m", 35))
                    if best_d <= catch_max:
                        tier, label = "catch", "🔥 IN CATCH RANGE!"
                    elif best_d <= 55:
                        tier, label = "hot", "🔥 BURNING HOT!"
                    elif best_d <= 110:
                        tier, label = "warm", "🟠 GETTING WARM"
                    else:
                        tier, label = "cold", "🧊 COLD SIGNAL"
                    proximity = {"tier": tier, "label": label, "distM": round(best_d)}

            players_out = []
            for p in room["players"].values():
                is_me = p["id"] == viewer_id
                cloaked = bool(p.get("cloakEndsAt") and t < p["cloakEndsAt"])
                visible_loc = None
                stale = False
                if room["status"] == "lobby":
                    visible_loc = p["loc"]
                elif running:
                    if is_me or p["role"] == "seeker" or (me and me["ghost"]):
                        visible_loc = p["loc"]
                    elif me and me["role"] == "runner" and not me["ghost"]:
                        visible_loc = p["loc"]
                    else:
                        # Seeker looking at Runner: hidden if Ghost Cloaked (except Final Showdown), live on blink/final, else lastSeen!
                        if room["finalAt"] is not None:
                            visible_loc = p["loc"]
                        elif cloaked:
                            visible_loc = None
                        elif blink and blink["active"]:
                            visible_loc = p["loc"]
                        elif p["lastSeen"]:
                            visible_loc = p["lastSeen"]
                            stale = True
                players_out.append({
                    "id": p["id"],
                    "name": p["name"],
                    "avatar": p["avatar"],
                    "frame": p["frame"],
                    "bustMove": p["bustMove"],
                    "rank": p["rank"],
                    "role": p["role"],
                    "health": round(p["health"], 1),
                    "activeAt": p["activeAt"],
                    "sonar": p["sonar"],
                    "cloak": p.get("cloak", 0),
                    "decoy": p.get("decoy", 0),
                    "cloakEndsAt": p.get("cloakEndsAt") if cloaked else None,
                    "disputesLeft": max(0, 1 - p["disputes"]),
                    "outSince": p["outSince"],
                    "ghost": p["ghost"],
                    "bot": p["bot"],
                    "catches": p["catches"],
                    "caught": p["caught"],
                    "loc": visible_loc,
                    "stale": stale,
                    "heading": p["heading"],
                    "ready": p["loc"] is not None or p["bot"],
                })

            pending_claims = [c for c in room["claims"] if c["status"] == "pending"]
            pw = room["powers"]
            if me and not me["ghost"]:
                if me["role"] == "seeker":
                    vis_pickups = [pk for pk in pw["pickups"] if pk.get("kind", "missile") in ("missile", "sonar")]
                else:
                    vis_pickups = [pk for pk in pw["pickups"] if pk.get("kind", "missile") in ("smoke", "jammer")]
            else:
                vis_pickups = pw["pickups"]

            return {
                "serverTime": t,
                "id": room["id"],
                "code": room["code"],
                "hostId": room["hostId"],
                "status": room["status"],
                "settings": room["settings"],
                "center": room["center"],
                "customZone": bool(room.get("customZone", False)),
                "startedAt": room["startedAt"],
                "huntAt": hunt_at,
                "endsAt": ends_at,
                "endedAt": room["endedAt"],
                "endReason": room["endReason"],
                "finalAt": room["finalAt"],
                "finalEndsAt": (room["finalAt"] + FINAL_SHOWDOWN_MS) if room["finalAt"] else None,
                "circle": circle,
                "blink": blink,
                "proximity": proximity,
                "players": players_out,
                "me": next((p for p in players_out if p["id"] == viewer_id), None),
                "events": room["events"][-60:],
                "claims": pending_claims,
                "catches": room["catches"],
                "selfies": room["selfies"],
                "winnerIds": room["winnerIds"],
                "trails": room.get("trails", {}) if room["status"] == "ended" else None,
                "sonarPulse": room["sonarPulse"] if (room["sonarPulse"] and t < room["sonarPulse"]["endsAt"]) else None,
                "smokeEndsAt": room.get("smokeEndsAt") if (room.get("smokeEndsAt") and t < room["smokeEndsAt"]) else None,
                "taunt": room.get("taunt") if (room.get("taunt") and t < room["taunt"]["endsAt"]) else None,
                "powers": {
                    "on": bool(room["settings"].get("powers_on", True)),
                    "pickups": vis_pickups,
                    "carried": pw["carried"].get(viewer_id, 0),
                    "strikes": [st for st in pw["strikes"] if t < st["endsAt"]],
                    "decoys": [d for d in pw.get("decoys", []) if t < d["endsAt"]],
                },
            }

    def subscribe(self, code: str, viewer_id: str) -> queue.Queue[str]:
        q: queue.Queue[str] = queue.Queue(maxsize=32)
        with self.lock:
            self.subscribers.setdefault(code, []).append((viewer_id, q))
        return q

    def unsubscribe(self, code: str, q: queue.Queue[str]) -> None:
        with self.lock:
            subs = self.subscribers.get(code, [])
            self.subscribers[code] = [(uid, sq) for (uid, sq) in subs if sq is not q]

    def _broadcast(self, code: str) -> None:
        subs = list(self.subscribers.get(code, []))
        for uid, q in subs:
            try:
                snap = self.snapshot(code, uid)
                data = f"data: {json.dumps(snap, separators=(',', ':'))}\n\n"
                if q.full():
                    try:
                        q.get_nowait()
                    except queue.Empty:
                        pass
                q.put_nowait(data)
            except Exception:
                pass


HUB = GameHub()


class VanshiHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args: Any) -> None:
        # Clean concise logging
        pass

    def _send_cors(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self._send_cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _send_json(self, data: Any, status: int = 200) -> None:
        body = json.dumps(data, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self._send_cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        if length > 8 * 1024 * 1024:
            raise ValueError("Payload too large")
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def _version_payload(self) -> dict[str, Any]:
        apk_file = PUBLIC_DIR / "HideAndSeekByVanshi.apk"
        apk_size = apk_file.stat().st_size if apk_file.is_file() else 0
        return {
            "ok": True,
            "app": "Hide and Seek by Vanshi",
            "versionCode": 9,
            "versionName": "5.0.0",
            "apkUrl": "/HideAndSeekByVanshi.apk",
            "apkSize": apk_size,
            "notes": [
                "Live Map Overhaul: zero-flicker pooled markers, local bundled Leaflet, 60fps compass & instant tile load",
                "Smart Follow-Me camera, Seeker catch-range ring, Danger Zone out-of-bounds mask & offline radar alert",
                "SSE auto-reconnect on mobile tower switches + indoor coarse-GPS fallback",
                "40-Part Full-App Audit: smoother sliders, scroll preservation, 60fps Route Replay & WebView fixes",
            ],
            "releasedAt": "2026-12-13",
        }

    def do_HEAD(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        rel = parsed.path.lstrip("/")
        if not rel or rel.endswith("/"):
            rel = "index.html"
        target = (PUBLIC_DIR / rel).resolve()
        if not str(target).startswith(str(PUBLIC_DIR.resolve())) or not target.is_file():
            self.send_response(HTTPStatus.NOT_FOUND)
            self._send_cors()
            self.end_headers()
            return
        ctype, _ = mimetypes.guess_type(str(target))
        if target.suffix.lower() == ".apk":
            ctype = "application/vnd.android.package-archive"
        elif not ctype:
            ctype = "application/octet-stream"
        self.send_response(HTTPStatus.OK)
        self._send_cors()
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(target.stat().st_size))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        if path == "/api/health":
            self._send_json({"ok": True, "app": "Hide and Seek by Vanshi", "version": "5.0.0", "versionCode": 9, "rooms": len(HUB.rooms)})
            return

        if path == "/api/version":
            self._send_json(self._version_payload())
            return

        if path.startswith("/api/rooms/"):
            parts = path.strip("/").split("/")
            # /api/rooms/CODE or /api/rooms/CODE/stream
            if len(parts) >= 3:
                code = parts[2].upper()
                uid = (qs.get("playerId") or [""])[0]
                if len(parts) == 4 and parts[3] == "stream":
                    self._handle_sse(code, uid)
                    return
                if len(parts) == 3:
                    try:
                        self._send_json(HUB.snapshot(code, uid))
                    except KeyError:
                        self._send_json({"error": "Lobby not found"}, 404)
                    return

        # Serve static files from PUBLIC_DIR with in-memory cache & gzip compression
        rel = path.lstrip("/")
        if not rel or rel.endswith("/"):
            rel = "index.html"
        target = (PUBLIC_DIR / rel).resolve()
        if not str(target).startswith(str(PUBLIC_DIR.resolve())) or not target.is_file():
            target = PUBLIC_DIR / "index.html"

        stat = target.stat()
        key = str(target)
        suffix = target.suffix.lower()
        compressible = suffix in (".html", ".css", ".js", ".json", ".svg")
        wants_gzip = compressible and "gzip" in (self.headers.get("Accept-Encoding") or "").lower()

        if stat.st_size <= 2 * 1024 * 1024:
            cached = STATIC_CACHE.get(key)
            if cached and cached[0] == stat.st_mtime:
                _, raw_data, gz_data, ctype = cached
            else:
                raw_data = target.read_bytes()
                ctype, _ = mimetypes.guess_type(key)
                if suffix == ".apk":
                    ctype = "application/vnd.android.package-archive"
                elif not ctype:
                    ctype = "application/octet-stream"
                if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
                    ctype += "; charset=utf-8"
                gz_data = gzip.compress(raw_data, compresslevel=6) if compressible else b""
                STATIC_CACHE[key] = (stat.st_mtime, raw_data, gz_data, ctype)
        else:
            raw_data = target.read_bytes()
            gz_data = b""
            ctype, _ = mimetypes.guess_type(key)
            if suffix == ".apk":
                ctype = "application/vnd.android.package-archive"
            elif not ctype:
                ctype = "application/octet-stream"

        use_gz = wants_gzip and bool(gz_data)
        payload = gz_data if use_gz else raw_data
        cache_hdr = "no-cache" if target.name == "index.html" or suffix == ".apk" else "public, max-age=120"

        self.send_response(HTTPStatus.OK)
        self._send_cors()
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", cache_hdr)
        if use_gz:
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
        self.end_headers()
        self.wfile.write(payload)

    def _handle_sse(self, code: str, uid: str) -> None:
        try:
            initial = HUB.snapshot(code, uid)
        except KeyError:
            self._send_json({"error": "Lobby not found"}, 404)
            return

        self.send_response(HTTPStatus.OK)
        self._send_cors()
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache, no-transform")
        self.send_header("Transfer-Encoding", "chunked")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()

        def write_chunk(payload: bytes) -> None:
            self.wfile.write(f"{len(payload):x}\r\n".encode("ascii") + payload + b"\r\n")
            self.wfile.flush()

        q = HUB.subscribe(code, uid)
        try:
            first = f"data: {json.dumps(initial, separators=(',', ':'))}\n\n".encode("utf-8")
            write_chunk(first)
            while True:
                try:
                    msg = q.get(timeout=15.0)
                    write_chunk(msg.encode("utf-8"))
                except queue.Empty:
                    write_chunk(b": keepalive\n\n")
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            self.close_connection = True
            HUB.unsubscribe(code, q)

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        parts = parsed.path.strip("/").split("/")
        try:
            body = self._read_json()
            if parsed.path == "/api/rooms":
                self._send_json(HUB.create_room(body), 201)
                return

            if len(parts) == 4 and parts[0] == "api" and parts[1] == "rooms":
                code = parts[2].upper()
                action = parts[3]
                uid = str(body.get("playerId") or "")

                if action == "join":
                    self._send_json(HUB.join_room(code, body))
                elif action == "bot":
                    self._send_json(HUB.add_bot(code, uid))
                elif action == "leave":
                    res = HUB.remove_player(code, uid, str(body.get("targetId") or uid))
                    self._send_json(res or {"left": True})
                elif action == "settings":
                    self._send_json(HUB.update_settings(code, uid, body.get("settings") or {}))
                elif action == "zone":
                    self._send_json(HUB.set_zone(code, uid, body))
                elif action == "start":
                    self._send_json(HUB.start_round(code, uid, body))
                elif action == "rematch":
                    self._send_json(HUB.rematch(code, uid))
                elif action == "loc":
                    self._send_json(HUB.update_location(code, uid, body))
                elif action == "sonar":
                    self._send_json(HUB.trigger_sonar(code, uid))
                elif action == "cloak":
                    self._send_json(HUB.trigger_cloak(code, uid))
                elif action == "decoy":
                    self._send_json(HUB.drop_decoy(code, uid))
                elif action == "taunt":
                    self._send_json(HUB.send_taunt(code, uid, str(body.get("kind", "airhorn"))))
                elif action == "pickup":
                    self._send_json(HUB.collect_pickup(code, uid, int(body["pickupId"])))
                elif action == "missile":
                    self._send_json(HUB.fire_missile(code, uid, str(body["targetId"])))
                elif action == "claim":
                    self._send_json(HUB.submit_claim(code, uid, body))
                elif action == "resolve-claim":
                    self._send_json(HUB.resolve_claim(code, uid, str(body["claimId"]), str(body.get("decision", "accept"))))
                elif action == "chat":
                    self._send_json(HUB.send_chat(code, uid, body))
                elif action == "selfie":
                    self._send_json(HUB.save_selfie(code, uid, str(body.get("photo", ""))))
                elif action == "optout":
                    self._send_json(HUB.toggle_optout(code, uid, str(body.get("catchId", ""))))
                else:
                    self._send_json({"error": "Unknown action"}, 404)
                return

            self._send_json({"error": "Not found"}, 404)
        except KeyError as exc:
            self._send_json({"error": str(exc)}, 404)
        except ValueError as exc:
            self._send_json({"error": str(exc)}, 400)
        except Exception as exc:
            self._send_json({"error": f"Server error: {exc}"}, 500)


def main() -> None:
    default_port = int(os.environ.get("PORT", "3000"))
    default_host = os.environ.get("HOST", "0.0.0.0" if "PORT" in os.environ else "127.0.0.1")
    parser = argparse.ArgumentParser(description="Hide and Seek by Vanshi Server")
    parser.add_argument("--host", default=default_host, help="Host to bind")
    parser.add_argument("--port", type=int, default=default_port, help="Port to listen on")
    args = parser.parse_args()

    mimetypes.add_type("application/javascript", ".js")
    mimetypes.add_type("text/css", ".css")
    mimetypes.add_type("image/svg+xml", ".svg")
    mimetypes.add_type("application/vnd.android.package-archive", ".apk")

    server = ThreadingHTTPServer((args.host, args.port), VanshiHandler)
    server.daemon_threads = True
    print(f"Hide and Seek by Vanshi v5.0.0 running at http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        HUB.stop_event.set()
        server.server_close()


if __name__ == "__main__":
    main()

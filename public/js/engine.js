// Hide and Seek by Vanshi — Unified Multiplayer (SSE+REST) & Local Solo AI Engine (With Cloak, Decoy & Hot/Cold Radar)

import { BOT_ROSTER, getRankInfo } from "./data.js";
import { loadProfile } from "./storage.js";
import { renderSyntheticMugshot } from "./oddball.js";

const DEFAULT_ORIGIN = { lat: 28.6139, lng: 77.209 };

export function distanceMeters(a, b) {
  if (!a || !b) return Infinity;
  const R = 6371000;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const dLat = lat2 - lat1;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function bearingDeg(from, to) {
  if (!from || !to) return 0;
  const y = Math.sin(((to.lng - from.lng) * Math.PI) / 180) * Math.cos((to.lat * Math.PI) / 180);
  const x =
    Math.cos((from.lat * Math.PI) / 180) * Math.sin((to.lat * Math.PI) / 180) -
    Math.sin((from.lat * Math.PI) / 180) *
      Math.cos((to.lat * Math.PI) / 180) *
      Math.cos(((to.lng - from.lng) * Math.PI) / 180);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function offsetMeters(origin, dxM, dyM) {
  const cosLat = Math.max(0.05, Math.cos((origin.lat * Math.PI) / 180));
  return {
    lat: origin.lat + dyM / 111320,
    lng: origin.lng + dxM / (111320 * cosLat),
  };
}

function fnv1a(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function computeProximity(seekerLoc, runners, catchMaxM) {
  if (!seekerLoc || !runners.length) return null;
  let best = Infinity;
  for (const r of runners) {
    if (r.loc) best = Math.min(best, distanceMeters(seekerLoc, r.loc));
  }
  if (!Number.isFinite(best)) return null;
  if (best <= catchMaxM) return { tier: "catch", label: "🎯 IN CATCH RANGE!", distM: Math.round(best) };
  if (best <= 55) return { tier: "hot", label: "🔥 BURNING HOT", distM: Math.round(best) };
  if (best <= 110) return { tier: "warm", label: "⚡ GETTING WARM", distM: Math.round(best) };
  return { tier: "cold", label: "🧊 COLD", distM: Math.round(best) };
}

class LocalSoloRoom {
  constructor(profile, rolePref = "random", origin = DEFAULT_ORIGIN) {
    this.mode = "solo";
    this.code = "SOLO";
    this.hostId = profile.id;
    this.myId = profile.id;
    this.status = "lobby";
    this.seed = `solo-${Date.now()}`;
    this.center = { ...origin };
    this.startedAt = null;
    this.endedAt = null;
    this.endReason = null;
    this.finalAt = null;
    this.rolePreference = rolePref;
    this.settings = {
      feel: "intense",
      variant: "infected",
      blink_mode: "fixed",
      blink_interval_s: 12,
      blink_min_s: 15,
      blink_max_s: 30,
      blink_duration_s: 5,
      headstart_s: 12,
      round_min: 4,
      radius_m: 180,
      final_radius_m: 22,
      stun_s: 10,
      drain_hp_per_s: 2.5,
      catch_max_m: 38,
      powers_on: true,
      seekers_count: 1,
    };
    this.customZone = false;
    this.players = new Map();
    this.events = [];
    this.nextEventId = 1;
    this.claims = [];
    this.catches = [];
    this.selfies = {};
    this.winnerIds = [];
    this.trails = {};
    this.lastTrailAt = 0;
    this.initialRunners = 0;
    this.lastBlinkIdx = 0;
    this.blinkDelayMs = 0;
    this.smokeEndsAt = null;
    this.taunt = null;
    this.sonarPulse = null;
    this.powers = { nextId: 1, pickups: [], carried: {}, nextSpawnAt: null, strikes: [], decoys: [] };

    const rank = getRankInfo(profile.points).key;
    this.players.set(profile.id, {
      id: profile.id,
      name: profile.name || "Vanshi",
      avatar: profile.avatar,
      frame: profile.equippedFrame,
      bustMove: profile.equippedBust,
      rank,
      role: "runner",
      health: 100,
      activeAt: null,
      sonar: 0,
      cloak: 1,
      decoy: 1,
      cloakEndsAt: null,
      disputes: 0,
      outSince: null,
      ghost: false,
      bot: false,
      catches: 0,
      caught: false,
      loc: { ...origin },
      lastSeen: { ...origin },
      heading: 0,
    });

    const shuffledBots = [...BOT_ROSTER].sort(() => Math.random() - 0.5).slice(0, 5);
    shuffledBots.forEach((name, idx) => {
      const id = `bot-${idx + 1}`;
      const loc = offsetMeters(origin, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40);
      this.players.set(id, {
        id,
        name,
        avatar: { preset: (idx * 3 + 1) % 16 },
        frame: ["frame_vanshi", "frame_disco", "frame_vapor", "frame_cyber", "frame_galaxy"][idx % 5],
        bustMove: ["disco", "glitch", "vortex", "throw", "spotlight"][idx % 5],
        rank: ["standard", "silver", "gold"][idx % 3],
        role: "runner",
        health: 100,
        activeAt: null,
        sonar: 0,
        cloak: 1,
        decoy: 1,
        cloakEndsAt: null,
        disputes: 0,
        outSince: null,
        ghost: false,
        bot: true,
        catches: 0,
        caught: false,
        loc,
        lastSeen: { ...loc },
        heading: Math.random() * 360,
        botCatchCooldown: 0,
      });
    });

    this.addEvent("system", "Solo Practice lobby ready! Tap START to play!");
  }

  addEvent(kind, message, actorId = null, targetId = null, extra = {}) {
    this.events.push({ id: this.nextEventId++, kind, message, actorId, targetId, at: Date.now(), ...extra });
    if (this.events.length > 100) this.events = this.events.slice(-100);
  }

  addBot() {
    if (this.players.size >= 12) return;
    const used = new Set([...this.players.values()].map((p) => p.name));
    const name = BOT_ROSTER.find((n) => !used.has(n)) || `Bot ${this.players.size}`;
    const id = `bot-${Date.now().toString(36)}`;
    const loc = offsetMeters(this.center, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30);
    this.players.set(id, {
      id,
      name,
      avatar: { preset: Math.floor(Math.random() * 16) },
      frame: "frame_vanshi",
      bustMove: "disco",
      rank: "standard",
      role: "runner",
      health: 100,
      activeAt: null,
      sonar: 0,
      cloak: 1,
      decoy: 1,
      cloakEndsAt: null,
      disputes: 0,
      outSince: null,
      ghost: false,
      bot: true,
      catches: 0,
      caught: false,
      loc,
      lastSeen: { ...loc },
      heading: Math.random() * 360,
    });
  }

  removePlayer(targetId) {
    if (targetId === this.myId) return;
    this.players.delete(targetId);
  }

  updateSettings(patch) {
    Object.assign(this.settings, patch);
  }

  recenterOrigin(loc, forceInitial = false) {
    if (!loc || this.customZone) return;
    const isDefaultOrigin =
      Math.abs(this.center.lat - DEFAULT_ORIGIN.lat) < 0.0005 &&
      Math.abs(this.center.lng - DEFAULT_ORIGIN.lng) < 0.0005;
    if (this.status !== "lobby" && !(forceInitial && isDefaultOrigin)) return;
    const oldCenter = { ...this.center };
    this.center = { lat: loc.lat, lng: loc.lng };
    const shiftLat = this.center.lat - oldCenter.lat;
    const shiftLng = this.center.lng - oldCenter.lng;
    const now = Date.now();
    for (const p of this.players.values()) {
      if (this.status === "lobby") {
        p.loc = p.id === this.myId ? { ...this.center } : offsetMeters(this.center, (Math.random() - 0.5) * 28, (Math.random() - 0.5) * 28);
      } else if (p.id === this.myId) {
        p.loc = { ...this.center };
      } else if (p.loc) {
        p.loc = { lat: p.loc.lat + shiftLat, lng: p.loc.lng + shiftLng };
      }
      if (p.loc) p.lastSeen = { ...p.loc };
      if (this.status === "running" && p.loc) {
        this.trails[p.id] = [{ lat: p.loc.lat, lng: p.loc.lng, t: now, role: p.role }];
      }
    }
    if (this.status === "running" && this.powers) {
      for (const pk of this.powers.pickups || []) {
        if (pk.loc) pk.loc = { lat: pk.loc.lat + shiftLat, lng: pk.loc.lng + shiftLng };
      }
      for (const dc of this.powers.decoys || []) {
        if (dc.loc) dc.loc = { lat: dc.loc.lat + shiftLat, lng: dc.loc.lng + shiftLng };
      }
    }
  }

  setZone(lat, lng, radiusM = null) {
    this.center = { lat, lng };
    this.customZone = true;
    if (radiusM) this.settings.radius_m = Math.max(60, Math.min(1500, Math.round(radiusM)));
    for (const p of this.players.values()) {
      p.loc = p.id === this.myId ? { ...this.center } : offsetMeters(this.center, (Math.random() - 0.5) * 28, (Math.random() - 0.5) * 28);
      p.lastSeen = { ...p.loc };
    }
    this.addEvent("system", `Pinned Play Zone (${this.settings.radius_m}m ring) on street map!`);
  }

  start(rolePref = "random", keepMyLoc = null) {
    const t = Date.now();
    this.status = "running";
    this.startedAt = t;
    this.endedAt = null;
    this.endReason = null;
    this.finalAt = null;
    this.claims = [];
    this.catches = [];
    this.selfies = {};
    this.winnerIds = [];
    this.trails = {};
    this.lastTrailAt = 0;
    this.lastBlinkIdx = 0;
    this.blinkDelayMs = 0;
    this.smokeEndsAt = null;
    this.taunt = null;
    this.sonarPulse = null;
    this.powers = {
      nextId: 1,
      pickups: [],
      carried: {},
      nextSpawnAt: t + this.settings.headstart_s * 1000 + 10000,
      strikes: [],
      decoys: [],
    };

    const all = [...this.players.values()];
    const seekersCount = Math.min(Math.max(1, this.settings.seekers_count || 1), all.length - 1);
    const shuffled = [...all].sort(() => Math.random() - 0.5);
    let seekers;
    if (rolePref === "seeker") {
      seekers = [this.players.get(this.myId), ...shuffled.filter((p) => p.id !== this.myId).slice(0, seekersCount - 1)];
    } else if (rolePref === "runner") {
      seekers = shuffled.filter((p) => p.id !== this.myId).slice(0, seekersCount);
    } else {
      seekers = shuffled.slice(0, seekersCount);
    }
    const sSet = new Set(seekers.map((s) => s.id));
    const huntAt = t + this.settings.headstart_s * 1000;

    if (keepMyLoc && !this.customZone) {
      this.center = { lat: keepMyLoc.lat, lng: keepMyLoc.lng };
    }

    for (const p of all) {
      const isS = sSet.has(p.id);
      p.role = isS ? "seeker" : "runner";
      p.health = 100;
      p.activeAt = isS ? huntAt : null;
      p.sonar = isS ? 1 : 0;
      p.cloak = isS ? 0 : 1;
      p.decoy = isS ? 0 : 1;
      p.cloakEndsAt = null;
      p.disputes = 0;
      p.outSince = null;
      p.ghost = false;
      p.catches = 0;
      p.caught = false;
      if (p.id === this.myId && keepMyLoc && !this.customZone) {
        p.loc = { lat: keepMyLoc.lat, lng: keepMyLoc.lng };
      } else {
        p.loc = isS
          ? { ...this.center }
          : offsetMeters(this.center, (Math.random() - 0.5) * this.settings.radius_m * 0.7, (Math.random() - 0.5) * this.settings.radius_m * 0.7);
      }
      p.lastSeen = { ...p.loc };
      this.trails[p.id] = [{ lat: p.loc.lat, lng: p.loc.lng, t, role: p.role }];
    }
    this.initialRunners = all.filter((p) => p.role === "runner").length;
    const modeTag = this.settings.variant === "manhunt" ? "Classic Manhunt" : "Infected";
    this.addEvent("start", `${modeTag} started! Seekers: ${seekers.map((s) => s.name).join(", ")}. Head start: ${this.settings.headstart_s}s!`);
  }

  rematch() {
    this.status = "lobby";
    this.startedAt = null;
    this.endedAt = null;
    this.endReason = null;
    this.finalAt = null;
    this.claims = [];
    this.catches = [];
    this.selfies = {};
    this.winnerIds = [];
    this.trails = {};
    this.blinkDelayMs = 0;
    this.smokeEndsAt = null;
    this.taunt = null;
  }

  computeCircle(t) {
    const s = this.settings;
    const huntAt = this.startedAt + s.headstart_s * 1000;
    const stages = 4;
    const radii = [];
    for (let i = 0; i <= stages; i++) {
      radii.push(Math.round(s.radius_m * (s.final_radius_m / s.radius_m) ** (i / stages)));
    }
    const stepMs = (s.round_min * 60000) / stages;
    const holdMs = stepMs * 0.56;
    const glideMs = stepMs * 0.44;
    const stageCenter = (idx) => {
      let c = { ...this.center };
      for (let i = 1; i <= Math.min(idx, stages); i++) {
        const ang = ((fnv1a(`${this.seed}:a:${i}`) % 3600) / 3600) * Math.PI * 2;
        const d = Math.sqrt((fnv1a(`${this.seed}:d:${i}`) % 10000) / 10000) * Math.max(radii[i - 1] - radii[i], 0) * 0.68;
        c = offsetMeters(c, Math.cos(ang) * d, Math.sin(ang) * d);
      }
      return { center: c, radius: radii[Math.min(idx, stages)] };
    };

    if (t < huntAt) {
      const cur = stageCenter(0);
      const nxt = stageCenter(1);
      return { center: cur.center, radius: cur.radius, nextCenter: nxt.center, nextRadius: nxt.radius, shrinking: false, nextChangeAt: Math.round(huntAt + holdMs) };
    }
    const elapsed = t - huntAt;
    if (elapsed >= stages * stepMs) {
      const fin = stageCenter(stages);
      return { center: fin.center, radius: fin.radius, nextCenter: null, nextRadius: null, shrinking: false, nextChangeAt: null };
    }
    const st = Math.floor(elapsed / stepMs);
    const inStep = elapsed - st * stepMs;
    const cur = stageCenter(st);
    const nxt = stageCenter(st + 1);
    if (inStep < holdMs) {
      return { center: cur.center, radius: cur.radius, nextCenter: nxt.center, nextRadius: nxt.radius, shrinking: false, nextChangeAt: Math.round(huntAt + st * stepMs + holdMs) };
    }
    const p = Math.min(1, (inStep - holdMs) / glideMs);
    return {
      center: {
        lat: cur.center.lat + (nxt.center.lat - cur.center.lat) * p,
        lng: cur.center.lng + (nxt.center.lng - cur.center.lng) * p,
      },
      radius: Math.round(cur.radius + (nxt.radius - cur.radius) * p),
      nextCenter: nxt.center,
      nextRadius: nxt.radius,
      shrinking: true,
      nextChangeAt: Math.round(huntAt + (st + 1) * stepMs),
    };
  }

  computeBlink(t) {
    const s = this.settings;
    const delay = this.blinkDelayMs || 0;
    const huntAt = this.startedAt + s.headstart_s * 1000;
    if (t < huntAt) {
      return { active: false, index: 0, endsAt: null, nextAt: huntAt + s.blink_interval_s * 1000 + delay };
    }
    const eff = Math.max(huntAt, t - delay);
    const stepMs = s.blink_interval_s * 1000;
    const idx = Math.floor((eff - huntAt) / stepMs);
    const prevAt = huntAt + idx * stepMs;
    const endsAt = prevAt + s.blink_duration_s * 1000 + delay;
    return {
      active: idx >= 1 && t < endsAt,
      index: idx,
      endsAt: idx >= 1 ? endsAt : null,
      nextAt: huntAt + (idx + 1) * stepMs + delay,
    };
  }

  setMyLocation(loc) {
    const me = this.players.get(this.myId);
    if (me) me.loc = { ...loc };
  }

  triggerSonar() {
    const me = this.players.get(this.myId);
    const t = Date.now();
    if (!me || me.role !== "seeker" || me.sonar < 1 || (me.activeAt && t < me.activeAt)) return;
    me.sonar -= 1;
    this.sonarPulse = { by: me.id, byName: me.name, at: t, endsAt: t + 5500 };
    for (const p of this.players.values()) {
      if (p.role === "runner" && !p.ghost && p.loc && !(p.cloakEndsAt && t < p.cloakEndsAt)) {
        p.lastSeen = { ...p.loc };
      }
    }
    this.addEvent("sonar", `${me.name} triggered SONAR! Runners pinged!`, me.id);
  }

  triggerCloak() {
    const me = this.players.get(this.myId);
    const t = Date.now();
    if (!me || me.role !== "runner" || me.ghost || me.cloak < 1) return;
    me.cloak -= 1;
    me.cloakEndsAt = t + 18000;
    this.addEvent("power", `👻 ${me.name} activated GHOST CLOAK (invisible to blinks for 18s)!`, me.id);
  }

  dropDecoy() {
    const me = this.players.get(this.myId);
    const t = Date.now();
    if (!me || me.role !== "runner" || me.ghost || me.decoy < 1 || !me.loc) return;
    me.decoy -= 1;
    this.powers.decoys.push({
      id: this.powers.nextId++,
      ownerId: me.id,
      ownerName: me.name,
      avatar: me.avatar,
      loc: { ...me.loc },
      endsAt: t + 25000,
    });
    this.addEvent("power", `🎭 ${me.name} dropped a Decoy Ping! Seekers fooled!`, me.id);
  }

  sendTaunt(kind = "airhorn") {
    const me = this.players.get(this.myId);
    if (!me) return;
    const t = Date.now();
    const lines = {
      airhorn: "📣 blasted an AIRHORN!",
      siren: "🚨 sounded the POLICE SIREN!",
      crickets: "🦗 played AWKWARD CRICKETS…",
      dhappa: "👻 yelled DHAPPA!!",
    };
    this.taunt = { id: `tnt-${t}`, kind, by: me.id, byName: me.name, at: t, endsAt: t + 4500 };
    this.addEvent("taunt", `${me.name} ${lines[kind] || lines.airhorn}`, me.id);
  }

  collectPickup(pickupId, actorId = null) {
    const p = this.players.get(actorId || this.myId);
    if (!p || p.ghost) return;
    const idx = this.powers.pickups.findIndex((pk) => pk.id === pickupId);
    if (idx === -1) return;
    const pk = this.powers.pickups[idx];
    const kind = pk.kind || "missile";
    const seekerCrate = kind === "missile" || kind === "sonar";
    if (seekerCrate && p.role !== "seeker") return;
    if (!seekerCrate && p.role !== "runner") return;
    this.powers.pickups.splice(idx, 1);
    const t = Date.now();
    if (kind === "missile") {
      this.powers.carried[p.id] = (this.powers.carried[p.id] || 0) + 1;
      this.addEvent("power", `🚀 ${p.name} picked up a Tactical Missile!`, p.id);
    } else if (kind === "sonar") {
      p.sonar += 1;
      this.sonarPulse = { by: p.id, byName: p.name, at: t, endsAt: t + 5500 };
      for (const other of this.players.values()) {
        if (other.role === "runner" && !other.ghost && other.loc && !(other.cloakEndsAt && t < other.cloakEndsAt)) {
          other.lastSeen = { ...other.loc };
        }
      }
      this.addEvent("sonar", `📡 ${p.name} grabbed SUPER SONAR (+1 charge & instant ping)!`, p.id);
    } else if (kind === "smoke") {
      this.smokeEndsAt = t + 8500;
      this.addEvent("power", `💨 ${p.name} popped a SMOKE BOMB! Seeker radars jammed for 8s!`, p.id);
    } else if (kind === "jammer") {
      this.blinkDelayMs = (this.blinkDelayMs || 0) + 12000;
      this.addEvent("power", `⚡ ${p.name} triggered BLINK JAMMER (+12s before next blink)!`, p.id);
    }
  }

  fireMissile(targetId) {
    const me = this.players.get(this.myId);
    const target = this.players.get(targetId);
    if (!me || !target || (this.powers.carried[me.id] || 0) < 1) return;
    this.powers.carried[me.id] -= 1;
    const t = Date.now();
    target.health = Math.max(15, target.health - 35);
    if (target.loc) target.lastSeen = { ...target.loc };
    this.powers.strikes.push({
      id: this.powers.nextId++,
      fromId: me.id,
      fromName: me.name,
      targetId: target.id,
      targetName: target.name,
      fromLoc: { ...me.loc },
      toLoc: { ...target.loc },
      at: t,
      endsAt: t + 4500,
    });
    this.addEvent("power", `${me.name} hit ${target.name} with a Tactical Missile (-35 HP)!`, me.id, target.id);
  }

  submitClaim(seekerId, runnerId, photo) {
    const seeker = this.players.get(seekerId);
    const runner = this.players.get(runnerId);
    if (!seeker || !runner || runner.role !== "runner" || runner.ghost) return;
    const t = Date.now();
    const catchDistM = seeker.loc && runner.loc ? Math.round(distanceMeters(seeker.loc, runner.loc)) : null;
    const claim = {
      id: `clm-${t}-${Math.random().toString(36).slice(2, 6)}`,
      caseNo: `VNS-${String(this.catches.length + 1).padStart(3, "0")}`,
      seekerId,
      seekerName: seeker.name,
      runnerId,
      runnerName: runner.name,
      photo: photo || renderSyntheticMugshot(runner, `VNS-${String(this.catches.length + 1).padStart(3, "0")}`),
      catchDistM,
      status: "pending",
      createdAt: t,
      expiresAt: t + 10000,
      bustMove: seeker.bustMove || "drop",
      frame: runner.frame || "frame_vanshi",
    };
    this.claims.push(claim);
    this.addEvent("claim", `${seeker.name} snapped ${runner.name}'s mugshot${catchDistM !== null ? ` at ${catchDistM}m` : ""}!`, seekerId, runnerId);
    if (runner.bot) this._confirmClaim(claim);
  }

  resolveClaim(claimId, decision) {
    const claim = this.claims.find((c) => c.id === claimId && c.status === "pending");
    if (!claim) return;
    const runner = this.players.get(claim.runnerId);
    if (decision === "dispute" && runner && runner.disputes < 1) {
      claim.status = "disputed";
      runner.disputes += 1;
      this.addEvent("dispute", `${runner.name} disputed the mugshot and escaped!`, runner.id, claim.seekerId);
      const seeker = this.players.get(claim.seekerId);
      if (seeker && seeker.bot) seeker.botCatchCooldown = Date.now() + 9000;
    } else {
      this._confirmClaim(claim);
    }
  }

  _confirmClaim(claim) {
    if (claim.status !== "pending") return;
    const t = Date.now();
    claim.status = "confirmed";
    const seeker = this.players.get(claim.seekerId);
    const runner = this.players.get(claim.runnerId);
    if (runner) {
      runner.health = 0;
      runner.caught = true;
      if (this.settings.variant === "manhunt") {
        runner.ghost = true;
      } else {
        runner.role = "seeker";
        runner.activeAt = t + (this.settings.stun_s || 10) * 1000;
      }
    }
    if (seeker) {
      seeker.sonar += 1;
      seeker.catches += 1;
    }
    const rec = {
      id: claim.id,
      caseNo: claim.caseNo,
      seekerId: claim.seekerId,
      seekerName: claim.seekerName,
      runnerId: claim.runnerId,
      runnerName: claim.runnerName,
      runnerAvatar: runner?.avatar || {},
      runnerRank: runner?.rank || "standard",
      frame: claim.frame,
      bustMove: claim.bustMove,
      photo: claim.photo,
      catchDistM: claim.catchDistM,
      loc: runner?.loc ? { ...runner.loc } : null,
      at: t,
      optedOut: false,
    };
    this.catches.push(rec);
    this.addEvent("catch", `BUSTED! ${claim.runnerName} was caught by ${claim.seekerName}!`, claim.seekerId, claim.runnerId, { catchId: rec.id });
    this._checkEnd();
  }

  sendChat(text, cluePhoto = null) {
    const me = this.players.get(this.myId);
    if (!me) return;
    this.addEvent(cluePhoto ? "clue" : "chat", text || "Shared a 1-time Clue Photo", me.id, null, {
      senderName: me.name,
      senderRole: me.role,
      cluePhoto,
      clueId: cluePhoto ? `clue-${Date.now()}` : null,
    });
  }

  saveSelfie(photo) {
    this.selfies[this.myId] = photo;
  }

  toggleOptOut(catchId) {
    const c = this.catches.find((x) => x.id === catchId && x.runnerId === this.myId);
    if (c) c.optedOut = !c.optedOut;
  }

  tick() {
    if (this.status !== "running") return;
    const t = Date.now();
    for (const c of this.claims) {
      if (c.status === "pending" && t >= c.expiresAt) this._confirmClaim(c);
    }
    if (this.status !== "running") return;

    const circle = this.computeCircle(t);
    const blink = this.computeBlink(t);
    const huntAt = this.startedAt + this.settings.headstart_s * 1000;
    const endsAt = huntAt + this.settings.round_min * 60000;

    if (blink.active && blink.index !== this.lastBlinkIdx) {
      this.lastBlinkIdx = blink.index;
      for (const p of this.players.values()) {
        if (p.role === "runner" && !p.ghost && p.loc && !(p.cloakEndsAt && t < p.cloakEndsAt)) {
          p.lastSeen = { ...p.loc };
        }
      }
      this.addEvent("blink", `BLINK #${blink.index} — Visible runners flashed on radar!`);
    }

    // Expire old decoys
    this.powers.decoys = this.powers.decoys.filter((d) => t < d.endsAt);

    // Record GPS route breadcrumbs every ~2.8s for Post-Round Street Replay
    if (t - (this.lastTrailAt || 0) >= 2800) {
      this.lastTrailAt = t;
      for (const p of this.players.values()) {
        if (!p.ghost && p.loc) {
          const arr = (this.trails[p.id] = this.trails[p.id] || []);
          arr.push({ lat: p.loc.lat, lng: p.loc.lng, t, role: p.role });
          if (arr.length > 120) this.trails[p.id] = arr.slice(-120);
        }
      }
    }

    // Spawn 4-kind Street Power-Up Crates
    if (this.settings.powers_on && t >= huntAt && t < endsAt - 20000 && this.powers.nextSpawnAt && t >= this.powers.nextSpawnAt) {
      if (this.powers.pickups.length < 4) {
        const ang = Math.random() * Math.PI * 2;
        const d = (0.16 + Math.random() * 0.6) * circle.radius;
        const kinds = ["missile", "sonar", "smoke", "jammer"];
        this.powers.pickups.push({
          id: this.powers.nextId++,
          kind: kinds[Math.floor(Math.random() * kinds.length)],
          loc: offsetMeters(circle.center, Math.cos(ang) * d, Math.sin(ang) * d),
          spawnedAt: t,
        });
      }
      this.powers.nextSpawnAt = t + 22000;
    }

    // Auto-collect matching street crate within 18m!
    if (this.powers.pickups.length && t >= huntAt) {
      const me = this.players.get(this.myId);
      if (me && !me.ghost && me.loc) {
        for (const pk of [...this.powers.pickups]) {
          const seekerCrate = pk.kind === "missile" || pk.kind === "sonar";
          if ((seekerCrate && me.role === "seeker") || (!seekerCrate && me.role === "runner")) {
            if (distanceMeters(me.loc, pk.loc) <= 18) {
              this.collectPickup(pk.id, me.id);
            }
          }
        }
      }
    }

    // Smart Bot AI (bots also get tricked by Decoys!)
    for (const p of this.players.values()) {
      if (!p.bot || p.ghost || !p.loc) continue;
      if (p.role === "seeker" && p.activeAt && t < p.activeAt) continue;

      const distCenter = distanceMeters(p.loc, circle.center);
      if (distCenter > circle.radius * 0.84) {
        p.heading = bearingDeg(p.loc, circle.center);
      } else if (p.role === "seeker" && t >= huntAt) {
        const targets = [...this.players.values()]
          .filter((r) => r.role === "runner" && !r.ghost && r.loc && !(r.cloakEndsAt && t < r.cloakEndsAt))
          .map((r) => ({ id: r.id, isDecoy: false, loc: r.lastSeen || r.loc, realLoc: r.loc }));
        for (const dc of this.powers.decoys) {
          targets.push({ id: dc.id, isDecoy: true, loc: dc.loc, realLoc: dc.loc });
        }
        if (targets.length) {
          targets.sort((a, b) => distanceMeters(p.loc, a.loc) - distanceMeters(p.loc, b.loc));
          const target = targets[0];
          p.heading = bearingDeg(p.loc, target.loc);
          if (!target.isDecoy) {
            const dist = distanceMeters(p.loc, target.realLoc);
            const hasPending = this.claims.some((c) => c.status === "pending" && c.runnerId === target.id);
            if (dist <= Math.min(26, this.settings.catch_max_m) && !hasPending && t > (p.botCatchCooldown || 0)) {
              p.botCatchCooldown = t + 12000;
              this.submitClaim(p.id, target.id, null);
            }
          }
        }
      } else {
        const seekers = [...this.players.values()].filter((s) => s.role === "seeker" && !s.ghost && s.loc);
        const nearSeeker = seekers.sort((a, b) => distanceMeters(p.loc, a.loc) - distanceMeters(p.loc, b.loc))[0];
        if (nearSeeker && distanceMeters(p.loc, nearSeeker.loc) < 75) {
          p.heading = (bearingDeg(nearSeeker.loc, p.loc) + (Math.random() - 0.5) * 40 + 360) % 360;
        } else {
          p.heading = (p.heading + (Math.random() - 0.5) * 55 + 360) % 360;
        }
      }

      const speed = p.role === "seeker" ? 5.6 : 4.4;
      const rad = ((90 - p.heading) * Math.PI) / 180;
      p.loc = offsetMeters(p.loc, Math.cos(rad) * speed, Math.sin(rad) * speed);
    }

    if (t >= huntAt) {
      for (const p of this.players.values()) {
        if (p.role !== "runner" || p.ghost || !p.loc) continue;
        if (distanceMeters(p.loc, circle.center) > circle.radius) {
          if (!p.outSince) p.outSince = t;
          else if (t - p.outSince >= 10000) {
            p.health = Math.max(0, p.health - this.settings.drain_hp_per_s);
            if (p.health <= 0) {
              p.ghost = true;
              this.addEvent("out", `${p.name} was eliminated by the zone!`, null, p.id);
            }
          }
        } else {
          p.outSince = null;
        }
      }
    }

    this._checkEnd();
  }

  _checkEnd() {
    if (this.status !== "running") return;
    const t = Date.now();
    const endsAt = this.startedAt + this.settings.headstart_s * 1000 + this.settings.round_min * 60000;
    const runners = [...this.players.values()].filter((p) => p.role === "runner" && !p.ghost);
    const seekers = [...this.players.values()].filter((p) => p.role === "seeker" && !p.ghost);

    let reason = null;
    if (!runners.length) reason = "all_caught";
    else if (t >= endsAt) reason = "time";
    else if (runners.length === 1 && this.initialRunners >= 2) {
      if (!this.finalAt) {
        this.finalAt = t;
        for (const p of this.players.values()) {
          if (p.role === "seeker" && !p.ghost) p.activeAt = t;
        }
        this.addEvent("final", `FINAL SHOWDOWN! 40s to catch ${runners[0].name}!`, null, runners[0].id);
        return;
      }
      const pending = this.claims.some((c) => c.status === "pending" && c.runnerId === runners[0].id);
      if (t < this.finalAt + 40000 || pending) return;
      reason = "last_runner";
    } else return;

    let winners = runners;
    if (reason === "all_caught") {
      const top = Math.max(...[...this.players.values()].map((p) => p.catches), 0);
      winners = [...this.players.values()].filter((p) => p.catches === top && top > 0);
      if (!winners.length) winners = seekers.slice(0, 1);
    }
    this.status = "ended";
    this.endedAt = t;
    this.endReason = reason;
    this.winnerIds = winners.map((w) => w.id);
    this.addEvent("end", reason === "all_caught" ? "CASE CLOSED! Every runner caught!" : `Winners: ${winners.map((w) => w.name).join(", ")}!`);
  }

  snapshot() {
    const t = Date.now();
    const running = this.status === "running";
    const me = this.players.get(this.myId);
    const circle = running ? this.computeCircle(t) : null;
    const blink = running ? this.computeBlink(t) : null;
    const huntAt = this.startedAt ? this.startedAt + this.settings.headstart_s * 1000 : null;
    const endsAt = huntAt ? huntAt + this.settings.round_min * 60000 : null;

    const liveRunners = [...this.players.values()].filter((p) => p.role === "runner" && !p.ghost);
    const proximity = running && me?.role === "seeker" && !me.ghost
      ? computeProximity(me.loc, liveRunners, this.settings.catch_max_m || 38)
      : null;

    const players = [...this.players.values()].map((p) => {
      const isMe = p.id === this.myId;
      const cloaked = p.cloakEndsAt && t < p.cloakEndsAt;
      let loc = p.loc;
      let stale = false;
      if (running && !isMe && p.role === "runner" && me?.role === "seeker" && !me.ghost) {
        if (cloaked && !this.finalAt) {
          loc = null;
        } else if ((blink && blink.active) || this.finalAt) {
          loc = p.loc;
        } else {
          loc = p.lastSeen;
          stale = true;
        }
      }
      return {
        ...p,
        loc,
        stale,
        disputesLeft: Math.max(0, 1 - p.disputes),
        ready: true,
      };
    });

    const visPickups =
      me && !me.ghost
        ? me.role === "seeker"
          ? this.powers.pickups.filter((pk) => pk.kind === "missile" || pk.kind === "sonar")
          : this.powers.pickups.filter((pk) => pk.kind === "smoke" || pk.kind === "jammer")
        : this.powers.pickups;

    return {
      isSolo: true,
      serverTime: t,
      code: this.code,
      hostId: this.hostId,
      status: this.status,
      settings: { ...this.settings },
      center: this.center,
      customZone: this.customZone,
      startedAt: this.startedAt,
      huntAt,
      endsAt,
      endedAt: this.endedAt,
      endReason: this.endReason,
      finalAt: this.finalAt,
      finalEndsAt: this.finalAt ? this.finalAt + 40000 : null,
      circle,
      blink,
      proximity,
      players,
      me: players.find((p) => p.id === this.myId),
      events: this.events.slice(-60),
      claims: this.claims.filter((c) => c.status === "pending"),
      catches: this.catches,
      selfies: { ...this.selfies },
      winnerIds: this.winnerIds,
      trails: this.status === "ended" ? this.trails : null,
      sonarPulse: this.sonarPulse && t < this.sonarPulse.endsAt ? this.sonarPulse : null,
      smokeEndsAt: this.smokeEndsAt && t < this.smokeEndsAt ? this.smokeEndsAt : null,
      taunt: this.taunt && t < this.taunt.endsAt ? this.taunt : null,
      powers: {
        on: !!this.settings.powers_on,
        pickups: visPickups,
        carried: this.powers.carried[this.myId] || 0,
        strikes: this.powers.strikes.filter((s) => t < s.endsAt),
        decoys: this.powers.decoys.filter((d) => t < d.endsAt),
      },
    };
  }
}

export class GameClient {
  constructor(onUpdate) {
    this.onUpdate = onUpdate;
    this.onCompass = null;
    this.mode = null;
    this.code = null;
    this.snap = null;
    this.sse = null;
    this.sseRetryTimer = null;
    this.sseFallbackTimer = null;
    this.solo = null;
    this.soloTimer = null;
    this.geoWatch = null;
    this.geoHighAccuracy = true;
    this.lastGps = null;
    this.lastLocSentAt = 0;
    this.lastLocSent = null;
    this.gpsState = "idle"; // "idle" | "locking" | "locked" | "denied" | "error"
    this.gpsAccuracy = null;
    this.gpsError = "";
    this.compassHeading = null;
    this._compassHandler = null;
    this.manualMove = false;
    this.startCompass();

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && this.mode === "remote" && this.code) {
          this._resyncRemote();
          if (!this.sse || this.sse.readyState === 2) {
            this._connectSse(this.code);
          }
        }
      });
    }
  }

  startCompass() {
    if (this._compassHandler || typeof window === "undefined") return;
    let lastEmit = 0;
    this._compassHandler = (ev) => {
      let deg = null;
      if (typeof ev.webkitCompassHeading === "number" && !Number.isNaN(ev.webkitCompassHeading)) {
        deg = ev.webkitCompassHeading;
      } else if (typeof ev.alpha === "number" && !Number.isNaN(ev.alpha)) {
        deg = (360 - ev.alpha) % 360;
      }
      if (deg === null) return;
      this.compassHeading = (deg + 360) % 360;
      const now = Date.now();
      // GPU-only compass rotation callback — NEVER triggers full snap/map layer rebuild!
      if (now - lastEmit >= 75 && this.onCompass) {
        lastEmit = now;
        this.onCompass(this.compassHeading);
      }
    };
    window.addEventListener("deviceorientationabsolute", this._compassHandler, true);
    window.addEventListener("deviceorientation", this._compassHandler, true);
  }

  _profilePayload() {
    const p = loadProfile();
    return {
      playerId: p.id,
      name: p.name || "Player",
      avatar: p.avatar,
      frame: p.equippedFrame,
      bustMove: p.equippedBust,
      rank: getRankInfo(p.points).key,
      loc: this.lastGps,
    };
  }

  _apiBase() {
    return (loadProfile().prefs?.serverUrl || "").trim().replace(/\/+$/, "");
  }

  async _api(path, body = null) {
    const url = `${this._apiBase()}${path}`;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(url, {
          method: body ? "POST" : "GET",
          headers: body ? { "Content-Type": "application/json" } : {},
          body: body ? JSON.stringify(body) : undefined,
        });
        if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < 2) {
          await new Promise((r) => setTimeout(r, 2500));
          continue;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        return data;
      } catch (err) {
        if (attempt < 2 && (!err.message || err.message.includes("Failed to fetch") || err.message.includes("NetworkError"))) {
          await new Promise((r) => setTimeout(r, 2000));
          continue;
        }
        throw err;
      }
    }
    throw new Error("Could not reach game server");
  }

  _onGpsFix(pos) {
    this.lastGps = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    this.gpsAccuracy = Math.round(pos.coords.accuracy || 0);
    this.gpsState = "locked";
    this.gpsError = "";

    if (this.mode === "solo" && this.solo) {
      this.solo.recenterOrigin(this.lastGps, true);
      if (this.solo.status === "lobby") {
        this._emit(this.solo.snapshot());
      } else if (!this.manualMove) {
        this.solo.setMyLocation(this.lastGps);
        this._emit(this.solo.snapshot());
      }
      return;
    }

    if (this.code && !this.manualMove) {
      const inLobby = this.snap?.status === "lobby";
      this.pushLocation(this.lastGps, pos.coords.heading || 0, inLobby, false);
    }
  }

  _onGpsError(err) {
    if (err && err.code === 1) {
      this.gpsState = "denied";
      this.gpsError = "Location permission denied — enable GPS in phone settings";
      if (this.snap) this._emit(this.snap);
      return;
    }
    // Auto-fallback from high-accuracy GPS to Wi-Fi/cell network location indoors!
    if (this.geoHighAccuracy && this.geoWatch !== null) {
      this.geoHighAccuracy = false;
      this.stopGps();
      this._watchWithAccuracy(false);
      return;
    }
    if (this.gpsState !== "locked") {
      this.gpsState = "error";
      this.gpsError = "Waiting for GPS signal (step near a window or outdoors)";
      if (this.snap) this._emit(this.snap);
    }
  }

  _watchWithAccuracy(highAcc) {
    if (!navigator.geolocation) return;
    try {
      this.geoWatch = navigator.geolocation.watchPosition(
        (pos) => this._onGpsFix(pos),
        (err) => this._onGpsError(err),
        { enableHighAccuracy: highAcc, maximumAge: highAcc ? 3000 : 15000, timeout: 15000 }
      );
    } catch {
      this.gpsState = "error";
    }
  }

  startGps() {
    if (!navigator.geolocation) {
      this.gpsState = "error";
      this.gpsError = "GPS not supported on this browser";
      return;
    }
    if (this.geoWatch !== null) return;
    if (this.gpsState !== "locked") this.gpsState = "locking";
    this.geoHighAccuracy = true;
    this._watchWithAccuracy(true);
  }

  retryGps() {
    this.stopGps();
    this.gpsState = "locking";
    this.manualMove = false;
    this.geoHighAccuracy = true;
    this.startGps();
    if (this.snap) this._emit(this.snap);
  }

  ensureGpsLock(timeoutMs = 2600) {
    this.startGps();
    if (this.lastGps || !navigator.geolocation) return Promise.resolve(this.lastGps);
    return new Promise((resolve) => {
      let done = false;
      const finish = (loc) => {
        if (done) return;
        done = true;
        resolve(loc);
      };
      const timer = setTimeout(() => finish(this.lastGps), timeoutMs);
      try {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            clearTimeout(timer);
            this._onGpsFix(pos);
            finish(this.lastGps);
          },
          () => {
            // Try fast network/coarse fix before timing out!
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                clearTimeout(timer);
                this._onGpsFix(pos);
                finish(this.lastGps);
              },
              (err2) => {
                clearTimeout(timer);
                this._onGpsError(err2);
                finish(this.lastGps);
              },
              { enableHighAccuracy: false, maximumAge: 20000, timeout: Math.max(1200, timeoutMs) }
            );
          },
          { enableHighAccuracy: true, maximumAge: 6000, timeout: Math.min(2000, timeoutMs) }
        );
      } catch {
        clearTimeout(timer);
        finish(this.lastGps);
      }
    });
  }

  stopGps() {
    if (this.geoWatch !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(this.geoWatch);
      this.geoWatch = null;
    }
  }

  async createRemoteLobby() {
    this.disconnect();
    await this.ensureGpsLock(2400);
    const snap = await this._api("/api/rooms", this._profilePayload());
    this.mode = "remote";
    this.code = snap.code;
    this.manualMove = false;
    this._emit(snap);
    this._connectSse(snap.code);
    return snap;
  }

  async joinRemoteLobby(code) {
    this.disconnect();
    await this.ensureGpsLock(2200);
    const clean = code.trim().toUpperCase();
    const snap = await this._api(`/api/rooms/${clean}/join`, this._profilePayload());
    this.mode = "remote";
    this.code = snap.code;
    this.manualMove = false;
    this._emit(snap);
    this._connectSse(snap.code);
    return snap;
  }

  startSoloPractice(rolePref = "random") {
    this.disconnect();
    this.mode = "solo";
    this.manualMove = false;
    const p = loadProfile();
    this.solo = new LocalSoloRoom(p, rolePref, this.lastGps || DEFAULT_ORIGIN);
    this.code = "SOLO";
    this.ensureGpsLock(2600);
    this._emit(this.solo.snapshot());
    this.soloTimer = setInterval(() => {
      if (!this.solo) return;
      this.solo.tick();
      this._emit(this.solo.snapshot());
    }, 850);
    return this.snap;
  }

  async _resyncRemote() {
    if (this.mode !== "remote" || !this.code) return;
    try {
      const snap = await this._api(`/api/rooms/${this.code}?playerId=${encodeURIComponent(loadProfile().id)}`);
      if (snap && snap.code) this._emit(snap);
    } catch {}
  }

  _connectSse(code, backoffMs = 2000) {
    if (this.sse) {
      this.sse.close();
      this.sse = null;
    }
    if (this.sseRetryTimer) {
      clearTimeout(this.sseRetryTimer);
      this.sseRetryTimer = null;
    }
    if (this.sseFallbackTimer) {
      clearInterval(this.sseFallbackTimer);
      this.sseFallbackTimer = null;
    }
    const p = loadProfile();
    const es = new EventSource(`${this._apiBase()}/api/rooms/${code}/stream?playerId=${encodeURIComponent(p.id)}`);
    this.sse = es;
    es.onmessage = (ev) => {
      try {
        this._emit(JSON.parse(ev.data));
      } catch {}
    };
    es.onerror = () => {
      if (this.mode !== "remote" || this.code !== code) return;
      es.close();
      if (this.sse === es) this.sse = null;
      this.sseRetryTimer = setTimeout(() => {
        if (this.mode === "remote" && this.code === code) {
          this._resyncRemote();
          this._connectSse(code, Math.min(10000, backoffMs * 1.6));
        }
      }, backoffMs);
    };
    // Safety net: if SSE isn't OPEN (e.g. mobile tower handoff), poll gently every 5s until reconnected
    this.sseFallbackTimer = setInterval(() => {
      if (this.mode !== "remote" || this.code !== code) return;
      if (!this.sse || this.sse.readyState !== 1) {
        this._resyncRemote();
      }
    }, 5000);
  }

  _emit(snap) {
    this.snap = snap;
    if (this.onUpdate) this.onUpdate(snap);
  }

  async addBot() {
    if (this.mode === "solo") { this.solo.addBot(); this._emit(this.solo.snapshot()); return; }
    this._emit(await this._api(`/api/rooms/${this.code}/bot`, { playerId: loadProfile().id }));
  }

  async kickPlayer(targetId) {
    if (this.mode === "solo") { this.solo.removePlayer(targetId); this._emit(this.solo.snapshot()); return; }
    const snap = await this._api(`/api/rooms/${this.code}/leave`, { playerId: loadProfile().id, targetId });
    if (snap && snap.code) this._emit(snap);
  }

  async updateSettings(settings) {
    if (this.mode === "solo") { this.solo.updateSettings(settings); this._emit(this.solo.snapshot()); return; }
    this._emit(await this._api(`/api/rooms/${this.code}/settings`, { playerId: loadProfile().id, settings }));
  }

  async setZone(lat, lng, radiusM = null) {
    if (this.mode === "solo") { this.solo.setZone(lat, lng, radiusM); this._emit(this.solo.snapshot()); return; }
    this._emit(await this._api(`/api/rooms/${this.code}/zone`, { playerId: loadProfile().id, lat, lng, radius_m: radiusM }));
  }

  async startRound(rolePreference = "random") {
    if (this.mode === "solo") {
      const keepLoc = !this.manualMove && this.lastGps ? this.lastGps : null;
      this.solo.start(rolePreference, keepLoc);
      this._emit(this.solo.snapshot());
      return;
    }
    this._emit(await this._api(`/api/rooms/${this.code}/start`, { playerId: loadProfile().id, rolePreference }));
  }

  async rematch() {
    if (this.mode === "solo") { this.solo.rematch(); this._emit(this.solo.snapshot()); return; }
    this._emit(await this._api(`/api/rooms/${this.code}/rematch`, { playerId: loadProfile().id }));
  }

  async pushLocation(loc, heading = 0, recenter = false, force = true) {
    if (!loc || !this.code) return;
    if (this.mode === "solo") { this.solo.setMyLocation(loc); this._emit(this.solo.snapshot()); return; }
    const now = Date.now();
    const moved = this.lastLocSent ? distanceMeters(this.lastLocSent, loc) : Infinity;
    if (!force && !recenter && now - this.lastLocSentAt < 1400 && moved < 4) return;
    this.lastLocSentAt = now;
    this.lastLocSent = { lat: loc.lat, lng: loc.lng };
    await this._api(`/api/rooms/${this.code}/loc`, {
      playerId: loadProfile().id,
      lat: loc.lat,
      lng: loc.lng,
      heading,
      recenter,
    }).catch(() => {});
  }

  async triggerSonar() {
    if (this.mode === "solo") { this.solo.triggerSonar(); this._emit(this.solo.snapshot()); return; }
    this._emit(await this._api(`/api/rooms/${this.code}/sonar`, { playerId: loadProfile().id }));
  }

  async triggerCloak() {
    if (this.mode === "solo") { this.solo.triggerCloak(); this._emit(this.solo.snapshot()); return; }
    this._emit(await this._api(`/api/rooms/${this.code}/cloak`, { playerId: loadProfile().id }));
  }

  async dropDecoy() {
    if (this.mode === "solo") { this.solo.dropDecoy(); this._emit(this.solo.snapshot()); return; }
    this._emit(await this._api(`/api/rooms/${this.code}/decoy`, { playerId: loadProfile().id }));
  }

  async sendTaunt(kind = "airhorn") {
    if (this.mode === "solo") { this.solo.sendTaunt(kind); this._emit(this.solo.snapshot()); return; }
    await this._api(`/api/rooms/${this.code}/taunt`, { playerId: loadProfile().id, kind });
  }

  async collectPickup(pickupId) {
    if (this.mode === "solo") { this.solo.collectPickup(pickupId); this._emit(this.solo.snapshot()); return; }
    this._emit(await this._api(`/api/rooms/${this.code}/pickup`, { playerId: loadProfile().id, pickupId }));
  }

  async fireMissile(targetId) {
    if (this.mode === "solo") { this.solo.fireMissile(targetId); this._emit(this.solo.snapshot()); return; }
    this._emit(await this._api(`/api/rooms/${this.code}/missile`, { playerId: loadProfile().id, targetId }));
  }

  async submitClaim(runnerId, photo) {
    const myId = loadProfile().id;
    if (this.mode === "solo") { this.solo.submitClaim(myId, runnerId, photo); this._emit(this.solo.snapshot()); return; }
    this._emit(await this._api(`/api/rooms/${this.code}/claim`, { playerId: myId, runnerId, photo }));
  }

  async resolveClaim(claimId, decision) {
    if (this.mode === "solo") { this.solo.resolveClaim(claimId, decision); this._emit(this.solo.snapshot()); return; }
    this._emit(await this._api(`/api/rooms/${this.code}/resolve-claim`, { playerId: loadProfile().id, claimId, decision }));
  }

  async sendChat(text, cluePhoto = null) {
    if (this.mode === "solo") { this.solo.sendChat(text, cluePhoto); this._emit(this.solo.snapshot()); return; }
    await this._api(`/api/rooms/${this.code}/chat`, { playerId: loadProfile().id, text, cluePhoto });
  }

  async saveSelfie(photo) {
    if (this.mode === "solo") { this.solo.saveSelfie(photo); this._emit(this.solo.snapshot()); return; }
    await this._api(`/api/rooms/${this.code}/selfie`, { playerId: loadProfile().id, photo });
  }

  async toggleOptOut(catchId) {
    if (this.mode === "solo") { this.solo.toggleOptOut(catchId); this._emit(this.solo.snapshot()); return; }
    await this._api(`/api/rooms/${this.code}/optout`, { playerId: loadProfile().id, catchId });
  }

  async leave() {
    if (this.mode === "remote" && this.code) {
      await this._api(`/api/rooms/${this.code}/leave`, { playerId: loadProfile().id }).catch(() => {});
    }
    this.disconnect();
  }

  disconnect() {
    if (this.sse) { this.sse.close(); this.sse = null; }
    if (this.sseRetryTimer) { clearTimeout(this.sseRetryTimer); this.sseRetryTimer = null; }
    if (this.sseFallbackTimer) { clearInterval(this.sseFallbackTimer); this.sseFallbackTimer = null; }
    if (this.soloTimer) { clearInterval(this.soloTimer); this.soloTimer = null; }
    this.solo = null;
    this.mode = null;
    this.code = null;
    this.snap = null;
    this.manualMove = false;
  }
}

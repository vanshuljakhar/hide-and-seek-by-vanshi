// Hide and Seek by Vanshi — Persistent Local Profile, Inventory, Stats & Mugshot Wall

import { ODDBALL_PRESETS } from "./data.js";
import { setAudioPrefs } from "./audio.js";

const PROFILE_KEY = "vanshi_hs_profile_v1";
const WALL_KEY = "vanshi_hs_wall_v1";
const MAX_WALL_ITEMS = 48;

function randomTag() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `VNS-${s}`;
}

function defaultProfile() {
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    tag: randomTag(),
    name: "",
    avatar: { preset: 0, ...ODDBALL_PRESETS[0].cfg },
    points: 0,
    coins: 80,
    diamonds: 40,
    streak: 1,
    lastPlayedDay: null,
    lastBonusDay: null,
    equippedBust: "drop",
    ownedBusts: ["drop"],
    equippedFrame: "standard",
    ownedFrames: ["standard"],
    stats: {
      rounds: 0,
      caught: 0,
      catches: 0,
      escapes: 0,
      longestHideS: 0,
      nemesisMap: {},
    },
    prefs: {
      sfx: true,
      haptic: true,
      mapMode: "auto", // "auto" | "tactical"
      serverUrl: typeof window !== "undefined" && window.VanshiNative
        ? "https://hide-and-seek-by-vanshi.onrender.com"
        : "",
    },
  };
}

let cached = null;

export function loadProfile() {
  if (cached) return cached;
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    const base = defaultProfile();
    if (raw) {
      const parsed = JSON.parse(raw);
      const mergedPrefs = { ...base.prefs, ...(parsed.prefs || {}) };
      if (mergedPrefs.serverUrl && mergedPrefs.serverUrl.includes("trycloudflare.com")) {
        mergedPrefs.serverUrl = "https://hide-and-seek-by-vanshi.onrender.com";
      }
      cached = {
        ...base,
        ...parsed,
        stats: { ...base.stats, ...(parsed.stats || {}) },
        prefs: mergedPrefs,
        ownedBusts: Array.from(new Set(["drop", ...(parsed.ownedBusts || [])])),
        ownedFrames: Array.from(new Set(["standard", ...(parsed.ownedFrames || [])])),
      };
    } else {
      cached = base;
      saveProfile(cached);
    }
  } catch {
    cached = defaultProfile();
  }
  setAudioPrefs(cached.prefs.sfx, cached.prefs.haptic);
  return cached;
}

export function saveProfile(profile) {
  cached = profile;
  setAudioPrefs(profile.prefs.sfx, profile.prefs.haptic);
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {}
  return cached;
}

export function updateProfile(mutator) {
  const p = loadProfile();
  mutator(p);
  return saveProfile(p);
}

export function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function canClaimDailyBonus() {
  return loadProfile().lastBonusDay !== todayKey();
}

export function claimDailyBonus() {
  if (!canClaimDailyBonus()) return false;
  updateProfile((p) => {
    p.coins += 50;
    p.diamonds += 20;
    p.lastBonusDay = todayKey();
  });
  return true;
}

export function recordRoundResult({ caught, catches, escaped, hideSeconds, caughtByName }) {
  const earnedPoints = 1 + catches * 2 + (escaped ? 3 : 0);
  const earnedCoins = 15 + catches * 12 + (escaped ? 25 : 0);
  const earnedDiamonds = escaped || catches >= 2 ? 10 : 4;

  updateProfile((p) => {
    const prevDay = p.lastPlayedDay;
    const today = todayKey();
    if (prevDay && prevDay !== today) {
      p.streak = (p.streak || 1) + 1;
    } else if (!prevDay) {
      p.streak = Math.max(1, p.streak || 1);
    }
    p.lastPlayedDay = today;

    p.points += earnedPoints;
    p.coins += earnedCoins;
    p.diamonds += earnedDiamonds;
    p.stats.rounds += 1;
    if (caught) p.stats.caught += 1;
    p.stats.catches += catches;
    if (escaped) p.stats.escapes += 1;
    if (hideSeconds > p.stats.longestHideS) p.stats.longestHideS = Math.round(hideSeconds);
    if (caughtByName) {
      p.stats.nemesisMap[caughtByName] = (p.stats.nemesisMap[caughtByName] || 0) + 1;
    }
  });

  return { earnedPoints, earnedCoins, earnedDiamonds };
}

export function getNemesis(profile) {
  const entries = Object.entries(profile.stats.nemesisMap || {});
  if (!entries.length) return null;
  entries.sort((a, b) => b[1] - a[1]);
  return { name: entries[0][0], times: entries[0][1] };
}

export function isFrameUnlocked(frame, profile) {
  if (frame.tier === "free") return true;
  if (frame.tier === "rank") return profile.points >= (frame.reqPoints || 0);
  if (frame.tier === "reward") return profile.stats.rounds >= (frame.reqRounds || 3);
  return profile.ownedFrames.includes(frame.id);
}

// Mugshot Wall local storage (persists across reloads!)
export function loadMugshotWall() {
  try {
    const raw = localStorage.getItem(WALL_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveMugshotToWall(item) {
  const list = loadMugshotWall();
  if (list.some((x) => x.id === item.id)) return list;
  const next = [{ ...item, savedAt: Date.now() }, ...list].slice(0, MAX_WALL_ITEMS);
  try {
    localStorage.setItem(WALL_KEY, JSON.stringify(next));
  } catch {
    // If quota tight, keep latest 12
    try {
      localStorage.setItem(WALL_KEY, JSON.stringify(next.slice(0, 12)));
    } catch {}
  }
  return next;
}

export function removeMugshotFromWall(id) {
  const next = loadMugshotWall().filter((x) => x.id !== id);
  try {
    localStorage.setItem(WALL_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

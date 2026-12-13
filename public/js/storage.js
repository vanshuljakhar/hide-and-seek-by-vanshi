// Hide and Seek by Vanshi — Persistent Profile, Daily Missions, Inventory, Stats & Mugshot Wall

import { DAILY_MISSIONS, ODDBALL_PRESETS } from "./data.js";
import { setAudioPrefs } from "./audio.js";

const PROFILE_KEY = "vanshi_hs_profile_v1";
const WALL_KEY = "vanshi_hs_wall_v1";
const MAX_WALL_ITEMS = 48;
const PERMANENT_SERVER_URL = "https://hide-and-seek-by-vanshi.onrender.com";

function randomTag() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `VNS-${s}`;
}

export function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function defaultDailyProgress() {
  return { day: todayKey(), rounds: 0, catches: 0, escapes: 0, claimed: [] };
}

function defaultProfile() {
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    tag: randomTag(),
    name: "",
    avatar: { preset: 0, ...ODDBALL_PRESETS[0].cfg },
    points: 0,
    coins: 120,
    diamonds: 60,
    streak: 1,
    lastPlayedDay: null,
    lastBonusDay: null,
    daily: defaultDailyProgress(),
    equippedBust: "drop",
    ownedBusts: ["drop"],
    equippedFrame: "frame_vanshi",
    ownedFrames: ["standard", "frame_vanshi"],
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
      mapMode: "auto",
      theme: "dark", // "dark" (Matte Black AMOLED) | "light" (Apple Light)
      autoUpdate: true,
      autoCheckUpdates: true,
      lastUpdateCheck: 0,
      skippedVersionCode: 0,
      serverUrl: typeof window !== "undefined" && window.VanshiNative ? PERMANENT_SERVER_URL : "",
    },
  };
}

let cached = null;
let themeAnimTimer = null;

export function applyTheme(theme = "dark", animate = false) {
  const mode = theme === "light" ? "light" : "dark";
  if (typeof document !== "undefined") {
    const rootEl = document.documentElement;
    if (animate) {
      rootEl.classList.add("theme-transition");
      clearTimeout(themeAnimTimer);
      themeAnimTimer = setTimeout(() => rootEl.classList.remove("theme-transition"), 300);
    }
    rootEl.dataset.theme = mode;
    const meta = document.getElementById("meta-theme-color");
    if (meta) meta.setAttribute("content", mode === "light" ? "#f5f5f7" : "#000000");
  }
  if (typeof window !== "undefined" && window.VanshiNative && typeof window.VanshiNative.setTheme === "function") {
    try {
      window.VanshiNative.setTheme(mode);
    } catch {}
  }
  return mode;
}

export function loadProfile() {
  if (cached) return cached;
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    const base = defaultProfile();
    if (raw) {
      const parsed = JSON.parse(raw);
      const mergedPrefs = { ...base.prefs, ...(parsed.prefs || {}) };
      if (mergedPrefs.serverUrl && mergedPrefs.serverUrl.includes("trycloudflare.com")) {
        mergedPrefs.serverUrl = PERMANENT_SERVER_URL;
      }
      let daily = parsed.daily && parsed.daily.day === todayKey() ? parsed.daily : defaultDailyProgress();
      cached = {
        ...base,
        ...parsed,
        daily: { ...defaultDailyProgress(), ...daily, claimed: Array.isArray(daily.claimed) ? daily.claimed : [] },
        stats: { ...base.stats, ...(parsed.stats || {}) },
        prefs: mergedPrefs,
        ownedBusts: Array.from(new Set(["drop", ...(parsed.ownedBusts || [])])),
        ownedFrames: Array.from(new Set(["standard", "frame_vanshi", ...(parsed.ownedFrames || [])])),
      };
    } else {
      cached = base;
      saveProfile(cached);
    }
  } catch {
    cached = defaultProfile();
  }
  setAudioPrefs(cached.prefs.sfx, cached.prefs.haptic);
  applyTheme(cached.prefs.theme || "dark", false);
  return cached;
}

export function saveProfile(profile) {
  cached = profile;
  setAudioPrefs(profile.prefs.sfx, profile.prefs.haptic);
  applyTheme(profile.prefs.theme || "dark", false);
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

export function canClaimDailyBonus() {
  return loadProfile().lastBonusDay !== todayKey();
}

export function claimDailyBonus() {
  if (!canClaimDailyBonus()) return false;
  updateProfile((p) => {
    p.coins += 60;
    p.diamonds += 25;
    p.lastBonusDay = todayKey();
  });
  return true;
}

export function claimMission(missionId) {
  const m = DAILY_MISSIONS.find((x) => x.id === missionId);
  if (!m) return null;
  const p = loadProfile();
  if (p.daily.day !== todayKey()) p.daily = defaultDailyProgress();
  if (p.daily.claimed.includes(missionId)) return null;
  if ((p.daily[m.metric] || 0) < m.goal) return null;
  updateProfile((prof) => {
    prof.daily.claimed.push(missionId);
    prof.coins += m.coins;
    prof.diamonds += m.diamonds;
  });
  return m;
}

export function recordRoundResult({ caught, catches, escaped, hideSeconds, caughtByName }) {
  const earnedPoints = 1 + catches * 2 + (escaped ? 3 : 0);
  const earnedCoins = 20 + catches * 15 + (escaped ? 30 : 0);
  const earnedDiamonds = escaped || catches >= 2 ? 12 : 5;

  updateProfile((p) => {
    const today = todayKey();
    if (p.daily.day !== today) p.daily = defaultDailyProgress();
    p.daily.rounds += 1;
    p.daily.catches += catches;
    if (escaped) p.daily.escapes += 1;

    const prevDay = p.lastPlayedDay;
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

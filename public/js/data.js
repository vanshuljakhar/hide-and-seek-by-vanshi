// Hide and Seek by Vanshi — Funky Skins, Oddballs, Game Feels, Missions, Bust Moves & 20 Frames

export const APP_NAME = "Hide and Seek by Vanshi";
export const APP_SHORT = "HIDE & SEEK";
export const APP_BYLINE = "BY VANSHI";

export const BODY_COLORS = [
  "#4fbf6a", "#ffe91f", "#9b5cff", "#5a37a8", "#ff8a1f",
  "#35c6ef", "#f08fb5", "#6bb8ff", "#f3f5f7", "#3ee0a0",
  "#ff5c7a", "#c8f963", "#ff2bd6", "#16e2f5",
];

export const TOP_COLORS = [
  "#1f2a44", "#ffc83d", "#f2f5f8", "#35c6ef",
  "#ff8a1f", "#9b5cff", "#3ee0a0", "#ff5c7a", "#c8f963", "#ff2bd6",
];

export const SHAPES = [
  "Smooth", "Wide", "Blocky", "Fuzzy", "Puff", "Spiky", "Ghost", "Drop", "Pixel",
];

export const PATTERNS = [
  "Solid", "Tiger Stripes", "Polka Funk", "Checker", "Camo Bush", "Holo Fade", "Galaxy", "Circuit",
];

export const AURAS = [
  { id: 0, name: "None", color: null },
  { id: 1, name: "Lime Pulse", color: "#c8f963" },
  { id: 2, name: "Cyber Pink", color: "#ff2bd6" },
  { id: 3, name: "Golden VIP", color: "#ffd74a" },
  { id: 4, name: "Glitch Cyan", color: "#35f0ff" },
];

export const EYES = ["Round", "Sleepy", "Wide", "Tiny", "Starry", "Heart", "Laser"];

export const MASKS = [
  "Visor", "None", "Round glasses", "Shades", "Slit", "Lens", "Star Shades", "VR Headset",
];

export const TOPPERS = [
  "None", "Sprout", "Bolt", "Cap", "Headphones", "Halo",
  "Horns", "Flash", "Periscope", "Bucket hat", "Exclaim", "Spring",
  "Crown", "Mohawk", "Flames", "Boba Straw", "Antennae", "Cat Ears",
];

const mkCfg = (shape, color, eyes, mask, topper, topColor = 0, pattern = 0, aura = 0) => ({
  shape, color, eyes, mask, topper, topColor, pattern, aura,
});

export const ODDBALL_PRESETS = [
  { id: "vanshi", name: "Vanshi", blurb: "The VIP Boss", badge: "FUNKY", bg: "radial-gradient(circle at 50% 42%, #2b4d16, #0a1207)", cfg: mkCfg(0, 11, 4, 0, 12, 1, 7, 1) },
  { id: "disco", name: "Disco", blurb: "The Mirrorball Legend", badge: "FUNKY", bg: "radial-gradient(circle at 50% 42%, #59164f, #140516)", cfg: mkCfg(4, 12, 4, 6, 12, 8, 3, 2) },
  { id: "cyber", name: "Cyber", blurb: "Neon Street Glitch", badge: "FUNKY", bg: "radial-gradient(circle at 50% 42%, #0e4a5c, #041218)", cfg: mkCfg(8, 13, 6, 7, 13, 9, 7, 4) },
  { id: "lava", name: "Lava", blurb: "Hot Pursuit", badge: "FUNKY", bg: "radial-gradient(circle at 50% 42%, #632211, #190704)", cfg: mkCfg(5, 4, 2, 3, 14, 1, 1, 3) },
  { id: "boba", name: "Boba", blurb: "Midnight Taro Snack", badge: "FUNKY", bg: "radial-gradient(circle at 50% 42%, #472d5e, #120b1a)", cfg: mkCfg(2, 6, 1, 1, 15, 2, 2, 2) },
  { id: "alien", name: "Alien", blurb: "Galaxy Bush Hider", badge: "FUNKY", bg: "radial-gradient(circle at 50% 42%, #134a41, #051412)", cfg: mkCfg(7, 9, 4, 1, 16, 8, 6, 4) },
  { id: "camper", name: "Camper", blurb: "The Bush Hider", bg: "radial-gradient(circle at 50% 42%, #244a2f, #0b1410)", cfg: mkCfg(3, 0, 0, 0, 1, 0, 4, 0) },
  { id: "bolt", name: "Bolt", blurb: "The Sprinter", bg: "radial-gradient(circle at 50% 42%, #524511, #141106)", cfg: mkCfg(0, 1, 0, 0, 2, 1, 1, 3) },
  { id: "glitch", name: "Glitch", blurb: "The 2% Battery Ghost", bg: "radial-gradient(circle at 50% 42%, #3d2466, #10091c)", cfg: mkCfg(8, 2, 1, 0, 0, 0, 7, 4) },
  { id: "shade", name: "Shade", blurb: "The Park Spy", bg: "radial-gradient(circle at 50% 42%, #2a1d54, #0c081a)", cfg: mkCfg(6, 3, 0, 0, 9, 5, 6, 0) },
  { id: "snipe", name: "Snipe", blurb: "The Paparazzi", bg: "radial-gradient(circle at 50% 42%, #573110, #160c05)", cfg: mkCfg(2, 4, 0, 5, 7, 1, 0, 0) },
  { id: "jugaad", name: "Jugaad", blurb: "The Rule Lawyer", bg: "radial-gradient(circle at 50% 42%, #144659, #07141a)", cfg: mkCfg(2, 5, 0, 1, 3, 3, 2, 0) },
  { id: "chill", name: "Chill", blurb: "The Bench Snacker", bg: "radial-gradient(circle at 50% 42%, #572a3f, #170a10)", cfg: mkCfg(4, 6, 1, 1, 4, 7, 5, 0) },
  { id: "drift", name: "Drift", blurb: "The Lost Tourist", bg: "radial-gradient(circle at 50% 42%, #1d3c61, #08121f)", cfg: mkCfg(7, 7, 0, 2, 5, 1, 5, 0) },
  { id: "shadow", name: "Shadow", blurb: "The Stealth Ninja", bg: "radial-gradient(circle at 50% 42%, #2d3747, #0a0e14)", cfg: mkCfg(6, 8, 0, 4, 17, 7, 0, 0) },
  { id: "dhappa", name: "Dhappa", blurb: "The Ambush", bg: "radial-gradient(circle at 50% 42%, #144f3b, #061812)", cfg: mkCfg(5, 9, 2, 1, 11, 4, 3, 1) },
];

export function resolveOddball(avatar) {
  if (!avatar) return ODDBALL_PRESETS[0].cfg;
  if (typeof avatar.preset === "number" && ODDBALL_PRESETS[avatar.preset]) {
    return ODDBALL_PRESETS[avatar.preset].cfg;
  }
  return {
    shape: clampIdx(avatar.shape, SHAPES.length),
    color: clampIdx(avatar.color, BODY_COLORS.length),
    eyes: clampIdx(avatar.eyes, EYES.length),
    mask: clampIdx(avatar.mask, MASKS.length),
    topper: clampIdx(avatar.topper, TOPPERS.length),
    topColor: clampIdx(avatar.topColor, TOP_COLORS.length),
    pattern: clampIdx(avatar.pattern || 0, PATTERNS.length),
    aura: clampIdx(avatar.aura || 0, AURAS.length),
  };
}

function clampIdx(v, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return ((Math.floor(n) % max) + max) % max;
}

export const GAME_FEELS = [
  {
    id: "intense",
    name: "Intense",
    icon: "⚡",
    tag: "Fast, tight & loud",
    vibe: "Short close-quarters round. You'll bump into each other fast!",
    roomM2: 10000,
    roundMin: 12,
    headstartS: 20,
    blinkS: 12,
  },
  {
    id: "standard",
    name: "Standard",
    icon: "◎",
    tag: "The full game",
    vibe: "Balanced hiding, hunting, blinks, and a tense shrinking finish.",
    roomM2: 20000,
    roundMin: 20,
    headstartS: 45,
    blinkS: 15,
  },
  {
    id: "chill",
    name: "Chill",
    icon: "☾",
    tag: "A longer wander",
    vibe: "Big area and long round with more sneaking and mind games.",
    roomM2: 40000,
    roundMin: 30,
    headstartS: 60,
    blinkS: 22,
  },
];

export const RANK_TIERS = [
  { key: "standard", name: "Standard", min: 0 },
  { key: "silver", name: "Silver", min: 15 },
  { key: "gold", name: "Gold", min: 60 },
];

export const MAX_RANK_POINTS = 60;

export function getRankInfo(points) {
  const pts = Math.max(0, Number(points) || 0);
  let cur = RANK_TIERS[0];
  let next = RANK_TIERS[1];
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (pts >= RANK_TIERS[i].min) {
      cur = RANK_TIERS[i];
      next = RANK_TIERS[i + 1] || null;
    }
  }
  return {
    key: cur.key,
    name: cur.name,
    points: pts,
    next,
    toNext: next ? Math.max(0, next.min - pts) : 0,
    pct: Math.min(100, (pts / MAX_RANK_POINTS) * 100),
  };
}

export const ESCAPE_MILESTONES = [1, 3, 5, 10, 25];

export const BUST_MOVES = [
  { id: "drop", name: "Drop", line: "Falls in and swings. Everyone has it.", unlock: "free", price: 0 },
  { id: "stamp", name: "Stamp First", line: "A giant rubber stamp slams down, then lifts.", unlock: "coins", price: 30 },
  { id: "throw", name: "Card Throw", line: "Flicked in spinning. Sticks with a thwack.", unlock: "coins", price: 50 },
  { id: "pendulum", name: "Pendulum Pin", line: "Snags on a nail and swings into view.", unlock: "coins", price: 50 },
  { id: "bars", name: "Cell Bars", line: "Slammed behind steel bars, then rattled.", unlock: "coins", price: 50 },
  { id: "disco", name: "Disco Freeze", line: "Funky rainbow strobes spin & lock the shot!", unlock: "coins", price: 65, isNew: true },
  { id: "glitch", name: "Cyber Glitch", line: "RGB signal tear & neon digital slam.", unlock: "diamonds", price: 35, isNew: true },
  { id: "vortex", name: "Warp Vortex", line: "Sucked in from hyperspace with shockwaves.", unlock: "diamonds", price: 45, isNew: true },
  { id: "flip", name: "Flip", line: "Shoots out of the dark, flipping 3D.", unlock: "diamonds", price: 40 },
  { id: "spotlight", name: "Spotlight", line: "A searchlight hunts, then locks on target.", unlock: "diamonds", price: 40 },
  { id: "shatter", name: "Shatter", line: "Punches straight through the screen glass.", unlock: "diamonds", price: 40 },
  { id: "flash", name: "Camera Flash", line: "Blinding flash! The mugshot develops live.", unlock: "diamonds", price: 40 },
  { id: "printer", name: "Printer", line: "Thermal-printed straight out line by line.", unlock: "diamonds", price: 40 },
];

export const MUGSHOT_FRAMES = [
  { id: "standard", name: "Standard", line: "Classic dark steel frame. Everyone has it.", tier: "free", price: 0, metal: ["#2c3746", "#121821", "#3d4a5b", "#0f141c"], accent: "#c8f963", stamp: "#ff5a4e" },
  { id: "frame_vanshi", name: "Vanshi VIP", line: "Signature obsidian & lime radar sweep frame!", tier: "free", price: 0, metal: ["#223814", "#080f07", "#365c1d", "#0b1409"], accent: "#c8f963", stamp: "#c8f963", foil: 0.22, isNew: true },
  { id: "silver", name: "Silver", line: "Polished silver with rainbow sheen. Reach 15 pts.", tier: "rank", reqPoints: 15, metal: ["#ffffff", "#8d98a6", "#eef3f8", "#5f6a78"], accent: "#dfe9f7", stamp: "#ff5a4e", foil: 0.25 },
  { id: "gold", name: "Gold", line: "Radiant gold with shimmer rays. Reach 60 pts.", tier: "rank", reqPoints: 60, metal: ["#fff6c2", "#d6931a", "#ffe483", "#9a5f06"], accent: "#ffe483", stamp: "#ff5a4e", foil: 0.42 },
  { id: "frame_neon", name: "Neon Lineup", line: "Buzzing neon tubes & height chart. Finish 3 rounds.", tier: "reward", reqRounds: 3, metal: ["#150c24", "#06040a", "#251440", "#080510"], accent: "#7ff8ff", stamp: "#ff2bd6" },
  { id: "frame_disco", name: "Disco Funk", line: "Swirling magenta & gold mirrorball party tiles!", tier: "coins", price: 55, metal: ["#ff2bd6", "#6b1cff", "#ffb800", "#ff2bd6"], accent: "#ffe91f", stamp: "#ffe91f", foil: 0.36, isNew: true },
  { id: "frame_vapor", name: "Vaporwave", line: "Retro pink & cyan sunset grid with CRT scanlines.", tier: "coins", price: 60, metal: ["#ff5eb3", "#41237a", "#26e6ff", "#1a0b38"], accent: "#26e6ff", stamp: "#ff5eb3", foil: 0.28, isNew: true },
  { id: "frame_graffiti", name: "Street Spray", line: "Funky neon paint splatters & bold street art drip.", tier: "coins", price: 60, metal: ["#2a233b", "#14101f", "#ff8a1f", "#181226"], accent: "#c8f963", stamp: "#ff8a1f", isNew: true },
  { id: "frame_holo", name: "Holo Foil", line: "Rainbow foil that shifts as you tilt it.", tier: "coins", price: 60, metal: ["#ff5a4e", "#ffb800", "#c8f963", "#2fe0d0", "#6a8dff", "#c86bff"], accent: "#c8f963", stamp: "#ff5a4e", foil: 0.35 },
  { id: "frame_tape", name: "Evidence Tape", line: "Caution tape across the corners. Evidence #1.", tier: "coins", price: 60, metal: ["#262b33", "#0b0d10", "#30363f", "#14181e"], accent: "#ffb800", stamp: "#ff5a4e" },
  { id: "frame_bars", name: "Cell Bars", line: "Steel prison bars & rivets over the mugshot.", tier: "coins", price: 60, metal: ["#7c8792", "#2a3038", "#9aa5b0", "#232930"], accent: "#cfd8e3", stamp: "#ff5a4e" },
  { id: "frame_toxic", name: "Toxic", line: "Radioactive lime slime dripping down the frame.", tier: "coins", price: 60, metal: ["#2a4414", "#070c04", "#34561a", "#0a1206"], accent: "#9dff4a", stamp: "#9dff4a" },
  { id: "frame_cyber", name: "Cyber HUD", line: "Futuristic cyan circuit overlay & targeting grid.", tier: "diamonds", price: 45, metal: ["#0e3547", "#040d14", "#17546e", "#05111a"], accent: "#35f0ff", stamp: "#35f0ff", isNew: true },
  { id: "frame_galaxy", name: "Cosmic Nebula", line: "Deep space starfield & shooting meteor trails.", tier: "diamonds", price: 50, metal: ["#261554", "#070414", "#471e7a", "#0a0720"], accent: "#d8a8ff", stamp: "#7ff8ff", foil: 0.25, isNew: true },
  { id: "frame_electric", name: "Electric", line: "Crackling cyan lightning crawling around the edge.", tier: "diamonds", price: 50, metal: ["#1d3554", "#060b14", "#2b4a72", "#070c16"], accent: "#7fe7ff", stamp: "#7fe7ff" },
  { id: "frame_bats", name: "Night Bats", line: "Midnight violet frame with silhouettes under a moon.", tier: "diamonds", price: 50, metal: ["#3a1d5a", "#0c0714", "#4a2672", "#0b0612"], accent: "#d6b4ff", stamp: "#ff4d6d" },
  { id: "frame_shattered", name: "Shattered", line: "Cracked obsidian glass that glints when tilted.", tier: "diamonds", price: 50, metal: ["#4a5d73", "#0f161f", "#5d7590", "#0b1118"], accent: "#e8f2ff", stamp: "#ff5a4e" },
  { id: "frame_spotlight", name: "Spotlight", line: "Sweeping patrol searchlight beam across the portrait.", tier: "diamonds", price: 50, metal: ["#2a2a2a", "#050505", "#3a3a3a", "#0a0a0a"], accent: "#fff4c2", stamp: "#ff5a4e" },
  { id: "frame_laser", name: "Laser Grid", line: "Crimson security laser beams crisscrossing the card.", tier: "diamonds", price: 50, metal: ["#2a2e35", "#07080a", "#3a3f47", "#0b0c0f"], accent: "#ff6b6b", stamp: "#ff3b3b" },
  { id: "frame_flash", name: "Flashbulb", line: "Chrome paparazzi border with popping flashes.", tier: "diamonds", price: 50, metal: ["#ffffff", "#9aa4b0", "#f4f7fa", "#6d7783"], accent: "#ffffff", stamp: "#ff5a4e" },
];

export const DAILY_MISSIONS = [
  { id: "m_play", title: "Warmup Chase", desc: "Finish 1 round", goal: 1, metric: "rounds", coins: 40, diamonds: 10 },
  { id: "m_catch", title: "Shutter Bug", desc: "Snap 2 confirmed catches", goal: 2, metric: "catches", coins: 60, diamonds: 20 },
  { id: "m_escape", title: "Ghost Runner", desc: "Win 1 escape as Runner", goal: 1, metric: "escapes", coins: 75, diamonds: 25 },
];

export const QUICK_SIGNALS = [
  "Can't catch me! 😎",
  "Behind you! 👀",
  "Drop a Decoy! 🎭",
  "SONAR?! 😱",
  "Nice spot! 🌿",
  "GG crew! 🏆",
];

export const AUDIO_TAUNTS = [
  { id: "airhorn", icon: "📣", label: "Airhorn", line: "blasted an AIRHORN!" },
  { id: "siren", icon: "🚨", label: "Siren", line: "sounded the POLICE SIREN!" },
  { id: "crickets", icon: "🦗", label: "Crickets", line: "played AWKWARD CRICKETS…" },
  { id: "dhappa", icon: "👻", label: "DHAPPA!", line: "yelled DHAPPA!!" },
];

export const GAME_VARIANTS = [
  { id: "infected", name: "Infected", icon: "🧟", tag: "Caught Runners join the Seekers!" },
  { id: "manhunt", name: "Classic Manhunt", icon: "🎯", tag: "Original Seeker(s) hunt solo vs everyone!" },
];

export const POWER_CRATES = {
  missile: { icon: "🚀", name: "Tactical Missile", role: "seeker", color: "#ff5a4e" },
  sonar: { icon: "📡", name: "Super Sonar", role: "seeker", color: "#ffb800" },
  smoke: { icon: "💨", name: "Smoke Bomb", role: "runner", color: "#8f7dff" },
  jammer: { icon: "⚡", name: "Blink Jammer", role: "runner", color: "#5bd6ff" },
};

export const SAFEHOUSE_QUIPS = [
  { line: "Ready to hide?", sub: "Tap Play to open a lobby!" },
  { line: "Try Ghost Cloak!", sub: "Runners can vanish from blinks!" },
  { line: "Drop a Decoy ping!", sub: "Send Seekers the wrong way." },
  { line: "Grab Street Crates!", sub: "Smoke Bombs, Jammers & Missiles!" },
  { line: "16 Funky Oddballs!", sub: "Check out Vanshi, Disco & Cyber!" },
  { line: "Try Audio Taunts!", sub: "Blast Airhorn or DHAPPA nearby!" },
  { line: "Hide & Seek by Vanshi", sub: "Tap me to bounce!" },
];

export const BOT_ROSTER = [
  "Zoya", "Kabir", "Ira", "Rohan", "Tara", "Neel", "Sana", "Arjun", "Pia", "Yash", "Anaya",
];

// Hide and Seek by Vanshi — Funky Procedural SVG Oddball Renderer (Patterns, Auras, 18 Toppers, 7 Eyes, 8 Masks)

import { AURAS, BODY_COLORS, TOP_COLORS, resolveOddball } from "./data.js";

let svgUid = 1;

const BODY_PATHS = [
  "M22 106 C18 70 26 42 58 42 C90 42 98 70 94 106 C92 128 78 138 58 138 C38 138 24 128 22 106 Z",
  "M14 102 C10 68 24 46 58 46 C92 46 106 68 102 102 C99 128 84 138 58 138 C32 138 17 128 14 102 Z",
  "M22 52 Q22 42 32 42 L84 42 Q94 42 94 52 L96 124 Q96 138 82 138 L34 138 Q20 138 20 124 Z",
  "M22 102 C14 90 16 74 26 66 C24 52 38 40 52 44 C62 36 82 40 86 54 C98 58 104 76 96 92 C102 108 94 128 80 134 C68 140 48 140 36 134 C22 128 16 116 22 102 Z",
  "M20 108 C12 96 16 78 28 74 C28 54 44 42 58 44 C74 42 88 54 88 74 C100 78 104 96 96 108 C94 128 78 138 58 138 C38 138 22 128 20 108 Z",
  "M22 104 L14 84 L26 70 L24 48 L44 50 L58 34 L72 50 L92 48 L90 70 L102 84 L94 104 C94 128 78 138 58 138 C38 138 22 128 22 104 Z",
  "M22 96 C22 56 36 40 58 40 C80 40 94 56 94 96 L96 134 L82 125 L70 136 L58 125 L46 136 L34 125 L20 134 Z",
  "M58 34 C78 58 96 80 94 108 C92 130 76 138 58 138 C40 138 24 130 22 108 C20 80 38 58 58 34 Z",
  "M26 44 H90 V54 H98 V124 H90 V136 H26 V124 H18 V54 H26 Z",
];

function renderBodyPattern(patternIdx, clipId, topColor) {
  switch (patternIdx) {
    case 1: // Tiger Stripes
      return `<g clip-path="url(#${clipId})" fill="rgba(11,17,24,0.34)">
        <path d="M12 62 Q40 54 54 66 Q38 69 12 72 Z"/>
        <path d="M104 68 Q76 62 62 74 Q80 76 104 78 Z"/>
        <path d="M12 104 Q44 96 62 110 Q42 114 12 116 Z"/>
        <path d="M104 114 Q74 108 58 120 Q78 122 104 124 Z"/>
      </g>`;
    case 2: // Polka Funk
      return `<g clip-path="url(#${clipId})" fill="rgba(255,255,255,0.32)">
        <circle cx="34" cy="58" r="8"/><circle cx="82" cy="58" r="7"/>
        <circle cx="28" cy="112" r="9"/><circle cx="60" cy="122" r="8"/><circle cx="88" cy="110" r="7"/>
      </g>`;
    case 3: // Disco Checker
      return `<g clip-path="url(#${clipId})" fill="rgba(255,255,255,0.22)">
        <rect x="16" y="42" width="16" height="16"/><rect x="48" y="42" width="16" height="16"/><rect x="80" y="42" width="16" height="16"/>
        <rect x="32" y="58" width="16" height="16"/><rect x="64" y="58" width="16" height="16"/>
        <rect x="16" y="106" width="16" height="16"/><rect x="48" y="106" width="16" height="16"/><rect x="80" y="106" width="16" height="16"/>
        <rect x="32" y="122" width="16" height="16"/><rect x="64" y="122" width="16" height="16"/>
      </g>`;
    case 4: // Camo Bush
      return `<g clip-path="url(#${clipId})" opacity="0.35">
        <ellipse cx="34" cy="60" rx="16" ry="10" fill="#17381f"/>
        <ellipse cx="82" cy="112" rx="18" ry="12" fill="#17381f"/>
        <ellipse cx="42" cy="124" rx="15" ry="9" fill="#0d2111"/>
        <ellipse cx="80" cy="56" rx="12" ry="8" fill="#a2e856"/>
      </g>`;
    case 5: // Holo Fade
      return `<rect x="10" y="30" width="96" height="114" clip-path="url(#${clipId})" fill="url(#${clipId}-holo)" opacity="0.55"/>`;
    case 6: // Galaxy Stars
      return `<g clip-path="url(#${clipId})">
        <rect x="10" y="34" width="96" height="108" fill="rgba(12,6,30,0.38)"/>
        <g fill="#fff" opacity="0.88">
          <circle cx="32" cy="56" r="2.2"/><circle cx="78" cy="52" r="1.8"/><circle cx="58" cy="48" r="1.5"/>
          <circle cx="28" cy="110" r="2.2"/><circle cx="84" cy="116" r="2.5"/><circle cx="58" cy="126" r="2"/>
          <path d="M40 116 l2 4 l4 2 l-4 2 l-2 4 l-2-4 l-4-2 l4-2 z" fill="#ffe91f"/>
        </g>
      </g>`;
    case 7: // Neon Circuit
      return `<g clip-path="url(#${clipId})" fill="none" stroke="${topColor}" stroke-width="2.4" opacity="0.62" stroke-linecap="round">
        <path d="M24 58 H40 L48 66"/>
        <path d="M92 58 H76 L68 66"/>
        <path d="M22 114 H42 L50 124 H66 L74 114 H94"/>
        <circle cx="48" cy="66" r="2.5" fill="${topColor}"/>
        <circle cx="68" cy="66" r="2.5" fill="${topColor}"/>
      </g>`;
    default:
      return "";
  }
}

function renderTopper(idx, color) {
  switch (idx) {
    case 1: // Sprout
      return `<g>
        <path d="M58 44 Q58 26 52 18" stroke="#3ee07a" stroke-width="4.5" fill="none" stroke-linecap="round"/>
        <ellipse cx="44" cy="18" rx="11" ry="6" transform="rotate(-24 44 18)" fill="#59f28d" stroke="#0b1118" stroke-width="2.5"/>
        <ellipse cx="67" cy="22" rx="10" ry="5.5" transform="rotate(20 67 22)" fill="#3ee07a" stroke="#0b1118" stroke-width="2.5"/>
      </g>`;
    case 2: // Bolt
      return `<polygon points="62,8 46,28 56,28 52,46 72,22 61,22" fill="#ffe91f" stroke="#0b1118" stroke-width="3" stroke-linejoin="round"/>`;
    case 3: // Cap
      return `<g>
        <path d="M26 48 C28 26 88 26 90 48 Z" fill="${color}" stroke="#0b1118" stroke-width="3.5"/>
        <path d="M54 44 L104 42 C106 49 96 54 68 52 Z" fill="${color}" stroke="#0b1118" stroke-width="3.5" stroke-linejoin="round"/>
      </g>`;
    case 4: // Headphones
      return `<g>
        <path d="M18 82 C16 26 100 26 98 82" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round"/>
        <path d="M18 82 C16 26 100 26 98 82" fill="none" stroke="#0b1118" stroke-width="2"/>
        <rect x="8" y="68" width="14" height="28" rx="6" fill="${color}" stroke="#0b1118" stroke-width="3"/>
        <rect x="94" y="68" width="14" height="28" rx="6" fill="${color}" stroke="#0b1118" stroke-width="3"/>
      </g>`;
    case 5: // Halo
      return `<ellipse cx="58" cy="22" rx="24" ry="7" fill="none" stroke="#ffe46b" stroke-width="5" filter="drop-shadow(0 0 6px #ffe46b)"/>`;
    case 6: // Horns
      return `<g fill="${color}" stroke="#0b1118" stroke-width="3" stroke-linejoin="round">
        <path d="M36 46 C26 36 22 22 30 14 C34 26 42 32 46 42 Z"/>
        <path d="M80 46 C90 36 94 22 86 14 C82 26 74 32 70 42 Z"/>
      </g>`;
    case 7: // Flash
      return `<g>
        <rect x="44" y="20" width="28" height="22" rx="5" fill="#232d3a" stroke="#0b1118" stroke-width="3"/>
        <rect x="49" y="25" width="18" height="10" rx="2" fill="#f5fbff"/>
        <path d="M58 6 V14 M40 12 L45 18 M76 12 L71 18" stroke="#ffe91f" stroke-width="3" stroke-linecap="round"/>
      </g>`;
    case 8: // Periscope
      return `<g>
        <path d="M58 44 V18 H72" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="74" cy="18" r="7" fill="#7fe7ff" stroke="#0b1118" stroke-width="3"/>
      </g>`;
    case 9: // Bucket Hat
      return `<g>
        <path d="M30 46 L36 24 H80 L86 46 Z" fill="${color}" stroke="#0b1118" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M18 52 Q58 38 98 52 Q58 58 18 52 Z" fill="${color}" stroke="#0b1118" stroke-width="3.5"/>
      </g>`;
    case 10: // Exclaim
      return `<g>
        <rect x="53" y="8" width="10" height="22" rx="5" fill="#ff5a4e" stroke="#0b1118" stroke-width="2.5"/>
        <circle cx="58" cy="37" r="4.5" fill="#ff5a4e" stroke="#0b1118" stroke-width="2.5"/>
      </g>`;
    case 11: // Spring
      return `<g>
        <path d="M58 44 C46 38 70 32 58 26 C46 20 70 15 58 12" fill="none" stroke="#cfd8e3" stroke-width="4" stroke-linecap="round"/>
        <circle cx="58" cy="10" r="7" fill="${color}" stroke="#0b1118" stroke-width="3"/>
      </g>`;
    case 12: // Funky VIP Crown
      return `<g>
        <path d="M32 45 L28 18 L45 30 L58 12 L71 30 L88 18 L84 45 Z" fill="#ffd74a" stroke="#0b1118" stroke-width="3.4" stroke-linejoin="round"/>
        <circle cx="58" cy="34" r="4" fill="#ff2bd6"/>
        <circle cx="42" cy="36" r="3" fill="#35f0ff"/>
        <circle cx="74" cy="36" r="3" fill="#c8f963"/>
      </g>`;
    case 13: // Neon Mohawk
      return `<path d="M52 44 L44 26 L53 28 L58 8 L63 28 L72 26 L64 44 Z" fill="${color}" stroke="#0b1118" stroke-width="3" stroke-linejoin="round"/>`;
    case 14: // Flames
      return `<g>
        <path d="M36 46 C30 28 42 20 46 28 C48 14 58 6 62 20 C68 12 78 20 76 30 C84 26 86 38 80 46 Z" fill="#ff5a4e" stroke="#0b1118" stroke-width="3" stroke-linejoin="round"/>
        <path d="M46 44 C46 32 54 24 58 22 C64 26 70 34 68 44 Z" fill="#ffe91f"/>
      </g>`;
    case 15: // Boba Straw
      return `<g>
        <path d="M62 44 L72 8 L83 11 L73 46 Z" fill="${color}" stroke="#0b1118" stroke-width="3" stroke-linejoin="round"/>
        <circle cx="44" cy="126" r="4" fill="#1e1129"/><circle cx="56" cy="129" r="4" fill="#1e1129"/><circle cx="69" cy="125" r="4" fill="#1e1129"/>
      </g>`;
    case 16: // Alien Antennae
      return `<g>
        <path d="M44 45 Q38 24 28 18" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round"/>
        <path d="M72 45 Q78 24 88 18" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round"/>
        <circle cx="28" cy="17" r="6" fill="#c8f963" stroke="#0b1118" stroke-width="2.5"/>
        <circle cx="88" cy="17" r="6" fill="#c8f963" stroke="#0b1118" stroke-width="2.5"/>
      </g>`;
    case 17: // Cat Ears
      return `<g stroke="#0b1118" stroke-width="3.2" stroke-linejoin="round">
        <path d="M28 52 L24 24 L46 42 Z" fill="${color}"/>
        <path d="M88 52 L92 24 L70 42 Z" fill="${color}"/>
        <path d="M30 46 L28 31 L41 42 Z" fill="#ff8fb8" stroke="none"/>
        <path d="M86 46 L88 31 L75 42 Z" fill="#ff8fb8" stroke="none"/>
      </g>`;
    default:
      return "";
  }
}

function renderEyes(eyeIdx, mood) {
  if (mood === "busted") {
    return `<g stroke="#0b1118" stroke-width="4" stroke-linecap="round">
      <path d="M38 74 L48 84 M48 74 L38 84"/>
      <path d="M68 74 L78 84 M78 74 L68 84"/>
      <path d="M48 99 Q58 92 68 99" fill="none" stroke-width="3.5"/>
    </g>`;
  }

  let eyes = "";
  if (eyeIdx === 1) {
    eyes = `<g>
      <circle cx="43" cy="80" r="8" fill="#fff" stroke="#0b1118" stroke-width="2.8"/>
      <circle cx="73" cy="80" r="8" fill="#fff" stroke="#0b1118" stroke-width="2.8"/>
      <circle cx="44" cy="82" r="3.4" fill="#0b1118"/><circle cx="74" cy="82" r="3.4" fill="#0b1118"/>
      <path d="M34 76 H52 M64 76 H82" stroke="#0b1118" stroke-width="4" stroke-linecap="round"/>
    </g>`;
  } else if (eyeIdx === 2) {
    eyes = `<g>
      <circle cx="43" cy="79" r="10.5" fill="#fff" stroke="#0b1118" stroke-width="2.8"/>
      <circle cx="73" cy="79" r="10.5" fill="#fff" stroke="#0b1118" stroke-width="2.8"/>
      <circle cx="44" cy="79" r="4.2" fill="#0b1118"/><circle cx="74" cy="79" r="4.2" fill="#0b1118"/>
      <circle cx="46" cy="76" r="1.8" fill="#fff"/><circle cx="76" cy="76" r="1.8" fill="#fff"/>
    </g>`;
  } else if (eyeIdx === 3) {
    eyes = `<g fill="#0b1118">
      <circle cx="44" cy="80" r="4.5"/><circle cx="72" cy="80" r="4.5"/>
      <circle cx="45.5" cy="78.5" r="1.5" fill="#fff"/><circle cx="73.5" cy="78.5" r="1.5" fill="#fff"/>
    </g>`;
  } else if (eyeIdx === 4) {
    // Starry
    eyes = `<g fill="#ffe91f" stroke="#0b1118" stroke-width="2" stroke-linejoin="round">
      <polygon points="43,70 46,77 53,77 47,82 49,89 43,85 37,89 39,82 33,77 40,77"/>
      <polygon points="73,70 76,77 83,77 77,82 79,89 73,85 67,89 69,82 63,77 70,77"/>
    </g>`;
  } else if (eyeIdx === 5) {
    // Heart
    eyes = `<g fill="#ff3b7a" stroke="#0b1118" stroke-width="2">
      <path d="M43 88 C35 81 35 73 40 73 C42 73 43 75 43 75 C43 75 44 73 46 73 C51 73 51 81 43 88 Z"/>
      <path d="M73 88 C65 81 65 73 70 73 C72 73 73 75 73 75 C73 75 74 73 76 73 C81 73 81 81 73 88 Z"/>
    </g>`;
  } else if (eyeIdx === 6) {
    // Laser
    eyes = `<g>
      <rect x="33" y="75" width="20" height="8" rx="4" fill="#35f0ff" stroke="#0b1118" stroke-width="2.2"/>
      <rect x="63" y="75" width="20" height="8" rx="4" fill="#35f0ff" stroke="#0b1118" stroke-width="2.2"/>
    </g>`;
  } else {
    eyes = `<g>
      <ellipse cx="43" cy="80" rx="8.2" ry="9.2" fill="#fff" stroke="#0b1118" stroke-width="2.8"/>
      <ellipse cx="73" cy="80" rx="8.2" ry="9.2" fill="#fff" stroke="#0b1118" stroke-width="2.8"/>
      <circle cx="44.5" cy="80.5" r="3.8" fill="#0b1118"/><circle cx="74.5" cy="80.5" r="3.8" fill="#0b1118"/>
      <circle cx="46" cy="77.5" r="1.6" fill="#fff"/><circle cx="76" cy="77.5" r="1.6" fill="#fff"/>
    </g>`;
  }

  const brows = mood === "seeker"
    ? `<path d="M34 67 L51 72 M82 67 L65 72" stroke="#0b1118" stroke-width="4.2" stroke-linecap="round"/>`
    : "";
  const mouth = mood === "seeker"
    ? `<path d="M47 97 Q58 92 69 97" fill="none" stroke="#0b1118" stroke-width="3.5" stroke-linecap="round"/>`
    : `<path d="M49 96 Q58 103 67 96" fill="none" stroke="#0b1118" stroke-width="3.4" stroke-linecap="round"/>`;

  return eyes + brows + mouth;
}

function renderMask(maskIdx, mood) {
  const accent = mood === "seeker" ? "#ff5a4e" : "#c8f963";
  switch (maskIdx) {
    case 0: // Visor
      return `<rect x="27" y="68" width="62" height="22" rx="10" fill="rgba(11,17,24,0.82)" stroke="${accent}" stroke-width="3"/>
              <path d="M35 74 L47 74" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity="0.65"/>`;
    case 2: // Round Glasses
      return `<g fill="none" stroke="#0b1118" stroke-width="3.4">
        <circle cx="43" cy="80" r="12" fill="rgba(255,255,255,0.16)"/>
        <circle cx="73" cy="80" r="12" fill="rgba(255,255,255,0.16)"/>
        <line x1="55" y1="80" x2="61" y2="80"/>
      </g>`;
    case 3: // Shades
      return `<g>
        <rect x="27" y="71" width="29" height="17" rx="5" fill="#0b1118" stroke="#2d3a4b" stroke-width="2"/>
        <rect x="60" y="71" width="29" height="17" rx="5" fill="#0b1118" stroke="#2d3a4b" stroke-width="2"/>
        <line x1="56" y1="77" x2="60" y2="77" stroke="#0b1118" stroke-width="3.5"/>
      </g>`;
    case 4: // Ninja Slit
      return `<g>
        <path d="M23 68 H93 V91 H23 Z" fill="#141b24" opacity="0.92"/>
        <rect x="30" y="73" width="56" height="13" rx="6" fill="#0a0e14" stroke="${accent}" stroke-width="2"/>
        <circle cx="44" cy="79.5" r="3" fill="${accent}"/><circle cx="72" cy="79.5" r="3" fill="${accent}"/>
      </g>`;
    case 5: // Paparazzi Lens
      return `<g>
        <circle cx="73" cy="80" r="13" fill="#182230" stroke="#0b1118" stroke-width="3"/>
        <circle cx="73" cy="80" r="7" fill="#5bd6ff" stroke="#0b1118" stroke-width="2"/>
        <circle cx="75.5" cy="77.5" r="2.2" fill="#fff"/>
      </g>`;
    case 6: // Funky Star Shades
      return `<g stroke="#0b1118" stroke-width="2.5" stroke-linejoin="round">
        <polygon points="41,65 45,74 55,74 47,80 50,90 41,84 32,90 35,80 27,74 37,74" fill="#ff2bd6"/>
        <polygon points="75,65 79,74 89,74 81,80 84,90 75,84 66,90 69,80 61,74 71,74" fill="#35f0ff"/>
        <line x1="53" y1="77" x2="63" y2="77" stroke="#ffe91f" stroke-width="3.5"/>
      </g>`;
    case 7: // Cyber VR Headset
      return `<g>
        <rect x="22" y="66" width="72" height="26" rx="9" fill="#161f2c" stroke="#35f0ff" stroke-width="3"/>
        <rect x="30" y="74" width="56" height="10" rx="5" fill="#ff2bd6" opacity="0.85"/>
        <line x1="36" y1="79" x2="80" y2="79" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/>
      </g>`;
    default:
      return "";
  }
}

export function renderOddballSvg(avatar, { size = 96, mood = "runner", title = "Oddball", cloaked = false } = {}) {
  const cfg = resolveOddball(avatar);
  const uid = `ob${svgUid++}`;
  const bodyColor = mood === "busted" ? "#8b95a1" : (BODY_COLORS[cfg.color] || BODY_COLORS[0]);
  const topColor = TOP_COLORS[cfg.topColor] || TOP_COLORS[0];
  const bodyPath = BODY_PATHS[cfg.shape] || BODY_PATHS[0];
  const auraObj = AURAS[cfg.aura || 0] || AURAS[0];
  const h = Math.round(size * (152 / 116));

  const auraFilter = auraObj.color && mood !== "busted"
    ? `filter:drop-shadow(0 0 8px ${auraObj.color}aa)`
    : "";

  const seekerGlow = mood === "seeker"
    ? `<ellipse cx="58" cy="140" rx="34" ry="8" fill="rgba(255,90,78,0.45)" stroke="#ff5a4e" stroke-width="2.5"/>`
    : auraObj.color && mood !== "busted"
    ? `<ellipse cx="58" cy="141" rx="32" ry="7" fill="${auraObj.color}33" stroke="${auraObj.color}" stroke-width="2"/>`
    : `<ellipse cx="58" cy="142" rx="28" ry="6" fill="rgba(0,0,0,0.34)"/>`;

  const feet = cfg.shape === 6
    ? ""
    : `<g fill="#0b1118"><ellipse cx="43" cy="138" rx="9" ry="5.5"/><ellipse cx="73" cy="138" rx="9" ry="5.5"/></g>`;

  const showEyesUnder = cfg.mask === 1 || cfg.mask === 2 || cfg.mask === 5 || mood === "busted";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 116 152" width="${size}" height="${h}" role="img" aria-label="${title}" style="overflow:visible;${auraFilter};${cloaked ? "opacity:0.42" : ""}">
    <defs>
      <clipPath id="${uid}"><path d="${bodyPath}"/></clipPath>
      <linearGradient id="${uid}-hi" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffffff"/><stop offset="55%" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="${uid}-holo" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ff2bd6"/><stop offset="50%" stop-color="#35f0ff"/><stop offset="100%" stop-color="#c8f963"/>
      </linearGradient>
    </defs>
    ${seekerGlow}
    ${feet}
    <path d="${bodyPath}" fill="${bodyColor}" stroke="#0b1118" stroke-width="4.5" stroke-linejoin="round"/>
    ${mood !== "busted" ? renderBodyPattern(cfg.pattern || 0, uid, topColor) : ""}
    <path d="${bodyPath}" fill="url(#${uid}-hi)" opacity="0.22"/>
    ${showEyesUnder ? renderEyes(cfg.eyes, mood) : `<path d="M49 98 Q58 104 67 98" fill="none" stroke="#0b1118" stroke-width="3.4" stroke-linecap="round"/>`}
    ${renderMask(cfg.mask, mood)}
    ${renderTopper(cfg.topper, topColor)}
  </svg>`;
}

export function renderSyntheticMugshot(player, caseNo = "VNS-001") {
  const c = document.createElement("canvas");
  c.width = 480;
  c.height = 600;
  const ctx = c.getContext("2d");

  const bg = ctx.createLinearGradient(0, 0, 0, 600);
  bg.addColorStop(0, "#1c2633");
  bg.addColorStop(1, "#0d131c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 480, 600);

  ctx.strokeStyle = "rgba(242,245,248,0.22)";
  ctx.lineWidth = 2;
  ctx.font = "700 18px Inter, sans-serif";
  ctx.fillStyle = "rgba(242,245,248,0.4)";
  for (let y = 80; y <= 520; y += 55) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(480, y);
    ctx.stroke();
    const ft = (6.5 - (y - 80) / 110).toFixed(1);
    ctx.fillText(`${ft} FT`, 14, y - 6);
  }

  const cfg = resolveOddball(player.avatar);
  const col = BODY_COLORS[cfg.color] || BODY_COLORS[0];
  const aura = AURAS[cfg.aura || 0]?.color || "#c8f963";

  const spot = ctx.createRadialGradient(240, 260, 20, 240, 260, 260);
  spot.addColorStop(0, `${aura}38`);
  spot.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, 480, 600);

  ctx.save();
  ctx.translate(240, 285);
  ctx.fillStyle = col;
  ctx.strokeStyle = "#0b1118";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(0, 10, 98, 122, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#0b1118";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-44, -22); ctx.lineTo(-22, 0);
  ctx.moveTo(-22, -22); ctx.lineTo(-44, 0);
  ctx.moveTo(22, -22); ctx.lineTo(44, 0);
  ctx.moveTo(44, -22); ctx.lineTo(22, 0);
  ctx.stroke();
  ctx.fillStyle = "#0b1118";
  ctx.beginPath();
  ctx.ellipse(0, 38, 16, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "#0a0e14";
  ctx.strokeStyle = "#c8f963";
  ctx.lineWidth = 4;
  ctx.fillRect(95, 455, 290, 96);
  ctx.strokeRect(95, 455, 290, 96);
  ctx.fillStyle = "#c8f963";
  ctx.font = "800 22px 'Barlow Condensed', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("HIDE & SEEK · BY VANSHI", 240, 488);
  ctx.fillStyle = "#f2f5f8";
  ctx.font = "900 32px 'Barlow Condensed', sans-serif";
  ctx.fillText((player.name || "RUNNER").toUpperCase(), 240, 524);
  ctx.fillStyle = "#9aa7b4";
  ctx.font = "700 14px Inter, sans-serif";
  ctx.fillText(caseNo, 240, 542);

  return c.toDataURL("image/jpeg", 0.84);
}

// Hide and Seek by Vanshi — Procedural Web Audio Synthesizer, Funky SFX & Haptics

let ctx = null;
let sfxEnabled = true;
let hapticEnabled = true;

export function setAudioPrefs(sfx, haptic) {
  sfxEnabled = !!sfx;
  hapticEnabled = !!haptic;
}

function getCtx() {
  if (!sfxEnabled) return null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

export function vibrate(pattern = 18) {
  if (!hapticEnabled) return;
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch {}
}

function tone(freq, dur, type = "sine", vol = 0.16, delay = 0, endFreq = null) {
  const c = getCtx();
  if (!c) return;
  const t = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
  }
  gain.gain.setValueAtTime(0.001, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, freq = 1400, vol = 0.25, delay = 0, type = "highpass") {
  const c = getCtx();
  if (!c) return;
  const t = c.currentTime + delay;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  const flt = c.createBiquadFilter();
  flt.type = type;
  flt.frequency.value = freq;
  const gain = c.createGain();
  gain.gain.value = vol;
  src.connect(flt).connect(gain).connect(c.destination);
  src.start(t);
}

export function playTap() {
  vibrate(10);
  tone(420, 0.06, "triangle", 0.1, 0, 560);
}

export function playBoing() {
  vibrate(24);
  tone(190, 0.14, "sine", 0.18, 0, 460);
  tone(460, 0.22, "triangle", 0.14, 0.09, 260);
}

export function playBlinkPing() {
  vibrate([25, 40, 25]);
  tone(880, 0.16, "sine", 0.14, 0, 1180);
  tone(1180, 0.28, "sine", 0.12, 0.13, 740);
}

export function playSonar() {
  vibrate([90, 60, 90, 60, 130]);
  for (let i = 0; i < 3; i++) {
    tone(1240, 0.22, "sine", 0.22, i * 0.28, 1240);
    tone(1860, 0.18, "triangle", 0.14, i * 0.28 + 0.05, 1620);
  }
}

export function playGhostCloak() {
  vibrate([20, 30, 40]);
  tone(520, 0.32, "sine", 0.14, 0, 980);
  tone(780, 0.36, "triangle", 0.1, 0.08, 340);
}

export function playDecoyDrop() {
  vibrate([18, 25, 18]);
  tone(320, 0.1, "triangle", 0.16, 0, 680);
  tone(680, 0.16, "sine", 0.14, 0.09, 440);
}

export function playShutter() {
  vibrate(30);
  noiseBurst(0.05, 2200, 0.45, 0);
  noiseBurst(0.08, 1600, 0.35, 0.08);
}

export function playBustSlam(moveId = "drop") {
  vibrate([35, 30, 85]);
  if (moveId === "disco") {
    tone(523.25, 0.11, "triangle", 0.16, 0);
    tone(659.25, 0.11, "triangle", 0.16, 0.09);
    tone(783.99, 0.14, "square", 0.12, 0.18);
    tone(1046.5, 0.24, "triangle", 0.18, 0.28, 880);
    return;
  }
  if (moveId === "glitch") {
    for (let i = 0; i < 5; i++) {
      tone(220 + (i * 190) % 700, 0.06, "sawtooth", 0.14, i * 0.055);
    }
    noiseBurst(0.12, 2400, 0.34, 0.24);
    return;
  }
  if (moveId === "vortex") {
    tone(160, 0.38, "sawtooth", 0.16, 0, 860);
    tone(140, 0.28, "triangle", 0.26, 0.36, 44);
    noiseBurst(0.18, 700, 0.38, 0.36, "lowpass");
    return;
  }
  if (moveId === "flash") {
    playShutter();
    tone(660, 0.35, "sine", 0.12, 0.1, 320);
    return;
  }
  if (moveId === "shatter") {
    noiseBurst(0.18, 2800, 0.45, 0.06);
    noiseBurst(0.28, 1200, 0.35, 0.14);
    tone(110, 0.26, "sawtooth", 0.22, 0.06, 42);
    return;
  }
  if (moveId === "bars") {
    tone(320, 0.32, "square", 0.18, 0.12, 120);
    noiseBurst(0.14, 900, 0.38, 0.12, "bandpass");
    tone(95, 0.25, "triangle", 0.25, 0.24, 52);
    return;
  }
  if (moveId === "printer") {
    for (let i = 0; i < 6; i++) {
      noiseBurst(0.04, 1800, 0.16, i * 0.09);
    }
    tone(140, 0.22, "triangle", 0.22, 0.56, 62);
    return;
  }
  tone(220, 0.16, "triangle", 0.2, 0, 88);
  noiseBurst(0.09, 600, 0.36, 0.26, "lowpass");
  tone(130, 0.26, "sawtooth", 0.22, 0.26, 48);
}

export function playMissileLaunch() {
  vibrate([40, 20, 70]);
  tone(640, 0.22, "sawtooth", 0.14, 0, 240);
  noiseBurst(0.45, 900, 0.22, 0.08, "bandpass");
  tone(110, 0.38, "triangle", 0.28, 0.55, 36);
  noiseBurst(0.24, 420, 0.42, 0.55, "lowpass");
}

export function playVictory(won = true) {
  vibrate(won ? [40, 40, 120] : [80, 60, 80]);
  if (won) {
    tone(523.25, 0.16, "triangle", 0.16, 0);
    tone(659.25, 0.16, "triangle", 0.16, 0.12);
    tone(783.99, 0.18, "triangle", 0.18, 0.24);
    tone(1046.5, 0.44, "triangle", 0.2, 0.38);
  } else {
    tone(360, 0.22, "sawtooth", 0.12, 0, 310);
    tone(280, 0.35, "sawtooth", 0.14, 0.22, 180);
  }
}

export function playUnlock() {
  vibrate([20, 30, 50]);
  tone(587.3, 0.12, "triangle", 0.15, 0);
  tone(880, 0.14, "triangle", 0.16, 0.1);
  tone(1174.7, 0.3, "triangle", 0.18, 0.2);
}

export function playCratePickup(kind = "missile") {
  vibrate([25, 20, 45]);
  if (kind === "smoke") {
    noiseBurst(0.45, 700, 0.32, 0, "bandpass");
    tone(280, 0.32, "sine", 0.12, 0, 140);
  } else if (kind === "jammer") {
    tone(920, 0.12, "square", 0.14, 0, 420);
    tone(620, 0.18, "sawtooth", 0.14, 0.11, 1280);
  } else {
    tone(480, 0.1, "triangle", 0.16, 0, 760);
    tone(760, 0.18, "triangle", 0.18, 0.09, 1080);
  }
}

export function playTaunt(kind = "airhorn") {
  vibrate([45, 35, 65]);
  if (kind === "airhorn") {
    // Classic loud stadium triple airhorn!
    [0, 0.17, 0.34].forEach((d, idx) => {
      const dur = idx === 2 ? 0.55 : 0.13;
      tone(466, dur, "sawtooth", 0.2, d);
      tone(587, dur, "sawtooth", 0.18, d);
      tone(740, dur, "square", 0.12, d);
    });
    return;
  }
  if (kind === "siren") {
    for (let i = 0; i < 2; i++) {
      tone(620, 0.36, "sawtooth", 0.16, i * 0.72, 1180);
      tone(1180, 0.36, "sawtooth", 0.16, i * 0.72 + 0.36, 620);
    }
    return;
  }
  if (kind === "crickets") {
    for (let g = 0; g < 3; g++) {
      for (let p = 0; p < 3; p++) {
        tone(4150, 0.035, "sine", 0.12, g * 0.34 + p * 0.06, 4300);
      }
    }
    return;
  }
  // DHAPPA! Dramatic jump-scare stab + playful chime
  noiseBurst(0.14, 1500, 0.42, 0);
  tone(160, 0.24, "sawtooth", 0.24, 0, 72);
  tone(880, 0.16, "square", 0.18, 0.04, 1320);
  tone(1320, 0.28, "triangle", 0.18, 0.18, 1760);
}

// Celebratory lightweight canvas confetti burst!
export function burstConfetti(count = 46) {
  const cv = document.createElement("canvas");
  cv.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:200";
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(window.innerWidth * dpr);
  cv.height = Math.round(window.innerHeight * dpr);
  document.body.appendChild(cv);
  const c = cv.getContext("2d");
  c.scale(dpr, dpr);

  const colors = ["#c8f963", "#ff2bd6", "#35f0ff", "#ffb800", "#ff5a4e", "#ffffff"];
  const parts = Array.from({ length: count }, () => {
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
    const spd = 5 + Math.random() * 9;
    return {
      x: window.innerWidth * (0.25 + Math.random() * 0.5),
      y: window.innerHeight * 0.45,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 2,
      sz: 6 + Math.random() * 6,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.25,
      col: colors[Math.floor(Math.random() * colors.length)],
      life: 1,
    };
  });

  const step = () => {
    c.clearRect(0, 0, window.innerWidth, window.innerHeight);
    let alive = 0;
    for (const p of parts) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.28;
      p.rot += p.vr;
      p.life -= 0.016;
      if (p.life <= 0) continue;
      alive++;
      c.save();
      c.globalAlpha = Math.max(0, p.life);
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.fillStyle = p.col;
      c.fillRect(-p.sz / 2, -p.sz / 3, p.sz, p.sz * 0.65);
      c.restore();
    }
    if (alive > 0) requestAnimationFrame(step);
    else cv.remove();
  };
  requestAnimationFrame(step);
}

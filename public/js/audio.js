// Hide and Seek by Vanshi — Procedural Web Audio Synthesizer & Haptics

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

export function playShutter() {
  vibrate(30);
  noiseBurst(0.05, 2200, 0.45, 0);
  noiseBurst(0.08, 1600, 0.35, 0.08);
}

export function playBustSlam(moveId = "drop") {
  vibrate([35, 30, 85]);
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
  // Classic heavy stamp thud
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

// Hide and Seek by Vanshi — Lightweight Pure-JS QR Code SVG Generator (Zero Dependencies)
// Implements QR Version 2/3/4 Byte Mode (Error Correction Level L) for invite URLs & codes.

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsPoly(ecLen) {
  let poly = [1];
  for (let i = 0; i < ecLen; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecLen) {
  const gen = rsPoly(ecLen);
  const res = data.concat(new Array(ecLen).fill(0));
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

// Version specs for EC Level L: [version, size, totalDataBytes, ecBytes, alignCenters]
const VERSIONS = [
  [1, 21, 19, 7, []],
  [2, 25, 34, 10, [6, 18]],
  [3, 29, 55, 15, [6, 22]],
  [4, 33, 80, 20, [6, 26]],
  [5, 37, 108, 26, [6, 30]],
];

function buildQrMatrix(text) {
  const bytes = Array.from(new TextEncoder().encode(text));
  const spec = VERSIONS.find((v) => bytes.length + 2 <= v[2]) || VERSIONS[VERSIONS.length - 1];
  const [, size, dataCap, ecLen, align] = spec;
  const payload = bytes.slice(0, dataCap - 2);

  // Bitstream: Mode 0100 (Byte), 8-bit length, payload, terminator, pad
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (const b of payload) pushBits(b, 8);
  for (let i = 0; i < 4 && bits.length < dataCap * 8; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const padBytes = [0xec, 0x11];
  let pi = 0;
  while (bits.length < dataCap * 8) {
    pushBits(padBytes[pi++ % 2], 8);
  }

  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    codewords.push(b);
  }
  const allBytes = codewords.concat(rsRemainder(codewords, ecLen));

  // Initialize matrix (-1 = empty)
  const mat = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

  const setFunc = (r, c, v) => {
    if (r >= 0 && c >= 0 && r < size && c < size) {
      mat[r][c] = v ? 1 : 0;
      isFunc[r][c] = 1;
    }
  };

  // Finder patterns + separators
  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inside &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r0 + dr, c0 + dc, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment pattern
  if (align.length >= 2) {
    const ar = align[align.length - 1];
    const ac = align[align.length - 1];
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
        setFunc(ar + dr, ac + dc, dark);
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }
  // Dark module
  setFunc(size - 8, 8, 1);

  // Reserve format info cells
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      if (!isFunc[8][i]) isFunc[8][i] = 1;
      if (!isFunc[i][8]) isFunc[i][8] = 1;
    }
  }
  for (let i = 0; i < 8; i++) {
    isFunc[8][size - 1 - i] = 1;
    isFunc[size - 1 - i][8] = 1;
  }

  // Place data bits (mask 0: (r + c) % 2 === 0)
  const dataBits = [];
  for (const byte of allBytes) {
    for (let i = 7; i >= 0; i--) dataBits.push((byte >> i) & 1);
  }
  let bi = 0;
  let up = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < size; i++) {
      const r = up ? size - 1 - i : i;
      for (let dx = 0; dx < 2; dx++) {
        const c = col - dx;
        if (!isFunc[r][c]) {
          const bit = bi < dataBits.length ? dataBits[bi++] : 0;
          const masked = ((r + c) % 2 === 0) ? bit ^ 1 : bit;
          mat[r][c] = masked;
        }
      }
    }
    up = !up;
  }

  // Format bits for Level L (01) + Mask 0 (000) => precomputed BCH + XOR 0x5412 = 0x77C4 (111011111000100)
  const fmt = 0x77c4;
  for (let i = 0; i < 15; i++) {
    const bit = (fmt >> i) & 1;
    // Vertical
    if (i < 6) mat[i][8] = bit;
    else if (i < 8) mat[i + 1][8] = bit;
    else mat[size - 15 + i][8] = bit;
    // Horizontal
    if (i < 8) mat[8][size - 1 - i] = bit;
    else if (i < 9) mat[8][15 - i] = bit;
    else mat[8][14 - i] = bit;
  }

  return mat;
}

export function renderQrSvg(text) {
  const mat = buildQrMatrix(text);
  const n = mat.length;
  const pad = 2;
  const dim = n + pad * 2;
  let rects = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (mat[r][c] === 1) {
        rects += `<rect x="${c + pad}" y="${r + pad}" width="1" height="1"/>`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#ffffff"/><g fill="#0a0e14">${rects}</g></svg>`;
}

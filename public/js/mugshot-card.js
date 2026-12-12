// Hide and Seek by Vanshi — High-DPI 3D Tiltable Canvas Mugshot Card Renderer (All 14 Frames)

import { MUGSHOT_FRAMES } from "./data.js";

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawMugshotCard(canvas, opts) {
  const {
    photoImg = null,
    name = "RUNNER",
    subtitle = "Caught by Seeker",
    caseNo = "VNS-001",
    stamp = "BUSTED",
    frameId = "standard",
    t = 0,
    tiltX = 0,
    tiltY = 0,
  } = opts;

  const frame = MUGSHOT_FRAMES.find((f) => f.id === frameId) || MUGSHOT_FRAMES[0];
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, W, H);

  // Outer card frame gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  frame.metal.forEach((c, idx) => {
    grad.addColorStop(idx / Math.max(1, frame.metal.length - 1), c);
  });
  ctx.save();
  roundRect(ctx, 4, 4, W - 8, H - 8, 22);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(0,0,0,0.65)";
  ctx.stroke();

  // Inner metallic border
  roundRect(ctx, 14, 14, W - 28, H - 28, 14);
  ctx.strokeStyle = frame.accent || "#c8f963";
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Photo viewport
  const px = 22;
  const py = 24;
  const pw = W - 44;
  const ph = Math.round(H * 0.72);
  ctx.save();
  roundRect(ctx, px, py, pw, ph, 12);
  ctx.clip();

  // Photo background
  const pbg = ctx.createRadialGradient(W / 2, py + ph * 0.48, 12, W / 2, py + ph * 0.5, pw * 0.8);
  pbg.addColorStop(0, "#293545");
  pbg.addColorStop(1, "#0d131c");
  ctx.fillStyle = pbg;
  ctx.fillRect(px, py, pw, ph);

  if (photoImg && photoImg.complete && photoImg.naturalWidth > 0) {
    const scale = Math.max(pw / photoImg.naturalWidth, ph / photoImg.naturalHeight);
    const dw = photoImg.naturalWidth * scale;
    const dh = photoImg.naturalHeight * scale;
    ctx.drawImage(photoImg, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh);
  } else {
    // Stylized placeholder silhouette
    ctx.fillStyle = "rgba(200,249,99,0.16)";
    ctx.beginPath();
    ctx.arc(W / 2, py + ph * 0.42, pw * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(W / 2, py + ph * 0.82, pw * 0.34, ph * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Height ruler lines on left edge
  ctx.fillStyle = "rgba(242,245,248,0.58)";
  for (let y = py + 24; y < py + ph - 24; y += 20) {
    const big = (y - py) % 40 === 24;
    ctx.fillRect(px, y, big ? 20 : 11, 2);
  }

  // Special animated frame overlays inside photo
  if (frame.id === "frame_bars") {
    for (let x = px + 34; x < px + pw - 20; x += 46) {
      const bgGrad = ctx.createLinearGradient(x, 0, x + 12, 0);
      bgGrad.addColorStop(0, "#232930");
      bgGrad.addColorStop(0.5, "#cfd9e3");
      bgGrad.addColorStop(1, "#181d22");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(x + tiltX * 6, py, 10, ph);
    }
  } else if (frame.id === "frame_laser") {
    ctx.strokeStyle = "#ff3b3b";
    ctx.lineWidth = 3;
    ctx.shadowColor = "#ff3b3b";
    ctx.shadowBlur = 12;
    const shift = Math.sin(t * 2.4) * 35;
    ctx.beginPath();
    ctx.moveTo(px, py + ph * 0.25 + shift);
    ctx.lineTo(px + pw, py + ph * 0.65 - shift);
    ctx.moveTo(px, py + ph * 0.72 - shift * 0.6);
    ctx.lineTo(px + pw, py + ph * 0.18 + shift * 0.6);
    ctx.stroke();
    ctx.shadowBlur = 0;
  } else if (frame.id === "frame_spotlight") {
    const sx = px + pw * (0.5 + Math.sin(t * 1.8) * 0.35);
    const sy = py + ph * 0.4;
    const sg = ctx.createRadialGradient(sx, sy, 20, sx, sy, pw * 0.55);
    sg.addColorStop(0, "rgba(255,248,210,0.22)");
    sg.addColorStop(0.65, "rgba(0,0,0,0.12)");
    sg.addColorStop(1, "rgba(0,0,0,0.72)");
    ctx.fillStyle = sg;
    ctx.fillRect(px, py, pw, ph);
  } else if (frame.id === "frame_toxic") {
    ctx.fillStyle = "#9dff4a";
    for (let i = 0; i < 6; i++) {
      const dx = px + 26 + i * ((pw - 52) / 5);
      const dropLen = 22 + ((Math.sin(t * 2 + i * 1.7) + 1) * 16);
      roundRect(ctx, dx - 7, py - 6, 14, dropLen, 7);
      ctx.fill();
    }
  } else if (frame.id === "frame_tape") {
    ctx.save();
    ctx.translate(px + pw * 0.75, py + 24);
    ctx.rotate(0.45);
    ctx.fillStyle = "#ffb800";
    ctx.fillRect(-100, -14, 200, 26);
    ctx.fillStyle = "#0a0e14";
    ctx.font = "900 13px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("EVIDENCE · DO NOT CROSS", 0, 5);
    ctx.restore();
  } else if (frame.id === "frame_electric") {
    ctx.strokeStyle = "#7fe7ff";
    ctx.lineWidth = 3;
    ctx.shadowColor = "#7fe7ff";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 6);
    for (let i = 1; i <= 8; i++) {
      ctx.lineTo(px + (pw / 8) * i, py + 8 + Math.sin(t * 14 + i * 2.1) * 8);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  } else if (frame.id === "frame_shattered") {
    ctx.strokeStyle = "rgba(232,244,255,0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + pw * 0.78, py + ph * 0.22);
    ctx.lineTo(px + pw, py + ph * 0.08);
    ctx.moveTo(px + pw * 0.78, py + ph * 0.22);
    ctx.lineTo(px + pw * 0.56, py);
    ctx.moveTo(px + pw * 0.78, py + ph * 0.22);
    ctx.lineTo(px + pw * 0.94, py + ph * 0.55);
    ctx.stroke();
  } else if (frame.id === "frame_bats") {
    ctx.fillStyle = "#d6b4ff";
    ctx.beginPath();
    ctx.arc(px + pw - 36, py + 38, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0b0612";
    for (let i = 0; i < 4; i++) {
      const bx = px + 40 + ((t * 36 + i * 75) % (pw - 60));
      const by = py + 32 + Math.sin(t * 5 + i) * 14;
      ctx.beginPath();
      ctx.moveTo(bx - 12, by);
      ctx.quadraticCurveTo(bx - 5, by - 9, bx, by);
      ctx.quadraticCurveTo(bx + 5, by - 9, bx + 12, by);
      ctx.lineTo(bx, by + 5);
      ctx.closePath();
      ctx.fill();
    }
  } else if (frame.id === "frame_neon") {
    ctx.strokeStyle = "#7ff8ff";
    ctx.lineWidth = 4;
    ctx.shadowColor = "#ff2bd6";
    ctx.shadowBlur = 16;
    ctx.strokeRect(px + 6, py + 6, pw - 12, ph - 12);
    ctx.shadowBlur = 0;
  } else if (frame.id === "frame_flash") {
    const pop = Math.max(0, Math.sin(t * 5));
    if (pop > 0.65) {
      const fg = ctx.createRadialGradient(px + pw * 0.85, py + 30, 2, px + pw * 0.85, py + 30, 80);
      fg.addColorStop(0, "rgba(255,255,255,0.95)");
      fg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = fg;
      ctx.fillRect(px, py, pw, ph);
    }
  }

  // Case number top right
  ctx.fillStyle = "rgba(10,14,20,0.72)";
  roundRect(ctx, px + pw - 92, py + 10, 82, 24, 6);
  ctx.fill();
  ctx.fillStyle = "#f2f5f8";
  ctx.font = "800 13px 'Barlow Condensed', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(caseNo, px + pw - 51, py + 27);

  // Diagonal Stamp (BUSTED / ESCAPED / WINNER)
  if (stamp) {
    ctx.save();
    ctx.translate(W / 2, py + ph * 0.78);
    ctx.rotate(-0.17);
    const stampCol = stamp === "ESCAPED" || stamp === "WINNER" ? "#c8f963" : (frame.stamp || "#ff5a4e");
    ctx.fillStyle = "rgba(10,14,20,0.76)";
    roundRect(ctx, -104, -30, 208, 56, 10);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = stampCol;
    ctx.stroke();
    ctx.fillStyle = stampCol;
    ctx.font = "900 42px 'Barlow Condensed', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(stamp, 0, 13);
    ctx.restore();
  }

  ctx.restore(); // end photo clip

  // Foil sheen across card
  if (frame.foil) {
    const pos = ((t * 0.4 + tiltX * 0.5 + 2) % 2) - 0.5;
    const sheen = ctx.createLinearGradient(W * pos, 0, W * (pos + 0.5), H);
    sheen.addColorStop(0, "rgba(255,255,255,0)");
    sheen.addColorStop(0.5, `rgba(255,255,255,${frame.foil})`);
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    roundRect(ctx, 4, 4, W - 8, H - 8, 22);
    ctx.fillStyle = sheen;
    ctx.fill();
  }

  // Footer placard
  const darkFooter = ["standard", "frame_neon", "frame_tape", "frame_toxic", "frame_electric", "frame_bats", "frame_shattered", "frame_spotlight", "frame_laser"].includes(frame.id);
  const titleColor = darkFooter ? "#f2f5f8" : "#0a0e14";
  const subColor = darkFooter ? "#b3bfcc" : "#3a4757";

  ctx.fillStyle = titleColor;
  ctx.font = "900 32px 'Barlow Condensed', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(name.toUpperCase().slice(0, 18), 24, py + ph + 38);

  ctx.fillStyle = subColor;
  ctx.font = "600 15px Inter, sans-serif";
  ctx.fillText(subtitle.slice(0, 32), 24, py + ph + 62);

  ctx.fillStyle = darkFooter ? (frame.accent || "#c8f963") : "#0a0e14";
  ctx.font = "800 13px 'Barlow Condensed', sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("HIDE & SEEK · BY VANSHI", W - 24, H - 20);

  ctx.restore();
}

export function mountAnimatedMugshotCard(container, opts) {
  const canvas = document.createElement("canvas");
  canvas.width = 420;
  canvas.height = 588;
  container.innerHTML = "";
  container.appendChild(canvas);

  let photoImg = null;
  if (opts.photo) {
    photoImg = new Image();
    photoImg.src = opts.photo;
  }

  let tiltX = 0;
  let tiltY = 0;
  let alive = true;
  const start = performance.now();

  const onMove = (ev) => {
    const rect = container.getBoundingClientRect();
    const cx = (ev.clientX - rect.left) / rect.width - 0.5;
    const cy = (ev.clientY - rect.top) / rect.height - 0.5;
    tiltX = Math.max(-1, Math.min(1, cx * 2));
    tiltY = Math.max(-1, Math.min(1, cy * 2));
    container.style.transform = `rotateY(${tiltX * 14}deg) rotateX(${-tiltY * 12}deg)`;
  };
  const onLeave = () => {
    tiltX = 0;
    tiltY = 0;
    container.style.transform = "rotateY(0deg) rotateX(0deg)";
  };

  container.addEventListener("pointermove", onMove);
  container.addEventListener("pointerleave", onLeave);

  function frameLoop(now) {
    if (!alive || !canvas.isConnected) return;
    drawMugshotCard(canvas, {
      ...opts,
      photoImg,
      t: (now - start) / 1000,
      tiltX,
      tiltY,
    });
    requestAnimationFrame(frameLoop);
  }
  requestAnimationFrame(frameLoop);

  return {
    canvas,
    destroy() {
      alive = false;
      container.removeEventListener("pointermove", onMove);
      container.removeEventListener("pointerleave", onLeave);
    },
    downloadPng(filename = "vanshi-mugshot.png") {
      drawMugshotCard(canvas, { ...opts, photoImg, t: 0.6, tiltX: 0, tiltY: 0 });
      const dataUrl = canvas.toDataURL("image/png");
      if (window.VanshiNative && typeof window.VanshiNative.savePng === "function") {
        window.VanshiNative.savePng(dataUrl, filename);
        return;
      }
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = filename;
      a.click();
    },
  };
}

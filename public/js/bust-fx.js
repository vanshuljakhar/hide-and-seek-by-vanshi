// Hide and Seek by Vanshi — All 13 Animated Bust Move Catch-Slam FX (Including Disco, Glitch & Vortex)

import { playBustSlam } from "./audio.js";
import { renderOddballSvg } from "./oddball.js";

export function playBustMoveOverlay({
  moveId = "drop",
  runnerName = "Runner",
  seekerName = "Seeker",
  photo = null,
  avatar = null,
  isPreview = false,
  durationMs = 2600,
}) {
  const root = document.getElementById("fx-root");
  if (!root) return;
  root.innerHTML = "";

  const backdrop = document.createElement("div");
  backdrop.className = "catch-slam";
  backdrop.innerHTML = `
    <div class="catch-rig">
      <div class="catch-mug" id="fx-mug">
        <span class="catch-mug-pin"></span>
        <div class="catch-mug-photo">
          ${photo ? `<img src="${photo}" alt="Mugshot" />` : renderOddballSvg(avatar, { size: 132, mood: "busted" })}
          <span class="catch-slam-stamp" id="fx-stamp">BUSTED!</span>
        </div>
        <div class="catch-mug-cap">
          <strong>${escapeHtml(runnerName)}</strong>
          <span>Caught by ${escapeHtml(seekerName)}</span>
        </div>
      </div>
    </div>
  `;
  root.appendChild(backdrop);

  const rig = backdrop.querySelector(".catch-rig");
  const mug = backdrop.querySelector("#fx-mug");
  const stamp = backdrop.querySelector("#fx-stamp");

  playBustSlam(moveId);

  switch (moveId) {
    case "disco": {
      backdrop.animate(
        [
          { background: "rgba(255,43,214,0.45)" },
          { background: "rgba(53,240,255,0.45)" },
          { background: "rgba(200,249,99,0.45)" },
          { background: "rgba(10,14,20,0.78)" },
        ],
        { duration: 900, fill: "both" }
      );
      mug.animate(
        [
          { transform: "scale(0.2) rotate(-720deg)", opacity: 0 },
          { transform: "scale(1.1) rotate(12deg)", opacity: 1, offset: 0.72 },
          { transform: "scale(1) rotate(-2deg)", opacity: 1 },
        ],
        { duration: 640, easing: "cubic-bezier(.2,1.3,.4,1)", fill: "both" }
      );
      break;
    }

    case "glitch": {
      mug.animate(
        [
          { transform: "translateX(-28px) skewX(24deg) scale(1.15)", filter: "hue-rotate(120deg) contrast(2)", opacity: 0.3 },
          { transform: "translateX(24px) skewX(-18deg) scale(0.95)", filter: "hue-rotate(-90deg) saturate(3)", opacity: 1, offset: 0.25 },
          { transform: "translateX(-14px) skewX(12deg)", filter: "hue-rotate(60deg)", offset: 0.5 },
          { transform: "translateX(8px) skewX(-6deg)", filter: "none", offset: 0.75 },
          { transform: "none", filter: "none", opacity: 1 },
        ],
        { duration: 520, easing: "steps(6)", fill: "both" }
      );
      break;
    }

    case "vortex": {
      mug.animate(
        [
          { transform: "scale(3.6) rotate(360deg)", filter: "blur(10px)", opacity: 0 },
          { transform: "scale(0.86) rotate(-14deg)", filter: "blur(0px)", opacity: 1, offset: 0.65 },
          { transform: "scale(1.06) rotate(4deg)", offset: 0.84 },
          { transform: "scale(1) rotate(-1.5deg)", opacity: 1 },
        ],
        { duration: 680, easing: "cubic-bezier(.2,1.25,.4,1)", fill: "both" }
      );
      break;
    }

    case "throw":
      mug.animate(
        [
          { transform: "translate(-120vw, -40vh) rotate(-540deg) scale(0.4)", opacity: 0 },
          { transform: "translate(0, 0) rotate(8deg) scale(1.06)", opacity: 1, offset: 0.72 },
          { transform: "translate(0, 0) rotate(-2deg) scale(1)", opacity: 1 },
        ],
        { duration: 540, easing: "cubic-bezier(.2,1.25,.4,1)", fill: "both" }
      );
      break;

    case "pendulum":
      mug.style.transformOrigin = "50% 0%";
      mug.animate(
        [
          { transform: "translateY(-70vh) rotate(-28deg)" },
          { transform: "translateY(0) rotate(18deg)", offset: 0.45 },
          { transform: "translateY(0) rotate(-11deg)", offset: 0.68 },
          { transform: "translateY(0) rotate(5deg)", offset: 0.85 },
          { transform: "translateY(0) rotate(-1.5deg)" },
        ],
        { duration: 860, easing: "ease-out", fill: "both" }
      );
      break;

    case "stamp":
      mug.animate([{ transform: "scale(0.88)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], { duration: 240, fill: "both" });
      stamp.animate(
        [
          { transform: "rotate(-10deg) scale(3.6)", opacity: 0 },
          { transform: "rotate(-10deg) scale(0.92)", opacity: 1, offset: 0.65 },
          { transform: "rotate(-10deg) scale(1)", opacity: 1 },
        ],
        { duration: 480, delay: 160, easing: "cubic-bezier(.2,1.6,.4,1)", fill: "both" }
      );
      break;

    case "bars": {
      const bars = document.createElement("div");
      bars.className = "cx-bars";
      rig.appendChild(bars);
      bars.animate(
        [
          { transform: "translateY(-100vh)", opacity: 0.8 },
          { transform: "translateY(0)", opacity: 1, offset: 0.55 },
          { transform: "translateY(-6px)", offset: 0.75 },
          { transform: "translateY(0)", opacity: 1 },
        ],
        { duration: 480, easing: "cubic-bezier(.25,1.2,.4,1)", fill: "both" }
      );
      break;
    }

    case "flip":
      mug.animate(
        [
          { transform: "translateZ(-500px) scale(0.2) rotateY(-240deg) rotateX(18deg)", opacity: 0 },
          { transform: "translateZ(0) scale(1.12) rotateY(16deg) rotateX(-4deg)", opacity: 1, offset: 0.68 },
          { transform: "scale(1) rotateY(0deg) rotateX(0deg)", opacity: 1 },
        ],
        { duration: 760, easing: "cubic-bezier(.2,1.2,.4,1)", fill: "both" }
      );
      break;

    case "spotlight": {
      const spot = document.createElement("div");
      spot.className = "cx-spot";
      backdrop.appendChild(spot);
      let step = 0;
      const pts = [["20%", "25%"], ["80%", "35%"], ["35%", "70%"], ["50%", "50%"]];
      const iv = setInterval(() => {
        const [sx, sy] = pts[Math.min(step, pts.length - 1)];
        spot.style.setProperty("--sx", sx);
        spot.style.setProperty("--sy", sy);
        step++;
        if (step >= pts.length) clearInterval(iv);
      }, 160);
      break;
    }

    case "shatter": {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "cx-crack-svg");
      svg.setAttribute("viewBox", "0 0 100 100");
      svg.setAttribute("preserveAspectRatio", "none");
      svg.innerHTML = `<g stroke="rgba(255,255,255,0.85)" stroke-width="0.6" fill="none">
        <path d="M50 50 L18 10 M50 50 L84 14 M50 50 L96 58 M50 50 L74 94 M50 50 L16 84 M50 50 L4 44"/>
        <path d="M36 33 L56 26 L70 38 L66 64 L34 68 Z"/>
      </g>`;
      backdrop.appendChild(svg);
      mug.animate(
        [
          { transform: "scale(0.35)", opacity: 0 },
          { transform: "scale(1.16) rotate(-3deg)", opacity: 1, offset: 0.55 },
          { transform: "scale(1) rotate(-1deg)", opacity: 1 },
        ],
        { duration: 420, easing: "cubic-bezier(.2,1.5,.4,1)", fill: "both" }
      );
      break;
    }

    case "flash": {
      const fl = document.createElement("div");
      fl.className = "cx-flash";
      backdrop.appendChild(fl);
      fl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 680, easing: "ease-out", fill: "both" });
      mug.animate(
        [{ filter: "brightness(4) contrast(0.3)" }, { filter: "brightness(1) contrast(1)" }],
        { duration: 750, easing: "ease-out", fill: "both" }
      );
      break;
    }

    case "printer": {
      const pr = document.createElement("div");
      pr.className = "cx-printer";
      pr.innerHTML = `<i></i><span>VANSHI THERMAL PRINT</span>`;
      rig.appendChild(pr);
      mug.animate(
        [
          { clipPath: "inset(0 0 100% 0)", transform: "translateY(-18px)" },
          { clipPath: "inset(0 0 0% 0)", transform: "translateY(0)" },
        ],
        { duration: 780, easing: "steps(10)", fill: "both" }
      );
      break;
    }

    case "drop":
    default:
      mug.animate(
        [
          { transform: "translateY(-65vh) rotate(-10deg)", opacity: 0 },
          { transform: "translateY(0) rotate(3deg)", opacity: 1, offset: 0.7 },
          { transform: "translateY(0) rotate(-1.5deg)", opacity: 1 },
        ],
        { duration: 520, easing: "cubic-bezier(.2,1.4,.4,1)", fill: "both" }
      );
      break;
  }

  if (moveId !== "stamp") {
    stamp.animate(
      [
        { transform: "rotate(-10deg) scale(2.4)", opacity: 0 },
        { transform: "rotate(-10deg) scale(1)", opacity: 1 },
      ],
      { duration: 320, delay: 420, easing: "cubic-bezier(.2,1.6,.4,1)", fill: "both" }
    );
  }

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: "both" }).onfinish = () => {
      if (backdrop.parentNode) backdrop.remove();
    };
  };

  if (isPreview) {
    backdrop.style.cursor = "pointer";
    backdrop.addEventListener("click", close);
  }
  setTimeout(close, durationMs);
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

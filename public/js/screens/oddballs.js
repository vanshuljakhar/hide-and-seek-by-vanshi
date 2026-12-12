// Hide and Seek by Vanshi — Full-Screen Oddball Showcase & Custom Studio

import {
  ODDBALL_PRESETS,
  SHAPES,
  BODY_COLORS,
  EYES,
  MASKS,
  TOPPERS,
  TOP_COLORS,
  resolveOddball,
} from "../data.js";
import { loadProfile, updateProfile } from "../storage.js";
import { renderOddballSvg } from "../oddball.js";
import { playBoing, playTap, playUnlock } from "../audio.js";

let currentIdx = 0;

export function renderOddballsScreen(root, app) {
  const profile = loadProfile();
  if (typeof profile.avatar?.preset === "number") {
    currentIdx = profile.avatar.preset;
  }

  const draw = () => {
    const p = loadProfile();
    const item = ODDBALL_PRESETS[currentIdx];
    const isYours = p.avatar?.preset === currentIdx;

    root.innerHTML = `
      <main class="op-shell" style="background:${item.bg}">
        <div class="op-vignette" aria-hidden="true"></div>

        <header class="op-head">
          <h2>PICK YOUR ODDBALL</h2>
          <div class="op-head-right">
            <span class="op-counter">${currentIdx + 1} / ${ODDBALL_PRESETS.length}</span>
            <button type="button" class="op-custom-btn" id="op-studio-btn">CUSTOMIZE</button>
          </div>
        </header>

        <div class="op-word" aria-hidden="true">${item.name}</div>

        <button type="button" class="op-arrow op-prev" id="op-prev" aria-label="Previous">‹</button>
        <button type="button" class="op-arrow op-next" id="op-next" aria-label="Next">›</button>

        <div class="op-stage" id="op-stage">
          <div class="op-mascot" id="op-mascot">
            ${renderOddballSvg(item.cfg, { size: 174, mood: "runner", title: item.name })}
          </div>
        </div>

        <div class="op-name">
          <strong>${item.name}</strong>
          <span>${item.blurb}</span>
        </div>

        <div class="op-dock">
          <svg viewBox="0 0 390 120" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 34 Q195 -10 390 34 L390 120 L0 120 Z"/>
          </svg>
          <button type="button" class="op-go${isYours ? " is-yours" : ""}" id="op-pick-btn">
            ${isYours ? "YOURS" : "PICK"}
          </button>
          <div class="op-dots">
            ${ODDBALL_PRESETS.map((o, i) => `<i class="${i === currentIdx ? "on" : ""}" data-idx="${i}"></i>`).join("")}
          </div>
        </div>
      </main>
    `;

    const step = (dir) => {
      playTap();
      currentIdx = (currentIdx + dir + ODDBALL_PRESETS.length) % ODDBALL_PRESETS.length;
      draw();
    };

    root.querySelector("#op-prev")?.addEventListener("click", () => step(-1));
    root.querySelector("#op-next")?.addEventListener("click", () => step(1));
    root.querySelector("#op-mascot")?.addEventListener("click", () => playBoing());
    root.querySelector("#op-pick-btn")?.addEventListener("click", () => {
      updateProfile((prof) => {
        prof.avatar = { preset: currentIdx, ...item.cfg };
      });
      playUnlock();
      app.toast(`Equipped ${item.name} — ${item.blurb}!`);
      draw();
    });
    root.querySelector("#op-studio-btn")?.addEventListener("click", () => {
      playTap();
      openCustomStudio(app, draw);
    });

    // Swipe gesture support
    let startX = null;
    const stage = root.querySelector("#op-stage");
    stage?.addEventListener("pointerdown", (e) => (startX = e.clientX));
    stage?.addEventListener("pointerup", (e) => {
      if (startX === null) return;
      const dx = e.clientX - startX;
      startX = null;
      if (Math.abs(dx) > 42) step(dx < 0 ? 1 : -1);
    });
  };

  draw();
}

export function openCustomStudio(app, onDone) {
  const profile = loadProfile();
  let draft = { ...resolveOddball(profile.avatar) };
  let previewMood = "runner";
  const modalRoot = document.getElementById("modal-root");

  const render = () => {
    modalRoot.innerHTML = `
      <div class="sheet-modal-backdrop" id="ob-backdrop">
        <div class="sheet-modal" role="dialog" aria-label="Custom Oddball Studio">
          <div class="sheet-grip"></div>
          <div class="sheet-head">
            <h2>CUSTOM STUDIO</h2>
            <button type="button" class="sheet-close" id="ob-close">✕</button>
          </div>

          <div class="ob-top">
            <div class="ob-preview" id="ob-preview">
              ${renderOddballSvg(draft, { size: 96, mood: previewMood })}
            </div>
            <div class="ob-states">
              <div class="row" style="gap:6px">
                <button type="button" class="chip${previewMood === "runner" ? " on" : ""}" data-mood="runner" style="flex:1">Runner</button>
                <button type="button" class="chip${previewMood === "seeker" ? " on" : ""}" data-mood="seeker" style="flex:1">Seeker</button>
              </div>
              <div class="row" style="gap:6px">
                <button type="button" class="chip${previewMood === "busted" ? " on" : ""}" data-mood="busted" style="flex:1">Busted</button>
                <button type="button" class="chip" id="ob-random" style="flex:1">🎲 Mix</button>
              </div>
            </div>
          </div>

          <div class="sheet-scroll" style="margin-top:10px">
            <h3>Body Color</h3>
            <div class="ob-swatches">
              ${BODY_COLORS.map((hex, i) => `<button type="button" class="ob-swatch${draft.color === i ? " on" : ""}" data-color="${i}" style="background:${hex}">${draft.color === i ? "✓" : ""}</button>`).join("")}
            </div>

            <h3>Shape</h3>
            <div class="row wrap">
              ${SHAPES.map((s, i) => `<button type="button" class="chip${draft.shape === i ? " on" : ""}" data-shape="${i}">${s}</button>`).join("")}
            </div>

            <h3>Eyes</h3>
            <div class="row wrap">
              ${EYES.map((s, i) => `<button type="button" class="chip${draft.eyes === i ? " on" : ""}" data-eyes="${i}">${s}</button>`).join("")}
            </div>

            <h3>Mask / Eyewear</h3>
            <div class="row wrap">
              ${MASKS.map((s, i) => `<button type="button" class="chip${draft.mask === i ? " on" : ""}" data-mask="${i}">${s}</button>`).join("")}
            </div>

            <h3>Topper</h3>
            <div class="row wrap">
              ${TOPPERS.map((s, i) => `<button type="button" class="chip${draft.topper === i ? " on" : ""}" data-topper="${i}">${s}</button>`).join("")}
            </div>

            <h3>Topper Accent</h3>
            <div class="ob-swatches">
              ${TOP_COLORS.map((hex, i) => `<button type="button" class="ob-swatch${draft.topColor === i ? " on" : ""}" data-tcol="${i}" style="background:${hex}">${draft.topColor === i ? "✓" : ""}</button>`).join("")}
            </div>
          </div>

          <div class="sheet-footer">
            <button type="button" class="cta" id="ob-save">SAVE MY ODDBALL</button>
          </div>
        </div>
      </div>
    `;

    const close = () => (modalRoot.innerHTML = "");
    modalRoot.querySelector("#ob-close")?.addEventListener("click", close);
    modalRoot.querySelector("#ob-backdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "ob-backdrop") close();
    });
    modalRoot.querySelectorAll("[data-mood]").forEach((btn) =>
      btn.addEventListener("click", () => {
        playTap();
        previewMood = btn.dataset.mood;
        render();
      })
    );
    modalRoot.querySelector("#ob-random")?.addEventListener("click", () => {
      playBoing();
      draft = {
        shape: Math.floor(Math.random() * SHAPES.length),
        color: Math.floor(Math.random() * BODY_COLORS.length),
        eyes: Math.floor(Math.random() * EYES.length),
        mask: Math.floor(Math.random() * MASKS.length),
        topper: Math.floor(Math.random() * TOPPERS.length),
        topColor: Math.floor(Math.random() * TOP_COLORS.length),
      };
      render();
    });
    modalRoot.querySelectorAll("[data-color]").forEach((b) =>
      b.addEventListener("click", () => { playTap(); draft.color = Number(b.dataset.color); render(); })
    );
    modalRoot.querySelectorAll("[data-shape]").forEach((b) =>
      b.addEventListener("click", () => { playTap(); draft.shape = Number(b.dataset.shape); render(); })
    );
    modalRoot.querySelectorAll("[data-eyes]").forEach((b) =>
      b.addEventListener("click", () => { playTap(); draft.eyes = Number(b.dataset.eyes); render(); })
    );
    modalRoot.querySelectorAll("[data-mask]").forEach((b) =>
      b.addEventListener("click", () => { playTap(); draft.mask = Number(b.dataset.mask); render(); })
    );
    modalRoot.querySelectorAll("[data-topper]").forEach((b) =>
      b.addEventListener("click", () => { playTap(); draft.topper = Number(b.dataset.topper); render(); })
    );
    modalRoot.querySelectorAll("[data-tcol]").forEach((b) =>
      b.addEventListener("click", () => { playTap(); draft.topColor = Number(b.dataset.tcol); render(); })
    );
    modalRoot.querySelector("#ob-save")?.addEventListener("click", () => {
      updateProfile((p) => {
        p.avatar = { ...draft };
      });
      playUnlock();
      app.toast("Custom Oddball saved!");
      close();
      if (onDone) onDone();
    });
  };

  render();
}

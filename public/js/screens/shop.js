// Hide and Seek by Vanshi — Shop Screen (10 Bust Moves + 14 3D Mugshot Frames)

import { BUST_MOVES, MUGSHOT_FRAMES } from "../data.js";
import {
  loadProfile,
  updateProfile,
  canClaimDailyBonus,
  claimDailyBonus,
  isFrameUnlocked,
} from "../storage.js";
import { renderOddballSvg, renderSyntheticMugshot } from "../oddball.js";
import { playBustMoveOverlay } from "../bust-fx.js";
import { mountAnimatedMugshotCard, drawMugshotCard } from "../mugshot-card.js";
import { playTap, playUnlock } from "../audio.js";

let activeSubTab = "moves"; // "moves" | "frames"

export function renderShopScreen(root, app) {
  const draw = () => {
    const profile = loadProfile();
    const canClaim = canClaimDailyBonus();

    root.innerHTML = `
      <main class="tab-screen">
        <div class="shop-head">
          <h1>SHOP</h1>
          <div class="shop-wallets">
            <span class="wallet-pill"><i class="coin-dot"></i> ${profile.coins}</span>
            <span class="wallet-pill is-diamond"><i class="diamond-dot"></i> ${profile.diamonds}</span>
          </div>
        </div>

        <p class="small muted">Everything here is 100% cosmetic — nothing gives an unfair advantage. Earn Coins &amp; Diamonds by playing rounds!</p>

        <div class="shop-bonus-card">
          <div>
            <b>DAILY SAFEHOUSE DROP</b>
            <small>${canClaim ? "Claim +50 Coins & +20 Diamonds free!" : "Claimed today — come back tomorrow or play rounds!"}</small>
          </div>
          <button type="button" class="shop-act${canClaim ? " is-equipped" : ""}" id="shop-claim-btn" ${canClaim ? "" : "disabled"}>
            ${canClaim ? "CLAIM" : "CLAIMED"}
          </button>
        </div>

        <div class="shop-tabs">
          <button type="button" class="${activeSubTab === "moves" ? "on" : ""}" id="st-moves">Bust Moves (${BUST_MOVES.length})</button>
          <button type="button" class="${activeSubTab === "frames" ? "on" : ""}" id="st-frames">Card Frames (${MUGSHOT_FRAMES.length})</button>
        </div>

        <ul class="shop-list" id="shop-list"></ul>
      </main>
    `;

    root.querySelector("#st-moves")?.addEventListener("click", () => {
      playTap();
      activeSubTab = "moves";
      draw();
    });
    root.querySelector("#st-frames")?.addEventListener("click", () => {
      playTap();
      activeSubTab = "frames";
      draw();
    });
    root.querySelector("#shop-claim-btn")?.addEventListener("click", () => {
      if (claimDailyBonus()) {
        playUnlock();
        app.toast("Claimed +50 Coins & +20 Diamonds!");
        draw();
      }
    });

    const listEl = root.querySelector("#shop-list");
    if (activeSubTab === "moves") {
      renderBustMoves(listEl, profile, app, draw);
    } else {
      renderFrames(listEl, profile, app, draw);
    }
  };

  draw();
}

function renderBustMoves(listEl, profile, app, redraw) {
  listEl.innerHTML = BUST_MOVES.map((m) => {
    const owned = m.unlock === "free" || profile.ownedBusts.includes(m.id);
    const equipped = profile.equippedBust === m.id;
    const tagCls = owned ? "free" : m.unlock === "coins" ? "coins" : "diamonds";
    const tagTxt = owned ? "Owned" : m.unlock === "coins" ? `${m.price} Coins` : `${m.price} Diamonds`;

    let btnHtml = "";
    if (equipped) {
      btnHtml = `<button type="button" class="shop-act is-equipped" disabled>EQUIPPED</button>`;
    } else if (owned) {
      btnHtml = `<button type="button" class="shop-act" data-equip-move="${m.id}">EQUIP</button>`;
    } else if (m.unlock === "coins") {
      btnHtml = `<button type="button" class="shop-act is-buy-coins" data-buy-move="${m.id}"><i class="coin-dot"></i> ${m.price}</button>`;
    } else {
      btnHtml = `<button type="button" class="shop-act is-buy-diamonds" data-buy-move="${m.id}"><i class="diamond-dot"></i> ${m.price}</button>`;
    }

    return `
      <li class="shop-item">
        <button type="button" class="shop-thumb" data-preview-move="${m.id}" aria-label="Preview ${m.name}">
          ${renderOddballSvg(profile.avatar, { size: 46, mood: "busted" })}
          <span class="shop-play-dot">▶</span>
        </button>
        <div class="shop-info">
          <strong>${m.name}</strong>
          <small>${m.line}</small>
          <span class="shop-tag ${tagCls}">${tagTxt}</span>
        </div>
        ${btnHtml}
      </li>
    `;
  }).join("");

  listEl.querySelectorAll("[data-preview-move]").forEach((btn) =>
    btn.addEventListener("click", () => {
      playBustMoveOverlay({
        moveId: btn.dataset.previewMove,
        runnerName: profile.name || "Vanshi",
        seekerName: "Seeker",
        avatar: profile.avatar,
        isPreview: true,
        durationMs: 2800,
      });
    })
  );

  listEl.querySelectorAll("[data-equip-move]").forEach((btn) =>
    btn.addEventListener("click", () => {
      updateProfile((p) => { p.equippedBust = btn.dataset.equipMove; });
      playTap();
      app.toast("Bust Move equipped!");
      redraw();
    })
  );

  listEl.querySelectorAll("[data-buy-move]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const m = BUST_MOVES.find((x) => x.id === btn.dataset.buyMove);
      if (!m) return;
      const p = loadProfile();
      if (m.unlock === "coins" && p.coins < m.price) {
        app.toast(`Need ${m.price} Coins — play a round to earn more!`, "warn");
        return;
      }
      if (m.unlock === "diamonds" && p.diamonds < m.price) {
        app.toast(`Need ${m.price} Diamonds — win rounds or claim daily drop!`, "warn");
        return;
      }
      updateProfile((prof) => {
        if (m.unlock === "coins") prof.coins -= m.price;
        else prof.diamonds -= m.price;
        prof.ownedBusts.push(m.id);
        prof.equippedBust = m.id;
      });
      playUnlock();
      app.toast(`Unlocked & equipped ${m.name}!`);
      redraw();
    })
  );
}

function renderFrames(listEl, profile, app, redraw) {
  listEl.innerHTML = MUGSHOT_FRAMES.map((f) => {
    const unlocked = isFrameUnlocked(f, profile);
    const equipped = profile.equippedFrame === f.id;
    let tagCls = "free";
    let tagTxt = "Unlocked";
    if (!unlocked) {
      if (f.tier === "rank") { tagCls = "rank"; tagTxt = `Reach ${f.reqPoints} pts`; }
      else if (f.tier === "reward") { tagCls = "rank"; tagTxt = `Finish ${f.reqRounds} rounds`; }
      else if (f.tier === "coins") { tagCls = "coins"; tagTxt = `${f.price} Coins`; }
      else { tagCls = "diamonds"; tagTxt = `${f.price} Diamonds`; }
    }

    let btnHtml = "";
    if (equipped) {
      btnHtml = `<button type="button" class="shop-act is-equipped" disabled>EQUIPPED</button>`;
    } else if (unlocked) {
      btnHtml = `<button type="button" class="shop-act" data-equip-frame="${f.id}">EQUIP</button>`;
    } else if (f.tier === "coins") {
      btnHtml = `<button type="button" class="shop-act is-buy-coins" data-buy-frame="${f.id}"><i class="coin-dot"></i> ${f.price}</button>`;
    } else if (f.tier === "diamonds") {
      btnHtml = `<button type="button" class="shop-act is-buy-diamonds" data-buy-frame="${f.id}"><i class="diamond-dot"></i> ${f.price}</button>`;
    } else {
      btnHtml = `<button type="button" class="shop-act" data-preview-frame="${f.id}">VIEW</button>`;
    }

    return `
      <li class="shop-item">
        <button type="button" class="shop-thumb" data-preview-frame="${f.id}" aria-label="Preview ${f.name}">
          <canvas width="120" height="168" style="width:66px;height:90px;border-radius:7px" data-mini-frame="${f.id}"></canvas>
        </button>
        <div class="shop-info">
          <strong>${f.name}</strong>
          <small>${f.line}</small>
          <span class="shop-tag ${tagCls}">${tagTxt}</span>
        </div>
        ${btnHtml}
      </li>
    `;
  }).join("");

  // Draw static mini canvas previews
  listEl.querySelectorAll("[data-mini-frame]").forEach((cv) => {
    drawMugshotCard(cv, {
      frameId: cv.dataset.miniFrame,
      name: profile.name || "VANSHI",
      subtitle: "Preview",
      stamp: "BUSTED",
      t: 0.7,
    });
  });

  listEl.querySelectorAll("[data-preview-frame]").forEach((btn) =>
    btn.addEventListener("click", () => {
      playTap();
      const f = MUGSHOT_FRAMES.find((x) => x.id === btn.dataset.previewFrame);
      if (f) openFramePreviewModal(f, profile, app, redraw);
    })
  );

  listEl.querySelectorAll("[data-equip-frame]").forEach((btn) =>
    btn.addEventListener("click", () => {
      updateProfile((p) => { p.equippedFrame = btn.dataset.equipFrame; });
      playTap();
      app.toast("Mugshot Frame equipped!");
      redraw();
    })
  );

  listEl.querySelectorAll("[data-buy-frame]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const f = MUGSHOT_FRAMES.find((x) => x.id === btn.dataset.buyFrame);
      if (!f) return;
      buyFrame(f, app, redraw);
    })
  );
}

function buyFrame(f, app, redraw) {
  const p = loadProfile();
  if (f.tier === "coins" && p.coins < f.price) {
    app.toast(`Need ${f.price} Coins!`, "warn");
    return false;
  }
  if (f.tier === "diamonds" && p.diamonds < f.price) {
    app.toast(`Need ${f.price} Diamonds!`, "warn");
    return false;
  }
  updateProfile((prof) => {
    if (f.tier === "coins") prof.coins -= f.price;
    else prof.diamonds -= f.price;
    prof.ownedFrames.push(f.id);
    prof.equippedFrame = f.id;
  });
  playUnlock();
  app.toast(`Unlocked & equipped ${f.name} Frame!`);
  redraw();
  return true;
}

function openFramePreviewModal(frame, profile, app, redraw) {
  const unlocked = isFrameUnlocked(frame, profile);
  const equipped = profile.equippedFrame === frame.id;
  const modalRoot = document.getElementById("modal-root");

  modalRoot.innerHTML = `
    <div class="sheet-modal-backdrop center-modal" id="fp-back">
      <div class="sheet-modal" role="dialog" style="text-align:center">
        <div class="sheet-head">
          <h2>${frame.name}</h2>
          <button type="button" class="sheet-close" id="fp-close">✕</button>
        </div>
        <p class="small muted">${frame.line}</p>
        <div class="mug-stage">
          <div class="mug-glow"></div>
          <div class="mug-card-3d" id="fp-card"></div>
        </div>
        <p class="small muted">Drag across card to tilt in 3D</p>
        <div class="sheet-footer">
          ${
            equipped
              ? `<button type="button" class="cta" disabled>EQUIPPED</button>`
              : unlocked
              ? `<button type="button" class="cta" id="fp-equip">EQUIP FRAME</button>`
              : frame.tier === "coins" || frame.tier === "diamonds"
              ? `<button type="button" class="cta" id="fp-buy">UNLOCK · ${frame.price} ${frame.tier.toUpperCase()}</button>`
              : `<button type="button" class="cta outline" disabled>${frame.tier === "rank" ? `REACH ${frame.reqPoints} RANK PTS` : `FINISH ${frame.reqRounds} ROUNDS`}</button>`
          }
        </div>
      </div>
    </div>
  `;

  const photo = renderSyntheticMugshot({ name: profile.name || "Vanshi", avatar: profile.avatar }, "VNS-777");
  const cardCtrl = mountAnimatedMugshotCard(modalRoot.querySelector("#fp-card"), {
    photo,
    name: profile.name || "VANSHI",
    subtitle: "Caught by Seeker · Preview",
    caseNo: "VNS-777",
    stamp: "BUSTED",
    frameId: frame.id,
  });

  const close = () => {
    cardCtrl.destroy();
    modalRoot.innerHTML = "";
  };
  modalRoot.querySelector("#fp-close")?.addEventListener("click", close);
  modalRoot.querySelector("#fp-back")?.addEventListener("click", (e) => {
    if (e.target.id === "fp-back") close();
  });
  modalRoot.querySelector("#fp-equip")?.addEventListener("click", () => {
    updateProfile((p) => { p.equippedFrame = frame.id; });
    playTap();
    app.toast(`Equipped ${frame.name}!`);
    close();
    redraw();
  });
  modalRoot.querySelector("#fp-buy")?.addEventListener("click", () => {
    if (buyFrame(frame, app, redraw)) close();
  });
}

// Hide and Seek by Vanshi — 4-Step End-of-Round Celebration, Victory Selfie & Swipeable Mugshot Wall Deck

import { RANK_TIERS, MAX_RANK_POINTS, getRankInfo } from "../data.js";
import { loadProfile, recordRoundResult, saveMugshotToWall } from "../storage.js";
import { mountAnimatedMugshotCard } from "../mugshot-card.js";
import { renderOddballSvg, renderSyntheticMugshot } from "../oddball.js";
import { burstConfetti, playShutter, playTap, playVictory } from "../audio.js";

export function renderRecapScreen(root, app, snap) {
  const me = snap.me;
  const iWon = (snap.winnerIds || []).includes(me?.id);
  const myCatchRec = (snap.catches || []).find((c) => c.runnerId === me?.id);
  const escaped = iWon && !myCatchRec && me?.role === "runner";
  const hideSeconds = snap.startedAt && snap.endedAt ? Math.max(0, (snap.endedAt - snap.startedAt) / 1000) : 0;

  // Record round rewards once per endedAt timestamp!
  if (app.lastRecordedRound !== snap.endedAt) {
    app.lastRecordedRound = snap.endedAt;
    app.lastRoundRewards = recordRoundResult({
      caught: !!myCatchRec,
      catches: me?.catches || 0,
      escaped,
      hideSeconds,
      caughtByName: myCatchRec?.seekerName || null,
    });
    // Persist round catches to local My Mugshot Wall
    for (const c of snap.catches || []) {
      if (!c.optedOut) {
        saveMugshotToWall({
          id: c.id,
          caseNo: c.caseNo,
          runnerName: c.runnerName,
          seekerName: c.seekerName,
          runnerAvatar: c.runnerAvatar,
          frame: c.frame,
          photo: c.photo,
          stamp: "BUSTED",
          subtitle: `Caught by ${c.seekerName}`,
        });
      }
    }
    playVictory(iWon);
    if (iWon) burstConfetti(60);
  }

  let step = 0; // 0: Verdict, 1: Your Card & Victory Selfie, 2: Mugshot Deck, 3: Rank & Rematch
  let deckIdx = 0;
  let activeCardCtrl = null;

  const cleanupCard = () => {
    if (activeCardCtrl) {
      activeCardCtrl.destroy();
      activeCardCtrl = null;
    }
  };

  const draw = () => {
    cleanupCard();
    const curSnap = app.client.snap || snap;
    const profile = loadProfile();
    const rank = getRankInfo(profile.points);
    const rewards = app.lastRoundRewards || { earnedPoints: 1, earnedCoins: 15, earnedDiamonds: 4 };
    const winners = curSnap.players.filter((p) => (curSnap.winnerIds || []).includes(p.id));
    const topSeeker = [...curSnap.players].sort((a, b) => (b.catches || 0) - (a.catches || 0))[0];
    const visibleCatches = (curSnap.catches || []).filter((c) => !c.optedOut);
    const isHost = curSnap.me?.id === curSnap.hostId;

    const verdictText =
      curSnap.endReason === "all_caught"
        ? iWon
          ? "CASE CLOSED!"
          : "BUSTED!"
        : iWon
        ? "ESCAPED!"
        : "OUTRUN!";

    const verdictSub =
      curSnap.endReason === "all_caught"
        ? "Every runner was caught!"
        : curSnap.endReason === "last_runner"
        ? "Last runner survived the 40s Final Showdown!"
        : "Time ran out before everyone was caught!";

    root.innerHTML = `
      <main class="ej-screen${iWon ? " is-win" : ""}">
        <div class="ej-rays" aria-hidden="true"></div>

        <header class="ej-top">
          <button type="button" class="ghost-btn" id="ej-home-top" style="justify-self:start;min-height:38px;padding:4px 12px;font-size:.8rem">HOME</button>
          <div class="ej-dots">
            ${[0, 1, 2, 3].map((i) => `<i class="${i === step ? "on" : i < step ? "done" : ""}"></i>`).join("")}
          </div>
          <span></span>
        </header>

        <section class="ej-body" id="ej-body"></section>

        <footer class="ej-bar">
          ${step > 0 ? `<button type="button" class="ghost-btn" id="ej-prev" style="min-height:52px">BACK</button>` : ""}
          ${
            step < 3
              ? `<button type="button" class="cta" id="ej-next" style="flex:1;margin:0;min-height:52px">NEXT ›</button>`
              : `
                ${isHost ? `<button type="button" class="cta" id="ej-rematch" style="flex:1;margin:0;min-height:52px">PLAY AGAIN</button>` : ""}
                <button type="button" class="cta outline" id="ej-done" style="flex:1;margin:0;min-height:52px">SAFEHOUSE</button>
              `
          }
        </footer>
      </main>
    `;

    const body = root.querySelector("#ej-body");

    if (step === 0) {
      body.innerHTML = `
        <p class="ej-eyebrow">HIDE &amp; SEEK BY VANSHI · ROUND COMPLETE</p>
        <h1 class="ej-verdict">${verdictText}</h1>
        <p style="font:800 1.25rem/1.1 var(--display);text-transform:uppercase">${verdictSub}</p>
        <p class="small muted">Winners: <b style="color:var(--text)">${escapeHtml(winners.map((w) => w.name).join(", ") || "—")}</b></p>
        ${topSeeker && topSeeker.catches > 0 ? `<p class="small" style="color:var(--amber);font-weight:700">★ Top Seeker: ${escapeHtml(topSeeker.name)} (${topSeeker.catches} catches)</p>` : ""}
      `;
    } else if (step === 1) {
      const mySelfie = curSnap.selfies?.[me?.id];
      const cardPhoto = mySelfie || myCatchRec?.photo || renderSyntheticMugshot(me || { name: profile.name, avatar: profile.avatar }, "VNS-WIN");
      body.innerHTML = `
        <p class="ej-eyebrow">${iWon ? "YOUR WINNER CARD" : myCatchRec ? "YOUR MUGSHOT CARD" : "YOUR ROUND CARD"}</p>
        <div class="mug-stage">
          <div class="mug-glow"></div>
          <div class="mug-card-3d" id="ej-my-card"></div>
        </div>
        ${
          iWon
            ? `<button type="button" class="cta" id="ej-selfie-btn" style="max-width:300px;min-height:50px;font-size:1.25rem">📸 ${mySelfie ? "RETAKE" : "TAKE"} VICTORY SELFIE</button>`
            : ""
        }
        <button type="button" class="ghost-btn" id="ej-dl-mine">⬇ Save Card PNG</button>
      `;

      activeCardCtrl = mountAnimatedMugshotCard(body.querySelector("#ej-my-card"), {
        photo: cardPhoto,
        name: me?.name || profile.name || "VANSHI",
        subtitle: iWon ? "Round Winner!" : myCatchRec ? `Caught by ${myCatchRec.seekerName}` : "Survived the chase",
        caseNo: myCatchRec?.caseNo || "VNS-WIN",
        stamp: iWon ? (escaped ? "ESCAPED" : "WINNER") : myCatchRec ? "BUSTED" : "SAFE",
        frameId: profile.equippedFrame || "standard",
      });

      body.querySelector("#ej-dl-mine")?.addEventListener("click", () => {
        playTap();
        activeCardCtrl?.downloadPng(`vanshi-round-card.png`);
        app.toast("Saved your card PNG!");
      });

      body.querySelector("#ej-selfie-btn")?.addEventListener("click", () => {
        playTap();
        openSelfieCamera(app, (photo) => {
          saveMugshotToWall({
            id: `win-${Date.now()}`,
            caseNo: "VNS-WIN",
            runnerName: me?.name || profile.name,
            seekerName: "Victory",
            runnerAvatar: profile.avatar,
            frame: profile.equippedFrame,
            photo,
            stamp: "WINNER",
            subtitle: "Round Winner Selfie!",
          });
          draw();
        });
      });
    } else if (step === 2) {
      if (!visibleCatches.length) {
        body.innerHTML = `
          <p class="ej-eyebrow">ROUND MUGSHOT WALL</p>
          <h2>CLEAN ESCAPE!</h2>
          <p class="small muted">Nobody was caught this round — zero mugshots on the wall!</p>
        `;
      } else {
        deckIdx = deckIdx % visibleCatches.length;
        const curCard = visibleCatches[deckIdx];
        body.innerHTML = `
          <p class="ej-eyebrow">ROUND MUGSHOT WALL (${deckIdx + 1} / ${visibleCatches.length})</p>
          <div class="dk-wrap">
            <div class="mug-stage" style="padding:4px 0">
              <div class="mug-card-3d" id="ej-deck-card" style="width:min(66vw,246px)"></div>
            </div>
            <div class="row" style="gap:8px;width:100%;max-width:300px">
              <button type="button" class="ghost-btn" id="dk-prev" style="flex:1">‹ PREV</button>
              <button type="button" class="ghost-btn" id="dk-save" style="flex:1.2">⬇ PNG</button>
              <button type="button" class="ghost-btn" id="dk-next" style="flex:1">NEXT ›</button>
            </div>
            ${
              curCard.runnerId === me?.id
                ? `<button type="button" class="ghost-btn" id="dk-optout" style="font-size:.78rem;color:var(--coral)">Hide my mugshot from recap</button>`
                : ""
            }
          </div>
        `;

        activeCardCtrl = mountAnimatedMugshotCard(body.querySelector("#ej-deck-card"), {
          photo: curCard.photo,
          name: curCard.runnerName,
          subtitle: `Caught by ${curCard.seekerName}`,
          caseNo: curCard.caseNo,
          stamp: "BUSTED",
          frameId: curCard.frame || "standard",
        });

        body.querySelector("#dk-prev")?.addEventListener("click", () => {
          playTap();
          deckIdx = (deckIdx - 1 + visibleCatches.length) % visibleCatches.length;
          draw();
        });
        body.querySelector("#dk-next")?.addEventListener("click", () => {
          playTap();
          deckIdx = (deckIdx + 1) % visibleCatches.length;
          draw();
        });
        body.querySelector("#dk-save")?.addEventListener("click", () => {
          playTap();
          activeCardCtrl?.downloadPng(`mugshot-${curCard.runnerName.toLowerCase()}.png`);
          app.toast("Saved mugshot PNG!");
        });
        body.querySelector("#dk-optout")?.addEventListener("click", async () => {
          playTap();
          await app.client.toggleOptOut(curCard.id);
          draw();
        });
      }
    } else if (step === 3) {
      body.innerHTML = `
        <p class="ej-eyebrow">YOU EARNED</p>
        <h2 style="font-size:2.3rem;color:var(--lime)">+${rewards.earnedPoints} RANK PTS</h2>
        <div class="ej-row"><i>+1</i><div><b>Round Played</b><br/><span class="small muted">Every finished round counts</span></div></div>
        ${me?.catches ? `<div class="ej-row"><i>+${me.catches * 2}</i><div><b>${me.catches} Catch${me.catches > 1 ? "es" : ""}</b><br/><span class="small muted">+2 pts per confirmed bust</span></div></div>` : ""}
        ${escaped ? `<div class="ej-row"><i>+3</i><div><b>Escaped Alive!</b><br/><span class="small muted">Runner survival bonus</span></div></div>` : ""}
        <div class="row" style="gap:10px;margin-top:4px">
          <span class="wallet-pill"><i class="coin-dot"></i> +${rewards.earnedCoins} Coins</span>
          <span class="wallet-pill is-diamond"><i class="diamond-dot"></i> +${rewards.earnedDiamonds} Diamonds</span>
        </div>

        <div class="rt-road" style="width:100%;margin:6px 0 0">
          <div class="rt-road-line">
            <i class="rt-road-fill" style="width:${rank.pct}%"></i>
            ${RANK_TIERS.map(
              (t) => `<span class="rt-stop rt-stop-${t.key}${profile.points >= t.min ? " is-on" : ""}" style="left:${(t.min / MAX_RANK_POINTS) * 100}%"><em>${t.name}</em></span>`
            ).join("")}
            <span class="rt-rider" style="left:${rank.pct}%">
              <span class="rt-rider-face">${renderOddballSvg(profile.avatar, { size: 28, mood: "runner" })}</span>
            </span>
          </div>
          <span class="rt-road-foot">
            <span><b>${rank.points}</b> total pts · ${rank.name}</span>
            <span class="rt-road-next">${rank.next ? `<b>${rank.toNext}</b> to ${rank.next.name}` : "<b>GOLD RANK</b>"}</span>
          </span>
        </div>
      `;
    }

    root.querySelector("#ej-home-top")?.addEventListener("click", async () => {
      cleanupCard();
      await app.leaveRoom();
    });
    root.querySelector("#ej-prev")?.addEventListener("click", () => {
      playTap();
      step = Math.max(0, step - 1);
      draw();
    });
    root.querySelector("#ej-next")?.addEventListener("click", () => {
      playTap();
      step = Math.min(3, step + 1);
      draw();
    });
    root.querySelector("#ej-rematch")?.addEventListener("click", async () => {
      playTap();
      cleanupCard();
      await app.client.rematch();
    });
    root.querySelector("#ej-done")?.addEventListener("click", async () => {
      playTap();
      cleanupCard();
      await app.leaveRoom();
    });
  };

  draw();
  return { destroy: cleanupCard };
}

function openSelfieCamera(app, onCaptured) {
  const modalRoot = document.getElementById("modal-root");
  let stream = null;
  const stop = () => {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
  };

  modalRoot.innerHTML = `
    <div class="camera-overlay">
      <div class="cam-view is-mirror" id="sf-stage">
        <video id="sf-video" autoplay playsinline muted></video>
        <div class="cam-finder">
          <i class="cam-cn tl"></i><i class="cam-cn tr"></i>
          <i class="cam-cn bl"></i><i class="cam-cn br"></i>
          <span class="cam-case-tag">VICTORY SELFIE</span>
        </div>
      </div>
      <div class="cam-bar">
        <button type="button" class="ghost-btn" id="sf-cancel">CANCEL</button>
        <button type="button" class="shutter" id="sf-snap" aria-label="Snap Victory Selfie"></button>
        <span></span>
      </div>
    </div>
  `;

  const video = modalRoot.querySelector("#sf-video");
  if (navigator.mediaDevices?.getUserMedia) {
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "user" }, audio: false })
      .then((s) => {
        stream = s;
        if (video) video.srcObject = s;
      })
      .catch(() => {});
  }

  modalRoot.querySelector("#sf-cancel")?.addEventListener("click", () => {
    stop();
    modalRoot.innerHTML = "";
  });

  modalRoot.querySelector("#sf-snap")?.addEventListener("click", async () => {
    playShutter();
    let photo = null;
    if (video && video.videoWidth > 0) {
      const cv = document.createElement("canvas");
      cv.width = 480;
      cv.height = 600;
      const ctx = cv.getContext("2d");
      ctx.translate(480, 0);
      ctx.scale(-1, 1);
      const scale = Math.max(480 / video.videoWidth, 600 / video.videoHeight);
      const w = video.videoWidth * scale;
      const h = video.videoHeight * scale;
      ctx.drawImage(video, (480 - w) / 2, (600 - h) / 2, w, h);
      photo = cv.toDataURL("image/jpeg", 0.84);
    } else {
      const p = loadProfile();
      photo = renderSyntheticMugshot({ name: p.name || "WINNER", avatar: p.avatar }, "VNS-WIN");
    }
    stop();
    modalRoot.innerHTML = "";
    await app.client.saveSelfie(photo);
    app.toast("Victory selfie saved!");
    if (onCaptured) onCaptured(photo);
  });
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

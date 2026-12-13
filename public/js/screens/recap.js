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
      const hasTrails = curSnap.trails && Object.values(curSnap.trails).some((pts) => pts && pts.length >= 2);
      const variantLabel = curSnap.settings?.variant === "manhunt" ? "CLASSIC MANHUNT" : "INFECTED";
      body.innerHTML = `
        <p class="ej-eyebrow">HIDE &amp; SEEK BY VANSHI · ${variantLabel}</p>
        <h1 class="ej-verdict">${verdictText}</h1>
        <p style="font:800 1.25rem/1.1 var(--display);text-transform:uppercase">${verdictSub}</p>
        <p class="small muted">Winners: <b style="color:var(--text)">${escapeHtml(winners.map((w) => w.name).join(", ") || "—")}</b></p>
        ${topSeeker && topSeeker.catches > 0 ? `<p class="small" style="color:var(--amber);font-weight:700">★ Top Seeker MVP: ${escapeHtml(topSeeker.name)} (${topSeeker.catches} catches)</p>` : ""}
        <div class="row wrap" style="justify-content:center;gap:8px;margin-top:6px">
          ${hasTrails ? `<button type="button" class="chip on" id="ej-replay-btn">🎬 ROUTE REPLAY</button>` : ""}
          <button type="button" class="chip" id="ej-poster-btn" style="border-color:var(--cyan);color:var(--cyan)">🖼️ STORY POSTER (9:16)</button>
        </div>
      `;
      body.querySelector("#ej-replay-btn")?.addEventListener("click", () => {
        playTap();
        openRouteReplayModal(curSnap);
      });
      body.querySelector("#ej-poster-btn")?.addEventListener("click", () => {
        playTap();
        downloadStoryPoster(curSnap, app, verdictText, verdictSub, winners, topSeeker);
      });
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
        subtitle: iWon ? "Round Winner!" : myCatchRec ? `Caught by ${myCatchRec.seekerName}${myCatchRec.catchDistM != null ? ` (${myCatchRec.catchDistM}m)` : ""}` : "Survived the chase",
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
          subtitle: `Caught by ${curCard.seekerName}${curCard.catchDistM != null ? ` · ${curCard.catchDistM}m` : ""}`,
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
          curCard.optedOut = true;
          try {
            await app.client.toggleOptOut(curCard.id);
          } catch {}
          app.toast("Hid your mugshot from recap");
          draw();
        });
      }
    } else if (step === 3) {
      const hasTrails = curSnap.trails && Object.values(curSnap.trails).some((pts) => pts && pts.length >= 2);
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

        <div class="row wrap" style="justify-content:center;gap:8px;margin-top:6px">
          ${hasTrails ? `<button type="button" class="chip on" id="ej-replay-end">🎬 STREET ROUTE REPLAY</button>` : ""}
          <button type="button" class="chip" id="ej-poster-end" style="border-color:var(--cyan);color:var(--cyan)">🖼️ SHARE STORY POSTER</button>
        </div>

        <div class="rt-road" style="width:100%;margin:6px 0 0">
          <div class="rt-road-line">
            <i class="rt-road-fill" style="width:${rank.pct}%"></i>
            ${RANK_TIERS.map(
              (t) => `<span class="rt-stop rt-stop-${t.key}${profile.points >= t.min ? " is-on" : ""}" style="left:${(t.min / MAX_RANK_POINTS) * 100}%"><em>${t.name}</em></span>`
            ).join("")}
            <span class="rt-rider" style="left:${Math.max(4, Math.min(96, rank.pct))}%">
              <span class="rt-rider-face">${renderOddballSvg(profile.avatar, { size: 28, mood: "runner" })}</span>
            </span>
          </div>
          <span class="rt-road-foot">
            <span><b>${rank.points}</b> total pts · ${rank.name}</span>
            <span class="rt-road-next">${rank.next ? `<b>${rank.toNext}</b> to ${rank.next.name}` : "<b>GOLD RANK</b>"}</span>
          </span>
        </div>
      `;
      body.querySelector("#ej-replay-end")?.addEventListener("click", () => {
        playTap();
        openRouteReplayModal(curSnap);
      });
      body.querySelector("#ej-poster-end")?.addEventListener("click", () => {
        playTap();
        downloadStoryPoster(curSnap, app, verdictText, verdictSub, winners, topSeeker);
      });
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

function rrect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

// ==================== Post-Round Animated Street Route Replay ====================
function openRouteReplayModal(snap) {
  const modalRoot = document.getElementById("modal-root");
  const trails = snap.trails || {};
  const startT = snap.startedAt || Date.now() - 60000;
  const endT = Math.max(startT + 1000, snap.endedAt || Date.now());
  const center = snap.center || { lat: 28.6139, lng: 77.209 };
  const radius = Math.max(80, snap.settings?.radius_m || 200);
  const cosLat = Math.max(0.05, Math.cos((center.lat * Math.PI) / 180));

  // Part 33: Auto-fit canvas bounds to include BOTH Safe Zone and farthest trail point!
  let maxDistM = radius * 1.15;
  for (const pts of Object.values(trails)) {
    for (const pt of pts || []) {
      const dx = (pt.lng - center.lng) * 111320 * cosLat;
      const dy = (pt.lat - center.lat) * 111320;
      const d = Math.hypot(dx, dy);
      if (d * 1.12 > maxDistM && d < 5000) maxDistM = d * 1.12;
    }
  }
  const scale = 142 / maxDistM;

  modalRoot.innerHTML = `
    <div class="sheet-modal-backdrop center-modal" id="rp-back">
      <div class="sheet-modal" role="dialog" style="text-align:center">
        <div class="sheet-head">
          <h2>🎬 ROUTE REPLAY</h2>
          <button type="button" class="sheet-close" id="rp-close">✕</button>
        </div>
        <p class="small muted">Watch how everyone ran, juked &amp; got busted! (Lime = Runner, Coral = Seeker)</p>
        <canvas id="rp-cv" width="340" height="340" style="width:100%;max-width:340px;aspect-ratio:1/1;border-radius:16px;background:#0a1019;border:2px solid var(--line);margin:8px auto 0;display:block"></canvas>
        <div class="row" style="gap:8px;margin-top:8px">
          <button type="button" class="chip on" id="rp-play" style="min-width:74px">⏸ PAUSE</button>
          <input type="range" id="rp-scrub" min="0" max="1000" value="0" style="flex:1" />
          <button type="button" class="chip" id="rp-spd">2x</button>
        </div>
      </div>
    </div>
  `;

  const cv = modalRoot.querySelector("#rp-cv");
  const ctx = cv.getContext("2d");
  const scrub = modalRoot.querySelector("#rp-scrub");
  const playBtn = modalRoot.querySelector("#rp-play");
  const spdBtn = modalRoot.querySelector("#rp-spd");

  let prog = 0;
  let playing = true;
  let speed = 2;
  let raf = null;

  const toXY = (loc) => {
    const dx = (loc.lng - center.lng) * 111320 * cosLat;
    const dy = (loc.lat - center.lat) * 111320;
    return { x: 170 + dx * scale, y: 170 - dy * scale };
  };

  const renderFrame = () => {
    const curT = startT + prog * (endT - startT);
    ctx.clearRect(0, 0, 340, 340);
    ctx.fillStyle = "#0a1019";
    ctx.fillRect(0, 0, 340, 340);

    // Subtle radar grid
    ctx.strokeStyle = "#182334";
    ctx.lineWidth = 1;
    for (let g = 34; g < 340; g += 34) {
      ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, 340); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(340, g); ctx.stroke();
    }

    // Outer & shrinking zone ring
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(170, 170, radius * scale, 0, Math.PI * 2); ctx.stroke();

    const curRad = radius * (1 - prog * 0.72);
    ctx.strokeStyle = "#c8f963";
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(170, 170, Math.max(10, curRad * scale), 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    // Player trails up to curT with smooth 60fps linear interpolation!
    for (const p of snap.players || []) {
      const allPts = trails[p.id] || [];
      if (!allPts.length) continue;
      let lastIdx = -1;
      for (let i = 0; i < allPts.length; i++) {
        if (allPts[i].t <= curT) lastIdx = i;
        else break;
      }
      if (lastIdx < 0) continue;

      for (let i = 1; i <= lastIdx; i++) {
        const a = toXY(allPts[i - 1]);
        const b = toXY(allPts[i]);
        ctx.strokeStyle = allPts[i].role === "seeker" ? "#ff5a4e" : "#c8f963";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      let headLoc = allPts[lastIdx];
      if (lastIdx + 1 < allPts.length) {
        const nextPt = allPts[lastIdx + 1];
        const span = Math.max(1, nextPt.t - headLoc.t);
        const f = Math.max(0, Math.min(1, (curT - headLoc.t) / span));
        const interp = {
          lat: headLoc.lat + (nextPt.lat - headLoc.lat) * f,
          lng: headLoc.lng + (nextPt.lng - headLoc.lng) * f,
          role: headLoc.role,
        };
        const a = toXY(headLoc);
        const b = toXY(interp);
        ctx.strokeStyle = headLoc.role === "seeker" ? "#ff5a4e" : "#c8f963";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        headLoc = interp;
      }

      const hp = toXY(headLoc);
      ctx.fillStyle = headLoc.role === "seeker" ? "#ff5a4e" : "#c8f963";
      ctx.beginPath(); ctx.arc(hp.x, hp.y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#0a0e14"; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#f2f5f8";
      ctx.fillText(p.name, hp.x, hp.y - 10);
    }

    // Catch burst markers
    for (const c of snap.catches || []) {
      if (c.loc && c.at <= curT) {
        const cp = toXY(c.loc);
        ctx.font = "16px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("📸", cp.x, cp.y + 6);
      }
    }

    // Timestamp pill
    const sec = Math.round((curT - startT) / 1000);
    ctx.fillStyle = "rgba(10,14,20,0.82)";
    ctx.fillRect(10, 10, 82, 24);
    ctx.fillStyle = "#c8f963";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`T+ ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`, 18, 26);
  };

  let lastFrame = performance.now();
  const loop = (now) => {
    if (!cv.isConnected) return;
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    if (playing && !document.hidden) {
      prog += dt * 0.08 * speed;
      if (prog >= 1) prog = 0;
      scrub.value = String(Math.round(prog * 1000));
    }
    if (!document.hidden) renderFrame();
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  const close = () => { if (raf) cancelAnimationFrame(raf); modalRoot.innerHTML = ""; };
  modalRoot.querySelector("#rp-close")?.addEventListener("click", close);
  modalRoot.querySelector("#rp-back")?.addEventListener("click", (e) => { if (e.target.id === "rp-back") close(); });
  playBtn?.addEventListener("click", () => {
    playing = !playing;
    playBtn.textContent = playing ? "⏸ PAUSE" : "▶ PLAY";
  });
  spdBtn?.addEventListener("click", () => {
    speed = speed === 1 ? 2 : speed === 2 ? 4 : 1;
    spdBtn.textContent = `${speed}x`;
  });
  scrub?.addEventListener("input", () => {
    prog = Number(scrub.value) / 1000;
    renderFrame();
  });
}

// ==================== 1-Tap 9:16 WhatsApp / Insta Story Recap Poster ====================
function downloadStoryPoster(snap, app, verdictText, verdictSub, winners, topSeeker) {
  const cv = document.createElement("canvas");
  cv.width = 720;
  cv.height = 1280;
  const ctx = cv.getContext("2d");

  // Night radar backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, 1280);
  bg.addColorStop(0, "#0a0f1d");
  bg.addColorStop(0.5, "#111a2b");
  bg.addColorStop(1, "#090d14");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 720, 1280);

  // Subtle concentric radar rings
  ctx.strokeStyle = "rgba(200,249,99,0.08)";
  ctx.lineWidth = 2;
  for (let r = 120; r <= 540; r += 105) {
    ctx.beginPath(); ctx.arc(360, 460, r, 0, Math.PI * 2); ctx.stroke();
  }

  // Brand Header
  ctx.textAlign = "center";
  ctx.fillStyle = "#c8f963";
  ctx.font = "900 28px sans-serif";
  ctx.fillText("HIDE & SEEK BY VANSHI", 360, 92);
  ctx.fillStyle = "#9aa8ba";
  ctx.font = "700 20px sans-serif";
  const modeTag = snap.settings?.variant === "manhunt" ? "CLASSIC MANHUNT" : "INFECTED";
  ctx.fillText(`LOBBY ${snap.code || "SOLO"}  ·  ${modeTag}  ·  ${new Date().toLocaleDateString()}`, 360, 130);

  // Big Verdict Stamp
  ctx.save();
  ctx.translate(360, 250);
  ctx.rotate(-0.07);
  ctx.strokeStyle = snap.endReason === "all_caught" ? "#ff5a4e" : "#c8f963";
  ctx.lineWidth = 10;
  ctx.strokeRect(-250, -64, 500, 128);
  ctx.fillStyle = snap.endReason === "all_caught" ? "#ff5a4e" : "#c8f963";
  ctx.font = "900 76px sans-serif";
  ctx.fillText(verdictText, 0, 26);
  ctx.restore();

  ctx.fillStyle = "#f2f5f8";
  ctx.font = "700 26px sans-serif";
  ctx.fillText(verdictSub, 360, 376);

  // Finish drawing after optional best catch photo loads
  const finish = (photoImg) => {
    // Photo / Showcase card (Part 34: rrect polyfill works on ALL Android WebViews!)
    ctx.fillStyle = "#16202e";
    ctx.strokeStyle = "#c8f963";
    ctx.lineWidth = 4;
    rrect(ctx, 110, 420, 500, 390, 24);
    ctx.fill();
    ctx.stroke();

    if (photoImg) {
      ctx.save();
      rrect(ctx, 126, 436, 468, 300, 16);
      ctx.clip();
      const sc = Math.max(468 / photoImg.width, 300 / photoImg.height);
      const dw = photoImg.width * sc;
      const dh = photoImg.height * sc;
      ctx.drawImage(photoImg, 126 + (468 - dw) / 2, 436 + (300 - dh) / 2, dw, dh);
      ctx.restore();
      const c0 = (snap.catches || []).find((x) => !x.optedOut && x.photo);
      ctx.fillStyle = "#c8f963";
      ctx.font = "800 24px sans-serif";
      ctx.fillText(c0 ? `BEST BUST: ${c0.runnerName.toUpperCase()} BY ${c0.seekerName.toUpperCase()}` : "SQUAD SNAPSHOT", 360, 782);
    } else {
      ctx.fillStyle = "#c8f963";
      ctx.font = "900 44px sans-serif";
      ctx.fillText("🏆 WINNERS 🏆", 360, 580);
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 36px sans-serif";
      ctx.fillText((winners.map((w) => w.name).join(", ") || "CREW").slice(0, 28), 360, 650);
    }

    // Squad Stats Box
    ctx.fillStyle = "#121923";
    ctx.strokeStyle = "#2c3746";
    ctx.lineWidth = 2;
    rrect(ctx, 70, 850, 580, 270, 20);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = "#c8f963";
    ctx.font = "800 22px sans-serif";
    ctx.fillText("SQUAD SCOREBOARD", 104, 898);

    const rows = [...(snap.players || [])].sort((a, b) => (b.catches || 0) - (a.catches || 0)).slice(0, 5);
    rows.forEach((p, idx) => {
      const y = 946 + idx * 36;
      const isWin = (snap.winnerIds || []).includes(p.id);
      ctx.fillStyle = isWin ? "#c8f963" : "#f2f5f8";
      ctx.font = "700 22px sans-serif";
      ctx.fillText(`${isWin ? "★ " : ""}${p.name}`, 104, y);
      ctx.textAlign = "right";
      ctx.fillStyle = p.catches > 0 ? "#ffb800" : "#9aa8ba";
      ctx.fillText(p.catches > 0 ? `${p.catches} catch${p.catches > 1 ? "es" : ""}` : p.caught ? "Busted" : "Escaped!", 616, y);
      ctx.textAlign = "left";
    });

    ctx.textAlign = "center";
    ctx.fillStyle = "#9aa8ba";
    ctx.font = "700 20px sans-serif";
    ctx.fillText("Play free IRL: hide-and-seek-by-vanshi.onrender.com", 360, 1210);

    const dataUrl = cv.toDataURL("image/png");
    const fname = `vanshi-story-${(snap.code || "solo").toLowerCase()}.png`;
    if (window.VanshiNative && typeof window.VanshiNative.savePng === "function") {
      window.VanshiNative.savePng(dataUrl, fname);
      app.toast("🖼️ Saved 9:16 Story Poster to Downloads!");
    } else {
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = fname;
      a.click();
      app.toast("🖼️ Downloaded 9:16 Story Poster PNG!");
    }
  };

  const bestCatch = (snap.catches || []).find((c) => !c.optedOut && c.photo);
  const selfieSrc = Object.values(snap.selfies || {})[0];
  const src = bestCatch?.photo || selfieSrc;
  if (src) {
    const img = new Image();
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = src;
  } else {
    finish(null);
  }
}

function openSelfieCamera(app, onCaptured) {
  const modalRoot = document.getElementById("modal-root");
  const profile = loadProfile();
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

  const showFallback = () => {
    const st = modalRoot.querySelector("#sf-stage");
    if (st) {
      st.classList.remove("is-mirror");
      st.innerHTML = `<div style="text-align:center;padding:24px;display:grid;gap:12px;justify-items:center">${renderOddballSvg(profile.avatar, { size: 124, mood: "runner" })}<p class="small muted">Front camera unavailable — tap the Shutter button below to generate a Winner Oddball card!</p></div>`;
    }
  };

  const video = modalRoot.querySelector("#sf-video");
  if (navigator.mediaDevices?.getUserMedia) {
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "user" }, audio: false })
      .then((s) => {
        if (!document.getElementById("sf-video")) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (video) video.srcObject = s;
      })
      .catch(showFallback);
  } else {
    showFallback();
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
      photo = renderSyntheticMugshot({ name: profile.name || "WINNER", avatar: profile.avatar }, "VNS-WIN");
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

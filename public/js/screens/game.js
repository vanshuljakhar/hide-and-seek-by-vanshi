// Hide and Seek by Vanshi — Live Game Screen (Map, HUD, Sonar, Radar Missiles, Catch Camera, Claims, Feed)

import { GameMapView } from "../map-view.js";
import { distanceMeters, bearingDeg, offsetMeters } from "../engine.js";
import { renderOddballSvg, renderSyntheticMugshot } from "../oddball.js";
import { playBustMoveOverlay } from "../bust-fx.js";
import { loadProfile } from "../storage.js";
import {
  playBlinkPing,
  playMissileLaunch,
  playShutter,
  playSonar,
  playTap,
} from "../audio.js";

function fmtClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export class GameScreenController {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.mapView = null;
    this.lastSnap = null;
    this.seenCatches = new Set();
    this.lastBlinkIdx = 0;
    this.lastSonarAt = 0;
    this.openedClues = new Set();
    this.activeSheet = null; // "feed" | "players" | null
    this.unreadEvents = 0;
    this.lastEventCount = 0;
    this.tickTimer = null;
    this._mount();
  }

  _mount() {
    const profile = loadProfile();
    this.root.innerHTML = `
      <main class="game-screen" id="gs-root">
        <div class="map-layer" id="gs-map"></div>
        <button type="button" class="map-mode-pill" id="gs-map-toggle">🗺️ Switch Map</button>
        <div class="hud" id="gs-hud"></div>
      </main>
    `;

    const mapEl = this.root.querySelector("#gs-map");
    this.mapView = new GameMapView(mapEl, {
      preferTactical: profile.prefs.mapMode === "tactical" || this.app.client.mode === "solo",
      onTapMove: (loc) => {
        if (this.app.client.mode === "solo" || this.app.client.manualMove) {
          this.app.client.pushLocation(loc);
        }
      },
      onTapPickup: (pickupId) => this._handlePickupTap(pickupId),
    });

    this._syncToggleLabel();
    this.root.querySelector("#gs-map-toggle")?.addEventListener("click", () => {
      playTap();
      const next = this.mapView.mode === "leaflet" ? "tactical" : "leaflet";
      this.mapView.setMode(next);
      this._syncToggleLabel();
    });

    // 250ms smooth HUD clock refresh
    this.tickTimer = setInterval(() => {
      if (this.lastSnap) this._renderHud(this.lastSnap);
    }, 250);
  }

  _syncToggleLabel() {
    const btn = this.root.querySelector("#gs-map-toggle");
    if (!btn || !this.mapView) return;
    const tip = this.app.client.mode === "solo" ? " · Tap map to walk" : "";
    btn.textContent = this.mapView.mode === "leaflet" ? `🛰️ Live Map${tip}` : `📡 Tactical Radar${tip}`;
  }

  update(snap) {
    this.lastSnap = snap;
    if (this.mapView) this.mapView.update(snap);

    // Trigger Blink SFX
    if (snap.blink?.active && snap.blink.index !== this.lastBlinkIdx) {
      this.lastBlinkIdx = snap.blink.index;
      playBlinkPing();
    }

    // Trigger Sonar SFX
    if (snap.sonarPulse && snap.sonarPulse.at !== this.lastSonarAt) {
      this.lastSonarAt = snap.sonarPulse.at;
      playSonar();
    }

    // Trigger Bust Move Slam for new catches!
    for (const c of snap.catches || []) {
      if (!this.seenCatches.has(c.id)) {
        this.seenCatches.add(c.id);
        playBustMoveOverlay({
          moveId: c.bustMove || "drop",
          runnerName: c.runnerName,
          seekerName: c.seekerName,
          photo: c.photo,
          avatar: c.runnerAvatar,
          durationMs: 2600,
        });
      }
    }

    // Track unread events
    if (snap.events.length > this.lastEventCount) {
      if (this.activeSheet !== "feed" && this.lastEventCount > 0) {
        this.unreadEvents += snap.events.length - this.lastEventCount;
      }
      this.lastEventCount = snap.events.length;
    }

    this._renderHud(snap);
    this._syncClaimOverlay(snap);
  }

  _moveStep(dxM, dyM) {
    const me = this.lastSnap?.me;
    if (!me?.loc) return;
    this.app.client.manualMove = true;
    this.app.client.pushLocation(offsetMeters(me.loc, dxM, dyM));
  }

  _handlePickupTap(pickupId) {
    const snap = this.lastSnap;
    const me = snap?.me;
    if (!me || me.role !== "seeker") return;
    const pk = snap.powers?.pickups?.find((x) => x.id === pickupId);
    if (!pk) return;
    const dist = me.loc ? Math.round(distanceMeters(me.loc, pk.loc)) : 0;
    const closeEnough = this.app.client.mode === "solo" ? dist <= 55 : dist <= 40;
    if (!closeEnough) {
      this.app.toast(`Get closer to the 🚀 Missile (${dist}m away)!`, "warn");
      return;
    }
    playTap();
    this.app.client.collectPickup(pickupId);
    this.app.toast("🚀 Tactical Missile collected! Tap the missile button to launch!");
  }

  _renderHud(snap) {
    const gsRoot = this.root.querySelector("#gs-root");
    const hud = this.root.querySelector("#gs-hud");
    if (!gsRoot || !hud || !snap.me) return;

    const now = Date.now();
    const me = snap.me;
    const isSeeker = me.role === "seeker";
    const inHeadstart = snap.huntAt && now < snap.huntAt;
    const isStunned = isSeeker && me.activeAt && now < me.activeAt;
    const runners = snap.players.filter((p) => p.role === "runner" && !p.ghost);
    const blinkActive = !!snap.blink?.active;
    const outsideZone =
      !isSeeker && !me.ghost && me.loc && snap.circle && distanceMeters(me.loc, snap.circle.center) > snap.circle.radius;

    gsRoot.classList.toggle("is-blinking", blinkActive);
    gsRoot.classList.toggle("is-danger", !!outsideZone);

    // Nearby catchable runners for seeker
    const catchRange = snap.settings?.catch_max_m || 35;
    const nearbyRunners = isSeeker && !inHeadstart && !isStunned && !me.ghost
      ? runners.filter((r) => r.loc && me.loc && distanceMeters(me.loc, r.loc) <= catchRange)
      : [];

    // Status message
    let statusText = isSeeker ? "Hunt the runners!" : "Stay hidden & move between blinks!";
    let statusTone = isSeeker ? "hunt" : "go";
    if (inHeadstart) {
      statusText = isSeeker ? "Head start — wait for countdown!" : "RUN! Find a hiding spot fast!";
      statusTone = isSeeker ? "blink" : "go";
    } else if (snap.finalAt) {
      statusText = `FINAL SHOWDOWN! Catch ${runners[0]?.name || "last runner"}!`;
      statusTone = "danger";
    } else if (snap.sonarPulse) {
      statusText = `🔊 SONAR! ${snap.sonarPulse.byName} pinged all runners!`;
      statusTone = "blink";
    } else if (blinkActive) {
      statusText = "👁 BLINK LIVE — Runners visible on radar!";
      statusTone = "blink";
    } else if (isStunned) {
      statusText = `Joined Seekers! Active in ${Math.ceil((me.activeAt - now) / 1000)}s`;
      statusTone = "blink";
    }

    const blinkSecs = blinkActive
      ? Math.max(0, Math.ceil((snap.blink.endsAt - now) / 1000))
      : snap.blink?.nextAt
      ? Math.max(0, Math.ceil((snap.blink.nextAt - now) / 1000))
      : 0;

    const finalSecs = snap.finalEndsAt ? Math.max(0, Math.ceil((snap.finalEndsAt - now) / 1000)) : null;
    const distToZone = outsideZone ? Math.round(distanceMeters(me.loc, snap.circle.center) - snap.circle.radius) : 0;
    const arrowDeg = outsideZone ? Math.round(bearingDeg(me.loc, snap.circle.center)) : 0;
    const carried = snap.powers?.carried || 0;

    hud.innerHTML = `
      ${snap.finalAt ? `<div class="hud-final-glow" aria-hidden="true"></div>` : ""}

      <div class="hud-role${isSeeker ? " is-seeker" : ""}">
        <i></i>
        <span>${me.ghost ? "OUT" : isSeeker ? "SEEKER" : "RUNNER"}</span>
      </div>

      <div class="hud-clockbox">
        <span class="hud-clock-num">${fmtClock(inHeadstart ? snap.huntAt - now : (snap.endsAt || now) - now)}</span>
        <span class="hud-clock-sub">${inHeadstart ? "HEAD START" : `${runners.length} RUNNER${runners.length === 1 ? "" : "S"} LEFT`}</span>
      </div>

      <div class="hud-blinkcol">
        <div class="hud-blink-ico${blinkActive ? " is-live" : ""}">👁</div>
        <span class="hud-blink-pill${blinkActive ? " is-live" : ""}">${blinkActive ? `LIVE ${blinkSecs}s` : `${blinkSecs}s`}</span>
      </div>

      <div class="hud-stack">
        <div class="hud-status ${statusTone}">${escapeHtml(statusText)}</div>
        ${finalSecs !== null ? `<div class="hud-final-num">${finalSecs}</div>` : ""}
      </div>

      ${
        outsideZone
          ? `
            <div class="zone-return">
              <span style="display:inline-block;font-size:1.7rem;transform:rotate(${arrowDeg}deg)">⬆</span>
              <div>
                <b>GET BACK INSIDE! (${distToZone}m)</b>
                <small>HP draining outside the safe ring</small>
              </div>
            </div>
          `
          : ""
      }

      ${
        snap.circle
          ? `
            <div class="hud-zone${snap.circle.shrinking ? " is-shrinking" : ""}">
              <div>
                <small>${snap.circle.shrinking ? "SHRINKING" : "SAFE ZONE"}</small>
                <b>${Math.round(snap.circle.radius)}m</b>
              </div>
            </div>
          `
          : ""
      }

      ${
        this.app.client.mode === "solo" || this.app.client.manualMove
          ? `
            <div class="hud-dpad">
              <span></span><button type="button" data-mv="0,18">▲</button><span></span>
              <button type="button" data-mv="-18,0">◀</button><button type="button" id="hud-dpad-c">●</button><button type="button" data-mv="18,0">▶</button>
              <span></span><button type="button" data-mv="0,-18">▼</button><span></span>
            </div>
          `
          : ""
      }

      <div class="hud-badge${isSeeker ? " is-seeker" : me.health < 40 ? " is-low" : ""}" style="--p:${Math.round(me.health)}%">
        <span>
          <b>${isSeeker ? runners.length : Math.round(me.health)}</b>
          <small>${isSeeker ? "LEFT" : "HP"}</small>
        </span>
      </div>

      ${
        isSeeker && !me.ghost
          ? `
            <div class="hud-actions">
              ${
                snap.powers?.on
                  ? `
                    <button type="button" class="hud-round-btn is-nuke" id="hud-missile" ${carried < 1 || inHeadstart || isStunned ? "disabled" : ""} title="Tactical Radar Missile">
                      🚀<span class="hud-round-count">${carried}</span>
                    </button>
                  `
                  : ""
              }
              <button type="button" class="hud-round-btn" id="hud-sonar" ${me.sonar < 1 || inHeadstart || isStunned ? "disabled" : ""} title="Trigger Sonar">
                📡<span class="hud-round-count">${me.sonar}</span>
              </button>
              <button type="button" class="hud-catch" id="hud-catch" ${!nearbyRunners.length ? "disabled" : ""}>
                ${inHeadstart ? `WAIT ${Math.ceil((snap.huntAt - now) / 1000)}s` : isStunned ? `STUN ${Math.ceil((me.activeAt - now) / 1000)}s` : nearbyRunners.length ? `📸 CATCH (${nearbyRunners.length})` : "GET CLOSER"}
              </button>
            </div>
          `
          : ""
      }

      <div class="hud-controls">
        <button type="button" class="hud-btn" id="hud-center" title="Recenter map">◎</button>
        <button type="button" class="hud-btn" id="hud-feed" title="Feed & Crew Chat">
          💬${this.unreadEvents ? `<span class="hud-count">${this.unreadEvents}</span>` : ""}
        </button>
        <button type="button" class="hud-btn" id="hud-players" title="Players & Leave">👥</button>
      </div>
    `;

    // Wire HUD events
    hud.querySelectorAll("[data-mv]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const [dx, dy] = btn.dataset.mv.split(",").map(Number);
        this._moveStep(dx, dy);
      })
    );
    hud.querySelector("#hud-dpad-c")?.addEventListener("click", () => this.mapView?.recenter());
    hud.querySelector("#hud-center")?.addEventListener("click", () => {
      playTap();
      this.mapView?.recenter();
    });
    hud.querySelector("#hud-sonar")?.addEventListener("click", async () => {
      try {
        await this.app.client.triggerSonar();
      } catch (e) {
        this.app.toast(e.message, "warn");
      }
    });
    hud.querySelector("#hud-missile")?.addEventListener("click", () => {
      playTap();
      this._openMissileRadar(snap);
    });
    hud.querySelector("#hud-catch")?.addEventListener("click", () => {
      playTap();
      this._openCatchCamera(snap, nearbyRunners);
    });
    hud.querySelector("#hud-feed")?.addEventListener("click", () => {
      playTap();
      this.unreadEvents = 0;
      this.activeSheet = "feed";
      this._openFeedSheet(snap);
    });
    hud.querySelector("#hud-players")?.addEventListener("click", () => {
      playTap();
      this.activeSheet = "players";
      this._openPlayersSheet(snap);
    });
  }

  _openMissileRadar(snap) {
    const runners = snap.players.filter((p) => p.role === "runner" && !p.ghost && p.loc);
    let pickedId = runners[0]?.id || null;
    let timeLeft = 15;
    const modalRoot = document.getElementById("modal-root");
    const origin = snap.circle?.center || snap.center;
    const rad = Math.max(80, snap.circle?.radius || 200);

    const draw = () => {
      modalRoot.innerHTML = `
        <div class="sheet-modal-backdrop center-modal" id="rd-back">
          <div class="sheet-modal radar-card" role="dialog">
            <div class="row between" style="width:100%">
              <h2 style="color:var(--coral)">TACTICAL RADAR</h2>
              <span style="padding:4px 10px;border-radius:99px;border:2px solid var(--coral);font-weight:800">${timeLeft}s</span>
            </div>
            <p class="small muted">Lock onto a runner and fire! Deals -35 HP &amp; reveals their live position.</p>
            <div class="radar-scope">
              <svg width="260" height="260" viewBox="0 0 260 260">
                <circle cx="130" cy="130" r="126" fill="#0b1118" stroke="#ff5a4e" stroke-width="2.5"/>
                <circle cx="130" cy="130" r="84" fill="none" stroke="rgba(255,90,78,.28)" stroke-width="1"/>
                <circle cx="130" cy="130" r="42" fill="none" stroke="rgba(255,90,78,.28)" stroke-width="1"/>
                <line x1="130" y1="4" x2="130" y2="256" stroke="rgba(255,90,78,.25)"/>
                <line x1="4" y1="130" x2="256" y2="130" stroke="rgba(255,90,78,.25)"/>
                <g class="radar-sweep">
                  <path d="M130 130 L130 4 A126 126 0 0 1 218 42 Z" fill="rgba(255,90,78,.24)"/>
                </g>
                <circle cx="130" cy="130" r="5" fill="#fff" stroke="#ff5a4e" stroke-width="3"/>
              </svg>
              ${runners
                .map((r) => {
                  const cosLat = Math.max(0.05, Math.cos((origin.lat * Math.PI) / 180));
                  const dx = ((r.loc.lng - origin.lng) * 111320 * cosLat) / (rad * 1.15);
                  const dy = ((r.loc.lat - origin.lat) * 111320) / (rad * 1.15);
                  const x = Math.max(24, Math.min(236, 130 + dx * 105));
                  const y = Math.max(24, Math.min(236, 130 - dy * 105));
                  const on = pickedId === r.id;
                  return `
                    <button type="button" class="radar-dot${on ? " is-picked" : ""}" data-rtarget="${r.id}" style="left:${x}px;top:${y}px">
                      ${renderOddballSvg(r.avatar, { size: 32, mood: "runner" })}
                      <span>${on ? "🎯 " : ""}${escapeHtml(r.name)}</span>
                    </button>
                  `;
                })
                .join("")}
            </div>
            <div class="row" style="width:100%;gap:8px">
              <button type="button" class="ghost-btn" id="rd-cancel" style="flex:1">CANCEL</button>
              <button type="button" class="cta danger" id="rd-fire" style="flex:2;min-height:50px;margin:0" ${pickedId ? "" : "disabled"}>🚀 FIRE STRIKE</button>
            </div>
          </div>
        </div>
      `;

      modalRoot.querySelector("#rd-cancel")?.addEventListener("click", close);
      modalRoot.querySelectorAll("[data-rtarget]").forEach((b) =>
        b.addEventListener("click", () => {
          playTap();
          pickedId = b.dataset.rtarget;
          draw();
        })
      );
      modalRoot.querySelector("#rd-fire")?.addEventListener("click", async () => {
        if (!pickedId) return;
        playMissileLaunch();
        close();
        await this.app.client.fireMissile(pickedId);
        this.app.toast("🚀 Tactical Strike launched!");
      });
    };

    const iv = setInterval(() => {
      timeLeft -= 1;
      if (timeLeft <= 0) close();
      else draw();
    }, 1000);

    const close = () => {
      clearInterval(iv);
      modalRoot.innerHTML = "";
    };
    draw();
  }

  _openCatchCamera(snap, nearbyRunners) {
    const modalRoot = document.getElementById("modal-root");
    let stream = null;
    let snappedPhoto = null;
    let selectedId = nearbyRunners[0]?.id || "";
    const caseNo = `VNS-${String((snap.catches?.length || 0) + 1).padStart(3, "0")}`;

    const stopCam = () => {
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
    };

    const renderLive = () => {
      modalRoot.innerHTML = `
        <div class="camera-overlay">
          <div class="cam-view" id="cam-stage">
            <video id="cam-video" autoplay playsinline muted></video>
            <div class="cam-finder">
              <i class="cam-cn tl"></i><i class="cam-cn tr"></i>
              <i class="cam-cn bl"></i><i class="cam-cn br"></i>
              <span class="cam-case-tag">CASE ${caseNo}</span>
            </div>
          </div>
          <div class="cam-bar">
            <button type="button" class="ghost-btn" id="cam-cancel">CANCEL</button>
            <button type="button" class="shutter" id="cam-snap" aria-label="Take Mugshot"></button>
            <button type="button" class="ghost-btn" id="cam-synth" style="font-size:.78rem">QUICK SNAP</button>
          </div>
        </div>
      `;

      const video = modalRoot.querySelector("#cam-video");
      if (navigator.mediaDevices?.getUserMedia) {
        navigator.mediaDevices
          .getUserMedia({ video: { facingMode: "environment" }, audio: false })
          .then((s) => {
            stream = s;
            if (video) video.srcObject = s;
          })
          .catch(() => {
            const st = modalRoot.querySelector("#cam-stage");
            if (st) {
              st.innerHTML = `
                <div style="text-align:center;padding:24px;display:grid;gap:12px;justify-items:center">
                  ${renderOddballSvg(nearbyRunners[0]?.avatar, { size: 120, mood: "busted" })}
                  <p class="small muted">Camera unavailable — tap Shutter or Quick Snap to capture a lineup mugshot!</p>
                </div>
              `;
            }
          });
      }

      modalRoot.querySelector("#cam-cancel")?.addEventListener("click", () => {
        stopCam();
        modalRoot.innerHTML = "";
      });

      const captureAndPick = (forceSynth = false) => {
        playShutter();
        if (!forceSynth && video && video.videoWidth > 0) {
          const cv = document.createElement("canvas");
          cv.width = 480;
          cv.height = 600;
          const ctx = cv.getContext("2d");
          const scale = Math.max(480 / video.videoWidth, 600 / video.videoHeight);
          const w = video.videoWidth * scale;
          const h = video.videoHeight * scale;
          ctx.drawImage(video, (480 - w) / 2, (600 - h) / 2, w, h);
          snappedPhoto = cv.toDataURL("image/jpeg", 0.82);
        } else {
          const r = nearbyRunners.find((x) => x.id === selectedId) || nearbyRunners[0];
          snappedPhoto = renderSyntheticMugshot(r || { name: "Runner" }, caseNo);
        }
        stopCam();
        renderConfirm();
      };

      modalRoot.querySelector("#cam-snap")?.addEventListener("click", () => captureAndPick(false));
      modalRoot.querySelector("#cam-synth")?.addEventListener("click", () => captureAndPick(true));
    };

    const renderConfirm = () => {
      modalRoot.innerHTML = `
        <div class="sheet-modal-backdrop" id="ck-back">
          <div class="sheet-modal" role="dialog">
            <div class="sheet-grip"></div>
            <div class="sheet-head">
              <h2>WHO DID YOU CATCH?</h2>
              <button type="button" class="sheet-close" id="ck-close">✕</button>
            </div>
            <div class="sheet-scroll">
              <img src="${snappedPhoto}" alt="Mugshot preview" style="width:100%;max-height:240px;object-fit:cover;border-radius:14px;background:#000" />
              <div style="display:grid;gap:8px;margin-top:4px">
                ${nearbyRunners
                  .map((r) => {
                    const dist = snap.me?.loc && r.loc ? `${Math.round(distanceMeters(snap.me.loc, r.loc))}m` : "";
                    return `
                      <button type="button" class="prof-card" data-pick-runner="${r.id}" style="padding:10px;border-color:${selectedId === r.id ? "var(--coral)" : "var(--line)"}">
                        ${renderOddballSvg(r.avatar, { size: 40, mood: "busted" })}
                        <strong style="font:800 1.25rem var(--display);text-transform:uppercase">${escapeHtml(r.name)}</strong>
                        <span class="small muted" style="margin-left:auto">${dist}</span>
                      </button>
                    `;
                  })
                  .join("")}
              </div>
            </div>
            <div class="sheet-footer">
              <div class="row" style="gap:8px">
                <button type="button" class="cta outline" id="ck-retake" style="flex:1;min-height:52px">RETAKE</button>
                <button type="button" class="cta danger" id="ck-send" style="flex:1.5;min-height:52px" ${selectedId ? "" : "disabled"}>BUST 'EM!</button>
              </div>
            </div>
          </div>
        </div>
      `;

      modalRoot.querySelector("#ck-close")?.addEventListener("click", () => (modalRoot.innerHTML = ""));
      modalRoot.querySelector("#ck-retake")?.addEventListener("click", renderLive);
      modalRoot.querySelectorAll("[data-pick-runner]").forEach((b) =>
        b.addEventListener("click", () => {
          playTap();
          selectedId = b.dataset.pickRunner;
          renderConfirm();
        })
      );
      modalRoot.querySelector("#ck-send")?.addEventListener("click", async () => {
        if (!selectedId) return;
        modalRoot.innerHTML = "";
        try {
          await this.app.client.submitClaim(selectedId, snappedPhoto);
        } catch (e) {
          this.app.toast(e.message, "danger");
        }
      });
    };

    renderLive();
  }

  _syncClaimOverlay(snap) {
    const myPending = (snap.claims || []).find((c) => c.runnerId === snap.me?.id);
    const existing = document.getElementById("claim-overlay-el");
    if (!myPending) {
      if (existing) existing.remove();
      return;
    }
    const leftMs = Math.max(0, myPending.expiresAt - Date.now());
    const pct = Math.min(100, (leftMs / 10000) * 100);
    const canDispute = (snap.me?.disputesLeft || 0) > 0;

    if (!existing) {
      const wrap = document.createElement("div");
      wrap.id = "claim-overlay-el";
      wrap.className = "claim-backdrop";
      wrap.innerHTML = `
        <div class="claim-card">
          <h2 style="color:var(--coral)">CAUGHT BY ${escapeHtml(myPending.seekerName)}?</h2>
          ${myPending.photo ? `<img class="claim-photo" src="${myPending.photo}" alt="Claim photo"/>` : ""}
          <div class="claim-bar"><i id="clm-bar-fill" style="width:${pct}%"></i><b id="clm-bar-txt">Auto-accepting in ${Math.ceil(leftMs / 1000)}s</b></div>
          <div class="row" style="gap:10px">
            <button type="button" class="cta danger" id="clm-dispute" style="flex:1;min-height:52px;font-size:1.1rem" ${canDispute ? "" : "disabled"}>
              ${canDispute ? "DISPUTE (1 LEFT)" : "NO DISPUTES"}
            </button>
            <button type="button" class="cta" id="clm-accept" style="flex:1;min-height:52px;font-size:1.2rem">ACCEPT BUST</button>
          </div>
        </div>
      `;
      document.body.appendChild(wrap);
      wrap.querySelector("#clm-accept")?.addEventListener("click", () => {
        playTap();
        this.app.client.resolveClaim(myPending.id, "accept");
        wrap.remove();
      });
      wrap.querySelector("#clm-dispute")?.addEventListener("click", () => {
        playTap();
        this.app.client.resolveClaim(myPending.id, "dispute");
        wrap.remove();
      });
    } else {
      const fill = existing.querySelector("#clm-bar-fill");
      const txt = existing.querySelector("#clm-bar-txt");
      if (fill) fill.style.width = `${pct}%`;
      if (txt) txt.textContent = `Auto-accepting in ${Math.ceil(leftMs / 1000)}s`;
    }
  }

  _openFeedSheet(snap) {
    const modalRoot = document.getElementById("modal-root");
    const render = (cur) => {
      const items = [...(cur.events || [])].reverse();
      modalRoot.innerHTML = `
        <div class="sheet-modal-backdrop" id="fd-back">
          <div class="sheet-modal" role="dialog">
            <div class="sheet-grip"></div>
            <div class="sheet-head">
              <h2>GAME FEED &amp; CREW CHAT</h2>
              <button type="button" class="sheet-close" id="fd-close">✕</button>
            </div>
            <div class="sheet-scroll feed-list">
              ${items
                .map((ev) => {
                  const t = new Date(ev.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                  if (ev.kind === "clue" && ev.cluePhoto) {
                    const viewed = this.openedClues.has(ev.clueId);
                    return `
                      <div class="feed-item k-clue">
                        <time>${t}</time>
                        <b>${escapeHtml(ev.senderName || "Player")}</b> sent a 1-time Clue Photo:
                        <div style="margin-top:6px">
                          <button type="button" class="chip${viewed ? "" : " on"}" data-clue="${ev.clueId}" ${viewed ? "disabled" : ""}>
                            ${viewed ? "✓ Clue Viewed" : "👁 Tap to View Clue (1x)"}
                          </button>
                        </div>
                      </div>
                    `;
                  }
                  return `
                    <div class="feed-item k-${ev.kind}">
                      <time>${t}</time>
                      ${ev.kind === "chat" ? `<b>${escapeHtml(ev.senderName)}:</b> ` : ""}${escapeHtml(ev.message)}
                    </div>
                  `;
                })
                .join("")}
            </div>
            <div class="sheet-footer">
              <form id="fd-form" class="row" style="gap:8px">
                <input id="fd-input" type="text" maxlength="200" placeholder="Message your round crew…" style="min-height:46px" />
                <label class="ghost-btn" style="display:grid;place-items:center;cursor:pointer;flex:none;padding:0 12px" title="Send 1-time Clue Photo">
                  📷
                  <input type="file" accept="image/*" capture="environment" id="fd-clue-file" style="display:none" />
                </label>
                <button type="submit" class="cta" style="width:auto;min-height:46px;margin:0;padding:0 16px;font-size:1.1rem">SEND</button>
              </form>
            </div>
          </div>
        </div>
      `;

      const close = () => {
        this.activeSheet = null;
        modalRoot.innerHTML = "";
      };
      modalRoot.querySelector("#fd-close")?.addEventListener("click", close);
      modalRoot.querySelector("#fd-back")?.addEventListener("click", (e) => {
        if (e.target.id === "fd-back") close();
      });

      modalRoot.querySelector("#fd-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = modalRoot.querySelector("#fd-input");
        const txt = input.value.trim();
        if (!txt) return;
        input.value = "";
        await this.app.client.sendChat(txt);
        render(this.lastSnap);
      });

      modalRoot.querySelector("#fd-clue-file")?.addEventListener("change", (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
          await this.app.client.sendChat("Sent a 1-time Clue Photo", reader.result);
          render(this.lastSnap);
        };
        reader.readAsDataURL(file);
      });

      modalRoot.querySelectorAll("[data-clue]").forEach((btn) =>
        btn.addEventListener("click", () => {
          const ev = items.find((x) => x.clueId === btn.dataset.clue);
          if (!ev) return;
          this.openedClues.add(ev.clueId);
          this._showOneTimeClue(ev.cluePhoto, () => render(this.lastSnap));
        })
      );
    };
    render(snap);
  }

  _showOneTimeClue(src, onDone) {
    const overlay = document.createElement("div");
    overlay.className = "claim-backdrop";
    overlay.innerHTML = `
      <div class="claim-card" style="text-align:center">
        <h2>1-TIME CLUE PHOTO</h2>
        <img src="${src}" style="width:100%;max-height:60dvh;object-fit:contain;border-radius:12px" />
        <p class="small muted">Once closed, this clue photo disappears!</p>
        <button type="button" class="cta" id="clue-ok">CLOSE CLUE</button>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector("#clue-ok").addEventListener("click", () => {
      overlay.remove();
      if (onDone) onDone();
    });
  }

  _openPlayersSheet(snap) {
    const modalRoot = document.getElementById("modal-root");
    modalRoot.innerHTML = `
      <div class="sheet-modal-backdrop" id="pl-back">
        <div class="sheet-modal" role="dialog">
          <div class="sheet-grip"></div>
          <div class="sheet-head">
            <h2>CREW (${snap.players.length})</h2>
            <button type="button" class="sheet-close" id="pl-close">✕</button>
          </div>
          <div class="sheet-scroll">
            ${snap.players
              .map(
                (p) => `
                  <div class="prof-card" style="padding:10px">
                    ${renderOddballSvg(p.avatar, { size: 42, mood: p.role === "seeker" ? "seeker" : "runner" })}
                    <div style="flex:1">
                      <strong style="font:800 1.2rem var(--display);text-transform:uppercase">${escapeHtml(p.name)}${p.id === snap.me?.id ? " (YOU)" : ""}</strong>
                      <div class="small muted">${p.ghost ? "Eliminated" : p.role === "seeker" ? `Seeker · ${p.catches} catches` : `Runner · ${Math.round(p.health)} HP`}</div>
                    </div>
                    <span class="shop-tag ${p.role === "seeker" ? "diamonds" : "free"}" style="background:${p.role === "seeker" ? "#3a1b1b" : "#24331a"};color:${p.role === "seeker" ? "var(--coral)" : "var(--lime)"}">${p.role.toUpperCase()}</span>
                  </div>
                `
              )
              .join("")}
          </div>
          <div class="sheet-footer">
            <button type="button" class="cta danger" id="pl-leave">LEAVE ROUND</button>
          </div>
        </div>
      </div>
    `;

    const close = () => {
      this.activeSheet = null;
      modalRoot.innerHTML = "";
    };
    modalRoot.querySelector("#pl-close")?.addEventListener("click", close);
    modalRoot.querySelector("#pl-back")?.addEventListener("click", (e) => {
      if (e.target.id === "pl-back") close();
    });
    modalRoot.querySelector("#pl-leave")?.addEventListener("click", async () => {
      close();
      await this.app.leaveRoom();
    });
  }

  destroy() {
    clearInterval(this.tickTimer);
    if (this.mapView) this.mapView.destroy();
    const clm = document.getElementById("claim-overlay-el");
    if (clm) clm.remove();
  }
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

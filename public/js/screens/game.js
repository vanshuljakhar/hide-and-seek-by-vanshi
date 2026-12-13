// Hide and Seek by Vanshi — Optimized 60fps Persistent-DOM Live Game Screen
// Includes: Hold-to-Walk D-Pad, Hot/Cold Seeker Proximity, Runner Ghost Cloak & Decoy Ping, Quick Signals, Radar Missiles, Catch Camera & Claims

import { AUDIO_TAUNTS, POWER_CRATES, QUICK_SIGNALS } from "../data.js";
import { GameMapView } from "../map-view.js";
import { bearingDeg, distanceMeters, offsetMeters } from "../engine.js";
import { renderOddballSvg, renderSyntheticMugshot } from "../oddball.js";
import { playBustMoveOverlay } from "../bust-fx.js";
import { loadProfile } from "../storage.js";
import {
  playBlinkPing,
  playCratePickup,
  playDecoyDrop,
  playGhostCloak,
  playMissileLaunch,
  playShutter,
  playSonar,
  playTap,
  playTaunt,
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
    this.lastTauntId = null;
    this.openedClues = new Set();
    this.activeSheet = null;
    this.unreadEvents = 0;
    this.lastEventCount = 0;
    this.nearbyRunners = [];
    this.holdMoveTimer = null;
    this.tickTimer = null;
    this.activeCamCleanup = null;
    this.activeModalCleanup = null;
    this.lastClaimId = null;
    this.showedTapHint = false;
    this.lastCenterTapAt = 0;
    this.els = {};
    this._mount();
  }

  _mount() {
    const profile = loadProfile();
    this.root.innerHTML = `
      <main class="game-screen" id="gs-root">
        <div class="map-layer" id="gs-map"></div>
        <div id="h-smoke-veil" style="display:none;position:absolute;inset:0;z-index:8;pointer-events:none;background:radial-gradient(circle at 50% 45%, rgba(118,98,168,0.58), rgba(14,12,24,0.82));backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);place-items:center;text-align:center">
          <div style="padding:14px 20px;border-radius:18px;background:var(--glass-strong);border:1.5px solid var(--violet);box-shadow:var(--shadow-float)">
            <div style="font:900 1.45rem/1 var(--display);color:var(--violet);letter-spacing:.06em">💨 SMOKE BOMB ACTIVE!</div>
            <div class="small muted" id="h-smoke-sec" style="margin-top:4px">Radar jammed for 8s…</div>
          </div>
        </div>
        <div class="map-pills-bar">
          <button type="button" class="map-mode-pill" id="gs-map-toggle" style="position:static">🗺️ Streets</button>
          <button type="button" class="map-mode-pill" id="gs-gps-pill" style="position:static;border-color:var(--lime);color:var(--lime)">🛰️ GPS</button>
        </div>

        <div class="hud" id="gs-hud">
          <div class="hud-final-glow" id="h-final-glow" style="display:none" aria-hidden="true"></div>

          <div class="hud-role" id="h-role"><i></i><span id="h-role-txt">RUNNER</span></div>

          <div class="hud-clockbox">
            <span class="hud-clock-num" id="h-clock">0:00</span>
            <span class="hud-clock-sub" id="h-clock-sub">READY</span>
          </div>

          <div class="hud-blinkcol">
            <div class="hud-blink-ico" id="h-blink-ico">👁</div>
            <span class="hud-blink-pill" id="h-blink-pill">15s</span>
          </div>

          <div class="hud-stack">
            <div class="hud-status" id="h-status">Get ready…</div>
            <div class="hud-status" id="h-prox" style="display:none;padding:4px 12px;font-size:.82rem"></div>
            <div class="hud-final-num" id="h-final-num" style="display:none"></div>
          </div>

          <div class="zone-return" id="h-zret" style="display:none">
            <span id="h-zret-arr" style="display:inline-block;font-size:1.7rem;transition:transform 0.14s linear">⬆</span>
            <div>
              <b id="h-zret-txt">GET BACK INSIDE!</b>
              <small>HP draining outside the safe ring</small>
            </div>
          </div>

          <div class="hud-zone" id="h-zone" style="display:none">
            <div>
              <small id="h-zone-lbl">SAFE ZONE</small>
              <b id="h-zone-rad">180m</b>
            </div>
          </div>

          <div class="hud-dpad" id="h-dpad" style="display:none">
            <span></span><button type="button" data-mv="0,12">▲</button><span></span>
            <button type="button" data-mv="-12,0">◀</button><button type="button" id="h-dpad-c">●</button><button type="button" data-mv="12,0">▶</button>
            <span></span><button type="button" data-mv="0,-12">▼</button><span></span>
          </div>

          <div class="hud-badge" id="h-badge" style="--p:100%">
            <span>
              <b id="h-badge-val">100</b>
              <small id="h-badge-lbl">HP</small>
            </span>
          </div>

          <!-- Seeker Action Stack -->
          <div class="hud-actions" id="h-seeker-acts" style="display:none">
            <button type="button" class="hud-round-btn is-nuke" id="h-missile" title="Tactical Radar Missile">
              🚀<span class="hud-round-count" id="h-missile-cnt">0</span>
            </button>
            <button type="button" class="hud-round-btn" id="h-sonar" title="Trigger Sonar">
              📡<span class="hud-round-count" id="h-sonar-cnt">1</span>
            </button>
            <button type="button" class="hud-catch" id="h-catch" disabled>GET CLOSER</button>
          </div>

          <!-- Runner Action Stack (Ghost Cloak + Decoy Ping!) -->
          <div class="hud-actions" id="h-runner-acts" style="display:none">
            <button type="button" class="hud-round-btn" id="h-decoy" style="border-color:var(--violet);color:var(--violet)" title="Drop Decoy Ping">
              🎭<span class="hud-round-count" id="h-decoy-cnt" style="background:var(--violet);color:#0a0e14">1</span>
            </button>
            <button type="button" class="hud-round-btn" id="h-cloak" style="border-color:var(--cyan);color:var(--cyan)" title="Activate Ghost Cloak">
              👻<span class="hud-round-count" id="h-cloak-cnt" style="background:var(--cyan);color:#0a0e14">1</span>
            </button>
          </div>

          <div class="hud-controls">
            <button type="button" class="hud-btn" id="h-taunt" title="Blast Audio Taunt">📣</button>
            <button type="button" class="hud-btn" id="h-center" title="Recenter (double-tap to fit zone)">◎</button>
            <button type="button" class="hud-btn" id="h-feed" title="Feed & Quick Signals">
              💬<span class="hud-count" id="h-unread" style="display:none">0</span>
            </button>
            <button type="button" class="hud-btn" id="h-players" title="Players & Leave">👥</button>
          </div>
        </div>
      </main>
    `;

    // Cache DOM refs once for zero-allocation 60fps updates
    const q = (id) => this.root.querySelector(id);
    this.els = {
      gsRoot: q("#gs-root"),
      smokeVeil: q("#h-smoke-veil"),
      smokeSec: q("#h-smoke-sec"),
      mapToggle: q("#gs-map-toggle"),
      gpsPill: q("#gs-gps-pill"),
      finalGlow: q("#h-final-glow"),
      role: q("#h-role"),
      roleTxt: q("#h-role-txt"),
      clock: q("#h-clock"),
      clockSub: q("#h-clock-sub"),
      blinkIco: q("#h-blink-ico"),
      blinkPill: q("#h-blink-pill"),
      status: q("#h-status"),
      prox: q("#h-prox"),
      finalNum: q("#h-final-num"),
      zret: q("#h-zret"),
      zretArr: q("#h-zret-arr"),
      zretTxt: q("#h-zret-txt"),
      zone: q("#h-zone"),
      zoneLbl: q("#h-zone-lbl"),
      zoneRad: q("#h-zone-rad"),
      dpad: q("#h-dpad"),
      badge: q("#h-badge"),
      badgeVal: q("#h-badge-val"),
      badgeLbl: q("#h-badge-lbl"),
      seekerActs: q("#h-seeker-acts"),
      missile: q("#h-missile"),
      missileCnt: q("#h-missile-cnt"),
      sonar: q("#h-sonar"),
      sonarCnt: q("#h-sonar-cnt"),
      catchBtn: q("#h-catch"),
      runnerActs: q("#h-runner-acts"),
      decoy: q("#h-decoy"),
      decoyCnt: q("#h-decoy-cnt"),
      cloak: q("#h-cloak"),
      cloakCnt: q("#h-cloak-cnt"),
      unread: q("#h-unread"),
    };

    // Always prefer real-world Live Street Map first (both Live Multiplayer AND Solo vs Bots!)
    this.mapView = new GameMapView(q("#gs-map"), {
      preferTactical: profile.prefs.mapMode === "tactical",
      getGpsAccuracy: () => (this.app.client.gpsState === "locked" ? this.app.client.gpsAccuracy : null),
      getCompassHeading: () => this.app.client.compassHeading,
      onTileOffline: () => {
        this.app.toast("Offline tiles? Tap 🗺️ Streets to switch to Offline Radar!", "warn");
      },
      onTapMove: (loc) => {
        if (this.app.client.manualMove) {
          this.app.client.pushLocation(loc);
        } else if (this.app.client.mode === "solo" && !this.showedTapHint) {
          this.showedTapHint = true;
          this.app.toast("Tip: Tap 🛰️ GPS pill at top to toggle Indoor D-Pad / tap-to-walk");
        }
      },
      onTapPickup: (pickupId) => this._handlePickupTap(pickupId),
    });

    // Part 2: Rotate compass cone directly without rebuilding map layers or markers!
    this.app.client.onCompass = (deg) => {
      this.mapView?.updateCompassHeading(deg);
    };

    this._syncToggleLabel();
    this.els.mapToggle?.addEventListener("click", () => {
      playTap();
      this.mapView.cycleMode();
      this._syncToggleLabel();
    });

    this.els.gpsPill?.addEventListener("click", () => {
      playTap();
      const c = this.app.client;
      if (c.gpsState === "denied" || c.gpsState === "error") {
        c.retryGps();
        this.app.toast("📡 Requesting live GPS lock…");
      } else if (c.mode === "solo") {
        c.manualMove = !c.manualMove;
        this.app.toast(c.manualMove ? "🎮 Indoor Test Mode: tap map or hold D-pad to walk" : "🛰️ Live GPS Walk ON — move outdoors to move your Oddball!");
        if (!c.manualMove && c.lastGps) c.pushLocation(c.lastGps);
      } else {
        c.retryGps();
        this.mapView?.recenter();
        this.app.toast(c.gpsState === "locked" ? `🛰️ Live GPS locked (±${c.gpsAccuracy || 5}m)!` : "📡 Locking your live GPS…");
      }
      this._syncToggleLabel();
    });

    // Smooth press-and-hold D-Pad walking!
    const stopHold = () => {
      if (this.holdMoveTimer) {
        clearInterval(this.holdMoveTimer);
        this.holdMoveTimer = null;
      }
    };
    this.root.querySelectorAll("[data-mv]").forEach((btn) => {
      const [dx, dy] = btn.dataset.mv.split(",").map(Number);
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        stopHold();
        this._moveStep(dx, dy);
        this.holdMoveTimer = setInterval(() => this._moveStep(dx, dy), 160);
      });
      btn.addEventListener("pointerup", stopHold);
      btn.addEventListener("pointercancel", stopHold);
      btn.addEventListener("pointerleave", stopHold);
    });
    q("#h-dpad-c")?.addEventListener("click", () => this.mapView?.recenter());
    q("#h-center")?.addEventListener("click", () => {
      playTap();
      const now = Date.now();
      if (now - this.lastCenterTapAt < 380) {
        this.lastCenterTapAt = 0;
        this.mapView?.fitZone();
        this.app.toast("🗺️ Fitted full Safe Zone");
      } else {
        this.lastCenterTapAt = now;
        this.mapView?.recenter();
      }
    });
    q("#h-taunt")?.addEventListener("click", () => { playTap(); this._openTauntSheet(); });

    this.els.sonar?.addEventListener("click", async () => {
      try { await this.app.client.triggerSonar(); } catch (e) { this.app.toast(e.message, "warn"); }
    });
    this.els.missile?.addEventListener("click", () => {
      playTap();
      if (this.lastSnap) this._openMissileRadar(this.lastSnap);
    });
    this.els.catchBtn?.addEventListener("click", () => {
      playTap();
      if (this.lastSnap && this.nearbyRunners.length) this._openCatchCamera(this.lastSnap, this.nearbyRunners);
    });
    this.els.cloak?.addEventListener("click", async () => {
      try {
        await this.app.client.triggerCloak();
        playGhostCloak();
        this.app.toast("👻 Ghost Cloak active! Hidden from blinks for 18s!");
      } catch (e) {
        this.app.toast(e.message, "warn");
      }
    });
    this.els.decoy?.addEventListener("click", async () => {
      try {
        await this.app.client.dropDecoy();
        playDecoyDrop();
        this.app.toast("🎭 Decoy Ping dropped! Run the other way!");
      } catch (e) {
        this.app.toast(e.message, "warn");
      }
    });

    q("#h-feed")?.addEventListener("click", () => {
      playTap();
      this.unreadEvents = 0;
      this.activeSheet = "feed";
      if (this.lastSnap) this._openFeedSheet(this.lastSnap);
    });
    q("#h-players")?.addEventListener("click", () => {
      playTap();
      this.activeSheet = "players";
      if (this.lastSnap) this._openPlayersSheet(this.lastSnap);
    });

    this.tickTimer = setInterval(() => {
      if (this.lastSnap && !document.hidden) this._updateHud(this.lastSnap);
    }, 250);
  }

  _syncToggleLabel() {
    if (this.els.mapToggle && this.mapView) {
      this.els.mapToggle.textContent =
        this.mapView.mode === "leaflet-streets"
          ? "🗺️ Streets"
          : this.mapView.mode === "leaflet-sat"
          ? "🛰️ Sat"
          : this.mapView.mode === "leaflet-dark"
          ? "🌙 Dark"
          : "📡 Radar";
    }
    if (this.els.gpsPill) {
      const c = this.app.client;
      if (c.manualMove) {
        this.els.gpsPill.textContent = "🎮 D-Pad";
        this.els.gpsPill.style.borderColor = "var(--cyan)";
        this.els.gpsPill.style.color = "var(--cyan)";
      } else if (c.gpsState === "locked") {
        const acc = c.gpsAccuracy ? ` ±${c.gpsAccuracy}m` : "";
        this.els.gpsPill.textContent = `🛰️ GPS${acc}`;
        this.els.gpsPill.style.borderColor = "var(--lime)";
        this.els.gpsPill.style.color = "var(--lime)";
      } else if (c.gpsState === "denied" || c.gpsState === "error") {
        this.els.gpsPill.textContent = "📍 Enable GPS";
        this.els.gpsPill.style.borderColor = "var(--coral)";
        this.els.gpsPill.style.color = "var(--coral)";
      } else {
        this.els.gpsPill.textContent = "⏳ GPS…";
        this.els.gpsPill.style.borderColor = "var(--amber)";
        this.els.gpsPill.style.color = "var(--amber)";
      }
    }
  }

  update(snap) {
    this.lastSnap = snap;
    if (this.mapView) this.mapView.update(snap);

    if (snap.blink?.active && snap.blink.index !== this.lastBlinkIdx) {
      this.lastBlinkIdx = snap.blink.index;
      playBlinkPing();
    }
    if (snap.sonarPulse && snap.sonarPulse.at !== this.lastSonarAt) {
      this.lastSonarAt = snap.sonarPulse.at;
      playSonar();
    }
    if (snap.taunt && snap.taunt.id !== this.lastTauntId) {
      this.lastTauntId = snap.taunt.id;
      playTaunt(snap.taunt.kind);
      const tMeta = AUDIO_TAUNTS.find((x) => x.id === snap.taunt.kind) || AUDIO_TAUNTS[0];
      this.app.toast(`${tMeta.icon} ${snap.taunt.byName} ${tMeta.line}`);
    }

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

    if (snap.events.length > this.lastEventCount) {
      if (this.activeSheet !== "feed" && this.lastEventCount > 0) {
        this.unreadEvents += snap.events.length - this.lastEventCount;
      }
      this.lastEventCount = snap.events.length;
      if (this.activeSheet === "feed") {
        this._refreshFeedIfOpen(snap);
      }
    }

    this._updateHud(snap);
    this._syncClaimOverlay(snap);
  }

  _moveStep(dxM, dyM) {
    const me = this.lastSnap?.me;
    if (!me?.loc) return;
    this.app.client.manualMove = true;
    this.app.client.pushLocation(offsetMeters(me.loc, dxM, dyM));
  }

  async _handlePickupTap(pickupId) {
    const snap = this.lastSnap;
    const me = snap?.me;
    if (!me || me.ghost) return;
    const pk = snap.powers?.pickups?.find((x) => x.id === pickupId);
    if (!pk) return;
    const meta = POWER_CRATES[pk.kind] || POWER_CRATES.missile;
    const dist = me.loc ? Math.round(distanceMeters(me.loc, pk.loc)) : 0;
    const closeEnough = this.app.client.mode === "solo" ? dist <= 55 : dist <= 45;
    if (!closeEnough) return this.app.toast(`Walk closer to grab ${meta.icon} ${meta.name} (${dist}m away)!`, "warn");
    try {
      await this.app.client.collectPickup(pickupId);
      playCratePickup(pk.kind);
      this.app.toast(`${meta.icon} ${meta.name} activated!`);
    } catch (e) {
      this.app.toast(e.message, "warn");
    }
  }

  _openTauntSheet() {
    const modalRoot = document.getElementById("modal-root");
    modalRoot.innerHTML = `
      <div class="sheet-modal-backdrop center-modal" id="tnt-back">
        <div class="sheet-modal" role="dialog" style="text-align:center">
          <div class="sheet-head"><h2>AUDIO TAUNTS</h2><button type="button" class="sheet-close" id="tnt-close">✕</button></div>
          <p class="small muted">Plays live on every friend's phone in your round!</p>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px">
            ${AUDIO_TAUNTS.map(
              (t) => `<button type="button" class="mode-card" data-taunt="${t.id}" style="min-height:76px;align-items:center;text-align:center"><b style="font-size:1.35rem">${t.icon} ${t.label}</b><small>Tap to blast!</small></button>`
            ).join("")}
          </div>
        </div>
      </div>
    `;
    const close = () => (modalRoot.innerHTML = "");
    modalRoot.querySelector("#tnt-close")?.addEventListener("click", close);
    modalRoot.querySelector("#tnt-back")?.addEventListener("click", (e) => { if (e.target.id === "tnt-back") close(); });
    modalRoot.querySelectorAll("[data-taunt]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        close();
        try { await this.app.client.sendTaunt(btn.dataset.taunt); } catch (e) { this.app.toast(e.message, "warn"); }
      })
    );
  }

  _updateHud(snap) {
    const e = this.els;
    const me = snap.me;
    if (!me || !e.gsRoot) return;

    const now = Date.now();
    const isSeeker = me.role === "seeker";
    const inHeadstart = snap.huntAt && now < snap.huntAt;
    const isStunned = isSeeker && me.activeAt && now < me.activeAt;
    const cloakedLeft = !isSeeker && me.cloakEndsAt && now < me.cloakEndsAt ? Math.ceil((me.cloakEndsAt - now) / 1000) : 0;
    const runners = snap.players.filter((p) => p.role === "runner" && !p.ghost);
    const blinkActive = !!snap.blink?.active;
    const outsideZone = !isSeeker && !me.ghost && me.loc && snap.circle && distanceMeters(me.loc, snap.circle.center) > snap.circle.radius;

    e.gsRoot.classList.toggle("is-blinking", blinkActive);
    e.gsRoot.classList.toggle("is-danger", !!outsideZone);
    e.finalGlow.style.display = snap.finalAt ? "" : "none";

    // Smoke Bomb Cloud veil jams Seeker radar for 8s!
    const smokeLeft = isSeeker && !me.ghost && snap.smokeEndsAt && now < snap.smokeEndsAt ? Math.ceil((snap.smokeEndsAt - now) / 1000) : 0;
    if (e.smokeVeil) {
      e.smokeVeil.style.display = smokeLeft > 0 ? "grid" : "none";
      if (smokeLeft > 0 && e.smokeSec) e.smokeSec.textContent = `Runners popped Smoke Bomb — radar jammed (${smokeLeft}s)!`;
    }

    e.role.classList.toggle("is-seeker", isSeeker && !me.ghost);
    e.roleTxt.textContent = me.ghost ? "👻 SPECTATING" : isSeeker ? "SEEKER" : cloakedLeft ? `👻 ${cloakedLeft}s` : "RUNNER";

    e.clock.textContent = fmtClock(inHeadstart ? snap.huntAt - now : (snap.endsAt || now) - now);
    e.clockSub.textContent = inHeadstart ? "HEAD START" : `${runners.length} RUNNER${runners.length === 1 ? "" : "S"} LEFT`;

    const blinkSecs = blinkActive
      ? Math.max(0, Math.ceil((snap.blink.endsAt - now) / 1000))
      : snap.blink?.nextAt
      ? Math.max(0, Math.ceil((snap.blink.nextAt - now) / 1000))
      : 0;
    e.blinkIco.classList.toggle("is-live", blinkActive);
    e.blinkPill.classList.toggle("is-live", blinkActive);
    e.blinkPill.textContent = blinkActive ? `LIVE ${blinkSecs}s` : `${blinkSecs}s`;

    let statusText = me.ghost
      ? "👻 Ghost Spectator — Watching all live players!"
      : isSeeker
      ? "Hunt the runners!"
      : "Stay hidden & move between blinks!";
    let statusTone = me.ghost ? "blink" : isSeeker ? "hunt" : "go";
    if (me.ghost) {
      statusText = "👻 Ghost Spectator — Watching all live players!";
      statusTone = "blink";
    } else if (inHeadstart) {
      statusText = isSeeker ? "Head start — wait for countdown!" : "RUN! Find a hiding spot fast!";
      statusTone = isSeeker ? "blink" : "go";
    } else if (snap.finalAt) {
      statusText = `FINAL SHOWDOWN! Catch ${runners[0]?.name || "last runner"}!`;
      statusTone = "danger";
    } else if (cloakedLeft > 0) {
      statusText = `👻 GHOST CLOAK ACTIVE (${cloakedLeft}s) — Invisible to blinks!`;
      statusTone = "go";
    } else if (snap.sonarPulse) {
      statusText = `🔊 SONAR! ${snap.sonarPulse.byName} pinged all runners!`;
      statusTone = "blink";
    } else if (blinkActive) {
      statusText = "👁 BLINK LIVE — Visible runners on radar!";
      statusTone = "blink";
    } else if (isStunned) {
      statusText = `Joined Seekers! Active in ${Math.ceil((me.activeAt - now) / 1000)}s`;
      statusTone = "blink";
    }
    e.status.className = `hud-status ${statusTone}`;
    e.status.textContent = statusText;

    // Hot/Cold Proximity Radar Pill for Seekers
    if (isSeeker && !inHeadstart && !me.ghost && snap.proximity) {
      e.prox.style.display = "";
      e.prox.className = `hud-status ${snap.proximity.tier === "catch" || snap.proximity.tier === "hot" ? "danger" : snap.proximity.tier === "warm" ? "blink" : "go"}`;
      e.prox.textContent = `${snap.proximity.label} (~${snap.proximity.distM}m)`;
    } else {
      e.prox.style.display = "none";
    }

    const finalSecs = snap.finalEndsAt ? Math.max(0, Math.ceil((snap.finalEndsAt - now) / 1000)) : null;
    if (finalSecs !== null) {
      e.finalNum.style.display = "";
      e.finalNum.textContent = String(finalSecs);
    } else {
      e.finalNum.style.display = "none";
    }

    if (outsideZone) {
      e.zret.style.display = "";
      const distOut = Math.round(distanceMeters(me.loc, snap.circle.center) - snap.circle.radius);
      const heading = this.app.client.compassHeading || 0;
      const deg = Math.round((bearingDeg(me.loc, snap.circle.center) - heading + 360) % 360);
      e.zretArr.style.transform = `rotate(${deg}deg)`;
      e.zretTxt.textContent = `GET BACK INSIDE! (${distOut}m)`;
    } else {
      e.zret.style.display = "none";
    }

    if (snap.circle) {
      e.zone.style.display = "";
      e.zone.classList.toggle("is-shrinking", !!snap.circle.shrinking);
      e.zoneLbl.textContent = snap.circle.shrinking ? "SHRINKING" : "SAFE ZONE";
      e.zoneRad.textContent = `${Math.round(snap.circle.radius)}m`;
    } else {
      e.zone.style.display = "none";
    }

    this._syncToggleLabel();
    e.dpad.style.display = this.app.client.manualMove ? "" : "none";

    e.badge.className = `hud-badge${isSeeker ? " is-seeker" : me.health < 40 ? " is-low" : ""}`;
    e.badge.style.setProperty("--p", `${Math.round(me.health)}%`);
    e.badgeVal.textContent = String(isSeeker || me.ghost ? runners.length : Math.round(me.health));
    e.badgeLbl.textContent = isSeeker || me.ghost ? "LEFT" : "HP";

    const catchRange = snap.settings?.catch_max_m || 35;
    this.nearbyRunners =
      isSeeker && !inHeadstart && !isStunned && !me.ghost
        ? runners.filter((r) => r.loc && me.loc && distanceMeters(me.loc, r.loc) <= catchRange)
        : [];

    if (isSeeker && !me.ghost) {
      e.seekerActs.style.display = "";
      e.runnerActs.style.display = "none";
      const carried = snap.powers?.carried || 0;
      e.missile.style.display = snap.powers?.on ? "" : "none";
      e.missile.disabled = carried < 1 || inHeadstart || isStunned;
      e.missileCnt.textContent = String(carried);
      e.sonar.disabled = (me.sonar || 0) < 1 || inHeadstart || isStunned;
      e.sonarCnt.textContent = String(me.sonar || 0);
      e.catchBtn.disabled = !this.nearbyRunners.length;
      e.catchBtn.textContent = inHeadstart
        ? `WAIT ${Math.ceil((snap.huntAt - now) / 1000)}s`
        : isStunned
        ? `STUN ${Math.ceil((me.activeAt - now) / 1000)}s`
        : this.nearbyRunners.length
        ? `📸 CATCH (${this.nearbyRunners.length})`
        : "GET CLOSER";
    } else if (!me.ghost) {
      e.seekerActs.style.display = "none";
      e.runnerActs.style.display = "";
      e.cloak.disabled = (me.cloak || 0) < 1 || cloakedLeft > 0;
      e.cloakCnt.textContent = String(me.cloak || 0);
      e.decoy.disabled = (me.decoy || 0) < 1;
      e.decoyCnt.textContent = String(me.decoy || 0);
    } else {
      e.seekerActs.style.display = "none";
      e.runnerActs.style.display = "none";
    }

    if (this.unreadEvents > 0) {
      e.unread.style.display = "";
      e.unread.textContent = String(this.unreadEvents);
    } else {
      e.unread.style.display = "none";
    }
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
              <span id="rd-timer" style="padding:4px 10px;border-radius:99px;border:2px solid var(--coral);font-weight:800">${timeLeft}s</span>
            </div>
            <p class="small muted">Lock onto a runner and fire! Deals -35 HP &amp; reveals their position.</p>
            <div class="radar-scope">
              <svg width="260" height="260" viewBox="0 0 260 260">
                <circle cx="130" cy="130" r="126" fill="#0b1118" stroke="#ff5a4e" stroke-width="2.5"/>
                <circle cx="130" cy="130" r="84" fill="none" stroke="rgba(255,90,78,.28)" stroke-width="1"/>
                <circle cx="130" cy="130" r="42" fill="none" stroke="rgba(255,90,78,.28)" stroke-width="1"/>
                <line x1="130" y1="4" x2="130" y2="256" stroke="rgba(255,90,78,.25)"/>
                <line x1="4" y1="130" x2="256" y2="130" stroke="rgba(255,90,78,.25)"/>
                <g class="radar-sweep"><path d="M130 130 L130 4 A126 126 0 0 1 218 42 Z" fill="rgba(255,90,78,.24)"/></g>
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
                  return `<button type="button" class="radar-dot${on ? " is-picked" : ""}" data-rtarget="${r.id}" style="left:${x}px;top:${y}px">${renderOddballSvg(r.avatar, { size: 32, mood: "runner" })}<span>${on ? "🎯 " : ""}${escapeHtml(r.name)}</span></button>`;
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
          modalRoot.querySelectorAll("[data-rtarget]").forEach((el) => {
            const on = el.dataset.rtarget === pickedId;
            el.classList.toggle("is-picked", on);
            const r = runners.find((x) => x.id === el.dataset.rtarget);
            const sp = el.querySelector("span");
            if (sp && r) sp.textContent = `${on ? "🎯 " : ""}${r.name}`;
          });
          const fireBtn = modalRoot.querySelector("#rd-fire");
          if (fireBtn) fireBtn.disabled = !pickedId;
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
      if (timeLeft <= 0) {
        close();
      } else {
        const tm = modalRoot.querySelector("#rd-timer");
        if (tm) tm.textContent = `${timeLeft}s`;
      }
    }, 1000);
    const close = () => {
      clearInterval(iv);
      if (this.activeModalCleanup === close) this.activeModalCleanup = null;
      modalRoot.innerHTML = "";
    };
    this.activeModalCleanup = close;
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
      if (this.activeCamCleanup === stopCam) this.activeCamCleanup = null;
    };
    this.activeCamCleanup = stopCam;

    const isLiveMulti = this.app.client.mode !== "solo";
    const renderLive = () => {
      modalRoot.innerHTML = `
        <div class="camera-overlay">
          <div class="cam-view" id="cam-stage">
            <video id="cam-video" autoplay playsinline muted></video>
            <div class="cam-finder">
              <i class="cam-cn tl"></i><i class="cam-cn tr"></i><i class="cam-cn bl"></i><i class="cam-cn br"></i>
              <span class="cam-case-tag">CASE ${caseNo} · GPS VERIFIED</span>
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
      const synthBtn = modalRoot.querySelector("#cam-synth");
      if (navigator.mediaDevices?.getUserMedia) {
        navigator.mediaDevices
          .getUserMedia({ video: { facingMode: "environment" }, audio: false })
          .then((s) => {
            if (!document.getElementById("cam-video")) {
              s.getTracks().forEach((t) => t.stop());
              return;
            }
            stream = s;
            if (video) video.srcObject = s;
            // Cheat-proof live multiplayer: hide Quick Snap once real camera stream is active
            if (isLiveMulti && synthBtn) {
              synthBtn.style.visibility = "hidden";
              synthBtn.style.pointerEvents = "none";
            }
          })
          .catch(() => {
            const st = modalRoot.querySelector("#cam-stage");
            if (st) st.innerHTML = `<div style="text-align:center;padding:24px;display:grid;gap:12px;justify-items:center">${renderOddballSvg(nearbyRunners[0]?.avatar, { size: 120, mood: "busted" })}<p class="small muted">Camera unavailable — tap Shutter or Quick Snap to capture a lineup mugshot!</p></div>`;
          });
      }

      modalRoot.querySelector("#cam-cancel")?.addEventListener("click", () => { stopCam(); modalRoot.innerHTML = ""; });
      const captureAndPick = (forceSynth = false) => {
        playShutter();
        const target = nearbyRunners.find((x) => x.id === selectedId) || nearbyRunners[0];
        const distM = snap.me?.loc && target?.loc ? Math.round(distanceMeters(snap.me.loc, target.loc)) : null;
        if (!forceSynth && video && video.videoWidth > 0) {
          const cv = document.createElement("canvas");
          cv.width = 480; cv.height = 600;
          const ctx = cv.getContext("2d");
          const scale = Math.max(480 / video.videoWidth, 600 / video.videoHeight);
          const w = video.videoWidth * scale;
          const h = video.videoHeight * scale;
          ctx.drawImage(video, (480 - w) / 2, (600 - h) / 2, w, h);

          // Stamp Cheat-Proof Forensic Mugshot Watermark Bar onto photo
          const barH = 54;
          const barY = 600 - barH;
          ctx.fillStyle = "rgba(8, 12, 16, 0.84)";
          ctx.fillRect(0, barY, 480, barH);
          ctx.fillStyle = "#b7ef2e";
          ctx.fillRect(0, barY, 480, 3);

          const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
          const distTag = distM != null ? `📍 ${distM}m GPS VERIFIED` : "📍 GPS VERIFIED";
          ctx.fillStyle = "#f2f5f7";
          ctx.font = "900 16px system-ui, sans-serif";
          ctx.fillText(`HIDE & SEEK BY VANSHI · ${caseNo}`, 14, barY + 23);
          ctx.fillStyle = "#b7ef2e";
          ctx.font = "800 13px system-ui, sans-serif";
          ctx.fillText(`${distTag}  ·  ${timeStr}`, 14, barY + 43);

          snappedPhoto = cv.toDataURL("image/jpeg", 0.84);
        } else {
          snappedPhoto = renderSyntheticMugshot(target || { name: "Runner" }, caseNo);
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
            <div class="sheet-head"><h2>WHO DID YOU CATCH?</h2><button type="button" class="sheet-close" id="ck-close">✕</button></div>
            <div class="sheet-scroll">
              <img src="${snappedPhoto}" alt="Mugshot preview" style="width:100%;max-height:240px;object-fit:cover;border-radius:14px;background:#000" />
              <div style="display:grid;gap:8px;margin-top:4px">
                ${nearbyRunners
                  .map((r) => {
                    const dist = snap.me?.loc && r.loc ? `${Math.round(distanceMeters(snap.me.loc, r.loc))}m` : "";
                    return `<button type="button" class="prof-card" data-pick-runner="${r.id}" style="padding:10px;border-color:${selectedId === r.id ? "var(--coral)" : "var(--line)"}">${renderOddballSvg(r.avatar, { size: 40, mood: "busted" })}<strong style="font:800 1.25rem var(--display);text-transform:uppercase">${escapeHtml(r.name)}</strong><span class="small muted" style="margin-left:auto">${dist}</span></button>`;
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
        b.addEventListener("click", () => { playTap(); selectedId = b.dataset.pickRunner; renderConfirm(); })
      );
      modalRoot.querySelector("#ck-send")?.addEventListener("click", async () => {
        if (!selectedId) return;
        modalRoot.innerHTML = "";
        try { await this.app.client.submitClaim(selectedId, snappedPhoto); } catch (e) { this.app.toast(e.message, "danger"); }
      });
    };
    renderLive();
  }

  _syncClaimOverlay(snap) {
    const myPending = (snap.claims || []).find((c) => c.runnerId === snap.me?.id);
    const existing = document.getElementById("claim-overlay-el");
    if (!myPending) {
      if (existing) existing.remove();
      this.lastClaimId = null;
      return;
    }
    const leftMs = Math.max(0, myPending.expiresAt - Date.now());
    const pct = Math.min(100, (leftMs / 10000) * 100);
    const canDispute = (snap.me?.disputesLeft || 0) > 0;
    const distPill = myPending.catchDistM != null
      ? `<div class="small" style="color:var(--lime);font-weight:900;text-align:center;margin:-4px 0 4px">📍 GPS Verified: ${myPending.catchDistM}m away · ${escapeHtml(myPending.caseNo || "")}</div>`
      : "";

    if (!existing) {
      if (this.lastClaimId !== myPending.id) {
        this.lastClaimId = myPending.id;
        playSonar();
      }
      const wrap = document.createElement("div");
      wrap.id = "claim-overlay-el";
      wrap.className = "claim-backdrop";
      wrap.innerHTML = `
        <div class="claim-card">
          <h2 style="color:var(--coral)">CAUGHT BY ${escapeHtml(myPending.seekerName)}?</h2>
          ${distPill}
          ${myPending.photo ? `<img class="claim-photo" src="${myPending.photo}" alt="Claim photo"/>` : ""}
          <div class="claim-bar"><i id="clm-bar-fill" style="width:${pct}%"></i><b id="clm-bar-txt">Auto-accepting in ${Math.ceil(leftMs / 1000)}s</b></div>
          <div class="row" style="gap:10px">
            <button type="button" class="cta danger" id="clm-dispute" style="flex:1;min-height:52px;font-size:1.1rem" ${canDispute ? "" : "disabled"}>${canDispute ? "DISPUTE (1 LEFT)" : "NO DISPUTES"}</button>
            <button type="button" class="cta" id="clm-accept" style="flex:1;min-height:52px;font-size:1.2rem">ACCEPT BUST</button>
          </div>
        </div>
      `;
      document.body.appendChild(wrap);
      wrap.querySelector("#clm-accept")?.addEventListener("click", () => { playTap(); this.app.client.resolveClaim(myPending.id, "accept"); wrap.remove(); });
      wrap.querySelector("#clm-dispute")?.addEventListener("click", () => { playTap(); this.app.client.resolveClaim(myPending.id, "dispute"); wrap.remove(); });
    } else {
      const fill = existing.querySelector("#clm-bar-fill");
      const txt = existing.querySelector("#clm-bar-txt");
      if (fill) fill.style.width = `${pct}%`;
      if (txt) txt.textContent = `Auto-accepting in ${Math.ceil(leftMs / 1000)}s`;
    }
  }

  _buildFeedItemsHtml(cur) {
    const items = [...(cur.events || [])].reverse();
    return items
      .map((ev) => {
        const t = new Date(ev.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        if (ev.kind === "clue" && ev.cluePhoto) {
          const viewed = this.openedClues.has(ev.clueId);
          return `<div class="feed-item k-clue"><time>${t}</time><b>${escapeHtml(ev.senderName || "Player")}</b> sent a 1-time Clue Photo:<div style="margin-top:6px"><button type="button" class="chip${viewed ? "" : " on"}" data-clue="${ev.clueId}" ${viewed ? "disabled" : ""}>${viewed ? "✓ Clue Viewed" : "👁 Tap to View Clue (1x)"}</button></div></div>`;
        }
        return `<div class="feed-item k-${ev.kind}"><time>${t}</time>${ev.kind === "chat" ? `<b>${escapeHtml(ev.senderName)}:</b> ` : ""}${escapeHtml(ev.message)}</div>`;
      })
      .join("");
  }

  _wireFeedClueButtons(listEl, cur) {
    const items = [...(cur.events || [])].reverse();
    listEl.querySelectorAll("[data-clue]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const ev = items.find((x) => x.clueId === btn.dataset.clue);
        if (!ev) return;
        this.openedClues.add(ev.clueId);
        this._showOneTimeClue(ev.cluePhoto, () => this._refreshFeedIfOpen(this.lastSnap || cur));
      })
    );
  }

  _refreshFeedIfOpen(snap) {
    const listEl = document.querySelector("#modal-root .feed-list");
    if (!listEl || !snap) return;
    listEl.innerHTML = this._buildFeedItemsHtml(snap);
    this._wireFeedClueButtons(listEl, snap);
  }

  _openFeedSheet(snap) {
    const modalRoot = document.getElementById("modal-root");
    modalRoot.innerHTML = `
      <div class="sheet-modal-backdrop" id="fd-back">
        <div class="sheet-modal" role="dialog">
          <div class="sheet-grip"></div>
          <div class="sheet-head"><h2>FEED, SIGNALS &amp; TAUNTS</h2><button type="button" class="sheet-close" id="fd-close">✕</button></div>
          <div class="row wrap" style="gap:6px;margin-bottom:6px">
            ${AUDIO_TAUNTS.map((t) => `<button type="button" class="chip" data-ftaunt="${t.id}" style="min-height:34px;font-size:.78rem;padding:4px 10px;border-color:${t.color};color:${t.color}">${t.icon} ${t.label}</button>`).join("")}
          </div>
          <div class="row wrap" style="gap:6px;margin-bottom:8px">
            ${QUICK_SIGNALS.map((sig) => `<button type="button" class="chip" data-qsig="${escapeAttr(sig)}" style="min-height:34px;font-size:.78rem;padding:4px 10px">${escapeHtml(sig)}</button>`).join("")}
          </div>
          <div class="sheet-scroll feed-list">${this._buildFeedItemsHtml(snap)}</div>
          <div class="sheet-footer">
            <form id="fd-form" class="row" style="gap:8px">
              <input id="fd-input" type="text" maxlength="200" placeholder="Message your round crew…" style="min-height:46px" />
              <label class="ghost-btn" style="display:grid;place-items:center;cursor:pointer;flex:none;padding:0 12px" title="Send 1-time Clue Photo">📷<input type="file" accept="image/*" capture="environment" id="fd-clue-file" style="display:none" /></label>
              <button type="submit" class="cta" style="width:auto;min-height:46px;margin:0;padding:0 16px;font-size:1.1rem">SEND</button>
            </form>
          </div>
        </div>
      </div>
    `;

    const listEl = modalRoot.querySelector(".feed-list");
    if (listEl) this._wireFeedClueButtons(listEl, snap);

    const close = () => { this.activeSheet = null; modalRoot.innerHTML = ""; };
    modalRoot.querySelector("#fd-close")?.addEventListener("click", close);
    modalRoot.querySelector("#fd-back")?.addEventListener("click", (e) => { if (e.target.id === "fd-back") close(); });

    modalRoot.querySelectorAll("[data-ftaunt]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        playTaunt(btn.dataset.ftaunt);
        await this.app.client.sendTaunt(btn.dataset.ftaunt);
        this._refreshFeedIfOpen(this.lastSnap);
      })
    );

    modalRoot.querySelectorAll("[data-qsig]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        playTap();
        await this.app.client.sendChat(btn.dataset.qsig);
        this._refreshFeedIfOpen(this.lastSnap);
      })
    );

    modalRoot.querySelector("#fd-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = modalRoot.querySelector("#fd-input");
      const txt = input.value.trim();
      if (!txt) return;
      input.value = "";
      await this.app.client.sendChat(txt);
      this._refreshFeedIfOpen(this.lastSnap);
    });

    modalRoot.querySelector("#fd-clue-file")?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        await this.app.client.sendChat("Sent a 1-time Clue Photo", reader.result);
        this._refreshFeedIfOpen(this.lastSnap);
      };
      reader.readAsDataURL(file);
    });
  }

  _showOneTimeClue(src, onDone) {
    const overlay = document.createElement("div");
    overlay.className = "claim-backdrop";
    overlay.innerHTML = `<div class="claim-card" style="text-align:center"><h2>1-TIME CLUE PHOTO</h2><img src="${src}" style="width:100%;max-height:60dvh;object-fit:contain;border-radius:12px" /><p class="small muted">Once closed, this clue photo disappears!</p><button type="button" class="cta" id="clue-ok">CLOSE CLUE</button></div>`;
    document.body.appendChild(overlay);
    overlay.querySelector("#clue-ok").addEventListener("click", () => { overlay.remove(); if (onDone) onDone(); });
  }

  _openPlayersSheet(snap) {
    const modalRoot = document.getElementById("modal-root");
    modalRoot.innerHTML = `
      <div class="sheet-modal-backdrop" id="pl-back">
        <div class="sheet-modal" role="dialog">
          <div class="sheet-grip"></div>
          <div class="sheet-head"><h2>CREW (${snap.players.length})</h2><button type="button" class="sheet-close" id="pl-close">✕</button></div>
          <div class="sheet-scroll">
            ${snap.players
              .map(
                (p) => `<div class="prof-card" style="padding:10px">${renderOddballSvg(p.avatar, { size: 42, mood: p.role === "seeker" ? "seeker" : "runner" })}<div style="flex:1"><strong style="font:800 1.2rem var(--display);text-transform:uppercase">${escapeHtml(p.name)}${p.id === snap.me?.id ? " (YOU)" : ""}</strong><div class="small muted">${p.ghost ? "Ghost Spectator" : p.role === "seeker" ? `Seeker · ${p.catches} catches` : `Runner · ${Math.round(p.health)} HP`}</div></div><span class="shop-tag" style="background:${p.role === "seeker" ? "#3a1b1b" : "#24331a"};color:${p.role === "seeker" ? "var(--coral)" : "var(--lime)"}">${p.ghost ? "GHOST" : p.role.toUpperCase()}</span></div>`
              )
              .join("")}
          </div>
          <div class="sheet-footer"><button type="button" class="cta danger" id="pl-leave">LEAVE ROUND</button></div>
        </div>
      </div>
    `;
    const close = () => { this.activeSheet = null; modalRoot.innerHTML = ""; };
    modalRoot.querySelector("#pl-close")?.addEventListener("click", close);
    modalRoot.querySelector("#pl-back")?.addEventListener("click", (e) => { if (e.target.id === "pl-back") close(); });
    modalRoot.querySelector("#pl-leave")?.addEventListener("click", async () => { close(); await this.app.leaveRoom(); });
  }

  destroy() {
    clearInterval(this.tickTimer);
    if (this.holdMoveTimer) clearInterval(this.holdMoveTimer);
    if (this.app?.client) this.app.client.onCompass = null;
    if (this.activeCamCleanup) this.activeCamCleanup();
    if (this.activeModalCleanup) this.activeModalCleanup();
    if (this.mapView) this.mapView.destroy();
    const clm = document.getElementById("claim-overlay-el");
    if (clm) clm.remove();
    const modalRoot = document.getElementById("modal-root");
    if (modalRoot) modalRoot.innerHTML = "";
  }
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function escapeAttr(s) {
  return escapeHtml(s).replace(/"/g, "&quot;");
}

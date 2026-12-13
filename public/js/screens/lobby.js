// Hide and Seek by Vanshi — Host/Join Modals, QR Invite, Night Crew Lobby & Game Feel Rules

import { GAME_FEELS, GAME_VARIANTS } from "../data.js";
import { loadProfile, updateProfile } from "../storage.js";
import { renderOddballSvg } from "../oddball.js";
import { renderQrSvg } from "../qr.js";
import { playTap, playUnlock } from "../audio.js";

export function openPlayActionModal(app, initialCode = "") {
  const profile = loadProfile();
  const modalRoot = document.getElementById("modal-root");
  let tab = initialCode ? "join" : "host";

  const draw = () => {
    modalRoot.innerHTML = `
      <div class="sheet-modal-backdrop" id="pm-back">
        <div class="sheet-modal" role="dialog" aria-label="Hide and Seek">
          <div class="sheet-grip"></div>
          <div class="sheet-head">
            <h2>HIDE &amp; SEEK</h2>
            <button type="button" class="sheet-close" id="pm-close">✕</button>
          </div>

          <div class="shop-tabs" style="margin-bottom:8px">
            <button type="button" class="${tab === "host" ? "on" : ""}" id="pm-tab-host">HOST A CREW</button>
            <button type="button" class="${tab === "join" ? "on" : ""}" id="pm-tab-join">JOIN BY CODE</button>
          </div>

          <div class="sheet-scroll">
            <div class="field">
              <label for="pm-name">Your Name</label>
              <input id="pm-name" type="text" maxlength="20" placeholder="e.g. Vanshi" value="${escapeAttr(profile.name)}" />
            </div>

            ${
              tab === "join"
                ? `
                  <div class="field">
                    <label for="pm-code">6-Letter Lobby Code</label>
                    <input id="pm-code" class="code-input" type="text" maxlength="6" placeholder="ABC123" value="${escapeAttr(initialCode.toUpperCase())}" />
                  </div>
                `
                : `
                  <p class="small muted">Create a private lobby and share the 6-letter code or QR with your friends. No strangers, no matchmaking.</p>
                `
            }

            <label class="row" style="padding:10px 12px;border-radius:12px;background:var(--panel2);border:1px solid var(--line);cursor:pointer;gap:10px">
              <input type="checkbox" id="pm-safe" checked style="width:22px;height:22px;min-height:0;accent-color:var(--lime)" />
              <span class="small">I'll play safely in public areas and keep off roads &amp; private property.</span>
            </label>
          </div>

          <div class="sheet-footer">
            <button type="button" class="cta" id="pm-go">${tab === "host" ? "CREATE LOBBY" : "JOIN LOBBY"}</button>
            <button type="button" class="cta outline" id="pm-solo">PLAY SOLO VS BOTS INSTEAD</button>
          </div>
        </div>
      </div>
    `;

    const close = () => (modalRoot.innerHTML = "");
    modalRoot.querySelector("#pm-close")?.addEventListener("click", close);
    modalRoot.querySelector("#pm-back")?.addEventListener("click", (e) => {
      if (e.target.id === "pm-back") close();
    });
    modalRoot.querySelector("#pm-tab-host")?.addEventListener("click", () => {
      playTap();
      tab = "host";
      draw();
    });
    modalRoot.querySelector("#pm-tab-join")?.addEventListener("click", () => {
      playTap();
      tab = "join";
      draw();
    });
    modalRoot.querySelector("#pm-solo")?.addEventListener("click", () => {
      const name = modalRoot.querySelector("#pm-name").value.trim() || profile.name || "Vanshi";
      updateProfile((p) => { p.name = name; });
      close();
      app.openSoloSetupModal();
    });

    modalRoot.querySelector("#pm-go")?.addEventListener("click", async () => {
      const name = modalRoot.querySelector("#pm-name").value.trim();
      const safe = modalRoot.querySelector("#pm-safe").checked;
      if (!name) {
        app.toast("Enter your player name first!", "warn");
        return;
      }
      if (!safe) {
        app.toast("Please confirm the safety pledge first.", "warn");
        return;
      }
      updateProfile((p) => { p.name = name; });
      const goBtn = modalRoot.querySelector("#pm-go");
      goBtn.disabled = true;
      goBtn.textContent = "CONNECTING…";
      const wakeTimer = setTimeout(() => {
        if (goBtn && goBtn.disabled) {
          goBtn.textContent = "WAKING SERVER… (~20s)";
        }
      }, 3000);

      try {
        if (tab === "host") {
          await app.client.createRemoteLobby();
        } else {
          const code = modalRoot.querySelector("#pm-code").value.trim().toUpperCase();
          if (code.length < 4) {
            clearTimeout(wakeTimer);
            app.toast("Enter a valid lobby code!", "warn");
            goBtn.disabled = false;
            goBtn.textContent = "JOIN LOBBY";
            return;
          }
          await app.client.joinRemoteLobby(code);
        }
        clearTimeout(wakeTimer);
        playUnlock();
        close();
        app.enterRoomView();
      } catch (err) {
        clearTimeout(wakeTimer);
        app.toast(err.message || "Could not connect to server — try Solo vs Bots!", "danger");
        goBtn.disabled = false;
        goBtn.textContent = tab === "host" ? "CREATE LOBBY" : "JOIN LOBBY";
      }
    });
  };

  draw();
}

export function openSoloSetupModal(app) {
  const profile = loadProfile();
  const modalRoot = document.getElementById("modal-root");
  let rolePref = "random";

  const draw = () => {
    modalRoot.innerHTML = `
      <div class="sheet-modal-backdrop" id="sm-back">
        <div class="sheet-modal" role="dialog" aria-label="Solo Practice">
          <div class="sheet-grip"></div>
          <div class="sheet-head">
            <h2>SOLO VS BOTS</h2>
            <button type="button" class="sheet-close" id="sm-close">✕</button>
          </div>
          <div class="sheet-scroll">
            <p class="small muted">Play an instant Hide &amp; Seek round on your <b>real-world Live GPS street map</b> against 5 smart AI bots! Walk outside for real with GPS — or tap the <b>🛰️ GPS</b> pill anytime to toggle Indoor D-Pad mode.</p>
            <div class="field">
              <label for="sm-name">Your Name</label>
              <input id="sm-name" type="text" maxlength="20" placeholder="Vanshi" value="${escapeAttr(profile.name || "Vanshi")}" />
            </div>
            <h3>Choose Your Role</h3>
            <div class="lb-modes">
              <button type="button" class="mode-card${rolePref === "random" ? " on" : ""}" data-role="random">
                <b>🎲 Random</b>
                <small>Surprise role every round</small>
              </button>
              <button type="button" class="mode-card${rolePref === "seeker" ? " on" : ""}" data-role="seeker">
                <b>🔦 Seeker</b>
                <small>Hunt, Sonar, Missile &amp; Catch</small>
              </button>
              <button type="button" class="mode-card${rolePref === "runner" ? " on" : ""}" data-role="runner">
                <b>🏃 Runner</b>
                <small>Hide, dodge blinks &amp; escape</small>
              </button>
            </div>
          </div>
          <div class="sheet-footer">
            <button type="button" class="cta" id="sm-launch">OPEN SOLO LOBBY</button>
          </div>
        </div>
      </div>
    `;

    const close = () => (modalRoot.innerHTML = "");
    modalRoot.querySelector("#sm-close")?.addEventListener("click", close);
    modalRoot.querySelector("#sm-back")?.addEventListener("click", (e) => {
      if (e.target.id === "sm-back") close();
    });
    modalRoot.querySelectorAll("[data-role]").forEach((b) =>
      b.addEventListener("click", () => {
        playTap();
        rolePref = b.dataset.role;
        draw();
      })
    );
    modalRoot.querySelector("#sm-launch")?.addEventListener("click", () => {
      const name = modalRoot.querySelector("#sm-name").value.trim() || "Vanshi";
      updateProfile((p) => { p.name = name; });
      close();
      app.rolePreference = rolePref;
      app.client.startSoloPractice(rolePref);
      playUnlock();
      app.enterRoomView();
    });
  };

  draw();
}

let _lastLobbySig = "";

export function renderLobbyScreen(root, app, snap) {
  const isHost = snap.me?.id === snap.hostId;
  const s = snap.settings;
  const feelInfo = GAME_FEELS.find((f) => f.id === s.feel) || { name: "Custom", icon: "⚙", tag: "Custom rules" };
  const configuredServer = (loadProfile().prefs?.serverUrl || "").trim().replace(/\/+$/, "");
  let baseOrigin = configuredServer;
  if (!baseOrigin) {
    const lan =
      window.VanshiNative && typeof window.VanshiNative.getLanUrl === "function"
        ? window.VanshiNative.getLanUrl()
        : window.location.origin;
    baseOrigin =
      lan && !lan.includes("127.0.0.1") && !lan.includes("localhost")
        ? lan
        : "https://hide-and-seek-by-vanshi.onrender.com";
  }
  const inviteUrl = `${baseOrigin}/?join=${snap.code}`;

  // Part 13: Avoid thrashing the DOM when unchanged or while editing a modal, and preserve Crew scroll position!
  const sig = JSON.stringify([
    snap.code,
    snap.isSolo,
    snap.hostId,
    snap.customZone,
    app.client.gpsState,
    app.client.gpsAccuracy,
    app.rolePreference || "random",
    s.variant,
    s.feel,
    s.round_min,
    s.radius_m,
    s.headstart_s,
    s.powers_on,
    snap.players.map((p) => `${p.id}:${p.name}:${p.ready}:${p.bot}`),
  ]);
  const hasModalOpen = Boolean(document.getElementById("modal-root")?.childElementCount);
  if (root.querySelector(".lobby-screen") && sig === _lastLobbySig) return;
  if (root.querySelector(".lobby-screen") && hasModalOpen && sig === _lastLobbySig) return;
  const prevStripScroll = root.querySelector(".lb-strip")?.scrollLeft || 0;
  _lastLobbySig = sig;

  const gpsBorderColor =
    app.client.gpsState === "locked"
      ? "var(--lime)"
      : app.client.gpsState === "denied" || app.client.gpsState === "error"
      ? "var(--coral)"
      : "var(--amber)";

  root.innerHTML = `
    <main class="lobby-screen">
      <header class="lb-top">
        <div>
          <h1 class="lb-brand">HIDE &amp; SEEK</h1>
          <div class="lb-eyebrow">BY VANSHI · ${snap.isSolo ? "SOLO PRACTICE" : "LIVE LOBBY"}</div>
        </div>
        <button type="button" class="lb-leave" id="lb-leave-btn">LEAVE</button>
      </header>

      ${
        !snap.isSolo
          ? `
            <section class="lb-invite">
              <div class="lb-code-row">
                <div>
                  <span class="lb-code-label">LOBBY CODE · SHARE WITH FRIENDS</span>
                  <span class="lb-code">${snap.code}</span>
                </div>
                <button type="button" class="lb-copy" id="lb-copy-code" aria-label="Copy code" title="Copy code">📋</button>
              </div>
              <div class="lb-actions">
                <button type="button" class="lb-btn" id="lb-qr-btn">📷 SHOW QR</button>
                <button type="button" class="lb-btn" id="lb-share-btn">🔗 SHARE LINK</button>
              </div>
            </section>
          `
          : ""
      }

      <!-- Night Skyline Crew Stage -->
      <section class="lb-crew">
        <div class="lb-crew-head">
          <h2 class="lb-crew-title">CREW ON STAGE</h2>
          <span class="small muted">${snap.players.length} ${snap.players.length === 1 ? "player" : "players"}</span>
        </div>

        <ul class="lb-strip">
          ${snap.players
            .map((p) => {
              const isMe = p.id === snap.me?.id;
              const isRoomHost = p.id === snap.hostId;
              return `
                <li class="lb-person${isMe ? " is-me" : ""}">
                  ${isHost && !isMe ? `<button type="button" class="lb-kick-x" data-kick="${p.id}" title="Remove player">✕</button>` : ""}
                  <span class="lb-av${isRoomHost ? " is-host" : ""}">
                    ${renderOddballSvg(p.avatar, { size: 58, mood: "runner" })}
                  </span>
                  <span class="lb-pname">${escapeHtml(p.name)}</span>
                  <span class="lb-pstate">${p.bot ? "AI Bot" : p.ready ? "Ready" : "Joining…"}</span>
                </li>
              `;
            })
            .join("")}
        </ul>

        <div class="lb-crew-tools">
          <span class="small muted">${snap.players.length < 2 ? "Need at least 2 players to start" : "Crew ready to hide!"}</span>
          ${isHost ? `<button type="button" class="chip" id="lb-add-bot" style="min-height:36px;font-size:.78rem">+ ADD AI BOT</button>` : ""}
        </div>
      </section>

      <!-- Live GPS Lock & Play Zone Pin -->
      <section class="lb-feel">
        <div class="lb-feel-sum" style="border-color:${gpsBorderColor}">
          <span class="lb-feel-ico">${snap.customZone ? "📌" : app.client.gpsState === "locked" ? "🛰️" : app.client.gpsState === "denied" || app.client.gpsState === "error" ? "📍" : "⏳"}</span>
          <div style="min-width:0">
            <span class="lb-feel-name">${
              snap.customZone
                ? `CUSTOM PLAY ZONE PINNED (${s.radius_m}m)`
                : app.client.gpsState === "locked"
                ? `LIVE GPS LOCKED (±${app.client.gpsAccuracy || 5}m)`
                : app.client.gpsState === "denied"
                ? "GPS PERMISSION NEEDED"
                : "LOCKING LIVE GPS…"
            }</span>
            <span class="lb-feel-detail">${
              snap.customZone
                ? "Zone pinned on street map — tap PIN ZONE to drag anywhere!"
                : app.client.gpsState === "locked"
                ? "Safe zone is centered on your real street — or pin any park!"
                : app.client.gpsError || "Allow Location access so the game tracks you on real streets"
            }</span>
          </div>
        </div>
        <div class="row" style="gap:6px">
          ${isHost ? `<button type="button" class="lb-feel-btn" id="lb-pin-zone" style="border-color:var(--cyan);color:var(--cyan)">📍 PIN ZONE</button>` : ""}
          <button type="button" class="lb-feel-btn" id="lb-gps-retry">${app.client.gpsState === "locked" ? "GPS" : "ENABLE"}</button>
        </div>
      </section>

      <!-- Game Feel, Variant & Rules Summary -->
      <section class="lb-feel">
        <div class="lb-feel-sum">
          <span class="lb-feel-ico">${s.variant === "manhunt" ? "🎯" : "🧟"}</span>
          <div style="min-width:0">
            <span class="lb-feel-name">${s.variant === "manhunt" ? "Classic Manhunt" : "Infected"} · ${feelInfo.name}</span>
            <span class="lb-feel-detail">${s.round_min}m round · ${s.radius_m}m ring · ${s.headstart_s}s head start · ${s.powers_on ? "Street Crates ON" : "Powers OFF"}</span>
          </div>
        </div>
        ${isHost ? `<button type="button" class="lb-feel-btn" id="lb-edit-feel">RULES</button>` : ""}
      </section>

      ${
        isHost
          ? `
            <section style="padding:10px 12px;border-radius:14px;background:var(--panel);border:1px solid var(--line);display:grid;gap:8px">
              <div class="row between">
                <span class="small muted" style="font-weight:700;text-transform:uppercase;letter-spacing:.06em">Your Role</span>
                <div class="row" style="gap:6px">
                  <button type="button" class="chip${(app.rolePreference || "random") === "random" ? " on" : ""}" data-rpref="random" style="min-height:34px;font-size:.76rem;padding:4px 10px">Random</button>
                  <button type="button" class="chip${app.rolePreference === "seeker" ? " on" : ""}" data-rpref="seeker" style="min-height:34px;font-size:.76rem;padding:4px 10px">Seeker</button>
                  <button type="button" class="chip${app.rolePreference === "runner" ? " on" : ""}" data-rpref="runner" style="min-height:34px;font-size:.76rem;padding:4px 10px">Runner</button>
                </div>
              </div>
            </section>
          `
          : `<p class="small muted" style="text-align:center;margin-top:8px">Waiting for host to start the round…</p>`
      }

      <div class="lb-bottom">
        ${
          isHost
            ? `<button type="button" class="cta" id="lb-start-btn" ${snap.players.length < 2 ? "disabled" : ""}>START HIDE &amp; SEEK</button>`
            : `<button type="button" class="cta outline" disabled>WAITING FOR HOST…</button>`
        }
      </div>
    </main>
  `;

  const stripEl = root.querySelector(".lb-strip");
  if (stripEl && prevStripScroll > 0) stripEl.scrollLeft = prevStripScroll;

  root.querySelector("#lb-leave-btn")?.addEventListener("click", async () => {
    playTap();
    _lastLobbySig = "";
    await app.leaveRoom();
  });

  root.querySelector("#lb-copy-code")?.addEventListener("click", async () => {
    playTap();
    try {
      await navigator.clipboard.writeText(snap.code);
      app.toast(`Copied code ${snap.code}!`);
    } catch {
      app.toast(`Lobby code: ${snap.code}`);
    }
  });

  root.querySelector("#lb-share-btn")?.addEventListener("click", async () => {
    playTap();
    const shareText = `Join my Hide and Seek by Vanshi lobby! Code: ${snap.code}\n${inviteUrl}`;
    if (window.VanshiNative && typeof window.VanshiNative.shareText === "function") {
      window.VanshiNative.shareText("Hide and Seek by Vanshi", shareText);
    } else if (navigator.share) {
      navigator.share({ title: "Hide and Seek by Vanshi", text: shareText, url: inviteUrl }).catch(() => {});
    } else {
      try {
        await navigator.clipboard.writeText(shareText);
        app.toast("Invite link copied to clipboard!");
      } catch {
        app.toast(inviteUrl);
      }
    }
  });

  root.querySelector("#lb-qr-btn")?.addEventListener("click", () => {
    playTap();
    openQrModal(snap.code, inviteUrl);
  });

  root.querySelector("#lb-add-bot")?.addEventListener("click", async () => {
    playTap();
    try {
      await app.client.addBot();
    } catch (e) {
      app.toast(e.message, "warn");
    }
  });

  root.querySelectorAll("[data-kick]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      playTap();
      await app.client.kickPlayer(btn.dataset.kick);
    })
  );

  root.querySelector("#lb-pin-zone")?.addEventListener("click", () => {
    playTap();
    openZonePickerModal(app, snap);
  });

  root.querySelector("#lb-gps-retry")?.addEventListener("click", () => {
    playTap();
    app.client.retryGps();
    app.toast("📡 Locking your live GPS location…");
  });

  root.querySelector("#lb-edit-feel")?.addEventListener("click", () => {
    playTap();
    openRulesModal(app, snap);
  });

  root.querySelectorAll("[data-rpref]").forEach((btn) =>
    btn.addEventListener("click", () => {
      playTap();
      app.rolePreference = btn.dataset.rpref;
      _lastLobbySig = "";
      renderLobbyScreen(root, app, snap);
    })
  );

  root.querySelector("#lb-start-btn")?.addEventListener("click", async () => {
    playUnlock();
    _lastLobbySig = "";
    try {
      await app.client.startRound(app.rolePreference || "random");
    } catch (e) {
      app.toast(e.message, "danger");
    }
  });
}

function openZonePickerModal(app, snap) {
  const modalRoot = document.getElementById("modal-root");
  let lat = snap.center?.lat || app.client.lastGps?.lat || 28.6139;
  let lng = snap.center?.lng || app.client.lastGps?.lng || 77.209;
  let radiusM = snap.settings?.radius_m || 220;
  let satOn = false;

  modalRoot.innerHTML = `
    <div class="sheet-modal-backdrop" id="zp-back">
      <div class="sheet-modal" role="dialog" aria-label="Pin Play Zone">
        <div class="sheet-grip"></div>
        <div class="sheet-head">
          <h2>📍 DRAG PLAY ZONE</h2>
          <button type="button" class="sheet-close" id="zp-close">✕</button>
        </div>
        <div class="row between" style="margin-bottom:6px;gap:8px">
          <p class="small muted" style="margin:0">Tap map or drag pin to place Safe Zone</p>
          <button type="button" class="chip" id="zp-layer" style="min-height:30px;padding:3px 10px;font-size:.74rem">🗺️ Streets</button>
        </div>
        <div id="zp-map" style="width:100%;height:260px;border-radius:16px;overflow:hidden;border:2px solid var(--line);background:#121923"></div>
        <div class="field" style="margin-top:8px">
          <label>Zone Radius <b id="zp-rad-lbl">${radiusM} m</b></label>
          <input type="range" id="zp-rad" min="80" max="1500" step="10" value="${radiusM}" />
        </div>
        <div class="sheet-footer">
          <div class="row" style="gap:8px">
            <button type="button" class="cta outline" id="zp-gps" style="flex:1;min-height:48px;font-size:1.05rem">🛰️ MY GPS</button>
            <button type="button" class="cta" id="zp-save" style="flex:1.6;min-height:48px;font-size:1.2rem">SET PLAY ZONE</button>
          </div>
        </div>
      </div>
    </div>
  `;

  let lmap = null;
  let marker = null;
  let circle = null;
  let tiles = null;

  const setTileLayer = (useSat) => {
    if (!lmap || typeof window.L === "undefined") return;
    const L = window.L;
    if (tiles) lmap.removeLayer(tiles);
    tiles = useSat
      ? L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
          maxZoom: 19,
          maxNativeZoom: 17,
        })
      : L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
          maxZoom: 20,
          maxNativeZoom: 18,
          subdomains: "abcd",
        });
    tiles.addTo(lmap);
  };

  if (typeof window.L !== "undefined") {
    const L = window.L;
    lmap = L.map(modalRoot.querySelector("#zp-map"), {
      zoomControl: false,
      attributionControl: false,
      center: [lat, lng],
      zoom: 16,
    });
    setTileLayer(false);

    circle = L.circle([lat, lng], {
      radius: radiusM,
      color: "#0a0e14",
      weight: 3,
      fillColor: "#c8f963",
      fillOpacity: 0.22,
    }).addTo(lmap);

    // Part 14: Custom glowing divIcon so Zone Picker NEVER loads broken default Leaflet PNG markers!
    const pinIcon = L.divIcon({
      className: "",
      iconSize: [34, 34],
      iconAnchor: [17, 17],
      html: `<div style="width:34px;height:34px;border-radius:50%;background:radial-gradient(circle,#c8f963 32%,#19a84b 100%);border:3px solid #ffffff;box-shadow:0 4px 16px rgba(0,0,0,.55),0 0 18px rgba(200,249,99,.7);display:grid;place-items:center;font-size:15px">📍</div>`,
    });

    marker = L.marker([lat, lng], { draggable: true, icon: pinIcon }).addTo(lmap);
    const moveTo = (nlat, nlng) => {
      lat = nlat;
      lng = nlng;
      marker.setLatLng([lat, lng]);
      circle.setLatLng([lat, lng]);
    };
    marker.on("drag", (ev) => {
      const ll = ev.target.getLatLng();
      lat = ll.lat;
      lng = ll.lng;
      circle.setLatLng(ll);
    });
    lmap.on("click", (ev) => moveTo(ev.latlng.lat, ev.latlng.lng));
    setTimeout(() => {
      if (!lmap) return;
      lmap.invalidateSize(false);
      lmap.fitBounds(circle.getBounds(), { padding: [22, 22], maxZoom: 17, animate: false });
    }, 140);
    setTimeout(() => lmap?.invalidateSize(false), 420);
  } else {
    modalRoot.querySelector("#zp-map").innerHTML = `<div style="height:100%;display:grid;place-items:center;padding:16px;text-align:center" class="small muted">Connect to internet to see street map — slider still adjusts Safe Zone radius!</div>`;
  }

  const close = () => {
    if (lmap) { lmap.remove(); lmap = null; }
    modalRoot.innerHTML = "";
  };
  modalRoot.querySelector("#zp-close")?.addEventListener("click", close);
  modalRoot.querySelector("#zp-back")?.addEventListener("click", (e) => { if (e.target.id === "zp-back") close(); });
  modalRoot.querySelector("#zp-layer")?.addEventListener("click", (e) => {
    playTap();
    satOn = !satOn;
    e.currentTarget.textContent = satOn ? "🛰️ Satellite" : "🗺️ Streets";
    setTileLayer(satOn);
  });
  modalRoot.querySelector("#zp-rad")?.addEventListener("input", (e) => {
    radiusM = Number(e.target.value);
    const lbl = modalRoot.querySelector("#zp-rad-lbl");
    if (lbl) lbl.textContent = `${radiusM} m`;
    if (circle) {
      circle.setRadius(radiusM);
      if (lmap) lmap.fitBounds(circle.getBounds(), { padding: [22, 22], maxZoom: 17, animate: false });
    }
  });
  modalRoot.querySelector("#zp-gps")?.addEventListener("click", async (e) => {
    playTap();
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = "⏳ GPS…";
    const loc = await app.client.ensureGpsLock(5000);
    btn.disabled = false;
    btn.textContent = "🛰️ MY GPS";
    if (loc) {
      lat = loc.lat;
      lng = loc.lng;
      if (marker) marker.setLatLng([lat, lng]);
      if (circle) circle.setLatLng([lat, lng]);
      if (lmap && circle) {
        lmap.fitBounds(circle.getBounds(), { padding: [22, 22], maxZoom: 17, animate: true });
      }
      app.toast("🛰️ Snapped pin to your live GPS!");
    } else {
      app.toast("Could not lock GPS yet — check Location permission!", "warn");
    }
  });
  modalRoot.querySelector("#zp-save")?.addEventListener("click", async () => {
    playUnlock();
    try {
      await app.client.setZone(lat, lng, radiusM);
      app.toast(`📌 Play Zone set (${radiusM}m ring)!`);
    } catch (e) {
      app.toast(e.message, "warn");
    }
    close();
  });
}

function openQrModal(code, url) {
  const modalRoot = document.getElementById("modal-root");
  const waUrl = `https://wa.me/?text=${encodeURIComponent(`Join my Hide and Seek by Vanshi game! Code: ${code} — ${url}`)}`;
  modalRoot.innerHTML = `
    <div class="sheet-modal-backdrop center-modal" id="qr-back">
      <div class="sheet-modal" role="dialog" style="text-align:center">
        <div class="sheet-head">
          <h2>SCAN TO JOIN</h2>
          <button type="button" class="sheet-close" id="qr-close">✕</button>
        </div>
        <div class="lb-qr-frame">${renderQrSvg(url)}</div>
        <div style="font:900 2.2rem/1 var(--display);color:var(--lime);letter-spacing:.14em">${code}</div>
        <p class="small muted" style="margin-top:4px">Friends scan this QR or type the code in Hide and Seek by Vanshi.</p>
        <div class="sheet-footer">
          <a class="cta whatsapp" href="${waUrl}" target="_blank" rel="noopener">SHARE ON WHATSAPP</a>
        </div>
      </div>
    </div>
  `;
  const close = () => (modalRoot.innerHTML = "");
  modalRoot.querySelector("#qr-close")?.addEventListener("click", close);
  modalRoot.querySelector("#qr-back")?.addEventListener("click", (e) => {
    if (e.target.id === "qr-back") close();
  });
}

function openRulesModal(app, snap) {
  const draft = { ...snap.settings, variant: snap.settings.variant || "infected" };
  const modalRoot = document.getElementById("modal-root");

  const draw = () => {
    const prevScroll = modalRoot.querySelector(".sheet-scroll")?.scrollTop || 0;
    modalRoot.innerHTML = `
      <div class="sheet-modal-backdrop" id="rl-back">
        <div class="sheet-modal" role="dialog" aria-label="Game Feel and Rules">
          <div class="sheet-grip"></div>
          <div class="sheet-head">
            <h2>GAME RULES</h2>
            <button type="button" class="sheet-close" id="rl-close">✕</button>
          </div>
          <div class="sheet-scroll">
            <h3>Hide &amp; Seek Twist</h3>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              ${GAME_VARIANTS.map(
                (v) => `
                  <button type="button" class="mode-card${draft.variant === v.id ? " on" : ""}" data-variant="${v.id}">
                    <b>${v.icon} ${v.name}</b>
                    <small>${v.tag}</small>
                  </button>
                `
              ).join("")}
            </div>

            <h3>Game Feel</h3>
            <div class="lb-modes">
              ${GAME_FEELS.map(
                (f) => `
                  <button type="button" class="mode-card${draft.feel === f.id ? " on" : ""}" data-feel="${f.id}">
                    <b>${f.icon} ${f.name}</b>
                    <small>${f.tag}</small>
                  </button>
                `
              ).join("")}
            </div>

            <h3>Custom Sliders</h3>
            <div class="field">
              <label>Round Length <b id="rl-min-v">${draft.round_min} min</b></label>
              <input type="range" id="rl-min" min="2" max="40" value="${draft.round_min}" />
            </div>
            <div class="field">
              <label>Safe Zone Radius <b id="rl-rad-v">${draft.radius_m} m</b></label>
              <input type="range" id="rl-rad" min="80" max="1500" step="10" value="${draft.radius_m}" />
            </div>
            <div class="field">
              <label>Head Start <b id="rl-hs-v">${draft.headstart_s} s</b></label>
              <input type="range" id="rl-hs" min="10" max="180" step="5" value="${draft.headstart_s}" />
            </div>
            <div class="field">
              <label>Blink Interval <b id="rl-blk-v">${draft.blink_interval_s} s</b></label>
              <input type="range" id="rl-blk" min="8" max="45" step="1" value="${draft.blink_interval_s}" />
            </div>
            <div class="field">
              <label>Seekers <b id="rl-sk-v">${draft.seekers_count || 1}</b></label>
              <input type="range" id="rl-sk" min="1" max="4" value="${draft.seekers_count || 1}" />
            </div>
            <div class="pref-row">
              <div>
                <b>Street Power-Up Crates</b>
                <div class="small muted">Spawn 🚀 Missiles, 📡 Super Sonar, 💨 Smoke Bombs &amp; ⚡ Blink Jammers</div>
              </div>
              <button type="button" class="chip${draft.powers_on ? " on" : ""}" id="rl-pw">${draft.powers_on ? "ON" : "OFF"}</button>
            </div>
          </div>
          <div class="sheet-footer">
            <button type="button" class="cta" id="rl-save">APPLY RULES</button>
          </div>
        </div>
      </div>
    `;

    const sc = modalRoot.querySelector(".sheet-scroll");
    if (sc && prevScroll > 0) sc.scrollTop = prevScroll;

    const close = () => (modalRoot.innerHTML = "");
    modalRoot.querySelector("#rl-close")?.addEventListener("click", close);
    modalRoot.querySelector("#rl-back")?.addEventListener("click", (e) => {
      if (e.target.id === "rl-back") close();
    });

    modalRoot.querySelectorAll("[data-variant]").forEach((btn) =>
      btn.addEventListener("click", () => {
        playTap();
        draft.variant = btn.dataset.variant;
        draw();
      })
    );

    modalRoot.querySelectorAll("[data-feel]").forEach((btn) =>
      btn.addEventListener("click", () => {
        playTap();
        const f = GAME_FEELS.find((x) => x.id === btn.dataset.feel);
        if (f) {
          draft.feel = f.id;
          draft.round_min = f.roundMin;
          draft.headstart_s = f.headstartS;
          draft.blink_interval_s = f.blinkS;
          draft.radius_m = Math.max(100, Math.round(Math.sqrt(Math.max(snap.players.length, 3) * f.roomM2 / Math.PI) / 10) * 10);
          draw();
        }
      })
    );

    // Part 16: Update labels in-place during drag so Android touch sliders never break under your finger!
    const bindRange = (sel, lblSel, key, unit) => {
      modalRoot.querySelector(sel)?.addEventListener("input", (e) => {
        const val = Number(e.target.value);
        draft[key] = val;
        draft.feel = "custom";
        const lbl = modalRoot.querySelector(lblSel);
        if (lbl) lbl.textContent = unit ? `${val} ${unit}` : String(val);
        modalRoot.querySelectorAll("[data-feel]").forEach((b) => b.classList.remove("on"));
      });
    };
    bindRange("#rl-min", "#rl-min-v", "round_min", "min");
    bindRange("#rl-rad", "#rl-rad-v", "radius_m", "m");
    bindRange("#rl-hs", "#rl-hs-v", "headstart_s", "s");
    bindRange("#rl-blk", "#rl-blk-v", "blink_interval_s", "s");
    bindRange("#rl-sk", "#rl-sk-v", "seekers_count", "");

    modalRoot.querySelector("#rl-pw")?.addEventListener("click", () => {
      playTap();
      draft.powers_on = !draft.powers_on;
      draw();
    });

    modalRoot.querySelector("#rl-save")?.addEventListener("click", async () => {
      playTap();
      await app.client.updateSettings(draft);
      close();
    });
  };

  draw();
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function escapeAttr(s) {
  return escapeHtml(s).replace(/"/g, "&quot;");
}

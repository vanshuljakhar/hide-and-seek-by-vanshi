// Hide and Seek by Vanshi — Dual-Mode Live Map (Leaflet Dark Map + Tactical Radar SVG + Decoys & Cloaked Runners)

import { POWER_CRATES } from "./data.js";
import { renderOddballSvg } from "./oddball.js";

function metersDelta(origin, loc) {
  const cosLat = Math.max(0.05, Math.cos((origin.lat * Math.PI) / 180));
  const x = (loc.lng - origin.lng) * 111320 * cosLat;
  const y = (loc.lat - origin.lat) * 111320;
  return { x, y };
}

function deltaToLatLng(origin, dx, dy) {
  const cosLat = Math.max(0.05, Math.cos((origin.lat * Math.PI) / 180));
  return {
    lat: origin.lat + dy / 111320,
    lng: origin.lng + dx / (111320 * cosLat),
  };
}

function compassConeHtml(deg, color) {
  if (deg === null || deg === undefined || Number.isNaN(deg)) return "";
  return `<svg width="96" height="96" viewBox="-48 -48 96 96" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) rotate(${Math.round(deg)}deg);pointer-events:none;z-index:-1">
    <defs>
      <radialGradient id="beam-g" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${color}" stop-opacity="0.52"/>
        <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <path d="M0 0 L-24 -44 A48 48 0 0 1 24 -44 Z" fill="url(#beam-g)"/>
  </svg>`;
}

export class GameMapView {
  constructor(container, { preferTactical = false, onTapMove = null, onTapPickup = null, getGpsAccuracy = null, getCompassHeading = null } = {}) {
    this.container = container;
    this.preferTactical = preferTactical;
    this.onTapMove = onTapMove;
    this.onTapPickup = onTapPickup;
    this.getGpsAccuracy = getGpsAccuracy;
    this.getCompassHeading = getCompassHeading;
    this.mode = !preferTactical && typeof window.L !== "undefined" ? "leaflet-streets" : "tactical";
    this.leafletMap = null;
    this.layers = {};
    this.lastSnap = null;
    this.fittedCenter = null;
    this._waitLeafletTimer = null;
    this._init();

    // If Leaflet script is still downloading on mobile data, auto-upgrade to real street map the moment it arrives!
    if (!preferTactical && this.mode === "tactical") {
      let tries = 0;
      this._waitLeafletTimer = setInterval(() => {
        tries += 1;
        if (typeof window.L !== "undefined") {
          clearInterval(this._waitLeafletTimer);
          this._waitLeafletTimer = null;
          this.setMode("leaflet-streets");
        } else if (tries >= 24) {
          clearInterval(this._waitLeafletTimer);
          this._waitLeafletTimer = null;
        }
      }, 250);
    }
  }

  isLeaflet() {
    return this.mode === "leaflet-streets" || this.mode === "leaflet-dark" || this.mode === "leaflet-sat";
  }

  _init() {
    this.container.innerHTML = "";
    this.container.classList.remove("tactical-map");
    if (this.isLeaflet() && typeof window.L !== "undefined") {
      try {
        const div = document.createElement("div");
        div.style.cssText = "width:100%;height:100%";
        this.container.appendChild(div);
        const L = window.L;
        const initCenter = this.lastSnap?.me?.loc || this.lastSnap?.circle?.center || this.lastSnap?.center || { lat: 28.6139, lng: 77.209 };
        this.leafletMap = L.map(div, {
          zoomControl: false,
          attributionControl: false,
          center: [initCenter.lat, initCenter.lng],
          zoom: 17,
        });

        if (this.mode === "leaflet-sat") {
          L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
            maxZoom: 19,
          }).addTo(this.leafletMap);
          L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}{r}.png", {
            maxZoom: 20,
            subdomains: "abcd",
          }).addTo(this.leafletMap);
        } else if (this.mode === "leaflet-dark") {
          L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
            maxZoom: 20,
            subdomains: "abcd",
          }).addTo(this.leafletMap);
        } else {
          L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
            maxZoom: 20,
            subdomains: "abcd",
          }).addTo(this.leafletMap);
        }

        this.layers.zoneGroup = L.layerGroup().addTo(this.leafletMap);
        this.layers.fxGroup = L.layerGroup().addTo(this.leafletMap);
        this.layers.pickupGroup = L.layerGroup().addTo(this.leafletMap);
        this.layers.playerGroup = L.layerGroup().addTo(this.leafletMap);

        this.leafletMap.on("click", (ev) => {
          if (this.onTapMove) this.onTapMove({ lat: ev.latlng.lat, lng: ev.latlng.lng });
        });
        return;
      } catch {
        this.mode = "tactical";
      }
    }

    this.container.classList.add("tactical-map");
    this.svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    this.container.appendChild(this.svg);
    this.svg.addEventListener("pointerdown", (ev) => {
      if (!this.lastSnap || !this.onTapMove) return;
      const targetPickup = ev.target.closest("[data-pickup-id]");
      if (targetPickup && this.onTapPickup) {
        this.onTapPickup(Number(targetPickup.dataset.pickupId));
        return;
      }
      const rect = this.svg.getBoundingClientRect();
      const nx = (ev.clientX - rect.left) / rect.width;
      const ny = (ev.clientY - rect.top) / rect.height;
      const { origin, halfW, halfH } = this._tacticalBounds(this.lastSnap, rect.width, rect.height);
      const dx = (nx - 0.5) * 2 * halfW;
      const dy = -(ny - 0.5) * 2 * halfH;
      this.onTapMove(deltaToLatLng(origin, dx, dy));
    });
  }

  cycleMode() {
    const order = typeof window.L !== "undefined" ? ["leaflet-streets", "leaflet-sat", "leaflet-dark", "tactical"] : ["tactical"];
    const idx = order.indexOf(this.mode);
    const next = order[(idx + 1) % order.length];
    this.setMode(next);
  }

  setMode(mode) {
    const wantsLeaflet = mode === "leaflet" || mode === "leaflet-streets" || mode === "leaflet-dark" || mode === "leaflet-sat";
    const resolved = wantsLeaflet
      ? typeof window.L !== "undefined"
        ? mode === "leaflet"
          ? "leaflet-streets"
          : mode
        : "tactical"
      : "tactical";
    if (resolved === this.mode && (this.leafletMap || this.svg)) return;
    if (this.leafletMap) {
      this.leafletMap.remove();
      this.leafletMap = null;
    }
    this.mode = resolved;
    this.fittedCenter = null;
    this._init();
    if (this.lastSnap) this.update(this.lastSnap);
  }

  recenter() {
    if (!this.lastSnap) return;
    if (this.isLeaflet() && this.leafletMap) {
      const target = this.lastSnap.me?.loc || this.lastSnap.circle?.center || this.lastSnap.center;
      if (target) this.leafletMap.setView([target.lat, target.lng], 17, { animate: true });
    }
  }

  update(snap) {
    this.lastSnap = snap;
    if (this.isLeaflet() && this.leafletMap) {
      this._renderLeaflet(snap);
    } else {
      this._renderTactical(snap);
    }
  }

  _renderLeaflet(snap) {
    const L = window.L;
    const { zoneGroup, fxGroup, pickupGroup, playerGroup } = this.layers;
    zoneGroup.clearLayers();
    fxGroup.clearLayers();
    pickupGroup.clearLayers();
    playerGroup.clearLayers();

    const circle = snap.circle;
    if (circle) {
      L.circle([circle.center.lat, circle.center.lng], {
        radius: circle.radius,
        color: this.mode === "leaflet-streets" ? "#0a0e14" : "#ffffff",
        weight: 3.5,
        fillColor: "#c8f963",
        fillOpacity: 0.1,
      }).addTo(zoneGroup);

      if (circle.nextCenter && circle.nextRadius) {
        L.circle([circle.nextCenter.lat, circle.nextCenter.lng], {
          radius: circle.nextRadius,
          color: this.mode === "leaflet-streets" ? "#4e7a00" : "#c8f963",
          weight: 2.5,
          dashArray: "7 7",
          fillOpacity: 0,
        }).addTo(zoneGroup);
      }

      // Auto-fit on first render OR if real GPS just locked & relocated the safe zone!
      const shifted =
        !this.fittedCenter ||
        Math.abs(this.fittedCenter.lat - circle.center.lat) > 0.003 ||
        Math.abs(this.fittedCenter.lng - circle.center.lng) > 0.003;
      if (shifted) {
        this.fittedCenter = { lat: circle.center.lat, lng: circle.center.lng };
        const bounds = L.latLng(circle.center.lat, circle.center.lng).toBounds(circle.radius * 2.4);
        this.leafletMap.fitBounds(bounds, { padding: [36, 36] });
      }
    }

    // Live GPS accuracy ring around your real position
    const acc = typeof this.getGpsAccuracy === "function" ? this.getGpsAccuracy() : null;
    if (snap.me?.loc && acc && acc > 2 && acc < 150) {
      L.circle([snap.me.loc.lat, snap.me.loc.lng], {
        radius: acc,
        color: "#5bd6ff",
        weight: 1.5,
        fillColor: "#5bd6ff",
        fillOpacity: 0.14,
      }).addTo(fxGroup);
    }

    if (snap.sonarPulse) {
      const actor = snap.players.find((p) => p.id === snap.sonarPulse.by);
      if (actor?.loc) {
        L.circle([actor.loc.lat, actor.loc.lng], {
          radius: Math.max(40, (circle?.radius || 200) * 0.65),
          color: "#c8f963",
          weight: 3,
          dashArray: "4 8",
          fillColor: "#c8f963",
          fillOpacity: 0.12,
        }).addTo(fxGroup);
      }
    }

    for (const st of snap.powers?.strikes || []) {
      L.polyline([[st.fromLoc.lat, st.fromLoc.lng], [st.toLoc.lat, st.toLoc.lng]], { color: "#ff5a4e", weight: 4, dashArray: "8 6" }).addTo(fxGroup);
      L.circleMarker([st.toLoc.lat, st.toLoc.lng], { radius: 18, color: "#ff9a31", fillColor: "#ff5a4e", fillOpacity: 0.45 }).addTo(fxGroup);
    }

    // Decoys! Look like real runner pins to Seekers, labeled DECOY to Runners!
    const isMeSeeker = snap.me?.role === "seeker";
    for (const dc of snap.powers?.decoys || []) {
      const label = isMeSeeker ? dc.ownerName : `🎭 ${dc.ownerName} DECOY`;
      const icon = L.divIcon({
        className: "",
        html: `<div class="mk-pin${isMeSeeker ? "" : " is-stale"}">
          ${renderOddballSvg(dc.avatar, { size: 34, mood: "runner" })}
          <span class="mk-label" style="${isMeSeeker ? "" : "background:#8f7dff;color:#0a0e14"}">${escapeHtml(label)}</span>
        </div>`,
      });
      L.marker([dc.loc.lat, dc.loc.lng], { icon }).addTo(fxGroup);
    }

    // Street Power-Up Crates (Missile, Super Sonar, Smoke Bomb, Blink Jammer)
    for (const pk of snap.powers?.pickups || []) {
      const meta = POWER_CRATES[pk.kind] || POWER_CRATES.missile;
      const icon = L.divIcon({
        className: "",
        html: `<div style="transform:translate(-50%,-50%);width:40px;height:40px;border-radius:50%;background:#111722;border:2.5px solid ${meta.color};display:grid;place-items:center;box-shadow:0 0 16px ${meta.color};font-size:18px;cursor:pointer" title="${meta.name}">${meta.icon}</div>`,
      });
      const m = L.marker([pk.loc.lat, pk.loc.lng], { icon }).addTo(pickupGroup);
      m.on("click", (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (this.onTapPickup) this.onTapPickup(pk.id);
      });
    }

    const now = Date.now();
    const myHeading = typeof this.getCompassHeading === "function" ? this.getCompassHeading() : null;
    for (const p of snap.players) {
      if (!p.loc || p.ghost) continue;
      const isMe = p.id === snap.me?.id;
      const cloaked = p.cloakEndsAt && now < p.cloakEndsAt;
      const mood = p.role === "seeker" ? "seeker" : "runner";
      const cone = isMe ? compassConeHtml(myHeading, p.role === "seeker" ? "#ff5a4e" : "#c8f963") : "";
      const icon = L.divIcon({
        className: "",
        html: `<div class="mk-pin${p.role === "seeker" ? " is-seeker" : ""}${isMe ? " is-me" : ""}${p.stale ? " is-stale" : ""}">
          ${cone}
          ${renderOddballSvg(p.avatar, { size: isMe ? 42 : 34, mood, cloaked })}
          <span class="mk-label">${cloaked ? "👻 " : ""}${escapeHtml(p.name)}${p.stale ? " ?" : ""}</span>
        </div>`,
      });
      L.marker([p.loc.lat, p.loc.lng], { icon, zIndexOffset: isMe ? 600 : p.role === "seeker" ? 300 : 100 }).addTo(playerGroup);
    }
  }

  _tacticalBounds(snap, width, height) {
    const origin = snap.circle?.center || snap.center || { lat: 28.6139, lng: 77.209 };
    const r = Math.max(70, (snap.circle?.radius || snap.settings?.radius_m || 220) * 1.38);
    const aspect = width / Math.max(1, height);
    const halfH = aspect >= 1 ? r : r / aspect;
    const halfW = aspect >= 1 ? r * aspect : r;
    return { origin, halfW, halfH };
  }

  _renderTactical(snap) {
    const rect = this.svg.getBoundingClientRect();
    const W = Math.max(320, Math.round(rect.width || window.innerWidth));
    const H = Math.max(480, Math.round(rect.height || window.innerHeight));
    this.svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    const { origin, halfW, halfH } = this._tacticalBounds(snap, W, H);
    const pxPerM = W / (2 * halfW);
    const toPt = (loc) => {
      const d = metersDelta(origin, loc);
      return { x: W / 2 + d.x * pxPerM, y: H / 2 - d.y * pxPerM };
    };

    let grid = "";
    const stepM = halfW > 400 ? 100 : 50;
    const stepPx = stepM * pxPerM;
    for (let x = (W / 2) % stepPx; x < W; x += stepPx) grid += `<line x1="${x.toFixed(1)}" y1="0" x2="${x.toFixed(1)}" y2="${H}"/>`;
    for (let y = (H / 2) % stepPx; y < H; y += stepPx) grid += `<line x1="0" y1="${y.toFixed(1)}" x2="${W}" y2="${y.toFixed(1)}"/>`;

    let zoneMarkup = "";
    if (snap.circle) {
      const cPt = toPt(snap.circle.center);
      const rPx = snap.circle.radius * pxPerM;
      zoneMarkup += `
        <defs><mask id="zone-hole"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="${cPt.x.toFixed(1)}" cy="${cPt.y.toFixed(1)}" r="${rPx.toFixed(1)}" fill="#000"/></mask></defs>
        <rect width="${W}" height="${H}" fill="rgba(255,90,78,0.18)" mask="url(#zone-hole)"/>
        <circle cx="${cPt.x.toFixed(1)}" cy="${cPt.y.toFixed(1)}" r="${rPx.toFixed(1)}" fill="rgba(200,249,99,0.04)" stroke="#ffffff" stroke-width="3"/>
      `;
      if (snap.circle.nextCenter && snap.circle.nextRadius) {
        const nPt = toPt(snap.circle.nextCenter);
        zoneMarkup += `<circle cx="${nPt.x.toFixed(1)}" cy="${nPt.y.toFixed(1)}" r="${(snap.circle.nextRadius * pxPerM).toFixed(1)}" fill="none" stroke="#c8f963" stroke-width="2" stroke-dasharray="8 7"/>`;
      }
    }

    let fxMarkup = "";
    if (snap.sonarPulse) {
      const actor = snap.players.find((p) => p.id === snap.sonarPulse.by);
      if (actor?.loc) {
        const pt = toPt(actor.loc);
        fxMarkup += `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${Math.min(W, H) * 0.34}" fill="rgba(200,249,99,0.08)" stroke="#c8f963" stroke-width="3" stroke-dasharray="6 6"/>`;
      }
    }

    for (const st of snap.powers?.strikes || []) {
      const p1 = toPt(st.fromLoc);
      const p2 = toPt(st.toLoc);
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2 - 55;
      fxMarkup += `
        <path d="M${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}" fill="none" stroke="#ff7a6e" stroke-width="3.5" stroke-dasharray="7 5"/>
        <circle cx="${p2.x.toFixed(1)}" cy="${p2.y.toFixed(1)}" r="22" fill="rgba(255,90,78,0.35)" stroke="#ffb800" stroke-width="3"/>
      `;
    }

    const isMeSeeker = snap.me?.role === "seeker";
    for (const dc of snap.powers?.decoys || []) {
      const pt = toPt(dc.loc);
      fxMarkup += `
        <g transform="translate(${pt.x.toFixed(1)},${pt.y.toFixed(1)})">
          ${!isMeSeeker ? `<circle r="18" fill="none" stroke="#8f7dff" stroke-width="2" stroke-dasharray="4 4"/>` : ""}
          <circle r="10" fill="#c8f963" stroke="#0a0e14" stroke-width="3"/>
          <text y="-16" text-anchor="middle" fill="${isMeSeeker ? "#f2f5f8" : "#d8a8ff"}" stroke="#05080c" stroke-width="4" paint-order="stroke" font-family="Barlow Condensed, sans-serif" font-weight="800" font-size="14">${escapeHtml(isMeSeeker ? dc.ownerName.toUpperCase() : "🎭 DECOY")}</text>
        </g>
      `;
    }

    let pickupMarkup = "";
    for (const pk of snap.powers?.pickups || []) {
      const pt = toPt(pk.loc);
      const meta = POWER_CRATES[pk.kind] || POWER_CRATES.missile;
      pickupMarkup += `
        <g data-pickup-id="${pk.id}" style="cursor:pointer" transform="translate(${pt.x.toFixed(1)},${pt.y.toFixed(1)})">
          <circle r="24" fill="${meta.color}" opacity="0.2"/>
          <circle r="16" fill="#111722" stroke="${meta.color}" stroke-width="2.5"/>
          <text text-anchor="middle" dy="6" font-size="16">${meta.icon}</text>
        </g>
      `;
    }

    const me = snap.me;
    if (me?.loc && me.role === "seeker" && !me.ghost) {
      const mp = toPt(me.loc);
      fxMarkup += `<circle cx="${mp.x.toFixed(1)}" cy="${mp.y.toFixed(1)}" r="${((snap.settings?.catch_max_m || 35) * pxPerM).toFixed(1)}" fill="rgba(255,90,78,0.08)" stroke="rgba(255,90,78,0.45)" stroke-width="1.5" stroke-dasharray="4 4"/>`;
    }

    const now = Date.now();
    const myHeading = typeof this.getCompassHeading === "function" ? this.getCompassHeading() : null;
    let playersMarkup = "";
    for (const p of snap.players) {
      if (!p.loc || p.ghost) continue;
      const pt = toPt(p.loc);
      const isMe = p.id === me?.id;
      const cloaked = p.cloakEndsAt && now < p.cloakEndsAt;
      const col = p.role === "seeker" ? "#ff5a4e" : "#c8f963";
      const op = cloaked ? 0.42 : p.stale ? 0.45 : 1;
      const r = isMe ? 13 : 10;
      const coneSvg =
        isMe && myHeading !== null && !Number.isNaN(myHeading)
          ? `<g transform="rotate(${Math.round(myHeading)})"><path d="M0 0 L-22 -48 A52 52 0 0 1 22 -48 Z" fill="${col}" opacity="0.28"/></g>`
          : "";
      playersMarkup += `
        <g opacity="${op}" transform="translate(${pt.x.toFixed(1)},${pt.y.toFixed(1)})">
          ${coneSvg}
          ${cloaked ? `<circle r="22" fill="rgba(143,125,255,0.28)" stroke="#8f7dff" stroke-width="2" stroke-dasharray="4 4"/>` : ""}
          ${isMe ? `<circle r="21" fill="rgba(255,255,255,0.18)"/>` : ""}
          ${p.role === "seeker"
            ? `<rect x="${-r}" y="${-r}" width="${r * 2}" height="${r * 2}" rx="4" fill="${col}" stroke="${isMe ? "#fff" : "#0a0e14"}" stroke-width="3"/>`
            : `<circle r="${r}" fill="${col}" stroke="${isMe ? "#fff" : "#0a0e14"}" stroke-width="3"/>`
          }
          <text y="${-r - 6}" text-anchor="middle" fill="#f2f5f8" stroke="#05080c" stroke-width="4" paint-order="stroke" font-family="Barlow Condensed, sans-serif" font-weight="800" font-size="14">${cloaked ? "👻 " : ""}${escapeHtml(p.name.toUpperCase())}${p.stale ? " ?" : ""}</text>
        </g>
      `;
    }

    this.svg.innerHTML = `<g stroke="#1b2838" stroke-width="1">${grid}</g>${zoneMarkup}${fxMarkup}${pickupMarkup}${playersMarkup}`;
  }

  destroy() {
    if (this._waitLeafletTimer) {
      clearInterval(this._waitLeafletTimer);
      this._waitLeafletTimer = null;
    }
    if (this.leafletMap) {
      this.leafletMap.remove();
      this.leafletMap = null;
    }
    this.container.classList.remove("tactical-map");
    this.container.innerHTML = "";
  }
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

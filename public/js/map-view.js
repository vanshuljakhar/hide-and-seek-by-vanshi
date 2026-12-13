// Hide and Seek by Vanshi — v5.0 Pooled 60fps Live Map Engine (Leaflet Streets/Satellite/Dark + Tactical Radar)
// Zero layer thrashing, pixel-exact markers, live compass beam, danger zone mask, Seeker catch ring & smart auto-follow!

import { POWER_CRATES } from "./data.js";
import { renderOddballSvg } from "./oddball.js";

let mapInstanceUid = 1;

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

function circleRingLatLngs(center, radiusM, steps = 48) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const ang = (i / steps) * Math.PI * 2;
    const ll = deltaToLatLng(center, Math.cos(ang) * radiusM, Math.sin(ang) * radiusM);
    pts.push([ll.lat, ll.lng]);
  }
  return pts;
}

const WORLD_OUTER_RING = [
  [85, -180],
  [85, 180],
  [-85, 180],
  [-85, -180],
];

function compassConeHtml(uid, deg, color) {
  const visible = deg !== null && deg !== undefined && !Number.isNaN(deg);
  const rot = visible ? Math.round(deg) : 0;
  return `<svg class="my-compass-cone" data-cone="${uid}" width="104" height="104" viewBox="-52 -52 104 104" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) rotate(${rot}deg);opacity:${visible ? 1 : 0};transition:transform 0.16s linear,opacity 0.25s ease;pointer-events:none;z-index:-1">
    <defs>
      <radialGradient id="beam-g-${uid}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${color}" stop-opacity="0.55"/>
        <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <path d="M0 0 L-26 -48 A52 52 0 0 1 26 -48 Z" fill="url(#beam-g-${uid})"/>
  </svg>`;
}

export class GameMapView {
  constructor(
    container,
    {
      preferTactical = false,
      onTapMove = null,
      onTapPickup = null,
      getGpsAccuracy = null,
      getCompassHeading = null,
      onTileOffline = null,
    } = {}
  ) {
    this._uid = mapInstanceUid++;
    this.container = container;
    this.preferTactical = preferTactical;
    this.onTapMove = onTapMove;
    this.onTapPickup = onTapPickup;
    this.getGpsAccuracy = getGpsAccuracy;
    this.getCompassHeading = getCompassHeading;
    this.onTileOffline = onTileOffline;
    this.mode = !preferTactical && typeof window.L !== "undefined" ? "leaflet-streets" : "tactical";

    this.leafletMap = null;
    this.svg = null;
    this.lastSnap = null;
    this.fittedCenter = null;
    this.followMe = true;
    this._tileErrorCount = 0;
    this._offlineNotified = false;
    this._resizeObserver = null;
    this._onResize = null;
    this._waitLeafletTimer = null;

    // Pooled persistent Leaflet objects (eliminates layer thrashing & flickering!)
    this._resetPool();
    this._init();

    // Fallback check in case Leaflet loads asynchronously
    if (!preferTactical && this.mode === "tactical") {
      let tries = 0;
      this._waitLeafletTimer = setInterval(() => {
        tries += 1;
        if (typeof window.L !== "undefined") {
          clearInterval(this._waitLeafletTimer);
          this._waitLeafletTimer = null;
          this.setMode("leaflet-streets");
        } else if (tries >= 20) {
          clearInterval(this._waitLeafletTimer);
          this._waitLeafletTimer = null;
        }
      }, 200);
    }
  }

  _resetPool() {
    this.playerMarkers = new Map();
    this.pickupMarkers = new Map();
    this.decoyMarkers = new Map();
    this.strikeLayers = [];
    this.zoneRing = null;
    this.nextZoneRing = null;
    this.dangerMask = null;
    this.gpsAccCircle = null;
    this.catchRangeCircle = null;
    this.sonarCircle = null;
    this._lastMaskKey = "";
  }

  isLeaflet() {
    return this.mode === "leaflet-streets" || this.mode === "leaflet-dark" || this.mode === "leaflet-sat";
  }

  _init() {
    this._teardownResize();
    this._resetPool();
    this.container.innerHTML = "";
    this.container.classList.remove("tactical-map");
    this._tileErrorCount = 0;
    this._offlineNotified = false;

    if (this.isLeaflet() && typeof window.L !== "undefined") {
      try {
        const div = document.createElement("div");
        div.style.cssText = "width:100%;height:100%";
        this.container.appendChild(div);
        const L = window.L;
        const initCenter =
          this.lastSnap?.me?.loc || this.lastSnap?.circle?.center || this.lastSnap?.center || { lat: 28.6139, lng: 77.209 };

        this.leafletMap = L.map(div, {
          zoomControl: false,
          attributionControl: false,
          preferCanvas: true,
          center: [initCenter.lat, initCenter.lng],
          zoom: 17,
          maxZoom: 20,
          minZoom: 3,
        });

        const onTileErr = () => {
          this._tileErrorCount += 1;
          if (this._tileErrorCount >= 6 && !this._offlineNotified) {
            this._offlineNotified = true;
            if (this.onTileOffline) this.onTileOffline();
          }
        };

        if (this.mode === "leaflet-sat") {
          L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
            maxNativeZoom: 17,
            maxZoom: 20,
          })
            .on("tileerror", onTileErr)
            .addTo(this.leafletMap);
          L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}{r}.png", {
            maxNativeZoom: 18,
            maxZoom: 20,
            subdomains: "abcd",
          }).addTo(this.leafletMap);
        } else if (this.mode === "leaflet-dark") {
          L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
            maxNativeZoom: 18,
            maxZoom: 20,
            subdomains: "abcd",
          })
            .on("tileerror", onTileErr)
            .addTo(this.leafletMap);
        } else {
          L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
            maxNativeZoom: 18,
            maxZoom: 20,
            subdomains: "abcd",
          })
            .on("tileerror", onTileErr)
            .addTo(this.leafletMap);
        }

        // Pause auto-follow when user drags/pans the map so map never fights their finger!
        this.leafletMap.on("dragstart", () => {
          this.followMe = false;
        });

        this.leafletMap.on("click", (ev) => {
          if (this.onTapMove) this.onTapMove({ lat: ev.latlng.lat, lng: ev.latlng.lng });
        });

        // Eliminate gray/half-loaded tiles after mount & orientation/resize!
        requestAnimationFrame(() => this.leafletMap?.invalidateSize(false));
        setTimeout(() => this.leafletMap?.invalidateSize(false), 260);
        setTimeout(() => this.leafletMap?.invalidateSize(false), 700);

        if (typeof ResizeObserver !== "undefined") {
          this._resizeObserver = new ResizeObserver(() => {
            this.leafletMap?.invalidateSize(false);
          });
          this._resizeObserver.observe(this.container);
        } else {
          this._onResize = () => this.leafletMap?.invalidateSize(false);
          window.addEventListener("resize", this._onResize);
        }
        return;
      } catch {
        this.mode = "tactical";
      }
    }

    // Zero-dependency Offline Tactical Radar SVG Map
    this.container.classList.add("tactical-map");
    this.svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    this.container.appendChild(this.svg);
    this.svg.addEventListener("pointerdown", (ev) => {
      if (!this.lastSnap) return;
      const targetPickup = ev.target.closest("[data-pickup-id]");
      if (targetPickup && this.onTapPickup) {
        ev.stopPropagation();
        this.onTapPickup(Number(targetPickup.dataset.pickupId));
        return;
      }
      if (!this.onTapMove) return;
      const rect = this.svg.getBoundingClientRect();
      const nx = (ev.clientX - rect.left) / Math.max(1, rect.width);
      const ny = (ev.clientY - rect.top) / Math.max(1, rect.height);
      const { origin, halfW, halfH } = this._tacticalBounds(this.lastSnap, rect.width, rect.height);
      const dx = (nx - 0.5) * 2 * halfW;
      const dy = -(ny - 0.5) * 2 * halfH;
      this.onTapMove(deltaToLatLng(origin, dx, dy));
    });
  }

  _teardownResize() {
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    if (this._onResize) {
      window.removeEventListener("resize", this._onResize);
      this._onResize = null;
    }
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
    this.followMe = true;
    if (this.isLeaflet() && this.leafletMap) {
      const target = this.lastSnap.me?.loc || this.lastSnap.circle?.center || this.lastSnap.center;
      if (target) {
        const z = Math.max(16, Math.min(18, this.leafletMap.getZoom() || 17));
        this.leafletMap.setView([target.lat, target.lng], z, { animate: true });
      }
    } else if (this.svg) {
      this._renderTactical(this.lastSnap);
    }
  }

  fitZone() {
    if (!this.lastSnap?.circle || !this.isLeaflet() || !this.leafletMap) return;
    const L = window.L;
    this.followMe = false;
    const c = this.lastSnap.circle;
    const bounds = L.latLng(c.center.lat, c.center.lng).toBounds(c.radius * 2.4);
    this.leafletMap.fitBounds(bounds, { padding: [36, 36], animate: true });
  }

  // GPU-only compass cone update — zero layer rebuilds, zero marker flicker!
  updateCompassHeading(deg) {
    if (deg === null || deg === undefined || Number.isNaN(deg)) return;
    const rot = Math.round(deg);
    const cone = this.container.querySelector(`[data-cone="${this._uid}"]`);
    if (cone) {
      cone.style.opacity = "1";
      cone.style.transform = `translate(-50%,-50%) rotate(${rot}deg)`;
      return;
    }
    const tacCone = this.container.querySelector(`[data-tcone="${this._uid}"]`);
    if (tacCone) {
      tacCone.setAttribute("transform", `rotate(${rot})`);
      tacCone.setAttribute("opacity", "1");
    }
  }

  update(snap) {
    this.lastSnap = snap;
    if (this.isLeaflet() && this.leafletMap) {
      this._renderLeaflet(snap);
    } else if (this.svg) {
      this._renderTactical(snap);
    }
  }

  _renderLeaflet(snap) {
    const L = window.L;
    const map = this.leafletMap;
    const circle = snap.circle;
    const isLightStreets = this.mode === "leaflet-streets";

    // 1. Safe Zone Ring + Inverted Red Danger Mask + Next Zone Preview (Pooled!)
    if (circle) {
      const ringColor = isLightStreets ? "#111114" : "#ffffff";
      if (!this.zoneRing) {
        this.zoneRing = L.circle([circle.center.lat, circle.center.lng], {
          radius: circle.radius,
          color: ringColor,
          weight: 3.5,
          fillColor: "#c8f963",
          fillOpacity: 0.05,
          interactive: false,
        }).addTo(map);
      } else {
        this.zoneRing.setLatLng([circle.center.lat, circle.center.lng]);
        this.zoneRing.setRadius(circle.radius);
      }

      // Red-tinted danger area OUTSIDE the Safe Zone (recompute ring only when shifted > 1m)
      const maskKey = `${circle.center.lat.toFixed(5)},${circle.center.lng.toFixed(5)},${Math.round(circle.radius)}`;
      if (maskKey !== this._lastMaskKey) {
        this._lastMaskKey = maskKey;
        const hole = circleRingLatLngs(circle.center, circle.radius, 48);
        if (!this.dangerMask) {
          this.dangerMask = L.polygon([WORLD_OUTER_RING, hole], {
            stroke: false,
            fillColor: "#fa2d48",
            fillOpacity: isLightStreets ? 0.16 : 0.22,
            interactive: false,
          }).addTo(map);
        } else {
          this.dangerMask.setLatLngs([WORLD_OUTER_RING, hole]);
        }
      }

      if (circle.nextCenter && circle.nextRadius) {
        const nextCol = isLightStreets ? "#19a84b" : "#c8f963";
        if (!this.nextZoneRing) {
          this.nextZoneRing = L.circle([circle.nextCenter.lat, circle.nextCenter.lng], {
            radius: circle.nextRadius,
            color: nextCol,
            weight: 2.2,
            dashArray: "7 7",
            fillOpacity: 0,
            interactive: false,
          }).addTo(map);
        } else {
          this.nextZoneRing.setLatLng([circle.nextCenter.lat, circle.nextCenter.lng]);
          this.nextZoneRing.setRadius(circle.nextRadius);
        }
      } else if (this.nextZoneRing) {
        this.nextZoneRing.remove();
        this.nextZoneRing = null;
      }

      // Fit full zone on first render OR if real GPS just relocated the arena!
      const shifted =
        !this.fittedCenter ||
        Math.abs(this.fittedCenter.lat - circle.center.lat) > 0.0025 ||
        Math.abs(this.fittedCenter.lng - circle.center.lng) > 0.0025;
      if (shifted) {
        this.fittedCenter = { lat: circle.center.lat, lng: circle.center.lng };
        const bounds = L.latLng(circle.center.lat, circle.center.lng).toBounds(circle.radius * 2.4);
        map.fitBounds(bounds, { padding: [36, 36] });
      }
    }

    // 2. Live GPS Accuracy Halo (Pooled)
    const acc = typeof this.getGpsAccuracy === "function" ? this.getGpsAccuracy() : null;
    if (snap.me?.loc && acc && acc > 2 && acc < 150) {
      if (!this.gpsAccCircle) {
        this.gpsAccCircle = L.circle([snap.me.loc.lat, snap.me.loc.lng], {
          radius: acc,
          color: "#38c6ff",
          weight: 1.5,
          fillColor: "#38c6ff",
          fillOpacity: 0.14,
          interactive: false,
        }).addTo(map);
      } else {
        this.gpsAccCircle.setLatLng([snap.me.loc.lat, snap.me.loc.lng]);
        this.gpsAccCircle.setRadius(acc);
      }
    } else if (this.gpsAccCircle) {
      this.gpsAccCircle.remove();
      this.gpsAccCircle = null;
    }

    // 3. Seeker Catch-Range Circle on Leaflet (Previously missing!)
    if (snap.me?.loc && snap.me.role === "seeker" && !snap.me.ghost) {
      const catchRad = snap.settings?.catch_max_m || 35;
      if (!this.catchRangeCircle) {
        this.catchRangeCircle = L.circle([snap.me.loc.lat, snap.me.loc.lng], {
          radius: catchRad,
          color: "#fa2d48",
          weight: 2,
          dashArray: "5 6",
          fillColor: "#fa2d48",
          fillOpacity: 0.09,
          interactive: false,
        }).addTo(map);
      } else {
        this.catchRangeCircle.setLatLng([snap.me.loc.lat, snap.me.loc.lng]);
        this.catchRangeCircle.setRadius(catchRad);
      }
    } else if (this.catchRangeCircle) {
      this.catchRangeCircle.remove();
      this.catchRangeCircle = null;
    }

    // 4. Active Sonar Pulse Halo (Pooled)
    const sonarActor = snap.sonarPulse ? snap.players.find((p) => p.id === snap.sonarPulse.by) : null;
    if (sonarActor?.loc) {
      const sRad = Math.max(40, (circle?.radius || 200) * 0.65);
      if (!this.sonarCircle) {
        this.sonarCircle = L.circle([sonarActor.loc.lat, sonarActor.loc.lng], {
          radius: sRad,
          color: "#c8f963",
          weight: 3,
          dashArray: "4 8",
          fillColor: "#c8f963",
          fillOpacity: 0.12,
          interactive: false,
        }).addTo(map);
      } else {
        this.sonarCircle.setLatLng([sonarActor.loc.lat, sonarActor.loc.lng]);
        this.sonarCircle.setRadius(sRad);
      }
    } else if (this.sonarCircle) {
      this.sonarCircle.remove();
      this.sonarCircle = null;
    }

    // 5. Active Missile Strikes (Short-lived FX)
    for (const sl of this.strikeLayers) sl.remove();
    this.strikeLayers = [];
    for (const st of snap.powers?.strikes || []) {
      this.strikeLayers.push(
        L.polyline(
          [
            [st.fromLoc.lat, st.fromLoc.lng],
            [st.toLoc.lat, st.toLoc.lng],
          ],
          { color: "#fa2d48", weight: 4, dashArray: "8 6", interactive: false }
        ).addTo(map),
        L.circleMarker([st.toLoc.lat, st.toLoc.lng], {
          radius: 18,
          color: "#ffb800",
          fillColor: "#fa2d48",
          fillOpacity: 0.45,
          interactive: false,
        }).addTo(map)
      );
    }

    // 6. Pooled Decoy Markers (Pixel-centered iconSize [0,0])
    const isMeSeeker = snap.me?.role === "seeker";
    const seenDecoys = new Set();
    for (const dc of snap.powers?.decoys || []) {
      seenDecoys.add(dc.id);
      const label = isMeSeeker ? dc.ownerName : `🎭 ${dc.ownerName} DECOY`;
      const key = `${label}|${isMeSeeker}`;
      const cur = this.decoyMarkers.get(dc.id);
      if (!cur || cur.key !== key) {
        if (cur) cur.marker.remove();
        const icon = L.divIcon({
          className: "",
          iconSize: [0, 0],
          iconAnchor: [0, 0],
          html: `<div class="mk-pin${isMeSeeker ? "" : " is-stale"}">
            ${renderOddballSvg(dc.avatar, { size: 34, mood: "runner" })}
            <span class="mk-label" style="${isMeSeeker ? "" : "background:#8f7dff;color:#050507"}">${escapeHtml(label)}</span>
          </div>`,
        });
        const marker = L.marker([dc.loc.lat, dc.loc.lng], { icon, interactive: false }).addTo(map);
        this.decoyMarkers.set(dc.id, { marker, key });
      } else {
        cur.marker.setLatLng([dc.loc.lat, dc.loc.lng]);
      }
    }
    for (const [id, entry] of this.decoyMarkers.entries()) {
      if (!seenDecoys.has(id)) {
        entry.marker.remove();
        this.decoyMarkers.delete(id);
      }
    }

    // 7. Pooled Street Power-Up Crate Markers (Zero flicker -> 100% reliably tappable!)
    const seenPickups = new Set();
    for (const pk of snap.powers?.pickups || []) {
      seenPickups.add(pk.id);
      const cur = this.pickupMarkers.get(pk.id);
      if (!cur) {
        const meta = POWER_CRATES[pk.kind] || POWER_CRATES.missile;
        const icon = L.divIcon({
          className: "",
          iconSize: [44, 44],
          iconAnchor: [22, 22],
          html: `<div style="width:44px;height:44px;border-radius:50%;background:rgba(14,14,18,0.88);border:2.5px solid ${meta.color};display:grid;place-items:center;box-shadow:0 0 18px ${meta.color};font-size:20px;cursor:pointer" title="${meta.name}">${meta.icon}</div>`,
        });
        const marker = L.marker([pk.loc.lat, pk.loc.lng], { icon, zIndexOffset: 240 }).addTo(map);
        const pkId = pk.id;
        marker.on("click", (ev) => {
          L.DomEvent.stopPropagation(ev);
          if (this.onTapPickup) this.onTapPickup(pkId);
        });
        this.pickupMarkers.set(pk.id, { marker, kind: pk.kind });
      } else {
        cur.marker.setLatLng([pk.loc.lat, pk.loc.lng]);
      }
    }
    for (const [id, entry] of this.pickupMarkers.entries()) {
      if (!seenPickups.has(id)) {
        entry.marker.remove();
        this.pickupMarkers.delete(id);
      }
    }

    // 8. Pooled Player Markers (Smooth .setLatLng(), NEVER destroys SVG unless state changes!)
    const now = Date.now();
    const myHeading = typeof this.getCompassHeading === "function" ? this.getCompassHeading() : null;
    const seenPlayers = new Set();
    for (const p of snap.players) {
      if (!p.loc || p.ghost) continue;
      seenPlayers.add(p.id);
      const isMe = p.id === snap.me?.id;
      const cloaked = !!(p.cloakEndsAt && now < p.cloakEndsAt);
      const mood = p.role === "seeker" ? "seeker" : "runner";
      const avSig = JSON.stringify(p.avatar || {});
      const key = `${p.name}|${p.role}|${isMe}|${cloaked}|${!!p.stale}|${avSig}`;
      const cur = this.playerMarkers.get(p.id);

      if (!cur || cur.key !== key) {
        if (cur) cur.marker.remove();
        const cone = isMe ? compassConeHtml(this._uid, myHeading, p.role === "seeker" ? "#fa2d48" : "#c8f963") : "";
        const icon = L.divIcon({
          className: "",
          iconSize: [0, 0],
          iconAnchor: [0, 0],
          html: `<div class="mk-pin${p.role === "seeker" ? " is-seeker" : ""}${isMe ? " is-me" : ""}${p.stale ? " is-stale" : ""}">
            ${cone}
            ${renderOddballSvg(p.avatar, { size: isMe ? 42 : 34, mood, cloaked })}
            <span class="mk-label">${cloaked ? "👻 " : ""}${escapeHtml(p.name)}${p.stale ? " ?" : ""}</span>
          </div>`,
        });
        const marker = L.marker([p.loc.lat, p.loc.lng], {
          icon,
          interactive: false,
          zIndexOffset: isMe ? 600 : p.role === "seeker" ? 300 : 100,
        }).addTo(map);
        this.playerMarkers.set(p.id, { marker, key });
      } else {
        cur.marker.setLatLng([p.loc.lat, p.loc.lng]);
      }
    }
    for (const [id, entry] of this.playerMarkers.entries()) {
      if (!seenPlayers.has(id)) {
        entry.marker.remove();
        this.playerMarkers.delete(id);
      }
    }

    // 9. Smart Auto-Follow: smoothly pan toward you if you walk near the screen edge while followMe is on!
    if (this.followMe && snap.me?.loc && this.fittedCenter) {
      const curBounds = map.getBounds();
      if (curBounds && !curBounds.pad(-0.22).contains([snap.me.loc.lat, snap.me.loc.lng])) {
        map.panTo([snap.me.loc.lat, snap.me.loc.lng], { animate: true, duration: 0.45 });
      }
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
      const holeId = `zone-hole-${this._uid}`;
      zoneMarkup += `
        <defs><mask id="${holeId}"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="${cPt.x.toFixed(1)}" cy="${cPt.y.toFixed(1)}" r="${rPx.toFixed(1)}" fill="#000"/></mask></defs>
        <rect width="${W}" height="${H}" fill="rgba(250,45,72,0.18)" mask="url(#${holeId})"/>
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
        <circle cx="${p2.x.toFixed(1)}" cy="${p2.y.toFixed(1)}" r="22" fill="rgba(250,45,72,0.35)" stroke="#ffb800" stroke-width="3"/>
      `;
    }

    const isMeSeeker = snap.me?.role === "seeker";
    for (const dc of snap.powers?.decoys || []) {
      const pt = toPt(dc.loc);
      fxMarkup += `
        <g transform="translate(${pt.x.toFixed(1)},${pt.y.toFixed(1)})">
          ${!isMeSeeker ? `<circle r="18" fill="none" stroke="#a88bff" stroke-width="2" stroke-dasharray="4 4"/>` : ""}
          <circle r="10" fill="#c8f963" stroke="#050507" stroke-width="3"/>
          <text y="-16" text-anchor="middle" fill="${isMeSeeker ? "#f5f5f7" : "#d8a8ff"}" stroke="#000000" stroke-width="4" paint-order="stroke" font-family="Barlow Condensed, sans-serif" font-weight="800" font-size="14">${escapeHtml(isMeSeeker ? dc.ownerName.toUpperCase() : "🎭 DECOY")}</text>
        </g>
      `;
    }

    let pickupMarkup = "";
    for (const pk of snap.powers?.pickups || []) {
      const pt = toPt(pk.loc);
      const meta = POWER_CRATES[pk.kind] || POWER_CRATES.missile;
      pickupMarkup += `
        <g data-pickup-id="${pk.id}" style="cursor:pointer" transform="translate(${pt.x.toFixed(1)},${pt.y.toFixed(1)})">
          <circle r="24" fill="${meta.color}" opacity="0.22"/>
          <circle r="16" fill="#111114" stroke="${meta.color}" stroke-width="2.5"/>
          <text text-anchor="middle" dy="6" font-size="16">${meta.icon}</text>
        </g>
      `;
    }

    const me = snap.me;
    if (me?.loc && me.role === "seeker" && !me.ghost) {
      const mp = toPt(me.loc);
      fxMarkup += `<circle cx="${mp.x.toFixed(1)}" cy="${mp.y.toFixed(1)}" r="${((snap.settings?.catch_max_m || 35) * pxPerM).toFixed(1)}" fill="rgba(250,45,72,0.09)" stroke="rgba(250,45,72,0.5)" stroke-width="1.5" stroke-dasharray="4 4"/>`;
    }

    const now = Date.now();
    const myHeading = typeof this.getCompassHeading === "function" ? this.getCompassHeading() : null;
    const hasHeading = myHeading !== null && !Number.isNaN(myHeading);
    let playersMarkup = "";
    for (const p of snap.players) {
      if (!p.loc || p.ghost) continue;
      const pt = toPt(p.loc);
      const isMe = p.id === me?.id;
      const cloaked = p.cloakEndsAt && now < p.cloakEndsAt;
      const col = p.role === "seeker" ? "#fa2d48" : "#c8f963";
      const op = cloaked ? 0.42 : p.stale ? 0.45 : 1;
      const r = isMe ? 13 : 10;
      const coneSvg = isMe
        ? `<g data-tcone="${this._uid}" opacity="${hasHeading ? 1 : 0}" transform="rotate(${hasHeading ? Math.round(myHeading) : 0})"><path d="M0 0 L-22 -48 A52 52 0 0 1 22 -48 Z" fill="${col}" opacity="0.3"/></g>`
        : "";
      playersMarkup += `
        <g opacity="${op}" transform="translate(${pt.x.toFixed(1)},${pt.y.toFixed(1)})">
          ${coneSvg}
          ${cloaked ? `<circle r="22" fill="rgba(168,139,255,0.28)" stroke="#a88bff" stroke-width="2" stroke-dasharray="4 4"/>` : ""}
          ${isMe ? `<circle r="21" fill="rgba(255,255,255,0.18)"/>` : ""}
          ${
            p.role === "seeker"
              ? `<rect x="${-r}" y="${-r}" width="${r * 2}" height="${r * 2}" rx="4" fill="${col}" stroke="${isMe ? "#fff" : "#050507"}" stroke-width="3"/>`
              : `<circle r="${r}" fill="${col}" stroke="${isMe ? "#fff" : "#050507"}" stroke-width="3"/>`
          }
          <text y="${-r - 6}" text-anchor="middle" fill="#f5f5f7" stroke="#000000" stroke-width="4" paint-order="stroke" font-family="Barlow Condensed, sans-serif" font-weight="800" font-size="14">${cloaked ? "👻 " : ""}${escapeHtml(p.name.toUpperCase())}${p.stale ? " ?" : ""}</text>
        </g>
      `;
    }

    this.svg.innerHTML = `<g stroke="#1b2230" stroke-width="1">${grid}</g>${zoneMarkup}${fxMarkup}${pickupMarkup}${playersMarkup}`;
  }

  destroy() {
    this._teardownResize();
    if (this._waitLeafletTimer) {
      clearInterval(this._waitLeafletTimer);
      this._waitLeafletTimer = null;
    }
    if (this.leafletMap) {
      this.leafletMap.remove();
      this.leafletMap = null;
    }
    this._resetPool();
    this.container.classList.remove("tactical-map");
    this.container.innerHTML = "";
  }
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

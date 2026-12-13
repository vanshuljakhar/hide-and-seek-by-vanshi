// Hide and Seek by Vanshi — Main Application Controller & Apple-Glass 4-Tab Navigation

import { GameClient } from "./engine.js";
import { applyTheme, loadProfile, updateProfile } from "./storage.js";
import { checkForUpdates, getUpdateState, openUpdateModal } from "./updater.js";
import { renderSafehouse } from "./screens/safehouse.js";
import { renderOddballsScreen } from "./screens/oddballs.js";
import { renderShopScreen } from "./screens/shop.js";
import { renderProfileScreen } from "./screens/profile.js";
import { openPlayActionModal, openSoloSetupModal, renderLobbyScreen } from "./screens/lobby.js";
import { GameScreenController } from "./screens/game.js";
import { renderRecapScreen } from "./screens/recap.js";
import { playTap } from "./audio.js";

// Clean 4-Tab Apple Liquid Glass Dock — Hide and Seek by Vanshi
const TABS = [
  { id: "play", label: "Play" },
  { id: "oddballs", label: "Oddballs" },
  { id: "shop", label: "Shop", badge: "NEW" },
  { id: "profile", label: "Profile" },
];

function tabIcon(id, active) {
  const sw = active ? "2.3" : "1.9";
  const base = `class="tabbar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;
  if (id === "play") {
    return active
      ? `<svg ${base}><path d="M6.8 4.8c0-.9 1-1.4 1.7-.9l10.6 7.2a1.1 1.1 0 0 1 0 1.8L8.5 20.1c-.7.5-1.7 0-1.7-.9z" fill="currentColor" stroke="none"/></svg>`
      : `<svg ${base}><path d="M7 4.8c0-.8.9-1.3 1.6-.8l10.2 7.1a1.1 1.1 0 0 1 0 1.8L8.6 20c-.7.5-1.6 0-1.6-.8z"/></svg>`;
  }
  if (id === "oddballs") {
    return `<svg ${base}><circle cx="12" cy="12" r="8.2" ${active ? 'fill="currentColor" fill-opacity="0.16"' : ""}/><circle cx="9.2" cy="10.5" r="1.25" fill="currentColor" stroke="none"/><circle cx="14.8" cy="10.5" r="1.25" fill="currentColor" stroke="none"/><path d="M9 14.8c1.5 1.4 4.5 1.4 6 0"/></svg>`;
  }
  if (id === "shop") {
    return `<svg ${base}><path d="M6 8.2h12l-1 11.3a1.5 1.5 0 0 1-1.5 1.3h-7A1.5 1.5 0 0 1 7 19.5L6 8.2z" ${active ? 'fill="currentColor" fill-opacity="0.18"' : ""}/><path d="M9 8.2V6a3 3 0 0 1 6 0v2.2"/></svg>`;
  }
  return `<svg ${base}><circle cx="12" cy="8" r="3.8" ${active ? 'fill="currentColor" fill-opacity="0.2"' : ""}/><path d="M5 19.8c1.4-4 12.6-4 14 0"/></svg>`;
}

class VanshiApp {
  constructor() {
    this.root = document.getElementById("root");
    this.toastRoot = document.getElementById("toast-root");
    this.activeTab = "play";
    this.inRoom = false;
    this.rolePreference = "random";
    this.lastRecordedRound = null;
    this.lastRoundRewards = null;
    this.gameCtrl = null;
    this.recapCtrl = null;
    this.lastRoomPhase = null;

    const prof = loadProfile();
    this.client = new GameClient((snap) => this.onRoomUpdate(snap));

    this.renderShell();

    // Handle ?join=CODE links automatically
    const qs = new URLSearchParams(window.location.search);
    const joinCode = qs.get("join");
    if (joinCode) {
      openPlayActionModal(this, joinCode);
    }

    // Silent background check for newer app versions on launch & resume
    if (prof.prefs?.autoCheckUpdates !== false) {
      setTimeout(() => {
        checkForUpdates(this, { manual: false, autoLaunch: true });
      }, 1500);
    }
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      const p = loadProfile();
      if (p.prefs?.autoCheckUpdates === false) return;
      const last = Number(p.prefs?.lastUpdateCheck) || 0;
      if (Date.now() - last > 30 * 60 * 1000) {
        checkForUpdates(this, { manual: false, autoLaunch: true });
      }
    });
  }

  checkUpdates(manual = true) {
    return checkForUpdates(this, { manual, autoLaunch: true });
  }

  openUpdateSheet() {
    openUpdateModal(this, { autoStart: false });
  }

  setThemeMode(mode) {
    const next = mode === "light" ? "light" : "dark";
    updateProfile((p) => {
      p.prefs.theme = next;
    });
    applyTheme(next, true);
    playTap();
    return next;
  }

  toggleTheme() {
    const cur = loadProfile().prefs?.theme || "dark";
    const next = this.setThemeMode(cur === "dark" ? "light" : "dark");
    this.toast(next === "light" ? "☀️ Apple Light UI active" : "🌑 Matte Black AMOLED active");
    if (!this.inRoom) this.renderShell({ skipAnim: true });
    return next;
  }

  toast(message, tone = "ok") {
    if (!this.toastRoot) return;
    const el = document.createElement("div");
    el.className = `toast${tone === "warn" ? " warn" : tone === "danger" ? " danger" : ""}`;
    el.textContent = message;
    this.toastRoot.appendChild(el);
    setTimeout(() => {
      el.classList.add("is-leaving");
      setTimeout(() => el.remove(), 220);
    }, 3000);
  }

  _cleanupRoomControllers() {
    if (this.gameCtrl) {
      this.gameCtrl.destroy();
      this.gameCtrl = null;
    }
    if (this.recapCtrl) {
      this.recapCtrl.destroy();
      this.recapCtrl = null;
    }
    this.lastRoomPhase = null;
  }

  openTab(tabId, opts = {}) {
    this.inRoom = false;
    this._cleanupRoomControllers();
    this.activeTab = tabId;
    this.renderShell(opts);
  }

  openPlayModal(code = "") {
    openPlayActionModal(this, code);
  }

  openSoloSetupModal() {
    openSoloSetupModal(this);
  }

  enterRoomView() {
    this.inRoom = true;
    this._cleanupRoomControllers();
    if (this.client.snap) this.onRoomUpdate(this.client.snap);
  }

  resumeRoom() {
    if (!this.client.snap) return;
    this.enterRoomView();
  }

  async leaveRoom() {
    this._cleanupRoomControllers();
    this.inRoom = false;
    await this.client.leave();
    this.renderShell();
  }

  onRoomUpdate(snap) {
    if (!this.inRoom || !snap) return;
    if (snap.status === "lobby") {
      if (this.lastRoomPhase !== "lobby") {
        this._cleanupRoomControllers();
        this.lastRoomPhase = "lobby";
      }
      renderLobbyScreen(this.root, this, snap);
    } else if (snap.status === "running") {
      if (this.lastRoomPhase !== "running") {
        this._cleanupRoomControllers();
        this.lastRoomPhase = "running";
        this.gameCtrl = new GameScreenController(this.root, this);
      }
      this.gameCtrl.update(snap);
    } else if (snap.status === "ended") {
      if (this.lastRoomPhase !== "ended") {
        this._cleanupRoomControllers();
        this.lastRoomPhase = "ended";
        this.recapCtrl = renderRecapScreen(this.root, this, snap);
      }
    }
  }

  renderShell(opts = {}) {
    const hasActiveRound = this.client.code && this.client.snap && this.client.snap.status !== "ended";
    const hasUpdate = getUpdateState().status === "available";
    const animClass = opts.skipAnim ? "" : " page-enter";
    this.root.innerHTML = `
      <div id="page-slot" class="${animClass.trim()}"></div>
      ${
        hasActiveRound && this.activeTab !== "play"
          ? `
            <button type="button" class="mini-now-bar" id="mini-rejoin-bar" aria-label="Rejoin active round">
              <span class="mini-now-dot"></span>
              <span class="mini-now-copy">
                <b>Active Round · ${this.client.code}</b>
                <small>Tap to jump back into the live map</small>
              </span>
              <span class="mini-now-go">REJOIN ›</span>
            </button>
          `
          : ""
      }
      <nav class="tabbar" aria-label="Primary navigation">${TABS.map(
        (t) => {
          const badgeTxt = t.id === "profile" && hasUpdate ? "UP" : t.badge;
          return `
            <button type="button" class="tabbar-item${this.activeTab === t.id ? " is-active" : ""}" data-tab="${t.id}">
              ${badgeTxt ? `<span class="tabbar-badge">${badgeTxt}</span>` : ""}
              ${tabIcon(t.id, this.activeTab === t.id)}
              <span class="tabbar-label">${t.label}</span>
            </button>
          `;
        }
      ).join("")}</nav>
    `;

    const slot = this.root.querySelector("#page-slot");
    if (this.activeTab === "play") renderSafehouse(slot, this);
    else if (this.activeTab === "oddballs") renderOddballsScreen(slot, this);
    else if (this.activeTab === "shop") renderShopScreen(slot, this);
    else if (this.activeTab === "profile") renderProfileScreen(slot, this, opts);

    this.root.querySelector("#mini-rejoin-bar")?.addEventListener("click", () => {
      playTap();
      this.resumeRoom();
    });

    this.root.querySelectorAll("[data-tab]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const next = btn.dataset.tab;
        if (next === this.activeTab) return;
        playTap();
        this.openTab(next);
      })
    );
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.__vanshiApp = new VanshiApp();
});

// Hide and Seek by Vanshi — Main Application Controller & 4-Tab Navigation (No Communities Tab)

import { GameClient } from "./engine.js";
import { loadProfile } from "./storage.js";
import { renderSafehouse } from "./screens/safehouse.js";
import { renderOddballsScreen } from "./screens/oddballs.js";
import { renderShopScreen } from "./screens/shop.js";
import { renderProfileScreen } from "./screens/profile.js";
import { openPlayActionModal, openSoloSetupModal, renderLobbyScreen } from "./screens/lobby.js";
import { GameScreenController } from "./screens/game.js";
import { renderRecapScreen } from "./screens/recap.js";
import { playTap } from "./audio.js";

// Clean 4-Tab Bar — Communities completely removed per Vanshi's request!
const TABS = [
  { id: "play", label: "PLAY" },
  { id: "oddballs", label: "ODDBALLS" },
  { id: "shop", label: "SHOP", badge: "NEW" },
  { id: "profile", label: "PROFILE" },
];

function tabIcon(id) {
  const base = `class="tabbar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;
  if (id === "play") {
    return `<svg ${base}><path d="M7 4.8c0-.8.9-1.3 1.6-.8l10.2 7.1a1.1 1.1 0 0 1 0 1.8L8.6 20c-.7.5-1.6 0-1.6-.8z"/></svg>`;
  }
  if (id === "oddballs") {
    return `<svg ${base}><circle cx="12" cy="12" r="8"/><circle cx="9.2" cy="10.5" r="1.2" fill="currentColor"/><circle cx="14.8" cy="10.5" r="1.2" fill="currentColor"/><path d="M9 15c1.5 1.3 4.5 1.3 6 0"/></svg>`;
  }
  if (id === "shop") {
    return `<svg ${base}><path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>`;
  }
  return `<svg ${base}><circle cx="12" cy="8" r="4"/><path d="M5 20c1.4-4 12.6-4 14 0"/></svg>`;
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

    loadProfile();
    this.client = new GameClient((snap) => this.onRoomUpdate(snap));

    this.renderShell();

    // Handle ?join=CODE links automatically
    const qs = new URLSearchParams(window.location.search);
    const joinCode = qs.get("join");
    if (joinCode) {
      openPlayActionModal(this, joinCode);
    }
  }

  toast(message, tone = "ok") {
    if (!this.toastRoot) return;
    const el = document.createElement("div");
    el.className = `toast${tone === "warn" ? " warn" : tone === "danger" ? " danger" : ""}`;
    el.textContent = message;
    this.toastRoot.appendChild(el);
    setTimeout(() => el.remove(), 3400);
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
    this.root.innerHTML = `<div id="page-slot"></div><nav class="tabbar" aria-label="Primary navigation">${TABS.map(
      (t) => `
        <button type="button" class="tabbar-item${this.activeTab === t.id ? " is-active" : ""}" data-tab="${t.id}">
          <span class="tabbar-active-mark"></span>
          ${t.badge ? `<span class="tabbar-badge">${t.badge}</span>` : ""}
          ${tabIcon(t.id)}
          <span class="tabbar-label">${t.label}</span>
        </button>
      `
    ).join("")}</nav>`;

    const slot = this.root.querySelector("#page-slot");
    if (this.activeTab === "play") renderSafehouse(slot, this);
    else if (this.activeTab === "oddballs") renderOddballsScreen(slot, this);
    else if (this.activeTab === "shop") renderShopScreen(slot, this);
    else if (this.activeTab === "profile") renderProfileScreen(slot, this, opts);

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

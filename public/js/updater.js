// Hide and Seek by Vanshi — Live Version Checker & Native Android Auto-Updater (v4.1)

import { loadProfile, updateProfile } from "./storage.js";
import { playTap, playUnlock } from "./audio.js";

export const CLIENT_VERSION_CODE = 8;
export const CLIENT_VERSION_NAME = "4.1.1";
const PERMANENT_SERVER_URL = "https://hide-and-seek-by-vanshi.onrender.com";

const state = {
  status: "idle", // idle | checking | up_to_date | available | downloading | installing | prompt | done | error
  current: null,
  remote: null,
  pct: 0,
  detail: "",
  lastCheckedAt: 0,
};

const listeners = new Set();

function notify() {
  for (const fn of listeners) {
    try {
      fn(getUpdateState());
    } catch {}
  }
}

export function onUpdateStateChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getInstalledVersion() {
  if (typeof window !== "undefined" && window.VanshiNative && typeof window.VanshiNative.getAppVersion === "function") {
    try {
      const parsed = JSON.parse(window.VanshiNative.getAppVersion());
      return {
        versionCode: Number(parsed.versionCode) || CLIENT_VERSION_CODE,
        versionName: String(parsed.versionName || CLIENT_VERSION_NAME),
        isNative: true,
      };
    } catch {}
  }
  return {
    versionCode: CLIENT_VERSION_CODE,
    versionName: CLIENT_VERSION_NAME,
    isNative: false,
  };
}

export function getUpdateServerOrigin() {
  const configured = (loadProfile().prefs?.serverUrl || "").trim().replace(/\/+$/, "");
  if (configured) return configured;
  if (typeof window !== "undefined" && window.VanshiNative) return PERMANENT_SERVER_URL;
  if (typeof window !== "undefined" && window.location && window.location.origin.startsWith("http")) {
    return window.location.origin;
  }
  return PERMANENT_SERVER_URL;
}

export function getUpdateState() {
  const cur = getInstalledVersion();
  const savedLast = loadProfile().prefs?.lastUpdateCheck || 0;
  return {
    ...state,
    current: state.current || cur,
    lastCheckedAt: state.lastCheckedAt || savedLast,
  };
}

function resolveApkUrl(remote) {
  const raw = (remote && remote.apkUrl) || "/HideAndSeekByVanshi.apk";
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${getUpdateServerOrigin()}${raw.startsWith("/") ? "" : "/"}${raw}`;
}

function fmtSize(bytes) {
  if (!bytes || bytes <= 0) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

// Receive live download & PackageInstaller events from Android MainActivity.java
if (typeof window !== "undefined") {
  window.__vanshiUpdateEvent = (evState, pct, detail) => {
    state.status = evState === "cancelled" ? "available" : evState;
    state.pct = Number(pct) || 0;
    state.detail = String(detail || "");
    notify();
    if (window.__vanshiApp) {
      if (evState === "permission") window.__vanshiApp.toast(state.detail, "warn");
      else if (evState === "error") window.__vanshiApp.toast(state.detail || "Update failed", "danger");
      else if (evState === "done") window.__vanshiApp.toast("🎉 Updated to latest version!");
    }
  };
}

async function fetchVersionWithWake(origin, manual, app) {
  let wakeNotified = false;
  const wakeTip = setTimeout(() => {
    wakeNotified = true;
    state.detail = "Waking live server (~25s)…";
    notify();
    if (manual && app) app.toast("Waking live server… hang tight (~25s)!");
  }, 4000);

  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 55000) : null;
      try {
        const res = await fetch(`${origin}/api/version?t=${Date.now()}`, {
          cache: "no-store",
          signal: controller ? controller.signal : undefined,
        });
        if (timer) clearTimeout(timer);
        if (res.ok) return await res.json();
        if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt === 0) {
          await new Promise((r) => setTimeout(r, 3500));
          continue;
        }
        throw new Error(`HTTP ${res.status}`);
      } catch (e) {
        if (timer) clearTimeout(timer);
        if (attempt === 0 && !wakeNotified) {
          await new Promise((r) => setTimeout(r, 2000));
          continue;
        }
        throw e;
      }
    }
    throw new Error("Could not reach server");
  } finally {
    clearTimeout(wakeTip);
  }
}

export async function checkForUpdates(app, { manual = false, autoLaunch = true } = {}) {
  const current = getInstalledVersion();
  state.current = current;
  state.status = "checking";
  state.detail = "Checking update server…";
  notify();

  const origin = getUpdateServerOrigin();
  try {
    const remote = await fetchVersionWithWake(origin, manual, app);
    const now = Date.now();
    state.remote = remote;
    state.lastCheckedAt = now;
    updateProfile((p) => {
      p.prefs.lastUpdateCheck = now;
    });

    const remoteCode = Number(remote.versionCode) || 0;
    const hasNewer = remoteCode > current.versionCode;

    if (hasNewer) {
      state.status = "available";
      state.detail = `v${remote.versionName || "?"} is ready to install!`;
      notify();
      if (app && !app.inRoom) app.renderShell({ skipAnim: true });

      const prefs = loadProfile().prefs || {};
      const skipped = Number(prefs.skippedVersionCode) || 0;
      if (manual) {
        playUnlock();
        openUpdateModal(app, { autoStart: false });
      } else if (autoLaunch && prefs.autoUpdate) {
        if (!app.inRoom) {
          openUpdateModal(app, { autoStart: current.isNative });
        } else {
          app.toast(`✨ Update v${remote.versionName} available! Open Profile to install.`);
        }
      } else if (skipped !== remoteCode) {
        app.toast(`✨ Update v${remote.versionName} available! Check Profile → App Updates.`);
      }
      return { hasUpdate: true, current, remote };
    }

    state.status = "up_to_date";
    state.detail = `You're on the latest version (v${current.versionName})`;
    notify();
    if (manual && app) {
      playTap();
      app.toast(`✓ Up to date — v${current.versionName} (Build ${current.versionCode})`);
    }
    return { hasUpdate: false, current, remote };
  } catch (err) {
    state.status = "error";
    state.detail = "Could not reach update server right now";
    notify();
    if (manual && app) {
      app.toast("Server timed out — please check your internet and try again", "warn");
    }
    return { hasUpdate: false, error: err?.message || "Network error" };
  }
}

export function triggerInstallUpdate(app) {
  const st = getUpdateState();
  const remote = st.remote;
  if (!remote) return;
  const apkUrl = resolveApkUrl(remote);
  if (st.current.isNative && window.VanshiNative && typeof window.VanshiNative.downloadAndInstallUpdate === "function") {
    state.status = "downloading";
    state.pct = 4;
    state.detail = "Starting download…";
    notify();
    window.VanshiNative.downloadAndInstallUpdate(apkUrl);
  } else {
    // Web / PWA: reload with cache-busting query so user immediately gets the newest web release
    if (app) app.toast("Refreshing to latest version…");
    const u = new URL(window.location.href);
    u.searchParams.set("v", String(remote.versionCode || Date.now()));
    window.location.replace(u.toString());
  }
}

export function openUpdateModal(app, { autoStart = false } = {}) {
  const modalRoot = document.getElementById("modal-root");
  if (!modalRoot) return;
  const initSt = getUpdateState();
  if (!initSt.remote) return;

  let unsub = null;

  const draw = () => {
    const st = getUpdateState();
    const cur = st.current;
    const rem = st.remote;
    const apkUrl = resolveApkUrl(rem);
    const sizeTxt = fmtSize(rem.apkSize);
    const notes = Array.isArray(rem.notes) && rem.notes.length
      ? rem.notes
      : ["Performance improvements, bug fixes, and latest features"];
    const busy = st.status === "downloading" || st.status === "installing" || st.status === "prompt";

    modalRoot.innerHTML = `
      <div class="sheet-modal-backdrop center-modal" id="upd-back">
        <div class="sheet-modal" role="dialog" aria-label="App Update Available">
          <div class="sheet-head">
            <h2>✨ UPDATE AVAILABLE</h2>
            <button type="button" class="sheet-close" id="upd-close">✕</button>
          </div>
          <div class="sheet-scroll">
            <div class="pref-row" style="justify-content:space-between;padding:12px 14px">
              <div>
                <div class="small muted">Installed → Latest</div>
                <strong style="font-size:1.05rem">v${escapeHtml(cur.versionName)} → <span style="color:var(--lime)">v${escapeHtml(rem.versionName)}</span></strong>
              </div>
              ${sizeTxt ? `<span class="shop-tag free">${sizeTxt}</span>` : `<span class="shop-tag free">Build ${rem.versionCode}</span>`}
            </div>

            <div style="padding:12px 14px;border-radius:18px;background:var(--glass-subtle);border:1px solid var(--glass-rim);display:grid;gap:6px">
              <div class="small" style="font-weight:800;color:var(--lime)">WHAT'S NEW</div>
              <ul style="margin:0;padding-left:18px;display:grid;gap:4px;font-size:.84rem;color:var(--text)">
                ${notes.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}
              </ul>
            </div>

            ${
              busy || st.status === "permission" || st.status === "error" || st.status === "done"
                ? `
                  <div style="display:grid;gap:6px;padding:10px 12px;border-radius:16px;background:var(--glass-subtle);border:1px solid var(--glass-rim)">
                    <div class="row between small">
                      <b>${escapeHtml(st.detail || "Updating…")}</b>
                      <b style="color:var(--lime);font-variant-numeric:tabular-nums">${st.pct}%</b>
                    </div>
                    <div style="height:8px;border-radius:99px;background:var(--track-bg);overflow:hidden">
                      <i style="display:block;height:100%;width:${Math.max(4, st.pct)}%;background:linear-gradient(90deg,var(--lime),var(--lime-hi));border-radius:99px;transition:width .25s ease"></i>
                    </div>
                  </div>
                `
                : ""
            }
          </div>

          <div class="sheet-footer">
            <button type="button" class="cta" id="upd-install" ${busy ? "disabled" : ""}>
              ${
                busy
                  ? st.status === "prompt"
                    ? "CONFIRM ON ANDROID PROMPT…"
                    : `UPDATING (${st.pct}%)…`
                  : cur.isNative
                  ? `⬇️ DOWNLOAD & INSTALL v${escapeHtml(rem.versionName)}`
                  : `🔄 RELOAD TO v${escapeHtml(rem.versionName)}`
              }
            </button>
            <div class="row" style="gap:8px">
              <button type="button" class="ghost-btn" id="upd-browser" style="flex:1">🌐 Direct APK</button>
              <button type="button" class="ghost-btn" id="upd-later" style="flex:1">Later</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const close = () => {
      if (unsub) {
        unsub();
        unsub = null;
      }
      modalRoot.innerHTML = "";
    };

    modalRoot.querySelector("#upd-close")?.addEventListener("click", () => {
      playTap();
      close();
    });
    modalRoot.querySelector("#upd-back")?.addEventListener("click", (e) => {
      if (e.target.id === "upd-back" && !busy) close();
    });
    modalRoot.querySelector("#upd-later")?.addEventListener("click", () => {
      playTap();
      updateProfile((p) => {
        p.prefs.skippedVersionCode = Number(rem.versionCode) || 0;
      });
      close();
    });
    modalRoot.querySelector("#upd-install")?.addEventListener("click", () => {
      playTap();
      triggerInstallUpdate(app);
    });
    modalRoot.querySelector("#upd-browser")?.addEventListener("click", () => {
      playTap();
      if (window.VanshiNative && typeof window.VanshiNative.openExternalUrl === "function") {
        window.VanshiNative.openExternalUrl(apkUrl);
      } else {
        window.open(apkUrl, "_blank");
      }
    });
  };

  unsub = onUpdateStateChange(() => {
    if (document.getElementById("upd-back")) draw();
  });

  draw();
  if (autoStart) {
    setTimeout(() => {
      if (document.getElementById("upd-back")) triggerInstallUpdate(app);
    }, 550);
  }
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

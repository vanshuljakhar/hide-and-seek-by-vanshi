// Hide and Seek by Vanshi — Profile, Rap Sheet, Escaped Stamps, My Mugshot Wall & Settings

import { ESCAPE_MILESTONES, RANK_TIERS, MAX_RANK_POINTS, getRankInfo } from "../data.js";
import {
  loadProfile,
  updateProfile,
  getNemesis,
  loadMugshotWall,
  removeMugshotFromWall,
} from "../storage.js";
import { renderOddballSvg } from "../oddball.js";
import { mountAnimatedMugshotCard } from "../mugshot-card.js";
import { openCustomStudio } from "./oddballs.js";
import { openHowToPlayModal } from "./safehouse.js";
import { checkForUpdates, getUpdateState, openUpdateModal } from "../updater.js";
import { playTap } from "../audio.js";

function fmtDuration(sec) {
  if (!sec) return "0s";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m ? `${m}m ${s}s` : `${s}s`;
}

function fmtLastCheck(ts) {
  if (!ts) return "Never checked yet";
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return "Checked just now";
  if (diffMin < 60) return `Checked ${diffMin}m ago`;
  const h = Math.floor(diffMin / 60);
  return h < 24 ? `Checked ${h}h ago` : `Checked ${new Date(ts).toLocaleDateString()}`;
}

export function renderProfileScreen(root, app, opts = {}) {
  let firstDraw = true;
  const draw = () => {
    const prevY = firstDraw ? 0 : window.scrollY;
    const isInitial = firstDraw;
    firstDraw = false;
    const profile = loadProfile();
    const rank = getRankInfo(profile.points);
    const nemesis = getNemesis(profile);
    const wall = loadMugshotWall();
    const earnedStamps = ESCAPE_MILESTONES.filter((n) => profile.stats.escapes >= n);
    const nextStamp = ESCAPE_MILESTONES.find((n) => profile.stats.escapes < n);
    const upd = getUpdateState();
    const hasUpdate = upd.status === "available" && upd.remote;
    const isChecking = upd.status === "checking";

    root.innerHTML = `
      <main class="tab-screen">
        <h1>PROFILE</h1>

        <!-- Player Identity Card -->
        <section class="prof-card">
          <div class="prof-av">
            ${renderOddballSvg(profile.avatar, { size: 64, mood: "runner" })}
          </div>
          <div style="flex:1;min-width:0;display:grid;gap:6px">
            <input type="text" id="prof-name-input" maxlength="20" placeholder="Enter your player name" value="${escapeAttr(profile.name)}" style="min-height:42px;padding:6px 10px" />
            <div class="row between">
              <span class="prof-id">${profile.tag}</span>
              <button type="button" class="ghost-btn" id="prof-edit-ob" style="min-height:36px;padding:4px 10px;font-size:.78rem">Edit Oddball</button>
            </div>
          </div>
        </section>

        <!-- Rank Road -->
        <div class="rt-road" style="width:100%;margin:0">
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
            <span><b>${rank.points}</b> pts · ${rank.name} Rank</span>
            <span class="rt-road-next">${rank.next ? `<b>${rank.toNext}</b> to ${rank.next.name}` : "<b>GOLD RANK</b>"}</span>
          </span>
        </div>

        <!-- Rap Sheet -->
        <section style="display:grid;gap:8px">
          <h3 style="margin:0">RAP SHEET</h3>
          <div class="rap-grid">
            <div class="rap-stat"><b>${profile.stats.rounds}</b><span>Rounds</span></div>
            <div class="rap-stat"><b>${profile.stats.caught}</b><span>Times Caught</span></div>
            <div class="rap-stat"><b>${profile.stats.catches}</b><span>Catches</span></div>
            <div class="rap-stat"><b>${profile.stats.escapes}</b><span>Escapes</span></div>
            <div class="rap-stat"><b class="is-text">${fmtDuration(profile.stats.longestHideS)}</b><span>Longest Hide</span></div>
            <div class="rap-stat"><b class="is-text">${nemesis ? escapeHtml(nemesis.name) : "—"}</b><span>${nemesis ? `Nemesis ×${nemesis.times}` : "Nemesis"}</span></div>
          </div>

          <div class="stamps-row">
            ${
              earnedStamps.length
                ? earnedStamps.map((n) => `<span class="stamp-pill">ESCAPED ×${n}</span>`).join("")
                : `<span class="small muted">Survive a round as a Runner to earn your first ESCAPED ×1 stamp!</span>`
            }
          </div>
          ${nextStamp && earnedStamps.length ? `<span class="small muted">${nextStamp - profile.stats.escapes} more escape(s) to unlock ESCAPED ×${nextStamp}.</span>` : ""}
        </section>

        <!-- My Mugshot Wall -->
        <section id="prof-wall-sec" style="display:grid;gap:8px">
          <div class="row between">
            <h3 style="margin:0">MY MUGSHOT WALL (${wall.length})</h3>
          </div>
          ${
            wall.length
              ? `
                <div class="wall-gallery">
                  ${wall
                    .map(
                      (m) => `
                        <button type="button" class="wall-tile" data-wall-id="${m.id}">
                          <div class="wall-tile-img">
                            ${m.photo ? `<img src="${m.photo}" alt="Mugshot"/>` : renderOddballSvg(m.runnerAvatar, { size: 78, mood: "busted" })}
                          </div>
                          <strong>${escapeHtml(m.runnerName || "Player")}</strong>
                          <small>${escapeHtml(m.subtitle || `Caught by ${m.seekerName || "Seeker"}`)}</small>
                        </button>
                      `
                    )
                    .join("")}
                </div>
              `
              : `<div style="padding:18px;border-radius:14px;background:var(--panel);border:1px dashed var(--line);text-align:center;color:var(--muted);font-size:.88rem">No mugshots saved yet. Play a round and catches will land right here!</div>`
          }
        </section>

        <!-- App Updates (Live Version Checker & Auto-Update) -->
        <section style="display:grid;gap:10px">
          <h3 style="margin:0">APP UPDATES</h3>
          <div class="pref-row" style="display:grid;gap:10px">
            <div class="row between" style="gap:8px">
              <div>
                <b>Version v${escapeHtml(upd.current.versionName)} <span class="small muted">(Build ${upd.current.versionCode})</span></b>
                <div class="small muted">${hasUpdate ? `✨ v${escapeHtml(upd.remote.versionName)} available to install!` : escapeHtml(upd.detail || fmtLastCheck(upd.lastCheckedAt))}</div>
              </div>
              <span class="shop-tag ${hasUpdate ? "coins" : "free"}">${isChecking ? "CHECKING…" : hasUpdate ? "UPDATE!" : "LATEST"}</span>
            </div>
            <div class="row" style="gap:8px">
              <button type="button" class="ghost-btn" id="pref-check-upd" style="flex:1" ${isChecking ? "disabled" : ""}>${isChecking ? "⏳ Checking…" : "🔍 Check for Updates"}</button>
              ${hasUpdate ? `<button type="button" class="chip on" id="pref-install-upd" style="flex:1">⬇️ Install v${escapeHtml(upd.remote.versionName)}</button>` : ""}
            </div>
          </div>
          <div class="pref-row">
            <div>
              <b>Auto-Update App</b>
              <div class="small muted">Automatically download &amp; prompt install whenever a newer version drops</div>
            </div>
            <button type="button" class="chip${profile.prefs.autoUpdate !== false ? " on" : ""}" id="pref-autoupd">${profile.prefs.autoUpdate !== false ? "ON" : "OFF"}</button>
          </div>
          <div class="pref-row">
            <div>
              <b>Auto-Check on Launch</b>
              <div class="small muted">Silently check for new versions when you open the app</div>
            </div>
            <button type="button" class="chip${profile.prefs.autoCheckUpdates !== false ? " on" : ""}" id="pref-autochk">${profile.prefs.autoCheckUpdates !== false ? "ON" : "OFF"}</button>
          </div>
        </section>

        <!-- Preferences & Guide -->
        <section style="display:grid;gap:10px">
          <h3 style="margin:0">APPEARANCE &amp; SETTINGS</h3>
          <div class="pref-row" style="display:grid;gap:10px">
            <div>
              <b>App Theme</b>
              <div class="small muted">Matte Black AMOLED or Crisp Apple Light Glass</div>
            </div>
            <div class="shop-tabs" style="margin:0">
              <button type="button" class="${(profile.prefs.theme || "dark") === "dark" ? "on" : ""}" id="pref-theme-dark">🌑 AMOLED Black</button>
              <button type="button" class="${profile.prefs.theme === "light" ? "on" : ""}" id="pref-theme-light">☀️ Apple Light</button>
            </div>
          </div>
          <div class="pref-row">
            <div>
              <b>Sound Effects</b>
              <div class="small muted">Radar pings, sonar ring &amp; bust slams</div>
            </div>
            <button type="button" class="chip${profile.prefs.sfx ? " on" : ""}" id="pref-sfx">${profile.prefs.sfx ? "ON" : "OFF"}</button>
          </div>
          <div class="pref-row">
            <div>
              <b>Haptic Vibration</b>
              <div class="small muted">Tactile feedback on phone</div>
            </div>
            <button type="button" class="chip${profile.prefs.haptic ? " on" : ""}" id="pref-hap">${profile.prefs.haptic ? "ON" : "OFF"}</button>
          </div>
          <div class="pref-row">
            <div>
              <b>Map Style</b>
              <div class="small muted">Live GPS Street Map or Offline Tactical Radar</div>
            </div>
            <button type="button" class="chip on" id="pref-map">${profile.prefs.mapMode === "tactical" ? "TACTICAL" : "LIVE GPS"}</button>
          </div>
          <div class="pref-row" style="display:grid;gap:8px">
            <div>
              <b>Online Multiplayer Server</b>
              <div class="small muted">Leave blank for same server, or paste your public https:// URL</div>
            </div>
            <div class="row" style="gap:6px">
              <input type="url" id="pref-server" placeholder="https://..." value="${escapeAttr(profile.prefs.serverUrl || "")}" style="min-height:42px;padding:6px 10px;font-size:.86rem" />
              <button type="button" class="chip on" id="pref-server-save" style="flex:none">SAVE</button>
            </div>
          </div>
          <button type="button" class="cta outline" id="prof-guide-btn">HOW TO PLAY &amp; SAFETY</button>
        </section>

        <p class="small muted" style="text-align:center;padding-bottom:8px">Hide and Seek by Vanshi · v${escapeHtml(upd.current.versionName)} · Privacy-first outdoor game</p>
      </main>
    `;

    const nameInput = root.querySelector("#prof-name-input");
    const saveName = () => {
      const next = nameInput.value.trim().slice(0, 20);
      if (next && next !== loadProfile().name) {
        updateProfile((p) => { p.name = next; });
        app.toast("Player name updated!");
      }
    };
    nameInput?.addEventListener("change", saveName);
    nameInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        saveName();
        nameInput.blur();
      }
    });

    root.querySelector("#prof-edit-ob")?.addEventListener("click", () => {
      playTap();
      openCustomStudio(app, draw);
    });

    root.querySelector("#pref-check-upd")?.addEventListener("click", async () => {
      playTap();
      const btn = root.querySelector("#pref-check-upd");
      if (btn) {
        btn.disabled = true;
        btn.textContent = "⏳ Checking…";
      }
      await checkForUpdates(app, { manual: true, autoLaunch: true });
      draw();
    });

    root.querySelector("#pref-install-upd")?.addEventListener("click", () => {
      playTap();
      openUpdateModal(app, { autoStart: false });
    });

    root.querySelector("#pref-autoupd")?.addEventListener("click", () => {
      updateProfile((p) => {
        const next = p.prefs.autoUpdate === false;
        p.prefs.autoUpdate = next;
        if (next) p.prefs.autoCheckUpdates = true;
      });
      playTap();
      const on = loadProfile().prefs.autoUpdate !== false;
      app.toast(on ? "✨ Auto-Update enabled!" : "Auto-Update turned off (manual check still works)");
      draw();
    });

    root.querySelector("#pref-autochk")?.addEventListener("click", () => {
      updateProfile((p) => {
        p.prefs.autoCheckUpdates = p.prefs.autoCheckUpdates === false;
      });
      playTap();
      draw();
    });

    root.querySelector("#pref-theme-dark")?.addEventListener("click", () => {
      app.setThemeMode("dark");
      app.toast("🌑 Matte Black AMOLED active");
      draw();
    });

    root.querySelector("#pref-theme-light")?.addEventListener("click", () => {
      app.setThemeMode("light");
      app.toast("☀️ Apple Light UI active");
      draw();
    });

    root.querySelector("#pref-sfx")?.addEventListener("click", () => {
      updateProfile((p) => { p.prefs.sfx = !p.prefs.sfx; });
      playTap();
      draw();
    });

    root.querySelector("#pref-hap")?.addEventListener("click", () => {
      updateProfile((p) => { p.prefs.haptic = !p.prefs.haptic; });
      playTap();
      draw();
    });

    root.querySelector("#pref-map")?.addEventListener("click", () => {
      updateProfile((p) => { p.prefs.mapMode = p.prefs.mapMode === "tactical" ? "auto" : "tactical"; });
      playTap();
      draw();
    });

    root.querySelector("#pref-server-save")?.addEventListener("click", () => {
      const val = (root.querySelector("#pref-server")?.value || "").trim().replace(/\/+$/, "");
      updateProfile((p) => { p.prefs.serverUrl = val; });
      playTap();
      app.toast(val ? "Online server updated!" : "Switched to local server!");
    });

    root.querySelector("#prof-guide-btn")?.addEventListener("click", () => {
      playTap();
      openHowToPlayModal();
    });

    root.querySelectorAll("[data-wall-id]").forEach((btn) =>
      btn.addEventListener("click", () => {
        playTap();
        const item = wall.find((x) => x.id === btn.dataset.wallId);
        if (item) openWallViewerModal(item, app, draw);
      })
    );

    if (isInitial && opts.focusWall) {
      root.querySelector("#prof-wall-sec")?.scrollIntoView({ behavior: "smooth" });
    } else if (prevY > 0) {
      window.scrollTo(0, prevY);
    }
  };

  draw();
}

function openWallViewerModal(item, app, redraw) {
  const modalRoot = document.getElementById("modal-root");
  modalRoot.innerHTML = `
    <div class="sheet-modal-backdrop center-modal" id="wv-back">
      <div class="sheet-modal" role="dialog" style="text-align:center">
        <div class="sheet-head">
          <h2>${escapeHtml(item.runnerName || "MUGSHOT")}</h2>
          <button type="button" class="sheet-close" id="wv-close">✕</button>
        </div>
        <div class="mug-stage">
          <div class="mug-glow"></div>
          <div class="mug-card-3d" id="wv-card"></div>
        </div>
        <div class="row" style="gap:8px;margin-top:6px">
          <button type="button" class="cta" id="wv-save" style="flex:1;min-height:50px;font-size:1.2rem">SAVE PNG</button>
          <button type="button" class="cta danger" id="wv-del" style="flex:0 0 auto;min-height:50px;font-size:1.1rem">DELETE</button>
        </div>
      </div>
    </div>
  `;

  const ctrl = mountAnimatedMugshotCard(modalRoot.querySelector("#wv-card"), {
    photo: item.photo,
    name: item.runnerName || "PLAYER",
    subtitle: item.subtitle || `Caught by ${item.seekerName || "Seeker"}`,
    caseNo: item.caseNo || "VNS-001",
    stamp: item.stamp || "BUSTED",
    frameId: item.frame || "standard",
  });

  const close = () => {
    ctrl.destroy();
    modalRoot.innerHTML = "";
  };

  modalRoot.querySelector("#wv-close")?.addEventListener("click", close);
  modalRoot.querySelector("#wv-back")?.addEventListener("click", (e) => {
    if (e.target.id === "wv-back") close();
  });
  modalRoot.querySelector("#wv-save")?.addEventListener("click", () => {
    playTap();
    ctrl.downloadPng(`vanshi-mugshot-${(item.runnerName || "card").toLowerCase()}.png`);
    app.toast("Saved mugshot PNG!");
  });
  modalRoot.querySelector("#wv-del")?.addEventListener("click", () => {
    removeMugshotFromWall(item.id);
    playTap();
    app.toast("Removed from Mugshot Wall");
    close();
    redraw();
  });
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function escapeAttr(s) {
  return escapeHtml(s).replace(/"/g, "&quot;");
}

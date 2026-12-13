// Hide and Seek by Vanshi — Safehouse Home Screen

import { APP_SHORT, APP_BYLINE, SAFEHOUSE_QUIPS, RANK_TIERS, MAX_RANK_POINTS, getRankInfo } from "../data.js";
import { loadProfile, loadMugshotWall } from "../storage.js";
import { getUpdateState } from "../updater.js";
import { renderOddballSvg } from "../oddball.js";
import { playBoing, playTap } from "../audio.js";

let quipIdx = 0;

export function renderSafehouse(root, app) {
  const profile = loadProfile();
  const rank = getRankInfo(profile.points);
  const wall = loadMugshotWall().slice(0, 4);
  const quip = SAFEHOUSE_QUIPS[quipIdx % SAFEHOUSE_QUIPS.length];
  const upd = getUpdateState();

  const polaroids = wall.length
    ? wall
        .map((m, i) => {
          const rot = [-4, 3, 2.5, -3][i % 4];
          return `
            <span class="sh-polaroid" style="transform:rotate(${rot}deg)">
              <span class="sh-photo-window">
                ${m.photo ? `<img src="${m.photo}" alt=""/>` : renderOddballSvg(m.runnerAvatar, { size: 34, mood: "busted" })}
              </span>
              <span class="sh-photo-caption"></span>
            </span>
          `;
        })
        .join("")
    : [0, 1, 2, 3].map(() => `<span class="sh-empty-photo"></span>`).join("");

  root.innerHTML = `
    <main class="safehouse-home">
      <div class="sh-top-row">
        <div class="sh-brand">
          <span class="sh-brand-title">${APP_SHORT}</span>
          <span class="sh-brand-sub">${APP_BYLINE}</span>
        </div>
        <div class="sh-top-actions">
          <button type="button" class="sh-theme-btn" id="sh-theme-btn" aria-label="Switch theme" title="Switch AMOLED Black / Apple Light">
            ${profile.prefs?.theme === "light" ? "🌙" : "☀️"}
          </button>
          <button type="button" class="sh-streak" id="sh-streak-btn" aria-label="Your streak">
            <svg class="sh-flame" viewBox="0 0 28 36" fill="none">
              <path d="M14 2 C19 10 25 14 25 22 C25 29 20 34 14 34 C8 34 3 29 3 22 C3 16 7 12 9 9 C9 13 11 14 12 14 C11 9 12 5 14 2 Z" fill="currentColor"/>
              <path d="M14 14 C17 18 19 21 19 25 C19 28.5 16.8 31 14 31 C11.2 31 9 28.5 9 25 C9 22 11 19 14 14 Z" fill="#ffffff" fill-opacity="0.82"/>
            </svg>
            <span class="sh-streak-copy">
              <strong>${profile.streak || 1}</strong>
              <span>STREAK</span>
            </span>
          </button>
          <button type="button" class="sh-help-btn" id="sh-help-btn" aria-label="How to play">?</button>
        </div>
      </div>

      <!-- Rank Road -->
      <button type="button" class="rt-road" id="sh-rank-road" aria-label="Rank progress">
        <div class="rt-road-line">
          <i class="rt-road-fill" style="width:${rank.pct}%"></i>
          ${RANK_TIERS.map(
            (t) => `
              <span class="rt-stop rt-stop-${t.key}${profile.points >= t.min ? " is-on" : ""}" style="left:${(t.min / MAX_RANK_POINTS) * 100}%">
                <em>${t.name}</em>
              </span>
            `
          ).join("")}
          <span class="rt-rider" style="left:${Math.max(4, Math.min(96, rank.pct))}%">
            <span class="rt-rider-face">${renderOddballSvg(profile.avatar, { size: 28, mood: "runner" })}</span>
          </span>
        </div>
        <span class="rt-road-foot">
          <span><b>${rank.points}</b> ${rank.points === 1 ? "point" : "points"} · ${rank.name}</span>
          <span class="rt-road-next">${rank.next ? `<b>${rank.toNext}</b> to ${rank.next.name}` : "<b>MAX RANK</b>"}</span>
        </span>
      </button>

      <!-- Night Stage -->
      <section class="sh-stage">
        <div class="sh-scene" aria-hidden="true">
          <div class="sh-stars"></div>
          <div class="sh-skyline"></div>
          <div class="sh-cone"></div>
          <svg class="sh-lamp" viewBox="0 0 44 196" preserveAspectRatio="xMidYMax meet">
            <rect x="26" y="14" width="5" height="182" rx="2" fill="#2b3644"/>
            <rect x="22" y="186" width="13" height="10" rx="2" fill="#2b3644"/>
            <path d="M28 16H10" stroke="#2b3644" stroke-width="5" stroke-linecap="round"/>
            <rect x="2" y="12" width="20" height="9" rx="4" fill="#3a4757"/>
            <ellipse class="bulb" cx="12" cy="23" rx="8" ry="3.5" fill="#f4ffc9"/>
          </svg>
          <svg class="sh-bush" viewBox="0 0 128 74">
            <path d="M6 74c-8-16 2-30 16-30 0-18 22-26 34-14 8-16 34-14 38 4 18-4 30 12 24 26 6 4 6 10 4 14z" fill="#16301c"/>
            <path d="M22 74c-4-10 4-18 12-17 2-10 16-13 22-5 6-8 20-6 22 4 10-2 17 7 13 18z" fill="#1f4426"/>
            <g class="eyes">
              <ellipse cx="54" cy="40" rx="7" ry="8" fill="#fff"/>
              <ellipse cx="74" cy="40" rx="7" ry="8" fill="#fff"/>
              <circle cx="56" cy="42" r="3.2" fill="#0a0e14"/>
              <circle cx="76" cy="42" r="3.2" fill="#0a0e14"/>
            </g>
          </svg>
        </div>
        <div class="sh-floor" aria-hidden="true"></div>
        <div class="sh-floor-shadow" aria-hidden="true"></div>

        <!-- Mini Polaroid Mugshot Wall -->
        <button type="button" class="sh-wall" id="sh-wall-btn" aria-label="Open My Mugshot Wall">
          <span class="sh-wall-title">MY MUGSHOT WALL</span>
          <span class="sh-wall-grid">${polaroids}</span>
          ${!wall.length ? `<span class="sh-wall-empty-note">Your catches show up here</span>` : ""}
        </button>

        <!-- Interactive Vanshi Oddball Tip Bubble -->
        <button type="button" class="sh-chat-bubble" id="sh-quip-btn">
          <span>${quip.line}</span>
          <small>${quip.sub}</small>
          <i aria-hidden="true"></i>
        </button>

        <!-- Bouncing Oddball Mascot -->
        <div class="sh-oddball" id="sh-mascot" role="button" tabindex="0" aria-label="Bounce your Oddball">
          <div class="sh-oddball-inner">${renderOddballSvg(profile.avatar, { size: 108, mood: "runner" })}</div>
        </div>
      </section>

      ${
        upd.status === "available" && upd.remote
          ? `
            <button type="button" class="sh-rejoin-banner" id="sh-update-btn" style="border-color:var(--amber)">
              <span>
                <b style="color:var(--amber)">✨ Update v${upd.remote.versionName} Available</b>
                <small>Tap to download &amp; install the latest version</small>
              </span>
              <span style="color:var(--amber);font:800 .88rem var(--body)">UPDATE ›</span>
            </button>
          `
          : ""
      }

      ${
        app.client.code && app.client.snap && app.client.snap.status !== "ended"
          ? `
            <button type="button" class="sh-rejoin-banner" id="sh-rejoin-btn">
              <span>
                <b>Active Round · ${app.client.code}</b>
                <small>Tap to jump right back in</small>
              </span>
              <span style="color:var(--lime);font:900 1.2rem var(--display)">REJOIN ›</span>
            </button>
          `
          : ""
      }

      <!-- Mode Cards: Hide & Seek Live + Solo Practice -->
      <div class="sh-mode-row">
        <button type="button" class="sh-door-card is-live" id="sh-live-door">
          <span class="sh-door-shape" aria-hidden="true"><i></i></span>
          <span class="sh-door-copy">
            <strong>HIDE &amp; SEEK</strong>
            <small>Host or join a live crew</small>
          </span>
        </button>
        <button type="button" class="sh-door-card is-solo" id="sh-solo-card">
          <span class="sh-solo-ico" aria-hidden="true">🤖</span>
          <span class="sh-door-copy">
            <strong>SOLO VS BOTS</strong>
            <small>Instant offline round</small>
          </span>
        </button>
      </div>

      <div class="sh-play-wrap">
        <button type="button" class="cta sh-play-btn" id="sh-play-cta">PLAY</button>
      </div>
    </main>
  `;

  const bounceMascot = () => {
    const el = root.querySelector("#sh-mascot");
    if (!el) return;
    el.classList.remove("is-boing");
    void el.offsetWidth;
    el.classList.add("is-boing");
    playBoing();
    quipIdx = (quipIdx + 1) % SAFEHOUSE_QUIPS.length;
    const nextQ = SAFEHOUSE_QUIPS[quipIdx];
    const bubble = root.querySelector("#sh-quip-btn");
    if (bubble) {
      bubble.querySelector("span").textContent = nextQ.line;
      bubble.querySelector("small").textContent = nextQ.sub;
    }
  };

  root.querySelector("#sh-mascot")?.addEventListener("click", bounceMascot);
  root.querySelector("#sh-quip-btn")?.addEventListener("click", bounceMascot);
  root.querySelector("#sh-wall-btn")?.addEventListener("click", () => {
    playTap();
    app.openTab("profile", { focusWall: true });
  });
  root.querySelector("#sh-rank-road")?.addEventListener("click", () => {
    playTap();
    openRankModal(profile);
  });
  root.querySelector("#sh-theme-btn")?.addEventListener("click", () => {
    app.toggleTheme();
  });
  root.querySelector("#sh-streak-btn")?.addEventListener("click", () => {
    playTap();
    app.toast(`🔥 ${profile.streak || 1}-round streak! Play daily to keep it glowing!`);
  });
  root.querySelector("#sh-help-btn")?.addEventListener("click", () => {
    playTap();
    openHowToPlayModal();
  });
  root.querySelector("#sh-live-door")?.addEventListener("click", () => {
    playTap();
    app.openPlayModal();
  });
  root.querySelector("#sh-play-cta")?.addEventListener("click", () => {
    playTap();
    app.openPlayModal();
  });
  root.querySelector("#sh-solo-card")?.addEventListener("click", () => {
    playTap();
    app.openSoloSetupModal();
  });
  root.querySelector("#sh-rejoin-btn")?.addEventListener("click", () => {
    playTap();
    app.resumeRoom();
  });
  root.querySelector("#sh-update-btn")?.addEventListener("click", () => {
    playTap();
    app.openUpdateSheet();
  });
}

function openRankModal(profile) {
  const rank = getRankInfo(profile.points);
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="sheet-modal-backdrop center-modal" id="rank-backdrop">
      <div class="sheet-modal" role="dialog" aria-label="Rank Points">
        <div class="sheet-head">
          <h2>RANK ROAD</h2>
          <button type="button" class="sheet-close" id="rank-close">✕</button>
        </div>
        <div class="sheet-scroll">
          <p class="small muted">You have <b style="color:var(--lime)">${rank.points} pts</b> (${rank.name} Rank). Every finished round earns permanent rank points:</p>
          <div class="ej-row"><i>+1</i><div><b>Play a Round</b><br/><span class="small muted">Finish any Hide &amp; Seek round</span></div></div>
          <div class="ej-row"><i>+2</i><div><b>Every Catch</b><br/><span class="small muted">Seal a catch with a confirmed mugshot</span></div></div>
          <div class="ej-row"><i>+3</i><div><b>Escape Victory</b><br/><span class="small muted">Survive to the end as a Runner</span></div></div>

          <h3>Rank Card Frames</h3>
          <div class="row" style="gap:10px">
            <div style="flex:1;position:relative;overflow:hidden;border-radius:16px;padding:12px;text-align:center" class="fin-silver">
              <strong style="font:900 1.35rem var(--display);display:block">SILVER</strong>
              <span style="font-size:.78rem;font-weight:700">${profile.points >= 15 ? "✓ UNLOCKED" : "🔒 15 PTS"}</span>
            </div>
            <div style="flex:1;position:relative;overflow:hidden;border-radius:16px;padding:12px;text-align:center" class="fin-gold">
              <strong style="font:900 1.35rem var(--display);display:block">GOLD</strong>
              <span style="font-size:.78rem;font-weight:700">${profile.points >= 60 ? "✓ UNLOCKED" : "🔒 60 PTS"}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  const close = () => (root.innerHTML = "");
  root.querySelector("#rank-close")?.addEventListener("click", close);
  root.querySelector("#rank-backdrop")?.addEventListener("click", (e) => {
    if (e.target.id === "rank-backdrop") close();
  });
}

export function openHowToPlayModal() {
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="sheet-modal-backdrop" id="help-backdrop">
      <div class="sheet-modal" role="dialog" aria-label="How to Play Hide and Seek by Vanshi">
        <div class="sheet-grip"></div>
        <div class="sheet-head">
          <h2>HOW TO PLAY</h2>
          <button type="button" class="sheet-close" id="help-close">✕</button>
        </div>
        <div class="sheet-scroll">
          <p class="small" style="color:var(--lime);font-weight:700">Hide and Seek by Vanshi — Real-world radar hide &amp; seek with funky Oddball skins &amp; mugshot catches!</p>
          <ol class="guide-list">
            <li><b>Gather the Crew:</b> Host a lobby and share the 6-letter code or QR code, or try <b>Solo vs Bots</b> anytime.</li>
            <li><b>Head Start:</b> Seekers are chosen at random and locked while Runners scatter inside the safe circle.</li>
            <li><b>Radar Blinks &amp; Hot/Cold:</b> Every few seconds the map <b>blinks</b> — Runners flash on Seeker screens. Seekers also get a live <b>🔥 Hot / 🧊 Cold Proximity</b> meter!</li>
            <li><b>Runner Powers (NEW):</b> Runners get 1 <b>👻 Ghost Cloak</b> (vanish from radar blinks for 18s) and 1 <b>🎭 Decoy Ping</b> (drop a fake radar pin to trick Seekers!).</li>
            <li><b>Seeker Powers:</b> Seekers trigger <b>📡 Sonar</b> to ping Runners, or collect glowing 🚀 <b>Missiles</b> on the map for a radar strike.</li>
            <li><b>Shrinking Circle &amp; Mugshots:</b> Stay inside the white ring! Get close to a Runner and tap <b>📸 CATCH</b> to snap their mugshot and slam your equipped Bust Move!</li>
            <li><b>Funky Skins &amp; Daily Missions:</b> Pick from 16 funky Oddballs (or customize patterns &amp; neon auras in <b>✨ Studio</b>) and claim Coins &amp; Diamonds in <b>Shop → Missions</b>!</li>
          </ol>
          <div style="padding:12px 14px;border-radius:16px;background:var(--glass-subtle);border:1px solid var(--glass-rim);font-size:.82rem;color:var(--muted)">
            <b style="color:var(--cyan)">Play Safe:</b> Stick to safe public areas (parks, campuses, malls). Keep off roads, never trespass, and live GPS is deleted as soon as the round ends.
          </div>
        </div>
        <div class="sheet-footer">
          <button type="button" class="cta" id="help-ok">GOT IT!</button>
        </div>
      </div>
    </div>
  `;
  const close = () => {
    playTap();
    root.innerHTML = "";
  };
  root.querySelector("#help-close")?.addEventListener("click", close);
  root.querySelector("#help-ok")?.addEventListener("click", close);
  root.querySelector("#help-backdrop")?.addEventListener("click", (e) => {
    if (e.target.id === "help-backdrop") close();
  });
}

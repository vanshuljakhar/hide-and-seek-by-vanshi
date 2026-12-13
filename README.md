# Hide and Seek by Vanshi

A custom real-world outdoor multiplayer hide-and-seek web & Android app — built specifically as **Hide and Seek by Vanshi** with a focused, zero-clutter 4-tab design (`PLAY`, `ODDBALLS`, `SHOP`, `PROFILE`) and 24/7 online multiplayer.

**Live 24/7 Server:** `https://hide-and-seek-by-vanshi.onrender.com`

## Features (v5.0 Live Map Overhaul · 40-Part Stability Audit · Liquid Glass · Auto-Updater)

- **Zero-Flicker Real-World Live GPS Street Map (v5.0 Overhaul)**:
  - **Bundled Local Leaflet 1.9.4** (`public/vendor/leaflet.js` & `leaflet.css`) — zero external CDN failures or stuck offline fallbacks.
  - **Pooled Persistent Markers & Layers**: Players, street crates, decoys, safe rings, danger zone masks, GPS accuracy rings, and Seeker catch-range circles update positions in-place with zero `clearLayers()` flicker or missed crate taps.
  - **60fps Direct Compass Cone**: Hardware compass rotates the glowing beam directly via GPU `transform` without touching the map layer, plus compass-relative **Zone Return** arrow when outside the ring.
  - **Smart Follow-Me Camera, Safe Zone Fit & Native Tile Support**: Auto-follows you while yielding smoothly when panning (`◎` re-locks, double-tap fits full zone), `ResizeObserver` + `invalidateSize` kills gray tiles, `maxNativeZoom` prevents blank satellite zoom-ins, and Android WebView `MIXED_CONTENT_ALWAYS_ALLOW` unlocks HTTPS map tiles on local APK servers.
  - **Bulletproof Outdoor GPS & SSE Auto-Reconnect**: Indoor coarse-GPS fallback, 1.4s throttled uploads, exponential-backoff SSE reconnect + `visibilitychange` instant resync, and 502/503/504 cloud cold-start retries.
- **In-App Auto-Update & Live Version Checker**:
  - Automatically checks `/api/version` on launch & resume to compare the installed app build against the latest 24/7 release.
  - Dedicated **Profile → App Updates** panel with **Auto-Update App** (`ON`/`OFF`), **Auto-Check on Launch** (`ON`/`OFF`), installed build display, and instant **🔍 Check for Updates** button.
  - Native Android `PackageInstaller.Session` downloader inside [`MainActivity.java`](android/src/com/vanshi/hideandseek/MainActivity.java) streams live download progress (`0%–100%`) into a Liquid Glass modal and opens Android's native in-place **Update** prompt (keeping all player stats, skins, and Mugshot Wall intact).
- **Dual Theme Engine (Matte Black AMOLED + Crisp Apple Light)**:
  - True `#000000` pitch-black AMOLED OLED surfaces with frosted translucent **Liquid Glass** (`backdrop-filter: blur(28px) saturate(190%)`), specular hairline borders, and ambient radial glows.
  - Instant 1-tap toggle between **🌑 Matte Black AMOLED** and **☀️ Apple Light** (`#F5F5F7` pearl surfaces + milky frosted glass) right in the Safehouse top bar and Profile → Appearance, syncing native Android Status Bar & Nav Bar colors + zero-FOUC boot.
  - **Apple Music–Inspired Smoothness & Performance**: Floating Liquid Glass pill navigation dock, floating "Now Playing" active-round glass bar, iOS spring physics transitions (`cubic-bezier(0.22, 1, 0.36, 1)`), `Plus Jakarta Sans` + `tabular-nums`, staggered canvas batching, and scroll-position preservation across screens.
- **Cheat-Proof Catch Verification & Forensic Mugshot Stamp**:
  - Server-side GPS range enforcement (`catch_max_m` + 15m real-world GPS jitter grace) prevents fake remote catches.
  - Real camera shutter required in live multiplayer (Quick Snap auto-hidden when camera stream locks), stamping a **forensic mugshot watermark bar** (`HIDE & SEEK BY VANSHI · CASE VNS-### · 📍 Xm GPS VERIFIED · HH:MM:SS`) onto every captured photo.
  - Caught Runner receives a 10-second live verification overlay with sonar alert displaying the stamped mugshot + verified GPS distance (`Accept Bust` or `1x Dispute`).
- **Draggable Play Zone Pin + Live Compass Flashlight Cone**:
  - Host can tap **📍 PIN ZONE** in the Lobby to drag or tap anywhere on real streets or satellite view (park, campus, mall, block) with custom glowing pin, auto-fit radius bounds, and instant async `🛰️ MY GPS` snap.
- **Post-Round 60fps Interpolated Route Replay + 9:16 Shareable Story Poster**:
  - Records lightweight 3-second GPS trail breadcrumbs (exposed strictly after round ends for privacy) with an auto-fitting, 60fps interpolated **🎬 Route Replay** player (play/pause, 1x/2x/4x speed, timeline scrubber, shrinking safe ring, and catch burst markers).
  - 1-tap **🖼️ Story Poster (9:16)** generates a vertical `720×1280` recap poster PNG (with legacy Android WebView `rrect` compatibility) ready for Instagram/WhatsApp Status.
- **4 Street Power-Up Crates + Live Synthesized Audio Taunts**:
  - Real-world street crates spawn for BOTH teams and auto-collect when walking within 18m: **🚀 Tactical Missile** & **📡 Super Sonar** (Seekers), **💨 Smoke Bomb** (8.5s radar veil) & **⚡ Blink Jammer** (+12s next blink delay) (Runners).
  - Broadcast 4 live Web Audio soundboard taunts across all phones: **📣 Airhorn**, **🚨 Siren**, **🦗 Crickets**, and **👻 DHAPPA!**.
- **Hide & Seek Twists**:
  - Toggle in Lobby Rules between **🧟 Infected** (caught Runners join Seekers after a stun) and **🎯 Classic Manhunt** (original Seeker(s) hunt solo; caught Runners become live `👻 SPECTATING` ghosts).
- **16 Funky Oddball Skins, Shop, Daily Missions & 60fps Engine**:
  - 16 presets (including VIP `Vanshi`, `Disco`, `Cyber`, `Lava`, `Boba`, `Alien`), 8 patterns, 5 neon auras, 13 animated Bust Moves, 20 interactive 3D Canvas Mugshot Frames, Daily Missions, persistent-DOM 60fps HUD, and gzip/in-memory asset caching.

## Running Locally

Requires **Python 3** only (zero external dependencies):

```bash
python server.py --host 127.0.0.1 --port 3000
```

Then open `http://127.0.0.1:3000` in your browser!

## Building the Standalone Android APK

The `android/` directory packages **Hide and Seek by Vanshi** as a standalone Android app (`com.vanshi.hideandseek`) connected to the 24/7 server by default, with an embedded pure-Java HTTP + SSE multiplayer server fallback, native Camera & GPS runtime permissions, native Android Share Sheet, and direct PNG Mugshot saving to Downloads.

```bash
bash build_apk.sh
```

Output signed APK: `HideAndSeekByVanshi.apk`

## Project Structure

```text
hide-and-seek-by-vanshi/
├── README.md
├── Dockerfile                 # Render 24/7 container config
├── render.yaml                # Render Blueprint
├── server.py                  # Python 3 HTTP + SSE multiplayer server (with gzip & caching)
├── build_apk.sh               # Native Android APK build & signing script
├── android/                   # Android WebView wrapper + embedded LocalGameServer.java
└── public/
    ├── index.html
    ├── vendor/
    │   ├── leaflet.css        # Locally bundled Leaflet 1.9.4 stylesheet
    │   └── leaflet.js         # Locally bundled Leaflet 1.9.4 library (zero CDN hangs)
    ├── styles/
    │   ├── tokens.css         # Design tokens, typography, juicy CTAs, modals
    │   ├── safehouse.css      # Safehouse stage, Rank Road, 4-tab bar, Oddballs
    │   ├── game.css           # Lobby, Live Map, HUD, Radar, Camera, Bust FX, Recap
    │   └── shop-profile.css   # Shop, 3D Card, Profile, Rap Sheet, Mugshot Wall
    └── js/
        ├── app.js             # Main router & 4-tab shell
        ├── updater.js         # Live version checker & native Android auto-updater
        ├── data.js            # 16 Oddballs, 8 Patterns, 5 Auras, 13 Moves, 20 Frames, Missions
        ├── audio.js           # Procedural Web Audio API SFX, haptics & confetti bursts
        ├── storage.js         # Profile, Daily Missions, inventory, stats & Mugshot Wall
        ├── oddball.js         # Procedural SVG Oddball (patterns & neon auras) & synthetic mugshot
        ├── mugshot-card.js    # 3D tiltable Canvas card renderer (20 animated frames)
        ├── bust-fx.js         # 13 WAAPI catch-slam animations
        ├── qr.js              # Offline pure-JS QR code SVG generator
        ├── map-view.js        # Pooled-marker Leaflet GPS & Tactical Radar SVG map
        ├── engine.js          # Auto-reconnecting SSE+REST client + Solo AI bot engine
        └── screens/
            ├── safehouse.js
            ├── oddballs.js
            ├── shop.js
            ├── profile.js
            ├── lobby.js
            ├── game.js
            └── recap.js
```

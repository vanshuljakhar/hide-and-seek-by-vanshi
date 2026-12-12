# Hide and Seek by Vanshi

A custom real-world outdoor multiplayer hide-and-seek web & Android app — built specifically as **Hide and Seek by Vanshi** with a focused, zero-clutter 4-tab design (`PLAY`, `ODDBALLS`, `SHOP`, `PROFILE`) and 24/7 online multiplayer.

**Live 24/7 Server:** `https://hide-and-seek-by-vanshi.onrender.com`

## Features (v2.0 Funky Polish & Optimization)

- **Safehouse Home**: Nocturnal animated city skyline, flickering streetlamp, blinking bush eyes, bouncing Oddball mascot with interactive tips, Rank Road (`Standard → Silver → Gold`), Flame Streak tracker, pinned **My Mugshot Wall** Polaroids, **Hide & Seek** live room door, and **Solo vs Bots** instant offline mode.
- **16 Funky Oddball Skins & Custom Studio**:
  - 16 presets including 6 funky VIP skins (`Vanshi`, `Disco`, `Cyber`, `Lava`, `Boba`, `Alien`) alongside the 10 street classics.
  - **Funky Studio**: Mix 8 body skin patterns (`Solid`, `Tiger Stripes`, `Polka Funk`, `Checker`, `Camo Bush`, `Holo Fade`, `Galaxy`, `Circuit`), 5 glowing **Neon Auras**, 18 toppers (Crown, Mohawk, Flames, Boba Straw, Antennae, Cat Ears, etc.), 7 eye styles, 8 eyewear masks, 14 body colors, and 10 accent colors.
- **Tactical Real-Time Multiplayer & Solo vs Bots**:
  - Private 6-letter code lobbies with scannable offline **QR Code**, `?join=CODE` deep links, WhatsApp/native Android share, and Night Skyline Crew stage.
  - Game Feels (`Intense`, `Standard`, `Chill`) + full Custom rules sliders.
  - Dual-Mode Live Map: real-world **Leaflet Dark GPS Map** + zero-dependency offline **Tactical Radar SVG Map** with tap-to-walk and **press-and-hold smooth D-pad** walking.
  - **Runner Tactical Powers**:
    - **👻 Ghost Cloak**: Become invisible to radar blinks & Sonar for 18 seconds.
    - **🎭 Decoy Ping**: Drop a fake runner radar pin for 25 seconds to fool Seekers and AI bots.
  - **Seeker Tactical Tools**:
    - **🔥/🧊 Hot & Cold Proximity Radar**: Real-time distance signal (`IN CATCH RANGE`, `BURNING HOT`, `GETTING WARM`, `COLD SIGNAL`).
    - **📡 Sonar Ping** & map **🚀 Missile Pickups** with sweeping Radar Strike targeting.
    - In-game **Mugshot Camera** (`getUserMedia` + synthetic lineup snapshot fallback), **10s Accept/Dispute** verification, **40s Final Showdown**, 1-tap **Quick Signals**, crew chat, and 1-time Clue Photos.
- **Shop, Daily Missions & Cosmetics (100% Free-to-Earn)**:
  - **13 Animated Bust Moves** (including `Disco Spin`, `Cyber Glitch`, `Vortex Slam`) with procedural Web Audio SFX & live preview.
  - **20 Interactive 3D Tiltable Canvas Mugshot Frames** (including free `Vanshi VIP`, `Disco Fever`, `Vaporwave`, `Street Graffiti`, `Cyber Grid`, `Cosmic Galaxy`) with 1-click PNG export.
  - **Daily Missions** tab with live progress bars, 1-tap coin/diamond claims, and canvas confetti celebrations.
- **60fps & Bandwidth Optimizations**:
  - Persistent DOM node diffing for the live Game HUD (zero layout thrash or dropped touch events).
  - Visibility-aware canvas animation pausing (`document.hidden`) to save mobile battery.
  - In-memory static asset cache + automatic **gzip** compression & `Cache-Control` headers in `server.py`.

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
    ├── styles/
    │   ├── tokens.css         # Design tokens, typography, juicy CTAs, modals
    │   ├── safehouse.css      # Safehouse stage, Rank Road, 4-tab bar, Oddballs
    │   ├── game.css           # Lobby, Live Map, HUD, Radar, Camera, Bust FX, Recap
    │   └── shop-profile.css   # Shop, 3D Card, Profile, Rap Sheet, Mugshot Wall
    └── js/
        ├── app.js             # Main router & 4-tab shell
        ├── data.js            # 16 Oddballs, 8 Patterns, 5 Auras, 13 Moves, 20 Frames, Missions
        ├── audio.js           # Procedural Web Audio API SFX, haptics & confetti bursts
        ├── storage.js         # Profile, Daily Missions, inventory, stats & Mugshot Wall
        ├── oddball.js         # Procedural SVG Oddball (patterns & neon auras) & synthetic mugshot
        ├── mugshot-card.js    # 3D tiltable Canvas card renderer (20 animated frames)
        ├── bust-fx.js         # 13 WAAPI catch-slam animations
        ├── qr.js              # Offline pure-JS QR code SVG generator
        ├── map-view.js        # Dual-mode Leaflet GPS & Tactical Radar SVG map (with decoys/cloak)
        ├── engine.js          # Multiplayer SSE+REST client + Solo AI bot engine
        └── screens/
            ├── safehouse.js
            ├── oddballs.js
            ├── shop.js
            ├── profile.js
            ├── lobby.js
            ├── game.js
            └── recap.js
```

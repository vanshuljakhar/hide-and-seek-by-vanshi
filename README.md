# Hide and Seek by Vanshi

A custom real-world outdoor multiplayer hide-and-seek web app inspired by **Last Seen Mugshot**, built specifically as **Hide and Seek by Vanshi** with **Rescue mode**, **Case File mode**, and **Community / Global Chat** completely removed.

## Features

- **Safehouse Home**: Nocturnal animated city skyline, flickering streetlamp, blinking bush eyes, bouncing Oddball mascot with interactive tips, Rank Road (`Standard → Silver → Gold`), Flame Streak tracker, pinned **My Mugshot Wall** Polaroids, **Hide & Seek** live room door, and **Solo vs Bots** instant offline mode.
- **Clean 4-Tab Navigation**: `PLAY`, `ODDBALLS`, `SHOP`, `PROFILE` (no Communities tab, no Rescue/Case File clutter).
- **Oddballs Character Showcase & Custom Studio**: 10 iconic Oddball presets (`Camper`, `Bolt`, `Glitch`, `Shade`, `Snipe`, `Jugaad`, `Chill`, `Drift`, `Shadow`, `Dhappa`) plus a full Studio mixing 9 body shapes, 11 colors, 4 eye styles, 6 eyewear masks, 12 toppers, and 8 accent colors.
- **Real-Time Multiplayer & Solo Practice**:
  - Private 6-letter code lobbies with scannable offline **QR Code**, `?join=CODE` deep links, WhatsApp share, and Night Skyline Crew stage.
  - Game Feels (`Intense`, `Standard`, `Chill`) + full Custom rules sliders (round duration, zone radius, head start, blink interval, seekers count, powers toggle).
  - Dual-Mode Live Map: real-world **Leaflet Dark GPS Map** + zero-dependency offline **Tactical Radar SVG Map** (with tap-to-walk & virtual D-pad for Solo/indoor testing).
  - Core Loop: Head start countdown, periodic Radar **Blinks**, multi-stage **Shrinking Circle** with out-of-zone arrow & HP drain, **Sonar** ping, map **Missile Pickups** & interactive sweeping **Radar Strike** modal, in-game **Mugshot Camera** (`getUserMedia` + synthetic lineup snapshot fallback), **10s Accept/Dispute** claim verification, **40s Final Showdown**, crew chat & 1-time Clue Photos.
- **Shop & Cosmetics (100% Earned Free)**:
  - **10 Animated Bust Moves** (`Drop`, `Stamp First`, `Card Throw`, `Pendulum Pin`, `Cell Bars`, `Flip`, `Spotlight`, `Shatter`, `Camera Flash`, `Printer`) with Web Audio SFX and live preview.
  - **14 Interactive 3D Tiltable Canvas Mugshot Frames** (`Standard`, `Silver`, `Gold`, `Neon Lineup`, `Holo Foil`, `Evidence Tape`, `Cell Bars`, `Toxic`, `Electric`, `Night Bats`, `Shattered`, `Spotlight`, `Laser Grid`, `Flashbulb`) with 1-click PNG export.
- **4-Step End-of-Round Celebration & Rap Sheet**: Verdict Slam, Victory Selfie card, swipeable Mugshot Deck with opt-out privacy, Rank Points progression, Nemesis tracking, and persistent local **My Mugshot Wall**.

## Running Locally

Requires **Python 3** only (zero external dependencies):

```bash
python server.py --host 127.0.0.1 --port 3000
```

Then open `http://127.0.0.1:3000` in your browser!

To let friends on the same Wi-Fi join from their phones, pass your LAN IP or `--host 0.0.0.0 --port 3000` and share the lobby code or QR code.

## Building the Standalone Android APK

The `android/` directory wraps **Hide and Seek by Vanshi** into a standalone Android app (`com.vanshi.hideandseek`) with an embedded pure-Java HTTP + SSE multiplayer server, native Camera & GPS runtime permissions, native Android Share Sheet, and direct PNG Mugshot saving to Downloads.

```bash
bash build_apk.sh
```

Output signed APK: `HideAndSeekByVanshi.apk`

## Project Structure

```text
hide-and-seek-by-vanshi/
├── README.md
├── server.py                  # Python 3 multi-threaded HTTP + SSE multiplayer server
└── public/
    ├── index.html
    ├── styles/
    │   ├── tokens.css         # Design tokens, typography, juicy CTAs, modals
    │   ├── safehouse.css      # Safehouse stage, Rank Road, 4-tab bar, Oddballs
    │   ├── game.css           # Lobby, Live Map, HUD, Radar, Camera, Bust FX, Recap
    │   └── shop-profile.css   # Shop, 3D Card, Profile, Rap Sheet, Mugshot Wall
    └── js/
        ├── app.js             # Main router & 4-tab shell
        ├── data.js            # Presets, Game Feels, Bust Moves, Frames, Ranks
        ├── audio.js           # Procedural Web Audio API SFX & haptics
        ├── storage.js         # Profile, inventory, stats & Mugshot Wall persistence
        ├── oddball.js         # Procedural SVG Oddball & synthetic mugshot renderer
        ├── mugshot-card.js    # 3D tiltable Canvas card renderer (14 animated frames)
        ├── bust-fx.js         # 10 WAAPI catch-slam animations
        ├── qr.js              # Offline pure-JS QR code SVG generator
        ├── map-view.js        # Dual-mode Leaflet GPS & Tactical Radar SVG map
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

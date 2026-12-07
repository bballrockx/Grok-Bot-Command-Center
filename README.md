# Infinite Ops Command Center

A Star Trek-style bridge UI for monitoring and orchestrating Derek Dean's team of AI bots built with Grok. Crew stations sit on a starship bridge, with a live feed, inbox, routines, and a zoom out to Earth orbit.

This repository is a cleaned source snapshot. The sample `status.json` / `status.js` and `knowledge.js` are sanitized so the app runs locally without live credentials, private keys, or internal notes.

## Features

- 3D bridge with departmental stations, pins, and a captain's chair
- Live feed, inbox (dismiss / restore / clear all), routines, and a changes log
- Continuous zoom from the cabin to low Earth orbit, plus a Warp viewscreen toggle
- Knowledge tab fed by a display-only export of the Local Orchestrator
- Windows desktop install/tray scripts and an Android (WebView) project

Public businesses shown in the sample roster: FurBaby Designs, GroomerList, and StairliftTechs.

## Run locally

The UI is static files. You do not need a build step to look around.

1. From this folder, start a local server (recommended over `file://` so `status.json` can refresh):

   ```bash
   python3 -m http.server 8765
   ```

2. Open [http://127.0.0.1:8765/](http://127.0.0.1:8765/) in Chrome or Edge.

Alternatively, open `index.html` directly in the browser. The page also reads `status.js` and `knowledge.js` next to it.

Optional Chrome/Edge app window:

```bash
msedge --app="http://127.0.0.1:8765/"
```

### Refreshing the roster

- `config.json` holds pins, business groupings, loop-in suggestions, and reported/retired routines.
- `python3 update.py status.json --no-snapshot` splices a snapshot into `index.html` and writes `status.js`.
- `python3 src/assemble.py` rebuilds `index.html` from `src/template.html` and `src/parts/*.js` (then run `update.py`).
- The Three.js engine bundle is `three-bundle.js`, built from `vendor-src/` with esbuild if you need to regenerate it.

## Windows desktop install

Scripts and icons live in `install/`. `Install-CommandCenter.ps1` copies the app into `%LOCALAPPDATA%\InfiniteOps\CommandCenter\` and adds desktop plus tray shortcuts. See `install/README-REMOVE.txt` to uninstall. Package the web files yourself; install zips are not included in this repo.

## Android

Source is under `android/` (package `com.infiniteops.commandcenter`).

```bash
python3 android/prepare_assets.py   # copies index.html, status.*, three-bundle.js, earth-lo.js
# then build with Gradle, after setting ANDROID_HOME / JAVA_HOME
```

Signing keys are not included. Copy `android/signing/keystore.properties.example` to `android/signing/keystore.properties` and point it at your own keystore. Never commit `.jks` files or real passwords. `local.properties` is also gitignored; start from `android/local.properties.example`.

## Local Orchestrator (Knowledge tab)

`orchestrator/` is the local workflow/registry engine. The Knowledge tab reads display-only `knowledge.js`.

Private material (publisher key, group key, SQLite stores, snapshots) belongs in `orch-private/` at the repo root, which is gitignored. To rebuild the display export after you have Node and a local key dir:

```bash
python3 knowledge/build_knowledge.py
```

## Configuration

See `.env.example` for optional environment variables used by the Android build and orchestrator tooling. The web UI itself stores a few preferences in `localStorage` (`io-ccx-*` keys) and does not require an env file.

## License

Private repository. All rights reserved.

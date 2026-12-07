Infinite Ops Command Center — Android (sideload)

Package: com.infiniteops.commandcenter
Rebuild web assets into the app with: python3 android/prepare_assets.py
  (run from the repo root, or from android/ as in prepare_assets.py)

The APK is not included in this repository. Build with Gradle after setting
JAVA_HOME and ANDROID_HOME (see ../.env.example and local.properties.example).

Signing: create your own keystore. Use signing/keystore.properties.example as a
template. Do not commit keystores or real passwords. Keep the same key if you
want updates to install over an existing sideload.

Data: the bundled snapshot is a sample. In the app, use the Data button to
import a status.json file, or set a private https data URL.

The WebView bundles the three.js engine and Earth textures (earth-lo.js) so
the bridge can run offline. Phones use the 1024px Earth textures.

Source layout: src/template.html + src/parts/*.js (assembled by src/assemble.py)
are merged by update.py into index.html. three-bundle.js is built from vendor-src/.

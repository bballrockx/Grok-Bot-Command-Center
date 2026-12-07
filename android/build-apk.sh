#!/usr/bin/env bash
# Rebuild the Android app with the newest roster snapshot bundled in.
#   ./build-apk.sh            use the current ../status.json
#   ./build-apk.sh --refresh  first run update.py --from-agents --stamp to rebuild the snapshot
set -euo pipefail
cd "$(dirname "$0")"
: "${JAVA_HOME:?Set JAVA_HOME to a JDK 17 install}"
: "${ANDROID_HOME:?Set ANDROID_HOME to an Android SDK}"
export PATH="$JAVA_HOME/bin:${GRADLE_HOME:+$GRADLE_HOME/bin:}$PATH"
if [ "${1:-}" = "--refresh" ]; then python3 ../update.py --from-agents --stamp; else python3 ../update.py ../status.json --no-snapshot; fi
python3 prepare_assets.py
gradle --no-daemon -q assembleRelease
mkdir -p apk
cp app/build/outputs/apk/release/app-release.apk apk/InfiniteOps-CommandCenter.apk
ls -la apk

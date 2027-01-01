#!/usr/bin/env bash
set -euo pipefail
PKG=com.isola.mangashelf.stable
ART=app/build/outputs/apk
mkdir -p diagnostics
start(){
  adb logcat -c
  adb shell am start -W -n "$PKG/com.isola.mangashelf.MainActivity"
  for i in $(seq 1 18); do
    adb logcat -d -s MangaShelf:I AndroidRuntime:E > "diagnostics/$1.log"
    if grep -q 'Dashboard ready: 홈' "diagnostics/$1.log"; then break; fi
    sleep 2
  done
  cat "diagnostics/$1.log"
  sleep 2
  adb shell pidof "$PKG"
  adb exec-out screencap -p > "diagnostics/$1.png"
  grep -q 'Dashboard ready: 홈' "diagnostics/$1.log"
  if grep -qE "Process: $PKG|Dashboard JS" "diagnostics/$1.log";then exit 1;fi
}
# Install version 4 under the stable ID using the same per-run TEST certificate as the upgrade.
adb install -g /tmp/previous.apk
start first
adb shell am force-stop "$PKG"
echo '<map><string name="shelf">{"version":2,"settings":{"autoCheck":false},"history":[],"works":[{"id":"fixture","title":"Update check","status":"reading","url":"https://example.org/test","sourceMode":"manual","read":11,"latest":14,"episodes":[]}]}</string></map>' >/tmp/data.xml
adb shell run-as "$PKG" mkdir -p shared_prefs
adb shell "run-as $PKG sh -c 'cat > shared_prefs/data.xml'" < /tmp/data.xml
adb install -r -g "$ART/debug/app-debug.apk"
start upgrade
adb shell run-as "$PKG" cat shared_prefs/data.xml | grep -q 'Update check'
adb shell dumpsys package "$PKG" | grep 'versionCode=5'
echo 'PASS: updated 4 to 5 without removing saved title'
adb uninstall "$PKG"
adb install -g /tmp/release-ci.apk
start clean
echo 'PASS: clean install, upgrade, cold start, release rendering'

#!/usr/bin/env bash
set -euo pipefail
PKG=com.isola.mangashelf
mkdir -p diagnostics
adb install -r -g app/build/outputs/apk/debug/app-debug.apk
adb logcat -c
adb shell am start -W -n "$PKG/.MainActivity"
# Wait for JS dashboard readiness, not just the owning Activity.
ready=0
for i in $(seq 1 20); do
  adb logcat -d -s MangaShelf:I AndroidRuntime:E > diagnostics/startup-log.txt
  if grep -q 'Dashboard ready: 홈' diagnostics/startup-log.txt; then ready=1; break; fi
  sleep 2
done
adb exec-out screencap -p > diagnostics/startup.png || true
adb shell uiautomator dump /sdcard/mangashelf-smoke.xml || true
adb pull /sdcard/mangashelf-smoke.xml diagnostics/window.xml || true
cat diagnostics/startup-log.txt
adb shell pidof "$PKG" | grep -E '[0-9]+'
adb shell dumpsys activity activities | grep -E "mResumedActivity.*$PKG|topResumedActivity.*$PKG"
if grep -q "Process: $PKG" diagnostics/startup-log.txt; then exit 1; fi
test "$ready" = 1
echo 'PASS: emulator install, launch, dashboard JavaScript rendering and no fatal crash'

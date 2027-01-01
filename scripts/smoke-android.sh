#!/usr/bin/env bash
set -euo pipefail
PKG=com.isola.mangashelf
adb install -r -g app/build/outputs/apk/debug/app-debug.apk
adb logcat -c
adb shell am start -W -n "$PKG/.MainActivity"
sleep 12
adb shell pidof "$PKG" | grep -E '[0-9]+'
adb shell dumpsys activity activities | grep -E "mResumedActivity.*$PKG|topResumedActivity.*$PKG"
adb shell uiautomator dump /sdcard/mangashelf-smoke.xml
adb pull /sdcard/mangashelf-smoke.xml /tmp/mangashelf-smoke.xml
grep -Eq 'MangaShelf|보관 작품|홈' /tmp/mangashelf-smoke.xml
adb logcat -d -s AndroidRuntime:E > /tmp/mangashelf-runtime.txt
if grep -q "Process: $PKG" /tmp/mangashelf-runtime.txt; then cat /tmp/mangashelf-runtime.txt; exit 1; fi
echo 'PASS: emulator install, launch, activity active, dashboard accessible and no AndroidRuntime fatal crash'

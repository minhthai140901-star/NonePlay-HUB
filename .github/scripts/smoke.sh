#!/usr/bin/env bash
# Installs the release APK on the emulator, opens it, and fails on any crash.
set -u
PKG=com.aistudio.pureplay.vqnxrt
mkdir -p smoke
adb install -r "$APK" || exit 1
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS || true
adb logcat -c
adb shell am start -W -n $PKG/com.example.MainActivity | tee smoke/start.txt
sleep 25; adb exec-out screencap -p > smoke/1-home.png
adb shell am start -W -a android.intent.action.VIEW -d "https://www.youtube.com/watch?v=dQw4w9WgXcQ" $PKG
sleep 25; adb exec-out screencap -p > smoke/2-player.png
sleep 25; adb exec-out screencap -p > smoke/2b-player-later.png
adb shell dumpsys media.audio_flinger | grep -i -A12 "active tracks\|Tracks" | head -40 > smoke/audio.txt || true
adb shell input keyevent KEYCODE_HOME; sleep 8
timeout 30 adb exec-out screencap -p > smoke/2c-home-pip.png
timeout 40 adb shell am start -n $PKG/com.example.MainActivity; sleep 15
timeout 30 adb shell dumpsys activity activities | grep -E "topResumedActivity|mWindowingMode=pinned" | head -5 | tee smoke/resume.txt
adb exec-out screencap -p > smoke/3-resume.png
timeout 420 adb shell monkey -p $PKG --pct-syskeys 0 --throttle 150 -s 17 600 > smoke/monkey.txt 2>&1
MONKEY=$?
sleep 3; adb exec-out screencap -p > smoke/4-after-monkey.png
adb shell dumpsys meminfo $PKG > smoke/meminfo.txt
adb logcat -d > smoke/logcat.txt
if grep -A2 "FATAL EXCEPTION" smoke/logcat.txt | grep -q "Process: $PKG" || grep -q "ANR in $PKG" smoke/logcat.txt; then
  echo "App crashed or froze"; grep -A30 "FATAL EXCEPTION\|ANR in $PKG" smoke/logcat.txt | head -80; exit 1
fi
echo "monkey exit: $MONKEY"; exit $MONKEY

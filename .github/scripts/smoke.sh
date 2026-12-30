#!/usr/bin/env bash
# Runs the packaged web app on the emulator: link, floating window, media buttons, screen off.
set -u
PKG=com.aistudio.pureplay.vqnxrt
mkdir -p smoke
state() {
  { echo "== $1"; adb shell dumpsys power | grep -m1 mWakefulness=
    PID=$(adb shell pidof $PKG)
    echo "audio: $(adb shell dumpsys audio | grep 'state:started' | grep -c "/$PID ")"
    echo "floating: $(adb shell dumpsys activity activities | grep -E 'mode=pinned' | grep -c $PKG)"
    echo "service: $(adb shell dumpsys activity services $PKG | grep -m1 isForeground)"
    adb shell dumpsys media_session | grep -A14 "NonePlay $PKG" | grep -m1 'state=PlaybackState'
  } >> smoke/states.txt 2>&1
}
shot() { timeout 30 adb exec-out screencap -p > "smoke/$1.png"; }
adb install -r ci.apk || exit 1
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS || true
adb logcat -c
adb shell am start -W -n $PKG/app.noneplay.MainActivity | tee smoke/start.txt
sleep 30; shot 1-home
adb shell am start -W -a android.intent.action.VIEW -d "https://youtu.be/aqz-KE-bpKQ" $PKG
sleep 40; shot 2-link; state watching
adb shell input keyevent KEYCODE_HOME; sleep 10; shot 3-floating; state floating
adb shell input keyevent KEYCODE_MEDIA_PAUSE; sleep 5; state paused-outside
adb shell input keyevent KEYCODE_MEDIA_PLAY; sleep 6; state resumed-outside
adb shell am start -n $PKG/app.noneplay.MainActivity; sleep 10; shot 4-back; state back
adb shell input keyevent KEYCODE_SLEEP; sleep 45; state screen-off
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; sleep 6; shot 5-wake; state wake
adb shell dumpsys meminfo $PKG | grep -E 'TOTAL PSS' >> smoke/states.txt
adb logcat -d | grep -E 'NonePlay|AndroidRuntime|FATAL|ANR in' > smoke/logcat.txt
cat smoke/states.txt
! grep -A2 "FATAL EXCEPTION" smoke/logcat.txt | grep -q "Process: $PKG" && ! grep -q "ANR in $PKG" smoke/logcat.txt

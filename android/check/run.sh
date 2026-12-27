#!/bin/bash
# Runs on GitHub's machine, inside the emulator step.
P=io.github.utkarshup49.taskstack; O=$PWD/shots; mkdir -p $O
shot() { adb exec-out screencap -p > $O/$1.png; echo "shot $1"; }
adb shell settings put global hide_error_dialogs 1
adb shell cmd package list packages | grep -E "chrome|webview" ; adb shell dumpsys webviewupdate | grep -i "current webview"
adb shell getprop ro.build.version.release
adb install -g android/app/build/outputs/apk/debug/app-debug.apk
adb logcat -c
adb shell am start -W -n $P/.MainActivity; sleep 25; shot 01-first
python3 android/check/drive.py $O 2>&1 | tee $O/out.txt
adb logcat -d > $O/logcat.txt
grep -E "TaskStack|AndroidRuntime|FATAL" $O/logcat.txt | grep -v "I ActivityTaskManager" | tail -60 > $O/log-short.txt

adb uninstall $P; adb install -g android/check/final.apk && python3 android/check/final.py $O 2>&1 | tee $O/final.txt

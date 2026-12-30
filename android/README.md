# TaskStack for Android

The app shows the same pages as the website from files on the phone, and adds what a website can't do: widgets, reminders that ring when it's closed,
phone tracking, sleep and workouts from a watch, sharing into it.

## Files (app/src/main/kotlin/...)
| File | What it does |
|---|---|
| MainActivity.kt | The one screen: the page, bar colours, back button, Google sign-in, microphone, files |
| Bridge.kt | Everything the page can ask the app (`TaskStackNative` in js/app.js) |
| WebFiles.kt | Serves the page from the phone; downloads a newer version when the website has one |
| Reminders.kt | Exact alarms, notifications, focus timer, the evening question |
| Widgets.kt, Now.kt | Two-tap day, Today's tasks, Year of days; Now and Habits |
| Phone.kt, Sessions.kt | Which app was open, from when to when |
| Health.kt | Sleep, workouts and steps from Health Connect |
| Store.kt | Saved values and the queue of taps the page still has to apply |

## Build
1. Android SDK 36 and JDK 17+. Put `sdk.dir=...` in `local.properties`.
2. Signing: `key.properties` with `file=/path/taskstack.jks` and `pass=...`. **Neither is in this repo, on purpose.** Utkarsh has the key file.
   An APK signed with another key can't update the installed app.
3. `gradle :app:testDebugUnitTest :app:assembleRelease` → `app/build/outputs/apk/release/app-release.apk`
4. Raise `versionCode` in app/build.gradle.kts for every APK that is given out, then attach it to a GitHub release as `TaskStack.apk`
   (Claude can't create releases; Utkarsh does it: repo → Releases → Draft a new release) and set `APP_DOWNLOAD` in js/app.js.

## One-time: sign in without the browser (Utkarsh, about 3 minutes, works on the phone too)
Google keys last one hour. Without this step the cloud button turns red when one runs out, and a tap on it renews it through the browser.
With it, the phone renews keys silently and sync just stays on. Nothing has to be changed in the code: the app tries the silent way by itself.
1. Open https://console.cloud.google.com/apis/credentials and pick the project TaskStack already uses (its number is 118777867394).
2. Create credentials → OAuth client ID → Application type: **Android**.
3. Package name: `io.github.utkarshup49.taskstack`
4. SHA-1: `69:C3:CF:DA:E6:3A:D9:4B:46:A8:ED:2C:93:8A:46:F0:05:7A:AE:2A`
5. Create. Google can take from 5 minutes to a few hours to switch it on.

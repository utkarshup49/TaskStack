package io.github.utkarshup49.taskstack

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.ContentValues
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import org.json.JSONObject
import java.io.File

/*
 * What the page can ask the app to do: TaskStackNative.<name>(...) in js/app.js.
 * These run on a background thread, so anything that touches the screen goes through ui { }.
 *
 * The page can be newer than the APK: never rename or remove one of these, only add.
 */
class Bridge(private val a: MainActivity) {
    private fun ui(f: () -> Unit) = a.runOnUiThread(f)

    @JavascriptInterface fun info(): String = JSONObject()
        .put("app", BuildConfig.VERSION_NAME).put("code", BuildConfig.VERSION_CODE).put("web", a.webVersion())
        .put("sdk", android.os.Build.VERSION.SDK_INT)
        .put("notify", Reminders.allowed(a)).put("exact", Reminders.canBeExact(a)).put("usage", Phone.allowed(a))
        .put("health", Health.status(a)).put("webview", android.webkit.WebView.getCurrentWebViewPackage()?.versionName ?: "")
        .put("authTab", a.authTabBrowser() != null)
        .put("pin", AppWidgetManager.getInstance(a).isRequestPinAppWidgetSupported)
        .put("speech", android.speech.SpeechRecognizer.isRecognitionAvailable(a)).toString()

    @JavascriptInterface fun ready() = ui { a.pageReady() }
    @JavascriptInterface fun takeLaunches(): String = a.takeLaunches()
    @JavascriptInterface fun takeQueue(): String = Store.takeQueue(a)
    /**
     * A second copy of everything, written at once when you leave the app. A web view saves its own copy a few seconds
     * late, so without this a task ticked just before the app is closed could be lost.
     */
    @JavascriptInterface fun keep(json: String): Boolean = try {
        val tmp = File(a.filesDir, "kept.tmp")
        tmp.writeText(json)
        tmp.renameTo(File(a.filesDir, "kept.json"))
    } catch (e: Exception) { false }
    @JavascriptInterface fun kept(): String = try { File(a.filesDir, "kept.json").readText() } catch (e: Exception) { "" }

    @JavascriptInterface fun useUpdate() = ui { a.useUpdate() }

    @JavascriptInterface fun colours(top: String, bottom: String, dark: Boolean) {
        Store.prefs(a).edit().putString("colours", "$top|$bottom|${if (dark) 1 else 0}").apply()
        ui { a.colours(top, bottom, dark) }
    }
    @JavascriptInterface fun stayAwake(on: Boolean) = ui { a.stayAwake(on) }
    @JavascriptInterface fun keyboard() = ui {
        a.web.requestFocus()
        a.getSystemService(android.view.inputmethod.InputMethodManager::class.java).showSoftInput(a.web, 0)
    }
    @JavascriptInterface fun openLink(url: String) = ui { a.openLink(Uri.parse(url)) }

    @JavascriptInterface fun signIn(url: String) = ui { if (url.startsWith("https://accounts.google.com/")) a.signIn(url) }
    @JavascriptInterface fun googleQuiet(email: String, mayAsk: Boolean) = ui { a.googleQuiet(email, mayAsk) }

    @JavascriptInterface fun reminders(json: String) = Reminders.save(a, json)
    @JavascriptInterface fun askAt(minutes: Int) = Reminders.askAt(a, minutes)
    @JavascriptInterface fun timer(json: String) = Reminders.timer(a, json)
    @JavascriptInterface fun note(title: String, body: String, tag: String) = Reminders.note(a, title, body, tag)
    @JavascriptInterface fun askNotify() = ui { a.askNotify() }

    @JavascriptInterface fun habits(json: String) = HabitsWidget.save(a, json)
    @JavascriptInterface fun now(json: String) = Now.save(a, json)
    @JavascriptInterface fun widget(json: String) = Widgets.save(a, json)
    @JavascriptInterface fun addWidget(which: String) = ui {
        val k = when (which) { "day" -> DayWidget::class.java; "year" -> YearWidget::class.java; "now" -> NowWidget::class.java; "habits" -> HabitsWidget::class.java; else -> TasksWidget::class.java }
        AppWidgetManager.getInstance(a).requestPinAppWidget(ComponentName(a, k), null, null)
    }

    @JavascriptInterface fun usageSettings() = ui { a.usageSettings() }
    @JavascriptInterface fun appInfo() = ui { a.appInfo() }
    @JavascriptInterface fun phone(from: String, to: String): String = Phone.read(a, from.toLong(), to.toLong())

    /** Answers with appEvent("health", ...). askHealth shows Android's permission screen first. */
    @JavascriptInterface fun health(days: Int) = ui { a.readHealth(days) }
    @JavascriptInterface fun askHealth() = ui { a.askHealth() }

    @JavascriptInterface fun listen(lang: String, interim: Boolean) = ui { a.listen(lang, interim) }
    @JavascriptInterface fun stopListening() = ui { a.stopListening() }

    /** Save a file into the phone's Downloads folder. */
    @JavascriptInterface fun saveFile(name: String, type: String, base64: String): Boolean = try {
        val db = a.contentResolver
        val uri = db.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, name)
            put(MediaStore.MediaColumns.MIME_TYPE, type)
            put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
        })!!
        db.openOutputStream(uri)!!.use { it.write(Base64.decode(base64, Base64.DEFAULT)) }
        true
    } catch (e: Exception) { false }
}

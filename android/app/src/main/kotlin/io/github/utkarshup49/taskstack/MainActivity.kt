package io.github.utkarshup49.taskstack

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.util.Log
import android.view.View
import android.view.ViewTreeObserver
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.browser.auth.AuthTabIntent
import androidx.browser.customtabs.CustomTabsClient
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.Scope
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.lang.ref.WeakReference
import kotlin.concurrent.thread

/*
 * The one screen of the app: a WebView that shows TaskStack, plus everything a web page can't do
 * by itself (sign-in through the phone's browser, files, microphone, colours of the system bars).
 *
 * Page → app: Bridge.kt.   App → page: send(name, data) calls appEvent(name, data) in js/app.js.
 */
class MainActivity : ComponentActivity() {
    lateinit var web: WebView
    private lateinit var topBar: View
    private lateinit var bottomBar: View
    private lateinit var files: WebFiles
    private var ready = false                       // the page has started
    private var leftAt = 0L
    private var picked: ValueCallback<Array<Uri>>? = null
    private var speech: SpeechRecognizer? = null
    private var speechAsk: Pair<String, Boolean>? = null

    private lateinit var authTab: ActivityResultLauncher<Intent>
    private val pickFile = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        picked?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r.resultCode, r.data))
        picked = null
    }
    private val notifyAsk = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        // Refused twice = Android stops asking. Then only Settings can turn it on.
        if (!ok && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS) && Store.prefs(this).getBoolean("askedNotify", false)) notifySettings()
        Store.prefs(this).edit().putBoolean("askedNotify", true).apply()
        send("info", "")
    }
    private val micAsk = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        val a = speechAsk
        if (ok && a != null) listen(a.first, a.second) else send("speech", JSONObject().put("type", "error").put("error", "not-allowed").toString())
    }
    private val googleScreen = registerForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { r ->
        try { googleDone(Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(r.data)) }
        catch (e: Exception) { launch("authnative", "error=" + if (r.resultCode == RESULT_CANCELED && r.data == null) "access_denied" else "unavailable") }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        current = WeakReference(this)
        authTab = AuthTabIntent.registerActivityResultLauncher(this) { r ->
            val back = r.resultUri
            if (back != null) authReply(back.encodedQuery ?: "") else authReply("error=access_denied")
        }
        Reminders.channels(this)
        files = WebFiles(this)

        // ---------- layout: [status bar strip] [page] [navigation bar / keyboard strip] ----------
        topBar = View(this)
        bottomBar = View(this)
        web = WebView(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(topBar, LinearLayout.LayoutParams(-1, 0))
            addView(web, LinearLayout.LayoutParams(-1, 0, 1f))
            addView(bottomBar, LinearLayout.LayoutParams(-1, 0))
        }
        setContentView(root)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        @Suppress("DEPRECATION") run { window.statusBarColor = Color.TRANSPARENT; window.navigationBarColor = Color.TRANSPARENT }
        window.isNavigationBarContrastEnforced = false
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val keyboard = insets.getInsets(WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, 0, bars.right, 0)
            topBar.layoutParams = topBar.layoutParams.apply { height = bars.top }
            bottomBar.layoutParams = bottomBar.layoutParams.apply { height = maxOf(bars.bottom, keyboard.bottom) }
            WindowInsetsCompat.CONSUMED
        }
        Store.prefs(this).getString("colours", null)?.split("|")?.let { colours(it[0], it[1], it[2] == "1") } ?: colours(null, null, false)

        // ---------- the page ----------
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)
        web.setBackgroundColor(getColor(R.color.bg))
        web.overScrollMode = View.OVER_SCROLL_NEVER
        web.isVerticalScrollBarEnabled = false
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false      // the "time's up" sound
            allowFileAccess = false
            allowContentAccess = false
            textZoom = 100
        }
        val agent = web.settings.userAgentString
        web.addJavascriptInterface(Bridge(this), "TaskStackNative")
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest) = files.answer(r, agent)
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                if (r.url.toString().startsWith(Store.HOME)) return false
                openLink(r.url)                           // only TaskStack itself runs inside the app
                return true
            }
            override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean { recreate(); return true }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                picked?.onReceiveValue(null)
                picked = cb
                return try { pickFile.launch(p.createIntent().apply { type = "*/*" }); true } catch (e: ActivityNotFoundException) { picked = null; false }
            }
            override fun onPermissionRequest(r: PermissionRequest) = r.deny()
            override fun onConsoleMessage(m: ConsoleMessage): Boolean {
                if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) Log.e("TaskStackPage", "${m.message()} (${m.sourceId()}:${m.lineNumber()})")
                return true
            }
        }
        // Back closes the open sheet / page first (they are steps in the page's history), then leaves the app.
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { if (web.canGoBack()) web.goBack() else moveTaskToBack(true) }
        })
        // Keep the splash screen up until the page has drawn (4 s at most).
        val since = System.currentTimeMillis()
        root.viewTreeObserver.addOnPreDrawListener(object : ViewTreeObserver.OnPreDrawListener {
            override fun onPreDraw(): Boolean {
                val go = ready || System.currentTimeMillis() - since > 4000
                if (go) root.viewTreeObserver.removeOnPreDrawListener(this) else root.postDelayed({ root.invalidate() }, 50)
                return go
            }
        })
        if (state == null) handle(intent)
        val hash = state?.getString("url")?.substringAfter('#', "") ?: ""
        web.loadUrl(Store.HOME + if (hash.isEmpty()) "" else "#$hash")
    }

    override fun onSaveInstanceState(out: Bundle) { super.onSaveInstanceState(out); out.putString("url", web.url) }

    override fun onNewIntent(i: Intent) { super.onNewIntent(i); setIntent(i); handle(i) }

    override fun onStart() {
        super.onStart()
        visible = true
        Reminders.running(this, false)
        // Been away a while and a newer version is waiting: start it now. (All data is saved, nothing is lost.)
        if (ready && files.waiting() && leftAt > 0 && System.currentTimeMillis() - leftAt > 10 * 60000L && Store.obj(this, "timer").optLong("end") < System.currentTimeMillis()) {
            ready = false
            files.choose()
            web.reload()
        } else if (ready) send("info", "")
        thread {
            try { Phone.collect(this); UsageJob.plan(this) } catch (e: Exception) { Log.e("TaskStack", "phone log", e) }
            send("phone", "")
            if (files.update()) send("update", "")
        }
    }

    override fun onPause() {
        super.onPause()
        send("leave", "")
    }

    override fun onStop() {
        super.onStop()
        visible = false
        leftAt = System.currentTimeMillis()
        Reminders.running(this, true)
    }

    override fun onDestroy() {
        if (current?.get() === this) current = null
        speech?.destroy()
        web.destroy()
        super.onDestroy()
    }

    fun pageReady() { ready = true; files.markGood() }
    fun webVersion() = files.version

    /** Show the update that was just downloaded (the page asks for this from its "New version" message). */
    fun useUpdate() { ready = false; files.choose(); web.reload() }

    // ---------- things that opened the app: icon shortcut, widget, notification, share, sign-in ----------
    private fun handle(i: Intent?) {
        val action = i?.action ?: return
        if (i.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return       // reopened from recents: don't repeat it
        when {
            action.startsWith("taskstack.do.") -> launch(action.removePrefix("taskstack.do."), i.getStringExtra("extra") ?: "")
            action == Intent.ACTION_SEND -> {
                val text = i.getStringExtra(Intent.EXTRA_TEXT) ?: ""
                val title = i.getStringExtra(Intent.EXTRA_SUBJECT) ?: ""
                launch("share", if (title.isNotEmpty() && !text.contains(title)) "$title $text" else text)
            }
            action == Intent.ACTION_VIEW && i.data?.scheme == "taskstack" -> authReply(i.data?.encodedQuery ?: "")
        }
    }
    private fun launch(what: String, extra: String) {
        synchronized(launches) { launches.put(JSONObject().put("what", what).put("extra", extra)) }
        send("launch", "")
    }
    fun takeLaunches(): String = synchronized(launches) { val s = launches.toString(); launches = JSONArray(); s }

    // ---------- look ----------
    fun colours(top: String?, bottom: String?, dark: Boolean) {
        val bg = getColor(R.color.bg)
        topBar.setBackgroundColor(parse(top, bg))
        bottomBar.setBackgroundColor(parse(bottom, bg))
        window.decorView.setBackgroundColor(parse(bottom, bg))
        WindowCompat.getInsetsController(window, window.decorView).apply { isAppearanceLightStatusBars = !dark; isAppearanceLightNavigationBars = !dark }
    }
    private fun parse(s: String?, other: Int) = try { Color.parseColor(s) } catch (e: Exception) { other }

    fun stayAwake(on: Boolean) { if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }

    // ---------- opening other things ----------
    fun openLink(u: Uri) {
        if (u.scheme !in listOf("https", "http", "mailto", "tel", "tg")) return
        try { startActivity(Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: ActivityNotFoundException) {}
    }
    fun askNotify() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) notifyAsk.launch(Manifest.permission.POST_NOTIFICATIONS)
        else notifySettings()
    }
    private fun notifySettings() = startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
    fun usageSettings() {
        try { startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:$packageName"))) }
        catch (e: Exception) { startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) }
    }
    fun appInfo() = startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))

    // ---------- Google sign-in ----------
    // Google refuses to show its sign-in page inside an app, so it opens in the phone's browser. Google sends the
    // answer to TaskStack's website, and that page hands it back to the app (see the top of index.html).
    private fun browsers(): List<String> {
        val main = packageManager.resolveActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com")), PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName
        return listOfNotNull(main, "com.android.chrome").distinct().filter { CustomTabsClient.getPackageName(this, listOf(it), true) == it }
    }
    /** A browser with "Auth Tab" gives the answer straight to this app. Others come back through a link. */
    fun authTabBrowser(): String? = try { browsers().firstOrNull { CustomTabsClient.isAuthTabSupported(this, it) } } catch (e: Exception) { null }

    fun signIn(url: String) {
        val tab = if (url.contains("state=appt")) "com.android.chrome" else null
        try {
            if (tab != null) {
                val a = AuthTabIntent.Builder().build()
                a.intent.setPackage(tab)
                a.launch(authTab, Uri.parse(url), "taskstack")
            } else {
                val t = CustomTabsIntent.Builder().setShowTitle(true).build()
                browsers().firstOrNull()?.let { t.intent.setPackage(it) }
                t.launchUrl(this, Uri.parse(url))
            }
        } catch (e: ActivityNotFoundException) { authReply("error=no_browser") }
    }
    // From a link, so anyone could have made it: the page checks it against the request it started ("state").
    // Answers from Android itself are sent as "authnative".
    private fun authReply(query: String) = launch("auth", query)

    // The quiet way: Google Play services hands out a key without any page. It only works once the app is
    // registered in the Google Cloud project; until then it fails and the browser way above is used.
    fun googleQuiet(email: String, mayAsk: Boolean) {
        val req = AuthorizationRequest.builder().setRequestedScopes(listOf(Scope("https://www.googleapis.com/auth/drive.file"), Scope("email")))
        if (email.isNotEmpty()) req.setAccount(android.accounts.Account(email, "com.google"))
        Identity.getAuthorizationClient(this).authorize(req.build())
            .addOnSuccessListener { r ->
                val screen = r.pendingIntent
                if (!r.hasResolution() || screen == null) googleDone(r)
                else if (mayAsk) googleScreen.launch(IntentSenderRequest.Builder(screen.intentSender).build())
                else launch("authnative", "error=needs_tap")
            }
            .addOnFailureListener { e -> Log.i("TaskStack", "Google sign-in without a page isn't available: ${e.message}"); launch("authnative", "error=unavailable") }
    }
    private fun googleDone(r: AuthorizationResult) {
        val token = r.accessToken
        if (token == null) launch("authnative", "error=unavailable")
        else launch("authnative", "expires_in=3300&access_token=" + Uri.encode(token) + "&scope=" + Uri.encode(r.grantedScopes.joinToString(" ")))
    }

    // ---------- sleep and workouts (Health.kt) ----------
    private val healthAsk = registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { readHealth(30) }
    fun askHealth() {
        try {
            if (Health.status(this) == "update") openLink(Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata"))
            else healthAsk.launch(Health.wanted)
        } catch (e: Exception) { send("health", "{\"ok\":false}") }
    }
    fun readHealth(days: Int) {
        if (Health.status(this) != "ok") return
        lifecycleScope.launch {
            val r = try { Health.read(this@MainActivity, days) } catch (e: Exception) { Log.i("TaskStack", "health: $e"); JSONObject().put("ok", false) }
            send("health", r.toString())
        }
    }

    // ---------- voice typing ----------
    fun listen(lang: String, interim: Boolean) {
        fun tell(type: String, fill: JSONObject.() -> Unit = {}) = send("speech", JSONObject().put("type", type).apply(fill).toString())
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { tell("error") { put("error", "service-not-allowed") }; return }
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { speechAsk = Pair(lang, interim); micAsk.launch(Manifest.permission.RECORD_AUDIO); return }
        speech?.destroy()
        speech = SpeechRecognizer.createSpeechRecognizer(this).apply {
            setRecognitionListener(object : RecognitionListener {
                fun words(b: Bundle?) = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: ""
                override fun onResults(b: Bundle?) { tell("result") { put("text", words(b)).put("final", true) }; tell("end") }
                override fun onPartialResults(b: Bundle?) { if (interim && words(b).isNotEmpty()) tell("result") { put("text", words(b)).put("final", false) } }
                override fun onError(code: Int) { tell("error") { put("error", if (code == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) "not-allowed" else "no-speech") }; tell("end") }
                override fun onReadyForSpeech(b: Bundle?) {}
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(v: Float) {}
                override fun onBufferReceived(b: ByteArray?) {}
                override fun onEndOfSpeech() {}
                override fun onEvent(t: Int, b: Bundle?) {}
            })
            startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang).putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, interim))
        }
    }
    fun stopListening() { speech?.stopListening() }

    companion object {
        private var current: WeakReference<MainActivity>? = null
        @Volatile var visible = false
        private var launches = JSONArray()
        private val main = Handler(Looper.getMainLooper())

        /** Tell the page something. Does nothing when the page isn't running. */
        fun send(name: String, data: String) = main.post {
            val a = current?.get() ?: return@post
            if (a.ready) a.web.evaluateJavascript("window.appEvent && appEvent(${JSONObject.quote(name)}, ${JSONObject.quote(data)})", null)
        }
    }
}

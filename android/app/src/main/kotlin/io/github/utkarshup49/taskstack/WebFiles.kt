package io.github.utkarshup49.taskstack

import android.content.Context
import android.graphics.Bitmap
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import androidx.core.graphics.drawable.toBitmap
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/*
 * Where the page's files come from.
 *
 * The page thinks it is at the website's address, but every file is served from the phone:
 * the copy built into the APK, or a newer one downloaded from the website. That is why the app
 * opens instantly, works offline, and still gets new features without a new APK.
 *
 * Updates: CACHE_NAME in sw.js ("taskstack-v36") is the version number. If the website's is
 * higher, all files are downloaded into web-36/, and used the next time the app starts.
 * If that version never manages to start (twice), it is thrown away and the copy inside the APK is used.
 */
class WebFiles(private val c: Context) {
    private val prefs = Store.prefs(c)
    private val builtIn = versionOf(c.assets.open("web/sw.js").use { it.reader().readText() })
    @Volatile private var dir: File? = null
    @Volatile var version = builtIn
        private set

    init { choose() }

    /** Pick the version to run. Call before (re)loading the page. */
    fun choose() {
        val n = prefs.getInt("webNew", 0)
        val folder = File(c.filesDir, "web-$n")
        val tries = if (prefs.getInt("webTryOf", 0) == n) prefs.getInt("webTries", 0) else 0
        val good = prefs.getInt("webGood", 0) == n
        if (n > builtIn && File(folder, "index.html").exists() && (good || tries < 2)) {
            if (!good) prefs.edit().putInt("webTryOf", n).putInt("webTries", tries + 1).commit()
            dir = folder
            version = n
        } else {
            if (n > builtIn) prefs.edit().putInt("webBad", n).putInt("webNew", 0).commit()
            dir = null
            version = builtIn
        }
        c.filesDir.listFiles { f -> f.name.startsWith("web-") && f != dir }?.forEach { it.deleteRecursively() }
    }

    /** The page started properly, so this version is fine. */
    fun markGood() { if (version > builtIn) prefs.edit().putInt("webGood", version).apply() }

    fun waiting() = prefs.getInt("webNew", 0) > version

    /** Look for a newer version on the website. Runs on a background thread. Returns true if one is ready. */
    @Synchronized fun update(): Boolean {
        if (System.currentTimeMillis() - prefs.getLong("webChecked", 0) < 20 * 60000L) return waiting()
        try {
            val sw = String(get(Store.HOME + "sw.js"))
            val n = versionOf(sw)
            fun checked() = prefs.edit().putLong("webChecked", System.currentTimeMillis()).apply()      // only once it's finished: a download that broke off is tried again on the next open
            if (n <= version || n == prefs.getInt("webBad", 0) || n == prefs.getInt("webNew", 0)) { checked(); return waiting() }
            val block = sw.substringAfter("const FILES = [").substringBefore("];")
            val names = Regex("'\\./([^']+)'").findAll(block).map { it.groupValues[1] }.filter { !it.contains("..") }.toList() + "sw.js"
            if (names.size < 10) return false
            val tmp = File(c.filesDir, "web-tmp").apply { deleteRecursively(); mkdirs() }
            names.forEach { name ->
                val bytes = get(Store.HOME + name + "?v=" + n)
                if (bytes.isEmpty()) throw Exception("empty $name")
                File(tmp, name).apply { parentFile!!.mkdirs() }.writeBytes(bytes)
            }
            // GitHub Pages can hand out a mix of old and new files for a minute: only keep a matching set.
            if (versionOf(File(tmp, "sw.js").readText()) != n || !File(tmp, "index.html").readText().contains("js/main.js")) return false
            if (!tmp.renameTo(File(c.filesDir, "web-$n"))) return false
            prefs.edit().putInt("webNew", n).putInt("webTries", 0).commit()
            checked()
            return true
        } catch (e: Exception) { return false }      // offline: try again later
    }

    /** Answer a request of the page, or null to let it go to the internet. */
    fun answer(req: WebResourceRequest, userAgent: String): WebResourceResponse? {
        val url = req.url
        if (req.method != "GET") return null
        if (url.host == "fonts.googleapis.com" || url.host == "fonts.gstatic.com") return font(url.toString(), userAgent)
        if (!url.toString().startsWith(Store.HOME)) return null
        val path = url.path!!.removePrefix("/TaskStack/").ifEmpty { "index.html" }
        if (path.startsWith("__icon/")) return icon(path.removePrefix("__icon/"))
        if (path.contains("..")) return null
        val data = open(path) ?: return null
        return response(typeOf(path), data)
    }

    private fun open(path: String): InputStream? {
        try { dir?.let { val f = File(it, path); if (f.isFile) return f.inputStream() } } catch (e: Exception) {}
        return try { c.assets.open("web/$path") } catch (e: Exception) { null }
    }

    /** An installed app's icon, for the Phone page. */
    private fun icon(pkg: String): WebResourceResponse? = try {
        val out = ByteArrayOutputStream()
        c.packageManager.getApplicationIcon(pkg).toBitmap(96, 96).compress(Bitmap.CompressFormat.PNG, 100, out)
        response("image/png", ByteArrayInputStream(out.toByteArray()), "max-age=86400")
    } catch (e: Exception) { WebResourceResponse("text/plain", "utf-8", 404, "Not found", emptyMap(), ByteArrayInputStream(ByteArray(0))) }

    /** Google Fonts, kept on the phone after the first time so the app looks right offline. */
    private fun font(url: String, userAgent: String): WebResourceResponse? {
        val name = MessageDigest.getInstance("SHA-1").digest(url.toByteArray()).joinToString("") { "%02x".format(it) }
        val f = File(File(c.filesDir, "fonts").apply { mkdirs() }, name)
        val type = if (url.contains("fonts.googleapis.com")) "text/css" else "font/woff2"
        if (!f.exists()) {
            try {
                val tmp = File.createTempFile("font", null, c.cacheDir)
                tmp.writeBytes(get(url, userAgent))
                tmp.renameTo(f)
            } catch (e: Exception) { return null }
        }
        return response(type, f.inputStream(), "max-age=31536000")
    }

    private fun response(type: String, data: InputStream, cache: String = "no-cache") =
        WebResourceResponse(type, if (type.startsWith("text") || type.contains("json")) "utf-8" else null, 200, "OK",
            mapOf("Access-Control-Allow-Origin" to "*", "Cache-Control" to cache), data)

    private fun get(url: String, userAgent: String? = null): ByteArray {
        val con = URL(url).openConnection() as HttpURLConnection
        con.connectTimeout = 10000
        con.readTimeout = 20000
        con.useCaches = false
        if (userAgent != null) con.setRequestProperty("User-Agent", userAgent)
        try {
            if (con.responseCode != 200) throw Exception("HTTP ${con.responseCode} $url")
            return con.inputStream.use { it.readBytes() }
        } finally { con.disconnect() }
    }

    companion object {
        fun versionOf(sw: String): Int = Regex("taskstack-v(\\d+)").find(sw)?.groupValues?.get(1)?.toInt() ?: 0

        fun typeOf(path: String): String = when (path.substringAfterLast('.')) {
            "html" -> "text/html"
            "css" -> "text/css"
            "js" -> "text/javascript"
            "png" -> "image/png"
            "svg" -> "image/svg+xml"
            "webmanifest", "json" -> "application/json"
            else -> "application/octet-stream"
        }
    }
}

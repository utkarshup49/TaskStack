package io.github.utkarshup49.taskstack

import android.app.AppOpsManager
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject
import kotlin.concurrent.thread

/*
 * Which app was open, and exactly from when to when.
 *
 * Android notes every app coming to the front, but forgets the details after a few days.
 * So they are copied into a small database here every few hours (UsageJob) and whenever the app opens.
 * It stays on this phone. Needs "Usage access", which only you can switch on in Settings.
 */
class PhoneDb(c: Context) : SQLiteOpenHelper(c.applicationContext, "phone.db", null, 1) {
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE session (start INTEGER, pkg TEXT, end INTEGER, PRIMARY KEY (start, pkg))")
        db.execSQL("CREATE TABLE mark (at INTEGER, type INTEGER, PRIMARY KEY (at, type))")     // screen on / off, unlocks
    }
    override fun onUpgrade(db: SQLiteDatabase, old: Int, new: Int) {}
}

object Phone {
    private var db: PhoneDb? = null
    private fun db(c: Context): SQLiteDatabase = (db ?: PhoneDb(c).also { db = it }).writableDatabase

    fun allowed(c: Context): Boolean = c.getSystemService(AppOpsManager::class.java)
        .unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), c.packageName) == AppOpsManager.MODE_ALLOWED

    // (Settings has a hidden stand-in home screen, but time in Settings is time on the phone.)
    private fun homeScreens(c: Context): Set<String> =
        c.packageManager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0)
            .map { it.activityInfo.packageName }.toSet() - "com.android.settings" + setOf("com.android.systemui", "android")

    /** Copy everything new from Android's log into our database. */
    @Synchronized
    fun collect(c: Context) {
        if (!allowed(c)) return
        val prefs = Store.prefs(c)
        val now = System.currentTimeMillis()
        val from = prefs.getLong("phoneFrom", now - 12 * 86400000L)
        val log = c.getSystemService(UsageStatsManager::class.java).queryEvents(from, now) ?: return
        val events = ArrayList<Event>()
        val e = UsageEvents.Event()
        while (log.hasNextEvent()) {
            log.getNextEvent(e)
            events.add(Event(e.eventType, e.packageName ?: "", e.className ?: "", e.timeStamp))
        }
        if (events.isEmpty()) return
        val (sessions, next) = Sessions.build(events, homeScreens(c), now)
        val d = db(c)
        d.beginTransaction()
        try {
            sessions.forEach { s ->
                d.insertWithOnConflict("session", null, ContentValues().apply { put("start", s.start); put("pkg", s.pkg); put("end", s.end) }, SQLiteDatabase.CONFLICT_REPLACE)
            }
            events.filter { it.type == Sessions.SCREEN_ON || it.type == Sessions.SCREEN_OFF || it.type == Sessions.UNLOCKED }.forEach { m ->
                d.insertWithOnConflict("mark", null, ContentValues().apply { put("at", m.at); put("type", m.type) }, SQLiteDatabase.CONFLICT_IGNORE)
            }
            d.setTransactionSuccessful()
        } finally { d.endTransaction() }
        prefs.edit().putLong("phoneFrom", next).apply()
    }

    /** { s: [[package, start, end], ...], m: [[type, time], ...], apps: { package: { n: name, c: category } }, first } */
    fun read(c: Context, from: Long, to: Long): String {
        val s = JSONArray()
        val m = JSONArray()
        val seen = HashSet<String>()
        val args = arrayOf(from.toString(), to.toString())
        db(c).rawQuery("SELECT pkg, start, end FROM session WHERE end > ? AND start < ? ORDER BY start", args).use { q ->
            while (q.moveToNext()) { seen.add(q.getString(0)); s.put(JSONArray().put(q.getString(0)).put(q.getLong(1)).put(q.getLong(2))) }
        }
        db(c).rawQuery("SELECT type, at FROM mark WHERE at >= ? AND at < ? ORDER BY at", args).use { q ->
            while (q.moveToNext()) m.put(JSONArray().put(q.getInt(0)).put(q.getLong(1)))
        }
        val first = db(c).rawQuery("SELECT MIN(start) FROM session", null).use { q -> if (q.moveToFirst()) q.getLong(0) else 0L }
        val apps = JSONObject()
        seen.forEach { pkg ->
            val a = JSONObject()
            try {
                val info = c.packageManager.getApplicationInfo(pkg, 0)
                a.put("n", c.packageManager.getApplicationLabel(info).toString()).put("c", info.category)
            } catch (e: PackageManager.NameNotFoundException) {         // uninstalled since
                a.put("n", pkg.substringAfterLast('.').replaceFirstChar { it.uppercase() }).put("c", -1)
            }
            apps.put(pkg, a)
        }
        return JSONObject().put("s", s).put("m", m).put("apps", apps).put("first", first).toString()
    }
}

/** Runs every few hours in the background, so nothing is lost when the app isn't opened for days. */
class UsageJob : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        thread {
            try { Phone.collect(this) } catch (e: Exception) {}
            jobFinished(params, false)
        }
        return true
    }
    override fun onStopJob(params: JobParameters) = true

    companion object {
        fun plan(c: Context) {
            val js = c.getSystemService(JobScheduler::class.java)
            if (!Phone.allowed(c) || js.getPendingJob(1) != null) return
            js.schedule(JobInfo.Builder(1, ComponentName(c, UsageJob::class.java)).setPeriodic(4 * 3600000L).setPersisted(true).build())
        }
    }
}

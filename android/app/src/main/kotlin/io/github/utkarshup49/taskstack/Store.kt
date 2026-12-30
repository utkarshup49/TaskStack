package io.github.utkarshup49.taskstack

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/*
 * Small things every part of the app shares: saved values, dates, and the "queue".
 *
 * The page (HTML/JS) owns all the data. Widgets and notifications can't talk to it while the app
 * is closed, so a tap there is put in a queue; the page picks the queue up the next time it runs.
 */
object Store {
    const val HOME = "https://utkarshup49.github.io/TaskStack/"

    fun prefs(c: Context): SharedPreferences = c.applicationContext.getSharedPreferences("app", Context.MODE_PRIVATE)

    fun list(c: Context, key: String): JSONArray =
        try { JSONArray(prefs(c).getString(key, "[]")) } catch (e: Exception) { JSONArray() }

    fun obj(c: Context, key: String): JSONObject =
        try { JSONObject(prefs(c).getString(key, "{}")!!) } catch (e: Exception) { JSONObject() }

    @Synchronized
    fun queue(c: Context, action: JSONObject) {
        val q = list(c, "queue")
        q.put(action.put("at", System.currentTimeMillis()))
        prefs(c).edit().putString("queue", q.toString()).commit()
        MainActivity.send("actions", "")          // the page is running: let it apply this right away
    }

    @Synchronized
    fun takeQueue(c: Context): String {
        val q = prefs(c).getString("queue", "[]") ?: "[]"
        if (q != "[]") prefs(c).edit().putString("queue", "[]").commit()
        return q
    }

    fun dayKey(t: Long = System.currentTimeMillis()): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(t))

    /** "2026-12-30" and -1 → "2026-12-29" */
    fun addDays(day: String, n: Int): String = dayKey(midnight(time(day), n))
    fun time(day: String): Long = SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(day)!!.time

    fun midnight(t: Long = System.currentTimeMillis(), addDays: Int = 0): Long = Calendar.getInstance().run {
        timeInMillis = t
        set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        add(Calendar.DAY_OF_MONTH, addDays)
        timeInMillis
    }
}

/** The objects of a JSONArray as a normal list. */
fun JSONArray.objects(): List<JSONObject> = (0 until length()).mapNotNull { optJSONObject(it) }

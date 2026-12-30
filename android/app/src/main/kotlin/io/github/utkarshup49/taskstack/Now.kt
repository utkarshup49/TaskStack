package io.github.utkarshup49.taskstack

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject

/*
 * ColorTracker's live mode outside the app: tap an activity and it is logged until you tap another one or Stop.
 * The page sends { cat, start, cats: [{ id, n: name, c: "#rrggbb" }] }; cat is "" when nothing is running.
 * While something runs, a quiet notification shows it, with a Stop button.
 */
object Now {
    fun state(c: Context): JSONObject = Store.obj(c, "now")

    fun save(c: Context, json: String) {
        Store.prefs(c).edit().putString("now", json).commit()
        show(c)
    }

    /** cat = "" stops. */
    fun switch(c: Context, cat: String) {
        val s = state(c)
        val next = if (cat == s.optString("cat")) "" else cat           // tapping the running one stops it
        val at = System.currentTimeMillis()
        Store.prefs(c).edit().putString("now", s.put("cat", next).put("start", at).toString()).commit()
        Store.queue(c, JSONObject().put("type", "live").put("cat", next).put("when", at))
        show(c)
    }

    fun show(c: Context) {
        val m = AppWidgetManager.getInstance(c)
        m.getAppWidgetIds(android.content.ComponentName(c, NowWidget::class.java)).forEach { NowWidget.draw(c, m, it) }
        val s = state(c)
        val a = running(s)
        if (a == null) Reminders.cancel(c, "now")
        else Reminders.now(c, a.optString("n"), colour(a), s.optLong("start"), tap(c, ""))
    }

    fun running(s: JSONObject): JSONObject? = s.optString("cat").let { id -> if (id.isEmpty()) null else (s.optJSONArray("cats") ?: JSONArray()).objects().firstOrNull { it.optString("id") == id } }
    fun colour(a: JSONObject): Int = try { Color.parseColor(a.optString("c")) } catch (e: Exception) { Color.GRAY }
    fun tap(c: Context, cat: String): PendingIntent = PendingIntent.getBroadcast(c, "now$cat".hashCode(),
        Intent(c, NowWidget::class.java).setAction("now").putExtra("cat", cat), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
}

class NowWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) = ids.forEach { draw(c, m, it) }
    override fun onAppWidgetOptionsChanged(c: Context, m: AppWidgetManager, id: Int, o: Bundle) = draw(c, m, id)
    override fun onReceive(c: Context, i: Intent) {
        super.onReceive(c, i)
        if (i.action == "now") Now.switch(c, i.getStringExtra("cat") ?: "")
    }

    companion object {
        val rows = intArrayOf(R.id.nr0, R.id.nr1, R.id.nr2)
        val cells = intArrayOf(R.id.n0, R.id.n1, R.id.n2, R.id.n3, R.id.n4, R.id.n5, R.id.n6, R.id.n7, R.id.n8, R.id.n9, R.id.n10, R.id.n11)
        val backs = intArrayOf(R.id.nb0, R.id.nb1, R.id.nb2, R.id.nb3, R.id.nb4, R.id.nb5, R.id.nb6, R.id.nb7, R.id.nb8, R.id.nb9, R.id.nb10, R.id.nb11)
        val names = intArrayOf(R.id.nt0, R.id.nt1, R.id.nt2, R.id.nt3, R.id.nt4, R.id.nt5, R.id.nt6, R.id.nt7, R.id.nt8, R.id.nt9, R.id.nt10, R.id.nt11)

        fun draw(c: Context, m: AppWidgetManager, id: Int) {
            val s = Now.state(c)
            val list = (s.optJSONArray("cats") ?: JSONArray()).objects()
            val a = Now.running(s)
            val v = RemoteViews(c.packageName, R.layout.w_now)
            v.setTextViewText(R.id.title, a?.optString("n") ?: if (list.isEmpty()) "Open TaskStack once" else "What are you doing?")
            v.setOnClickPendingIntent(R.id.title, Widgets.open(c, "paint"))
            v.setViewVisibility(R.id.clock, if (a == null) View.GONE else View.VISIBLE)
            v.setViewVisibility(R.id.stop, if (a == null) View.GONE else View.VISIBLE)
            v.setChronometer(R.id.clock, SystemClock.elapsedRealtime() - (System.currentTimeMillis() - s.optLong("start")), null, a != null)
            v.setOnClickPendingIntent(R.id.stop, Now.tap(c, ""))
            grid(c, m, id, v, list, { a != null && it.optString("id") == a.optString("id") }, { it.optString("n") }, { Now.tap(c, it.optString("id")) })
            m.updateAppWidget(id, v)
        }

        /** The coloured buttons, up to 3 rows of 4. Also used by the Habits widget. */
        fun grid(c: Context, m: AppWidgetManager, id: Int, v: RemoteViews, list: List<JSONObject>, isOn: (JSONObject) -> Boolean, text: (JSONObject) -> String, tap: (JSONObject) -> PendingIntent) {
            val high = m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 130)
            val shown = if (high < 95) 1 else if (high < 175) 2 else 3
            rows.forEachIndexed { r, view -> v.setViewVisibility(view, if (r < shown && list.size > r * 4) View.VISIBLE else View.GONE) }
            for (i in cells.indices) {
                val x = list.getOrNull(i)
                v.setViewVisibility(cells[i], if (x != null) View.VISIBLE else if (list.size < 4) View.GONE else View.INVISIBLE)      // 3 habits fill the width
                if (x == null) continue
                val on = isOn(x)
                val col = Now.colour(x)
                v.setInt(backs[i], "setColorFilter", col)
                v.setInt(backs[i], "setImageAlpha", if (on) 255 else 52)
                v.setTextViewText(names[i], text(x))
                if (on) v.setTextColor(names[i], if (Color.luminance(col) > 0.4f) Color.BLACK else Color.WHITE) else Widgets.textColour(c, v, names[i], R.color.ink)
                v.setOnClickPendingIntent(cells[i], tap(x))
            }
        }
    }
}

/*
 * Habits, one tap each, for today or (with the arrows) one of the 14 days before it.
 * The page sends { day, list: [{ id, n: name, c: colour, on }], done: { "2026-12-30": [habit ids] } }.
 * A new day has nothing in "done" yet, so after midnight everything shows as not done by itself.
 */
class HabitsWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) = ids.forEach { draw(c, m, it) }
    override fun onAppWidgetOptionsChanged(c: Context, m: AppWidgetManager, id: Int, o: Bundle) = draw(c, m, id)
    override fun onReceive(c: Context, i: Intent) {
        super.onReceive(c, i)
        if (i.action == "look") { if (hasPast(c) || i.getIntExtra("step", 0) >= 0) Look.step(c, i, Store.dayKey()); refresh(c); return }
        val id = i.getStringExtra("habit") ?: return
        val day = i.getStringExtra("day") ?: return
        val s = state(c)
        val ids = done(s, day).toMutableList()
        val on = !ids.remove(id)
        if (on) ids.add(id)
        s.getJSONObject("done").put(day, JSONArray(ids))
        Store.prefs(c).edit().putString("habits", s.toString()).commit()
        Look.touch(c, i.getIntExtra("w", 0), Store.dayKey())
        Store.queue(c, JSONObject().put("type", "habit").put("id", id).put("day", day).put("on", on))
        refresh(c)
    }

    companion object {
        fun save(c: Context, json: String) { Store.prefs(c).edit().putString("habits", json).commit(); refresh(c) }
        fun refresh(c: Context) {
            val m = AppWidgetManager.getInstance(c)
            m.getAppWidgetIds(android.content.ComponentName(c, HabitsWidget::class.java)).forEach { draw(c, m, it) }
        }
        /** Just updated from 1.0: until the app is opened once, only today is known. */
        private fun hasPast(c: Context) = (Store.obj(c, "habits").optJSONObject("done")?.length() ?: 0) > 1
        private fun state(c: Context): JSONObject {
            val s = Store.obj(c, "habits")
            if (!s.has("list")) s.put("list", JSONArray())
            if (!s.has("done")) s.put("done", JSONObject().put(s.optString("day"), JSONArray(s.getJSONArray("list").objects().filter { it.optBoolean("on") }.map { it.optString("id") })))
            return s
        }
        private fun done(s: JSONObject, day: String): List<String> = s.getJSONObject("done").optJSONArray(day)?.let { a -> (0 until a.length()).map { a.getString(it) } } ?: emptyList()

        fun draw(c: Context, m: AppWidgetManager, id: Int) {
            val s = state(c)
            val today = Store.dayKey()
            val day = Look.day(c, id, today)
            val list = s.getJSONArray("list").objects()
            val done = done(s, day)
            val count = "${list.count { it.optString("id") in done }} of ${list.size}"
            val v = RemoteViews(c.packageName, R.layout.w_now)
            v.setTextViewText(R.id.title, if (list.isEmpty()) "Add a habit in TaskStack" else if (Look.narrow(m, id)) count else "Habits · $count")
            v.setOnClickPendingIntent(R.id.title, Widgets.open(c, "habits"))
            if (list.isNotEmpty()) Look.draw(c, m, id, v, HabitsWidget::class.java, day, today, if (hasPast(c)) Look.BACK else 0)
            NowWidget.grid(c, m, id, v, list, { it.optString("id") in done }, { (if (it.optString("id") in done) "✓ " else "") + it.optString("n") }, {
                val habit = it.optString("id")
                PendingIntent.getBroadcast(c, "habit $id $day $habit".hashCode(), Intent(c, HabitsWidget::class.java).setAction("habit").putExtra("habit", habit).putExtra("day", day).putExtra("w", id),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            })
            m.updateAppWidget(id, v)
        }
    }
}

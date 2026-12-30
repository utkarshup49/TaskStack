package io.github.utkarshup49.taskstack

import android.app.Activity
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/*
 * Home-screen widgets: Two-tap day, Today's tasks, Year of days.
 *
 * They draw what the page last sent ("widget" in Store):
 *   days:  { "2026-12-27": { m: mood 1-5 or 0, d: [activity ids] } }
 *   acts:  [{ id, i: emoji, n: name }]
 *   tasks: [{ t: task id, title, sub, day: "YYYY-MM-DD" or "", due }]     (the next 14 days)
 * A tap changes this copy at once (so the widget answers right away) and is queued for the page.
 */
object Widgets {
    fun save(c: Context, json: String) {
        if (Store.prefs(c).getString("widget", "") == json) return
        Store.prefs(c).edit().putString("widget", json).commit()
        refresh(c)
    }

    fun refresh(c: Context) {
        val m = AppWidgetManager.getInstance(c)
        fun ids(k: Class<*>) = m.getAppWidgetIds(ComponentName(c, k))
        ids(DayWidget::class.java).forEach { DayWidget.draw(c, m, it) }
        ids(YearWidget::class.java).forEach { YearWidget.draw(c, m, it) }
        ids(HabitsWidget::class.java).forEach { HabitsWidget.draw(c, m, it) }
        val t = ids(TasksWidget::class.java)
        t.forEach { TasksWidget.draw(c, m, it) }
        if (t.isNotEmpty()) @Suppress("DEPRECATION") m.notifyAppWidgetViewDataChanged(t, R.id.list)
    }

    /** A text colour that follows dark mode by itself (Android 12+); older phones get it at the next refresh. */
    fun textColour(c: Context, v: RemoteViews, view: Int, colour: Int) {
        if (Build.VERSION.SDK_INT >= 31) v.setColor(view, "setTextColor", colour) else v.setTextColor(view, c.getColor(colour))
    }

    fun open(c: Context, what: String): PendingIntent = PendingIntent.getActivity(c, ("w$what").hashCode(),
        Intent(c, MainActivity::class.java).setAction("taskstack.do.$what").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    /** The day being rated. Before 4 am it is still "yesterday" for most people, so the widget says so. */
    fun ratedDay(): String = Store.dayKey(System.currentTimeMillis() - 4 * 3600000L)

    fun tasksToday(c: Context): List<JSONObject> {
        val today = Store.dayKey()
        return (Store.obj(c, "widget").optJSONArray("tasks") ?: JSONArray()).objects().filter { it.optString("day") <= today }
    }
}

/*
 * The ‹ Wed 30 Dec › in the corner of Two-tap day and Habits: go back up to two weeks without opening the app.
 * Each widget remembers the day it is showing. Left alone for 5 minutes it goes back to today, so you never
 * tick an old day by mistake the next time you look. Every button on the widget carries its own day, so what
 * you see is always what you change.
 */
object Look {
    private const val KEEP = 5 * 60000L
    const val BACK = 14

    fun day(c: Context, id: Int, today: String): String {
        val o = Store.obj(c, "look").optJSONObject("$id") ?: return today
        val d = o.optString("day")
        val old = System.currentTimeMillis() - o.optLong("at")
        return if (old !in 0..KEEP || d >= today || d < Store.addDays(today, -BACK)) today else d
    }

    private fun save(c: Context, id: Int, day: String?) {
        val at = System.currentTimeMillis()
        val all = Store.obj(c, "look")
        if (day == null) all.remove("$id") else all.put("$id", JSONObject().put("day", day).put("at", at))
        Store.prefs(c).edit().putString("look", all.toString()).commit()
        if (day != null) Reminders.lookBack(c, at + KEEP + 1000)
    }

    /** An arrow (step -1 or 1) or the date itself (0 = back to today). */
    fun step(c: Context, i: Intent, today: String) {
        val id = i.getIntExtra("w", 0)
        val step = i.getIntExtra("step", 0)
        val to = if (step == 0) today else Store.addDays(day(c, id, today), step)
        if (to >= Store.addDays(today, -BACK)) save(c, id, if (to >= today) null else to)
    }

    /** Something was ticked on an older day: stay there a while longer. */
    fun touch(c: Context, id: Int, today: String) { val d = day(c, id, today); if (d != today) save(c, id, d) }

    fun draw(c: Context, m: AppWidgetManager, id: Int, v: RemoteViews, k: Class<*>, day: String, today: String, back: Int = BACK) {
        fun go(step: Int) = PendingIntent.getBroadcast(c, "look ${k.name} $id $step".hashCode(), Intent(c, k).setAction("look").putExtra("w", id).putExtra("step", step),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        v.setViewVisibility(R.id.nav, View.VISIBLE)
        v.setTextViewText(R.id.date, SimpleDateFormat(if (narrow(m, id)) "d MMM" else "EEE d MMM", Locale.getDefault()).format(Date(Store.time(day))))
        Widgets.textColour(c, v, R.id.date, if (day == today) R.color.ink else R.color.days)
        v.setInt(R.id.prev, "setImageAlpha", if (day > Store.addDays(today, -back)) 255 else 70)
        v.setInt(R.id.next, "setImageAlpha", if (day < today) 255 else 70)
        v.setOnClickPendingIntent(R.id.prev, go(-1))
        v.setOnClickPendingIntent(R.id.next, go(1))
        v.setOnClickPendingIntent(R.id.date, go(0))
    }

    fun narrow(m: AppWidgetManager, id: Int, dp: Int = 290) = m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 340) < dp
}

// ---------- Two-tap day ----------
class DayWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) = ids.forEach { draw(c, m, it) }
    override fun onAppWidgetOptionsChanged(c: Context, m: AppWidgetManager, id: Int, o: Bundle) = draw(c, m, id)

    override fun onReceive(c: Context, i: Intent) {
        super.onReceive(c, i)
        if (i.action == "look") { Look.step(c, i, Widgets.ratedDay()); Widgets.refresh(c); return }
        val day = i.getStringExtra("day") ?: return
        Look.touch(c, i.getIntExtra("w", 0), Widgets.ratedDay())
        val w = Store.obj(c, "widget")
        val days = w.optJSONObject("days") ?: JSONObject().also { w.put("days", it) }
        val d = days.optJSONObject(day) ?: JSONObject().also { days.put(day, it) }
        val change = JSONObject().put("day", day)
        if (i.action == "mood") {
            val mood = i.getIntExtra("m", 0)
            d.put("m", if (d.optInt("m") == mood && !i.getBooleanExtra("asked", false)) 0 else mood)      // the same one again = clear it
            change.put("type", "mood").put("m", d.optInt("m"))
        } else {
            val id = i.getStringExtra("id") ?: return
            val did = d.optJSONArray("d") ?: JSONArray()
            val list = (0 until did.length()).map { did.getString(it) }.toMutableList()
            val on = !list.remove(id)
            if (on) list.add(id)
            d.put("d", JSONArray(list))
            change.put("type", "act").put("id", id).put("on", on)
        }
        Store.prefs(c).edit().putString("widget", w.toString()).commit()
        Store.queue(c, change)
        Widgets.refresh(c)
        if (i.getBooleanExtra("asked", false)) Reminders.asked(c, i.getIntExtra("m", 3))
    }

    companion object {
        private val moods = intArrayOf(R.id.m1, R.id.m2, R.id.m3, R.id.m4, R.id.m5)
        private val colours = intArrayOf(R.drawable.mood_on1, R.drawable.mood_on2, R.drawable.mood_on3, R.drawable.mood_on4, R.drawable.mood_on5)
        private val acts = intArrayOf(R.id.a0, R.id.a1, R.id.a2, R.id.a3, R.id.a4, R.id.a5, R.id.a6, R.id.a7, R.id.a8, R.id.a9)

        private fun tap(c: Context, action: String, day: String, key: String, fill: Intent.() -> Unit) =
            PendingIntent.getBroadcast(c, "$action $day $key".hashCode(), Intent(c, DayWidget::class.java).setAction(action).putExtra("day", day).apply(fill),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

        /** A face on the evening notification (Reminders.ask). */
        fun rate(c: Context, day: String, mood: Int): PendingIntent = tap(c, "mood", day, "ask$mood") { putExtra("m", mood).putExtra("asked", true) }

        fun draw(c: Context, m: AppWidgetManager, id: Int) =
            m.updateAppWidget(id, view(c, m, id, m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 120)))

        fun view(c: Context, m: AppWidgetManager, id: Int, height: Int): RemoteViews {
            val w = Store.obj(c, "widget")
            val today = Widgets.ratedDay()
            val day = Look.day(c, id, today)
            val d = w.optJSONObject("days")?.optJSONObject(day)
            val mood = d?.optInt("m") ?: 0
            val small = height < 100                    // one row on the home screen: just the faces
            val v = RemoteViews(c.packageName, if (small) R.layout.w_day_small else R.layout.w_day)
            val ask = if (day == Store.dayKey()) "How is today?" else if (Look.narrow(m, id, 325)) "How was it?" else if (day == Store.addDays(Store.dayKey(), -1)) "How was yesterday?" else "How was this day?"
            Look.draw(c, m, id, v, DayWidget::class.java, day, today)
            v.setTextViewText(R.id.title, if (mood == 0) ask else if (small) "Saved" else "What did you do?")
            v.setOnClickPendingIntent(R.id.title, Widgets.open(c, "day"))
            moods.forEachIndexed { i, view ->
                if (height < 78) v.setTextViewTextSize(view, TypedValue.COMPLEX_UNIT_SP, 16f)
                v.setInt(view, "setBackgroundResource", if (mood == i + 1) colours[i] else R.drawable.mood_off)
                v.setOnClickPendingIntent(view, tap(c, "mood", day, "$id ${i + 1}") { putExtra("m", i + 1).putExtra("w", id) })
            }
            if (small) return v
            val list = (w.optJSONArray("acts") ?: JSONArray()).objects()
            val rows = if (mood == 0 || list.isEmpty()) 0 else if (height < 150) 1 else 2
            v.setViewVisibility(R.id.acts, if (rows > 0) View.VISIBLE else View.GONE)
            v.setViewVisibility(R.id.ar1, if (rows > 1) View.VISIBLE else View.GONE)
            val did = d?.optJSONArray("d")?.let { a -> (0 until a.length()).map { a.getString(it) } } ?: emptyList()
            acts.forEachIndexed { i, view ->
                val a = list.getOrNull(i)
                v.setViewVisibility(view, if (a == null) View.INVISIBLE else View.VISIBLE)
                if (a == null) return@forEachIndexed
                val on = a.optString("id") in did
                v.setTextViewText(view, a.optString("i") + "\n" + a.optString("n"))
                v.setInt(view, "setBackgroundResource", if (on) R.drawable.act_on else R.drawable.act_off)
                Widgets.textColour(c, v, view, if (on) R.color.surface else R.color.ink)
                v.setOnClickPendingIntent(view, tap(c, "act", day, "$id " + a.optString("id")) { putExtra("id", a.optString("id")).putExtra("w", id) })
            }
            return v
        }
    }
}

// ---------- Today's tasks ----------
class TasksWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        ids.forEach { draw(c, m, it) }
        @Suppress("DEPRECATION") m.notifyAppWidgetViewDataChanged(ids, R.id.list)
    }

    companion object {
        fun draw(c: Context, m: AppWidgetManager, id: Int) {
            val n = Widgets.tasksToday(c).size
            val v = RemoteViews(c.packageName, R.layout.w_tasks)
            v.setTextViewText(R.id.title, if (n == 0) "Today" else "Today · $n")
            v.setOnClickPendingIntent(R.id.title, Widgets.open(c, "tasks"))
            v.setOnClickPendingIntent(R.id.plus, Widgets.open(c, "add"))
            v.setViewVisibility(R.id.none, if (n == 0) View.VISIBLE else View.GONE)
            @Suppress("DEPRECATION")
            v.setRemoteAdapter(R.id.list, Intent(c, TasksRows::class.java).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).apply { data = Uri.parse(toUri(Intent.URI_INTENT_SCHEME)) })
            // Rows fill in which task it was, so this one has to be changeable.
            v.setPendingIntentTemplate(R.id.list, PendingIntent.getActivity(c, 7, Intent(c, TapActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)))
            m.updateAppWidget(id, v)
        }
    }
}

class TasksRows : RemoteViewsService() {
    override fun onGetViewFactory(i: Intent) = object : RemoteViewsFactory {
        private var rows: List<JSONObject> = emptyList()
        override fun onCreate() {}
        override fun onDestroy() {}
        override fun onDataSetChanged() { rows = Widgets.tasksToday(this@TasksRows) }
        override fun getCount() = rows.size
        override fun getLoadingView(): RemoteViews? = null
        override fun getViewTypeCount() = 1
        override fun getItemId(p: Int) = rows.getOrNull(p)?.optString("t").hashCode().toLong()
        override fun hasStableIds() = true
        override fun getViewAt(p: Int): RemoteViews {
            val v = RemoteViews(packageName, R.layout.w_task_row)
            val t = rows.getOrNull(p) ?: return v
            v.setTextViewText(R.id.name, t.optString("title"))
            val late = t.optString("day").let { it.isNotEmpty() && it < Store.dayKey() }
            val sub = if (late) "Late · " + t.optString("sub") else t.optString("sub")
            v.setTextViewText(R.id.sub, sub)
            Widgets.textColour(this@TasksRows, v, R.id.sub, if (late) R.color.danger else R.color.muted)
            v.setViewVisibility(R.id.sub, if (sub.isEmpty()) View.GONE else View.VISIBLE)
            v.setOnClickFillInIntent(R.id.tick, Intent().putExtra("tick", true).putExtra("t", t.optString("t")).putExtra("due", t.opt("due").toString()))
            v.setOnClickFillInIntent(R.id.body, Intent().putExtra("t", t.optString("t")))
            return v
        }
    }
}

/** A tap on a row of the Today widget: tick it without opening anything, or open that task. */
class TapActivity : Activity() {
    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        val t = intent.getStringExtra("t")
        if (t != null && intent.getBooleanExtra("tick", false)) Reminders.finished(this, t, intent.getStringExtra("due")?.toLongOrNull())
        else startActivity(Intent(this, MainActivity::class.java).setAction("taskstack.do.task").putExtra("extra", t ?: "").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        finish()
    }
}

// ---------- Year of days ----------
class YearWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) = ids.forEach { draw(c, m, it) }
    override fun onAppWidgetOptionsChanged(c: Context, m: AppWidgetManager, id: Int, o: Bundle) = draw(c, m, id)

    companion object {
        private val colours = intArrayOf(R.color.mood1, R.color.mood2, R.color.mood3, R.color.mood4, R.color.mood5)

        fun draw(c: Context, m: AppWidgetManager, id: Int) {
            val o = m.getAppWidgetOptions(id)
            val dp = c.resources.displayMetrics.density
            val wide = (o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 300).coerceAtLeast(150) - 24) * dp
            val high = (o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 130).coerceAtLeast(80) - 24 - 26) * dp
            val year = Calendar.getInstance().get(Calendar.YEAR)
            val days = Store.obj(c, "widget").optJSONObject("days") ?: JSONObject()
            val v = RemoteViews(c.packageName, R.layout.w_year)
            v.setTextViewText(R.id.title, "$year in days")
            fun draw(night: Int): Bitmap {
                val conf = Configuration(c.resources.configuration).apply { uiMode = (uiMode and Configuration.UI_MODE_NIGHT_MASK.inv()) or night }
                return picture(c.createConfigurationContext(conf), days, year, wide.toInt(), high.toInt())
            }
            // One picture for light and one for dark, so it follows the phone by itself.
            if (Build.VERSION.SDK_INT >= 31) v.setIcon(R.id.grid, "setImageIcon", Icon.createWithBitmap(draw(Configuration.UI_MODE_NIGHT_NO)), Icon.createWithBitmap(draw(Configuration.UI_MODE_NIGHT_YES)))
            else v.setImageViewBitmap(R.id.grid, picture(c, days, year, wide.toInt(), high.toInt()))
            v.setOnClickPendingIntent(R.id.root, Widgets.open(c, "year"))
            m.updateAppWidget(id, v)
        }

        /** Months down and days across on a wide widget; the other way round on a tall one. */
        fun picture(c: Context, days: JSONObject, year: Int, w: Int, h: Int): Bitmap {
            val b = Bitmap.createBitmap(w.coerceIn(100, 1000), h.coerceIn(60, 1000), Bitmap.Config.ARGB_8888)
            val g = Canvas(b)
            val p = Paint(Paint.ANTI_ALIAS_FLAG)
            val tall = b.height > b.width
            val cols = if (tall) 12 else 31
            val rows = if (tall) 31 else 12
            val cw = b.width / cols.toFloat()
            val ch = b.height / rows.toFloat()
            val gap = minOf(cw, ch) * 0.16f
            val round = minOf(cw, ch) * 0.24f
            val today = Store.dayKey()
            val cal = Calendar.getInstance()
            for (month in 0..11) {
                cal.clear(); cal.set(year, month, 1)
                for (day in 1..cal.getActualMaximum(Calendar.DAY_OF_MONTH)) {
                    val key = "%04d-%02d-%02d".format(java.util.Locale.US, year, month + 1, day)
                    val e = days.optJSONObject(key)
                    val mood = e?.optInt("m") ?: 0
                    p.style = Paint.Style.FILL
                    p.color = c.getColor(if (mood in 1..5) colours[mood - 1] else if ((e?.optJSONArray("d")?.length() ?: 0) > 0) R.color.muted else R.color.empty)
                    val x = (if (tall) month else day - 1) * cw
                    val y = (if (tall) day - 1 else month) * ch
                    val r = RectF(x + gap / 2, y + gap / 2, x + cw - gap / 2, y + ch - gap / 2)
                    g.drawRoundRect(r, round, round, p)
                    if (key == today) {
                        p.style = Paint.Style.STROKE; p.strokeWidth = maxOf(2f, gap); p.color = c.getColor(R.color.ink)
                        g.drawRoundRect(r, round, round, p)
                    }
                }
            }
            return b
        }
    }
}

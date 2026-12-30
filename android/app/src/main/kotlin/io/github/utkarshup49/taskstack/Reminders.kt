package io.github.utkarshup49.taskstack

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.drawable.Icon
import android.os.Build
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject

/*
 * Reminders that ring even when the app is closed.
 *
 * The page sends its list of coming reminders ({ id, t: task id, at, title, sub, due, kind }).
 * It is saved here, and one exact alarm is set for the earliest. When that alarm fires, everything
 * that is due is shown and the alarm for the next one is set. After a restart BootReceiver sets it again.
 */
object Reminders {
    private const val REMIND = "remind"
    private const val TIMER = "timer"
    private const val RUNNING = "running"
    private const val NOW = "now"
    private const val ASK = "ask"

    // ---------- alarms ----------
    fun save(c: Context, json: String) {
        Store.prefs(c).edit().putString("reminders", json).commit()
        schedule(c)
    }

    private fun alarm(c: Context, what: String): PendingIntent =
        PendingIntent.getBroadcast(c, what.hashCode(), Intent(c, AlarmReceiver::class.java).setAction(what), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    fun canBeExact(c: Context) = Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

    private fun setAlarm(c: Context, what: String, at: Long) {
        val am = c.getSystemService(AlarmManager::class.java)
        if (canBeExact(c)) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm(c, what))
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm(c, what))
    }

    fun schedule(c: Context) {
        val last = Store.prefs(c).getLong("remindedTo", 0)
        val next = Store.list(c, "reminders").objects().map { it.optLong("at") }.filter { it > last }.minOrNull()
        if (next == null) c.getSystemService(AlarmManager::class.java).cancel(alarm(c, REMIND)) else setAlarm(c, REMIND, next)
        // a little after midnight: widgets move on to the new day
        c.getSystemService(AlarmManager::class.java).set(AlarmManager.RTC, Store.midnight(addDays = 1) + 5000, alarm(c, "midnight"))
    }

    fun lookBack(c: Context, at: Long) = c.getSystemService(AlarmManager::class.java).set(AlarmManager.RTC, at, alarm(c, "look"))

    @Synchronized
    fun fire(c: Context) {
        val now = System.currentTimeMillis()
        val prefs = Store.prefs(c)
        val from = maxOf(prefs.getLong("remindedTo", 0), now - 12 * 3600000L)
        val due = Store.list(c, "reminders").objects().filter { it.optLong("at") in (from + 1)..now }
        prefs.edit().putLong("remindedTo", now).commit()
        // If you're looking at the app, the page shows its own reminder sheet.
        if (!MainActivity.visible) due.forEach { show(c, it) }
        schedule(c)
    }

    // ---------- notifications ----------
    fun allowed(c: Context) = c.getSystemService(NotificationManager::class.java).areNotificationsEnabled() &&
        (Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)

    fun channels(c: Context) {
        val nm = c.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(REMIND, "Reminders", NotificationManager.IMPORTANCE_HIGH).apply { enableVibration(true) })
        nm.createNotificationChannel(NotificationChannel(TIMER, "Focus timer: time's up", NotificationManager.IMPORTANCE_HIGH).apply { enableVibration(true) })
        nm.createNotificationChannel(NotificationChannel(ASK, "How was today?", NotificationManager.IMPORTANCE_DEFAULT).apply { setSound(null, null) })
        nm.createNotificationChannel(NotificationChannel(NOW, "What you're doing now", NotificationManager.IMPORTANCE_LOW))
        nm.createNotificationChannel(NotificationChannel(RUNNING, "Focus timer: running", NotificationManager.IMPORTANCE_LOW))
    }

    private fun openApp(c: Context, what: String, extra: String = ""): PendingIntent =
        PendingIntent.getActivity(c, (what + extra).hashCode(),
            Intent(c, MainActivity::class.java).setAction("taskstack.do.$what").putExtra("extra", extra).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    private fun button(c: Context, action: String, r: JSONObject): PendingIntent =
        PendingIntent.getBroadcast(c, (action + r.optString("t")).hashCode(),
            Intent(c, AlarmReceiver::class.java).setAction(action).putExtra("r", r.toString()), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    // Each in a group of its own: Android otherwise folds them into one line and hides the buttons and faces.
    private fun builder(c: Context, channel: String, group: String) = Notification.Builder(c, channel).setGroup("g-$group")
    private fun post(c: Context, tag: String, n: Notification) { if (allowed(c)) c.getSystemService(NotificationManager::class.java).notify(tag, 1, n) }
    fun cancel(c: Context, tag: String) = c.getSystemService(NotificationManager::class.java).cancel(tag, 1)

    private fun show(c: Context, r: JSONObject) {
        val task = r.optString("t")
        val icon = Icon.createWithResource(c, R.drawable.ic_note)
        val b = builder(c, REMIND, r.optString("id")).setSmallIcon(R.drawable.ic_note).setColor(c.getColor(R.color.tasks))
            .setContentTitle(r.optString("title")).setContentText(r.optString("sub")).setWhen(r.optLong("at")).setShowWhen(true)
            .setCategory(Notification.CATEGORY_REMINDER).setAutoCancel(true)
            .setContentIntent(if (task.isEmpty()) openApp(c, r.optString("open", "open")) else openApp(c, "task", task))
        if (task.isNotEmpty()) {
            b.addAction(Notification.Action.Builder(icon, "Done", button(c, "done", r)).build())
            b.addAction(Notification.Action.Builder(icon, "10 min", button(c, "snooze10", r)).build())
            b.addAction(Notification.Action.Builder(icon, "1 hour", button(c, "snooze60", r)).build())
        }
        post(c, if (task.isEmpty()) r.optString("id") else "task-$task", b.build())
    }

    fun note(c: Context, title: String, body: String, tag: String) =
        post(c, tag, builder(c, REMIND, tag).setSmallIcon(R.drawable.ic_note).setColor(c.getColor(R.color.tasks))
            .setContentTitle(title).setContentText(body).setAutoCancel(true).setContentIntent(openApp(c, "open")).build())

    // ---------- "How was today?" ----------
    /** Minutes after midnight, or -1 for off. */
    fun askAt(c: Context, minutes: Int) {
        Store.prefs(c).edit().putInt("askAt", minutes).commit()
        planAsk(c)
    }
    fun planAsk(c: Context) {
        val m = Store.prefs(c).getInt("askAt", -1)
        val am = c.getSystemService(AlarmManager::class.java)
        if (m < 0) { am.cancel(alarm(c, ASK)); cancel(c, ASK); return }
        var at = Store.midnight() + m * 60000L
        if (at <= System.currentTimeMillis()) at = Store.midnight(addDays = 1) + m * 60000L
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm(c, ASK))
    }
    /** Five faces right in the notification: one tap and the day is rated, without opening anything. Silent, and only if not rated yet. */
    fun ask(c: Context) {
        planAsk(c)
        val day = Store.dayKey()
        if ((Store.obj(c, "widget").optJSONObject("days")?.optJSONObject(day)?.optInt("m") ?: 0) > 0 || MainActivity.visible) return
        fun faces(layout: Int) = RemoteViews(c.packageName, layout).apply {
            intArrayOf(R.id.m1, R.id.m2, R.id.m3, R.id.m4, R.id.m5).forEachIndexed { i, view -> setOnClickPendingIntent(view, DayWidget.rate(c, day, i + 1)) }
        }
        post(c, ASK, builder(c, ASK, ASK).setSmallIcon(R.drawable.ic_note).setColor(c.getColor(R.color.days)).setContentTitle("How was today?")
            .setStyle(Notification.DecoratedCustomViewStyle()).setCustomContentView(faces(R.layout.n_ask_small)).setCustomBigContentView(faces(R.layout.n_ask))
            .setContentIntent(openApp(c, "day")).setAutoCancel(true).setTimeoutAfter(5 * 3600000L).build())
    }
    /** After the tap: say it's saved, and leave a way to add more. It goes away by itself. */
    fun asked(c: Context, mood: Int) {
        val shown = c.getSystemService(NotificationManager::class.java).activeNotifications.any { it.tag == ASK }
        if (!shown) return
        post(c, ASK, builder(c, ASK, ASK).setSmallIcon(R.drawable.ic_note).setColor(c.getColor(R.color.days))
            .setContentTitle(listOf("Awful", "Bad", "Okay", "Good", "Great")[mood - 1] + ", saved").setContentText("Tap to add what you did").setOnlyAlertOnce(true)
            .setContentIntent(openApp(c, "day")).setAutoCancel(true).setTimeoutAfter(20000).build())
    }

    /** "Work / Study, 0:42 and counting" with a Stop button (Now.kt). */
    fun now(c: Context, name: String, colour: Int, start: Long, stop: PendingIntent) =
        post(c, "now", builder(c, NOW, NOW).setSmallIcon(R.drawable.ic_note).setColor(colour).setContentTitle(name)
            .setContentText("Being logged in ColorTracker").setOngoing(true).setOnlyAlertOnce(true).setUsesChronometer(true).setWhen(start).setShowWhen(true)
            .setContentIntent(openApp(c, "paint")).addAction(Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_note), "Stop", stop).build()).build())

    // Done / Snooze on a notification.
    fun pressed(c: Context, action: String, r: JSONObject) {
        val task = r.optString("t")
        cancel(c, "task-$task")
        if (action == "done") {
            finished(c, task, r.opt("due"))
        } else {
            val until = System.currentTimeMillis() + (if (action == "snooze60") 60 else 10) * 60000L
            val list = Store.list(c, "reminders")
            list.put(JSONObject(r.toString()).put("at", until).put("id", "$task|snooze|$until").put("sub", "Snoozed"))
            Store.prefs(c).edit().putString("reminders", list.toString()).commit()
            schedule(c)
            Store.queue(c, JSONObject().put("type", "snooze").put("t", task).put("until", until))
        }
    }

    /** A task was ticked outside the app: stop its reminders, take it off the widget, tell the page. */
    fun finished(c: Context, task: String, due: Any?) {
        val left = JSONArray(Store.list(c, "reminders").objects().filter { it.optString("t") != task })
        val w = Store.obj(c, "widget")
        w.put("tasks", JSONArray((w.optJSONArray("tasks") ?: JSONArray()).objects().filter { it.optString("t") != task }))
        Store.prefs(c).edit().putString("reminders", left.toString()).putString("widget", w.toString()).commit()
        schedule(c)
        cancel(c, "task-$task")
        Store.queue(c, JSONObject().put("type", "done").put("t", task).put("due", due ?: JSONObject.NULL))
        Widgets.refresh(c)
    }

    // ---------- focus timer ----------
    fun timer(c: Context, json: String) {
        Store.prefs(c).edit().putString("timer", json).commit()
        val t = Store.obj(c, "timer")
        val end = t.optLong("end")
        if (end > System.currentTimeMillis()) setAlarm(c, TIMER, end)
        else c.getSystemService(AlarmManager::class.java).cancel(alarm(c, TIMER))
        running(c, false)
    }

    /** While the app is off screen: a quiet notification that counts down. */
    fun running(c: Context, on: Boolean) {
        val t = Store.obj(c, "timer")
        val end = t.optLong("end")
        if (!on || end <= System.currentTimeMillis()) { cancel(c, "running"); return }
        post(c, "running", builder(c, RUNNING, RUNNING).setSmallIcon(R.drawable.ic_note).setColor(c.getColor(R.color.days))
            .setContentTitle(t.optString("title")).setContentText(t.optString("sub")).setOngoing(true).setOnlyAlertOnce(true)
            .setUsesChronometer(true).setChronometerCountDown(true).setWhen(end).setShowWhen(true)
            .setTimeoutAfter(end - System.currentTimeMillis()).setContentIntent(openApp(c, "timer")).build())
    }

    fun timerDone(c: Context) {
        cancel(c, "running")
        if (MainActivity.visible) return
        val t = Store.obj(c, "timer")
        post(c, "timer", builder(c, TIMER, TIMER).setSmallIcon(R.drawable.ic_note).setColor(c.getColor(R.color.days))
            .setContentTitle(t.optString("done")).setContentText("Tap to carry on").setCategory(Notification.CATEGORY_ALARM)
            .setAutoCancel(true).setContentIntent(openApp(c, "timer")).build())
    }
}

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        when (val a = i.action) {
            "remind" -> Reminders.fire(c)
            "timer" -> Reminders.timerDone(c)
            "ask" -> Reminders.ask(c)
            "look" -> Widgets.refresh(c)          // a widget left on an older day goes back to today
            "midnight" -> { Reminders.schedule(c); Widgets.refresh(c) }
            "done", "snooze10", "snooze60" -> Reminders.pressed(c, a, JSONObject(i.getStringExtra("r") ?: "{}"))
        }
    }
}

/** The phone restarted, the app was updated or the clock changed: alarms have to be set again. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        Reminders.channels(c)
        Reminders.fire(c)                 // shows what was missed while the phone was off
        val t = Store.prefs(c).getString("timer", null)
        if (t != null) Reminders.timer(c, t)
        Reminders.planAsk(c)
        Now.show(c)
        UsageJob.plan(c)
        Widgets.refresh(c)
    }
}

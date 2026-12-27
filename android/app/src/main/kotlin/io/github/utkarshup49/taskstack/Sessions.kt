package io.github.utkarshup49.taskstack

/*
 * Turns Android's raw list of events ("Instagram came to the front at 21:04:11") into sessions
 * ("Instagram 21:04:11 to 21:31:50"). No Android code in here, so it can be unit tested.
 */
class Event(val type: Int, val pkg: String, val screen: String, val at: Long)
class Session(val pkg: String, val start: Long, var end: Long)

object Sessions {
    // The numbers Android uses (UsageEvents.Event)
    const val RESUMED = 1
    const val PAUSED = 2
    const val SCREEN_ON = 15
    const val SCREEN_OFF = 16
    const val LOCKED = 17
    const val UNLOCKED = 18
    const val SHUTDOWN = 26

    /** Moving between two screens of the same app leaves a tiny pause: that is still one opening. */
    const val JOIN = 2000L

    /**
     * @param ignore the home screen and other things that aren't "using an app"
     * @return the sessions, and the time to read from next time (so an app that is open right now isn't cut in two)
     */
    fun build(events: List<Event>, ignore: Set<String>, now: Long): Pair<List<Session>, Long> {
        val out = ArrayList<Session>()
        var cur: Session? = null
        var screen = ""
        var paused = 0L                 // when the open app went to the background (0 = it is in front)

        fun close(at: Long) {
            val s = cur ?: return
            s.end = if (paused > 0) paused else at
            if (s.end - s.start >= 1000) out.add(s)
            cur = null
            paused = 0
        }

        for (e in events) {
            when (e.type) {
                RESUMED -> {
                    val s = cur
                    if (s != null && s.pkg == e.pkg && (paused == 0L || e.at - paused <= JOIN)) paused = 0
                    else {
                        close(e.at)
                        if (e.pkg !in ignore) cur = Session(e.pkg, e.at, e.at)
                    }
                    screen = e.screen
                }
                // Only the screen that is really in front counts: an older screen of the app can report late.
                PAUSED -> if (cur?.pkg == e.pkg && screen == e.screen && paused == 0L) paused = e.at
                SCREEN_OFF, LOCKED, SHUTDOWN -> close(e.at)
            }
        }
        val open = cur
        if (open != null && paused > 0 && now - paused > JOIN) close(now)
        val still = cur
        if (still != null) {
            still.end = if (paused > 0) paused else now
            if (still.end - still.start >= 1000) out.add(still)
            return Pair(out, still.start)
        }
        return Pair(out, (events.lastOrNull()?.at ?: (now - 1)) + 1)
    }
}

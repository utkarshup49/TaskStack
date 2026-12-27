package io.github.utkarshup49.taskstack

import org.junit.Assert.assertEquals
import org.junit.Test

class SessionsTest {
    private val T = 1_000_000L
    private fun on(p: String, at: Long, s: String = "Main") = Event(Sessions.RESUMED, p, s, T + at * 1000)
    private fun off(p: String, at: Long, s: String = "Main") = Event(Sessions.PAUSED, p, s, T + at * 1000)
    private fun ev(type: Int, at: Long) = Event(type, "android", "", T + at * 1000)
    private fun run(vararg e: Event, now: Long = 10_000) = Sessions.build(e.toList(), setOf("home"), T + now * 1000)
    private fun text(l: List<Session>) = l.joinToString(" ") { "${it.pkg}:${(it.start - T) / 1000}-${(it.end - T) / 1000}" }

    @Test fun oneAppThenAnother() = assertEquals("insta:0-60 yt:61-100", text(run(on("insta", 0), off("insta", 60), on("yt", 61), off("yt", 100), on("home", 100)).first))
    @Test fun homeScreenIsNotAnApp() = assertEquals("insta:10-20", text(run(on("home", 0), off("home", 10), on("insta", 10), off("insta", 20), on("home", 20), off("home", 900)).first))
    @Test fun twoScreensOfOneAppAreOneOpening() = assertEquals("wa:0-90", text(run(on("wa", 0, "List"), off("wa", 30, "List"), on("wa", 30, "Chat"), off("wa", 90, "Chat"), on("home", 90)).first))
    @Test fun lateReportOfOldScreenIsIgnored() = assertEquals("wa:0-90", text(run(on("wa", 0, "List"), on("wa", 30, "Chat"), off("wa", 31, "List"), off("wa", 90, "Chat"), on("home", 91)).first))
    @Test fun comingBackLaterIsASecondOpening() = assertEquals("wa:0-10 wa:40-50", text(run(on("wa", 0), off("wa", 10), on("wa", 40), off("wa", 50), on("home", 51)).first))
    @Test fun screenOffEndsIt() = assertEquals("yt:0-300", text(run(on("yt", 0), ev(Sessions.SCREEN_OFF, 300), ev(Sessions.SCREEN_ON, 900), on("home", 901)).first))
    @Test fun openRightNowIsReadAgainNextTime() {
        val (s, next) = run(on("yt", 100), now = 160)
        assertEquals("yt:100-160", text(s))
        assertEquals(T + 100_000, next)
        // next time, from that moment on: one session, not two
        assertEquals("yt:100-400", text(run(on("yt", 100), off("yt", 400), on("home", 400)).first))
    }
    @Test fun nothingOpenGoesOnAfterTheLastEvent() = assertEquals(T + 50_001, run(on("yt", 0), off("yt", 50), on("home", 50)).second)
    @Test fun blinksAreDropped() = assertEquals("", text(run(Event(1, "x", "", T), Event(1, "home", "", T + 500)).first))
}

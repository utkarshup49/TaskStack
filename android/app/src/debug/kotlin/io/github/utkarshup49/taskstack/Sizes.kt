package io.github.utkarshup49.taskstack
import android.app.Activity
import android.appwidget.AppWidgetManager
import android.os.Bundle
import android.widget.FrameLayout
import android.widget.LinearLayout
/** Test only: Two-tap day at the exact size of a widget on Utkarsh's phone (338 x 81 dp) and a few others. */
class Sizes : Activity() {
    override fun onCreate(b: Bundle?) { super.onCreate(b)
        val dp = resources.displayMetrics.density; val m = AppWidgetManager.getInstance(this)
        val l = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0, 200, 0, 0); setBackgroundColor(0xFF8899AA.toInt()) }
        for ((w, h) in listOf(338 to 81, 338 to 72, 300 to 95, 338 to 110, 338 to 180)) {
            val f = FrameLayout(this); f.addView(DayWidget.view(this, m, 0, h).apply(applicationContext, f))
            l.addView(f, LinearLayout.LayoutParams((w * dp).toInt(), (h * dp).toInt()).apply { setMargins(40, 30, 0, 0) }) }
        setContentView(l) }
}

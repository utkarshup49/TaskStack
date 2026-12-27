package io.github.utkarshup49.taskstack

import android.app.Activity
import android.content.Context
import android.os.Bundle
import android.widget.TextView
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.temporal.ChronoUnit

/*
 * Sleep, workouts and steps from a watch.
 * Samsung Health (and Google Fit, Strava ...) put them into Health Connect, Android's shared store for health data.
 * TaskStack only reads, and only after you allow it there.
 */
object Health {
    val wanted = setOf(HealthPermission.getReadPermission(SleepSessionRecord::class),
        HealthPermission.getReadPermission(ExerciseSessionRecord::class), HealthPermission.getReadPermission(StepsRecord::class))

    /** "ok", "update" (Health Connect has to be installed or updated) or "no" (this phone can't). */
    fun status(c: Context): String = try {
        when (HealthConnectClient.getSdkStatus(c)) {
            HealthConnectClient.SDK_AVAILABLE -> "ok"
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update"
            else -> "no"
        }
    } catch (e: Exception) { "no" }

    /** { ok, sleep: [[id, start, end]], work: [[id, start, end, type, title]], steps: { "2026-12-27": 8123 } } for the last days. */
    suspend fun read(c: Context, days: Int): JSONObject {
        val hc = HealthConnectClient.getOrCreate(c)
        val may = hc.permissionController.getGrantedPermissions()
        val out = JSONObject().put("ok", may.any { it in wanted })
        val now = Instant.now()
        val range = TimeRangeFilter.between(now.minus(days.toLong(), ChronoUnit.DAYS), now)
        val sleep = JSONArray()
        val work = JSONArray()
        val steps = JSONObject()
        if (HealthPermission.getReadPermission(SleepSessionRecord::class) in may)
            hc.readRecords(ReadRecordsRequest(SleepSessionRecord::class, range)).records.forEach {
                sleep.put(JSONArray().put(it.metadata.id).put(it.startTime.toEpochMilli()).put(it.endTime.toEpochMilli()))
            }
        if (HealthPermission.getReadPermission(ExerciseSessionRecord::class) in may)
            hc.readRecords(ReadRecordsRequest(ExerciseSessionRecord::class, range)).records.forEach {
                val type = ExerciseSessionRecord.EXERCISE_TYPE_INT_TO_STRING_MAP[it.exerciseType] ?: ""
                work.put(JSONArray().put(it.metadata.id).put(it.startTime.toEpochMilli()).put(it.endTime.toEpochMilli()).put(type).put(it.title ?: ""))
            }
        if (HealthPermission.getReadPermission(StepsRecord::class) in may) {
            val today = LocalDate.now()
            hc.aggregateGroupByPeriod(AggregateGroupByPeriodRequest(setOf(StepsRecord.COUNT_TOTAL),
                TimeRangeFilter.between(today.minusDays(days - 1L).atStartOfDay(), today.plusDays(1).atStartOfDay()), Period.ofDays(1))).forEach {
                it.result[StepsRecord.COUNT_TOTAL]?.let { n -> steps.put(it.startTime.toLocalDate().toString(), n) }
            }
        }
        return out.put("sleep", sleep).put("work", work).put("steps", steps)
    }
}

/** Health Connect opens this when you ask what the data is for. */
class HealthWhyActivity : Activity() {
    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        val pad = (24 * resources.displayMetrics.density).toInt()
        setContentView(TextView(this).apply {
            setPadding(pad, pad * 3, pad, pad)
            textSize = 17f
            setLineSpacing(0f, 1.3f)
            text = "TaskStack reads your sleep, workouts and steps to fill in ColorTracker and show steps in Days.\n\nIt never writes to Health Connect. Blocks it adds to ColorTracker are saved like any other block: on this phone, and in your own Google Drive if you turned sync on. Nothing is sent anywhere else."
        })
    }
}

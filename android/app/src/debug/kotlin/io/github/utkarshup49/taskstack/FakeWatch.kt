package io.github.utkarshup49.taskstack
import android.os.Bundle
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.records.*
import androidx.health.connect.client.records.metadata.Metadata
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import java.time.Instant
class FakeWatch : ComponentActivity() {
    override fun onCreate(b: Bundle?) { super.onCreate(b)
        lifecycleScope.launch { try { val t = Instant.now().minusSeconds(30 * 3600L)
            HealthConnectClient.getOrCreate(this@FakeWatch).insertRecords(listOf(
                SleepSessionRecord(t, null, t.plusSeconds(7 * 3600L), null, Metadata.manualEntry()),
                ExerciseSessionRecord(startTime = t.plusSeconds(10 * 3600L), startZoneOffset = null, endTime = t.plusSeconds(11 * 3600L), endZoneOffset = null, metadata = Metadata.manualEntry(), exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_BADMINTON)))
            Log.i("TaskStack", "fake watch data in") } catch (e: Exception) { Log.e("TaskStack", "fake watch", e) }; finish() } }
}

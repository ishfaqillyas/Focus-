// FOCUS Android Companion — Persistent Session Store (Survives Service/Process Recreation)
package app.focus.companion

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONArray
import org.json.JSONObject

object FocusSessionStore {
    private const val PREFS_NAME = "focus_companion_session_v3"
    private const val KEY_ACTIVE_JSON = "active_snapshot_json"

    private val _activeSession = MutableStateFlow<FocusSessionSnapshot?>(null)
    val activeSession: StateFlow<FocusSessionSnapshot?> = _activeSession.asStateFlow()

    private fun prefs(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    @Synchronized
    fun load(context: Context): FocusSessionSnapshot? {
        val raw = prefs(context).getString(KEY_ACTIVE_JSON, null)
        if (raw.isNullOrBlank()) {
            _activeSession.value = null
            return null
        }
        val parsed = runCatching { decodeSnapshot(JSONObject(raw)) }.getOrNull()
        _activeSession.value = parsed
        if (parsed == null) {
            prefs(context).edit().remove(KEY_ACTIVE_JSON).apply()
        }
        return parsed
    }

    @Synchronized
    fun save(context: Context, snapshot: FocusSessionSnapshot?) {
        _activeSession.value = snapshot
        val editor = prefs(context).edit()
        if (snapshot == null) {
            editor.remove(KEY_ACTIVE_JSON)
        } else {
            editor.putString(KEY_ACTIVE_JSON, encodeSnapshot(snapshot).toString())
        }
        editor.apply()
    }

    private fun encodeSnapshot(s: FocusSessionSnapshot): JSONObject {
        val pkgArray = JSONArray()
        s.blockedPackages.forEach { pkgArray.put(it) }
        return JSONObject().apply {
            put("id", s.id)
            put("mode", s.mode.wireName)
            put("status", s.status.wireName)
            put("focusName", s.focusName)
            put("plannedDurationMs", s.plannedDurationMs)
            put("startedAt", s.startedAt)
            put("targetEndAt", s.targetEndAt)
            if (s.pausedAt != null) put("pausedAt", s.pausedAt) else put("pausedAt", JSONObject.NULL)
            put("accumulatedPausedMs", s.accumulatedPausedMs)
            put("updatedAt", s.updatedAt)
            put("schemaVersion", s.schemaVersion)
            put("shieldActive", s.shieldActive)
            put("blockedPackages", pkgArray)
        }
    }

    private fun decodeSnapshot(obj: JSONObject): FocusSessionSnapshot? {
        val id = obj.optString("id")
        val focusName = obj.optString("focusName").ifBlank { "Deep Work" }
        val plannedDurationMs = obj.optLong("plannedDurationMs", -1L)
        val startedAt = obj.optLong("startedAt", -1L)
        val targetEndAt = obj.optLong("targetEndAt", -1L)
        if (id.isBlank() || plannedDurationMs <= 0L || startedAt <= 0L || targetEndAt <= 0L) {
            return null
        }

        val pausedAt = if (obj.isNull("pausedAt")) null else obj.optLong("pausedAt")
        val pkgArray = obj.optJSONArray("blockedPackages")
        val packages = buildSet {
            if (pkgArray != null) {
                for (i in 0 until pkgArray.length()) {
                    val pkg = pkgArray.optString(i).trim()
                    if (pkg.isNotEmpty()) add(pkg)
                }
            }
        }

        return FocusSessionSnapshot(
            id = id,
            mode = FocusSessionMode.fromWire(obj.optString("mode")),
            status = if (pausedAt != null) FocusSessionStatus.PAUSED else FocusSessionStatus.fromWire(obj.optString("status")),
            focusName = focusName,
            plannedDurationMs = plannedDurationMs,
            startedAt = startedAt,
            targetEndAt = targetEndAt,
            pausedAt = pausedAt,
            accumulatedPausedMs = maxOf(0L, obj.optLong("accumulatedPausedMs", 0L)),
            updatedAt = obj.optLong("updatedAt", startedAt),
            schemaVersion = obj.optInt("schemaVersion", 3),
            shieldActive = obj.optBoolean("shieldActive", false),
            blockedPackages = packages
        )
    }
}

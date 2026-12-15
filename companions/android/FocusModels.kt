// FOCUS Android Companion — Unified Session Models
package app.focus.companion

enum class FocusSessionMode(val wireName: String) {
    FOCUS("focus"),
    BREAK("break");

    companion object {
        fun fromWire(value: String?): FocusSessionMode =
            if (value == "break") BREAK else FOCUS
    }
}

enum class FocusSessionStatus(val wireName: String) {
    RUNNING("running"),
    PAUSED("paused");

    companion object {
        fun fromWire(value: String?): FocusSessionStatus =
            if (value == "paused") PAUSED else RUNNING
    }
}

data class FocusSessionSnapshot(
    val id: String,
    val mode: FocusSessionMode,
    val status: FocusSessionStatus,
    val focusName: String,
    val plannedDurationMs: Long,
    val startedAt: Long,
    val targetEndAt: Long,
    val pausedAt: Long? = null,
    val accumulatedPausedMs: Long = 0L,
    val updatedAt: Long = startedAt,
    val schemaVersion: Int = 3,
    val shieldActive: Boolean = false,
    val blockedPackages: Set<String> = emptySet()
) {
    fun computeRemainingMs(nowMs: Long = System.currentTimeMillis()): Long {
        val referenceNow = pausedAt ?: nowMs
        val clampedNow = maxOf(referenceNow, startedAt)
        val rawRemaining = targetEndAt - clampedNow
        return rawRemaining.coerceIn(0L, plannedDurationMs)
    }

    fun isActivelyShielding(nowMs: Long = System.currentTimeMillis()): Boolean {
        return shieldActive &&
            mode == FocusSessionMode.FOCUS &&
            status == FocusSessionStatus.RUNNING &&
            pausedAt == null &&
            computeRemainingMs(nowMs) > 0L
    }

    fun paused(nowMs: Long = System.currentTimeMillis()): FocusSessionSnapshot {
        if (pausedAt != null) return this
        val safeNow = maxOf(nowMs, startedAt)
        return copy(
            status = FocusSessionStatus.PAUSED,
            pausedAt = safeNow,
            updatedAt = safeNow
        )
    }

    fun resumed(nowMs: Long = System.currentTimeMillis()): FocusSessionSnapshot {
        val pausedTimestamp = pausedAt ?: return this
        val delta = maxOf(0L, nowMs - pausedTimestamp)
        return copy(
            status = FocusSessionStatus.RUNNING,
            pausedAt = null,
            accumulatedPausedMs = accumulatedPausedMs + delta,
            targetEndAt = targetEndAt + delta,
            updatedAt = nowMs
        )
    }
}

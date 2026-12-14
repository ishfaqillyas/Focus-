// FOCUS Android App & Website Blocker Starter (Kotlin / Android 10+)
// Requires explicit user opt-in to AccessibilityService (for foreground app detection)
// and optional local VpnService (for DNS-level domain blocking during active sessions).

package app.focus.companion

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.view.accessibility.AccessibilityEvent

class FocusBlockerService : AccessibilityService() {

    @Volatile
    private var shieldActive: Boolean = false

    @Volatile
    private var blockedPackages: Set<String> = setOf(
        "com.google.android.youtube",
        "com.instagram.android",
        "com.zhiliaoapp.musically",
        "com.facebook.katana",
        "com.reddit.frontpage",
        "com.discord"
    )

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (!shieldActive || event == null) return
        if (event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return

        val packageName = event.packageName?.toString() ?: return
        if (blockedPackages.contains(packageName)) {
            // Return cleanly to the Focus Shield overlay or home screen
            performGlobalAction(GLOBAL_ACTION_HOME)
        }
    }

    override fun onInterrupt() {
        // Released automatically when service is unbound or session finishes
    }

    fun updateShieldState(active: Boolean, packages: Set<String>) {
        shieldActive = active
        blockedPackages = packages
    }
}

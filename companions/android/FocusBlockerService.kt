// FOCUS Android App & Website Blocker (Kotlin / AccessibilityService)
// Syncs directly with FocusSessionStore so blocking is strictly enforced only
// while a Focus session is actively running with Shield enabled.
package app.focus.companion

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent

class FocusBlockerService : AccessibilityService() {

    private val defaultBlockedPackages = setOf(
        "com.google.android.youtube",
        "com.instagram.android",
        "com.zhiliaoapp.musically",
        "com.facebook.katana",
        "com.reddit.frontpage",
        "com.discord"
    )

    override fun onServiceConnected() {
        super.onServiceConnected()
        FocusSessionStore.load(this)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null || event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            return
        }

        val snapshot = FocusSessionStore.activeSession.value
            ?: FocusSessionStore.load(this)
            ?: return

        if (!snapshot.isActivelyShielding()) {
            return
        }

        val packageName = event.packageName?.toString() ?: return
        if (packageName == this.packageName) return

        val blockedSet = if (snapshot.blockedPackages.isNotEmpty()) {
            snapshot.blockedPackages
        } else {
            defaultBlockedPackages
        }

        if (blockedSet.contains(packageName)) {
            performGlobalAction(GLOBAL_ACTION_HOME)
        }
    }

    override fun onInterrupt() {
        // Blocking is automatically gated by FocusSessionStore state.
    }
}

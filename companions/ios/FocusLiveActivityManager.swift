// FOCUS iOS Companion — Coordinated Live Activity + Screen Time Lifecycle Manager
import Foundation
import ActivityKit

@available(iOS 17.0, *)
@MainActor
public final class FocusLiveActivityManager: ObservableObject {
    public static let shared = FocusLiveActivityManager()

    @Published public private(set) var activeSession: FocusPersistedSession?
    private var currentActivity: Activity<FocusSessionAttributes>?

    private init() {
        self.activeSession = FocusSharedStorage.load()
        self.currentActivity = Activity<FocusSessionAttributes>.activities.first
    }

    public func startSession(
        sessionId: String = UUID().uuidString,
        focusName: String,
        durationMinutes: Int,
        mode: FocusSessionMode = .focus,
        shieldActive: Bool = false,
        screenTimeManager: FocusScreenTimeManager? = nil
    ) async throws {
        let now = Date()
        let clampedMinutes = max(1, min(240, durationMinutes))
        let plannedSeconds = TimeInterval(clampedMinutes * 60)
        let targetEndAt = now.addingTimeInterval(plannedSeconds)

        let attributes = FocusSessionAttributes(
            sessionId: sessionId,
            focusName: focusName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "Deep Work" : focusName,
            mode: mode
        )
        let state = FocusSessionAttributes.ContentState(
            status: .running,
            startedAt: now,
            targetEndAt: targetEndAt,
            pausedAt: nil,
            accumulatedPausedSeconds: 0,
            plannedDurationSeconds: plannedSeconds,
            shieldActive: mode == .focus && shieldActive
        )

        let persisted = FocusPersistedSession(
            sessionId: sessionId,
            focusName: attributes.focusName,
            mode: mode,
            state: state,
            updatedAt: now,
            schemaVersion: 3
        )
        FocusSharedStorage.save(persisted)
        activeSession = persisted

        if state.shieldActive {
            screenTimeManager?.activateFocusShield(durationMinutes: clampedMinutes)
        }

        if ActivityAuthorizationInfo().areActivitiesEnabled {
            for existing in Activity<FocusSessionAttributes>.activities {
                await existing.end(nil, dismissalPolicy: .immediate)
            }
            let content = ActivityContent(state: state, staleDate: targetEndAt)
            currentActivity = try Activity.request(
                attributes: attributes,
                content: content,
                pushType: nil
            )
        }
    }

    public func togglePauseFromIntent(
        sessionId: String,
        screenTimeManager: FocusScreenTimeManager? = nil
    ) async {
        guard var persisted = activeSession ?? FocusSharedStorage.load(),
              sessionId.isEmpty || persisted.sessionId == sessionId else {
            return
        }

        let now = Date()
        if persisted.state.status == .running {
            persisted.state.status = .paused
            persisted.state.pausedAt = now
            screenTimeManager?.pauseShieldTemporarily()
        } else {
            let pauseDelta = max(0, now.timeIntervalSince(persisted.state.pausedAt ?? now))
            persisted.state.status = .running
            persisted.state.pausedAt = nil
            persisted.state.accumulatedPausedSeconds += pauseDelta
            persisted.state.targetEndAt = persisted.state.targetEndAt.addingTimeInterval(pauseDelta)
            if persisted.state.shieldActive {
                let minsLeft = max(1, Int(ceil(persisted.state.remainingSeconds(at: now) / 60)))
                screenTimeManager?.activateFocusShield(durationMinutes: minsLeft)
            }
        }

        let updated = FocusPersistedSession(
            sessionId: persisted.sessionId,
            focusName: persisted.focusName,
            mode: persisted.mode,
            state: persisted.state,
            updatedAt: now,
            schemaVersion: 3
        )
        FocusSharedStorage.save(updated)
        activeSession = updated

        let activity = currentActivity ?? Activity<FocusSessionAttributes>.activities.first(where: {
            $0.attributes.sessionId == persisted.sessionId
        })
        if let activity {
            let staleDate = persisted.state.status == .running ? persisted.state.targetEndAt : nil
            await activity.update(ActivityContent(state: persisted.state, staleDate: staleDate))
        }
    }

    public func stopSessionFromIntent(
        sessionId: String,
        screenTimeManager: FocusScreenTimeManager? = nil
    ) async {
        let targetId = sessionId.isEmpty ? activeSession?.sessionId : sessionId
        FocusSharedStorage.save(nil)
        activeSession = nil
        screenTimeManager?.deactivateFocusShield()

        for activity in Activity<FocusSessionAttributes>.activities {
            if targetId == nil || activity.attributes.sessionId == targetId {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
        }
        currentActivity = nil
    }
}

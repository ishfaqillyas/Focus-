// FOCUS iOS Companion — Shared ActivityAttributes & Persistent App Group State (iOS 17+)
import Foundation
import ActivityKit

public enum FocusSessionMode: String, Codable, Sendable {
    case focus
    case `break`
}

public enum FocusSessionStatus: String, Codable, Sendable {
    case running
    case paused
}

public struct FocusSessionAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable, Sendable {
        public var status: FocusSessionStatus
        public var startedAt: Date
        public var targetEndAt: Date
        public var pausedAt: Date?
        public var accumulatedPausedSeconds: TimeInterval
        public var plannedDurationSeconds: TimeInterval
        public var shieldActive: Bool

        public init(
            status: FocusSessionStatus,
            startedAt: Date,
            targetEndAt: Date,
            pausedAt: Date? = nil,
            accumulatedPausedSeconds: TimeInterval = 0,
            plannedDurationSeconds: TimeInterval,
            shieldActive: Bool
        ) {
            self.status = status
            self.startedAt = startedAt
            self.targetEndAt = targetEndAt
            self.pausedAt = pausedAt
            self.accumulatedPausedSeconds = accumulatedPausedSeconds
            self.plannedDurationSeconds = plannedDurationSeconds
            self.shieldActive = shieldActive
        }

        public func remainingSeconds(at now: Date = Date()) -> TimeInterval {
            let reference = pausedAt ?? now
            let clamped = max(reference, startedAt)
            return min(plannedDurationSeconds, max(0, targetEndAt.timeIntervalSince(clamped)))
        }

        public func formattedRemaining(at now: Date = Date()) -> String {
            let total = Int(ceil(remainingSeconds(at: now)))
            let hours = total / 3600
            let mins = (total % 3600) / 60
            let secs = total % 60
            if hours > 0 {
                return String(format: "%d:%02d:%02d", hours, mins, secs)
            }
            return String(format: "%02d:%02d", mins, secs)
        }
    }

    public var sessionId: String
    public var focusName: String
    public var mode: FocusSessionMode

    public init(sessionId: String, focusName: String, mode: FocusSessionMode) {
        self.sessionId = sessionId
        self.focusName = focusName
        self.mode = mode
    }
}

public struct FocusPersistedSession: Codable, Sendable {
    public let sessionId: String
    public let focusName: String
    public let mode: FocusSessionMode
    public var state: FocusSessionAttributes.ContentState
    public let updatedAt: Date
    public let schemaVersion: Int
}

public enum FocusSharedStorage {
    // Configure your App Group ID in Xcode Signing & Capabilities for Widget + App sync
    public static let appGroupSuite = "group.app.focus.companion"
    private static let activeKey = "focus_active_session_v3"

    private static var defaults: UserDefaults {
        UserDefaults(suiteName: appGroupSuite) ?? .standard
    }

    public static func save(_ session: FocusPersistedSession?) {
        guard let session else {
            defaults.removeObject(forKey: activeKey)
            return
        }
        if let data = try? JSONEncoder().encode(session) {
            defaults.set(data, forKey: activeKey)
        }
    }

    public static func load() -> FocusPersistedSession? {
        guard let data = defaults.data(forKey: activeKey) else { return nil }
        return try? JSONDecoder().decode(FocusPersistedSession.self, from: data)
    }
}

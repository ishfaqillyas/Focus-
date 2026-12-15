// FOCUS iOS Companion — Interactive Lock Screen / Dynamic Island AppIntents (iOS 17+)
import Foundation
import AppIntents
import ActivityKit

@available(iOS 17.0, *)
public struct TogglePauseFocusIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Pause or Resume Focus"
    public static var description = IntentDescription("Pauses or resumes the active FOCUS session from the Lock Screen or Dynamic Island.")

    @Parameter(title: "Session ID")
    public var sessionId: String

    public init() {
        self.sessionId = ""
    }

    public init(sessionId: String) {
        self.sessionId = sessionId
    }

    public func perform() async throws -> some IntentResult {
        await FocusLiveActivityManager.shared.togglePauseFromIntent(sessionId: sessionId)
        return .result()
    }
}

@available(iOS 17.0, *)
public struct StopFocusIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Stop Focus Session"
    public static var description = IntentDescription("Stops the active FOCUS session and releases Screen Time shielding.")

    @Parameter(title: "Session ID")
    public var sessionId: String

    public init() {
        self.sessionId = ""
    }

    public init(sessionId: String) {
        self.sessionId = sessionId
    }

    public func perform() async throws -> some IntentResult {
        await FocusLiveActivityManager.shared.stopSessionFromIntent(sessionId: sessionId)
        return .result()
    }
}

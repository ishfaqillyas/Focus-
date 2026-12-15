// FOCUS iOS Screen Time Companion (Swift / iOS 16+)
// Frameworks required: FamilyControls, ManagedSettings, DeviceActivity, ManagedSettingsUI
// Xcode Capability required: Family Controls (com.apple.developer.family-controls)
// Note: Screen Time shielding requires a physical iOS device and will not shield apps in iOS Simulator.

import Foundation
import SwiftUI
import FamilyControls
import ManagedSettings
import DeviceActivity

@MainActor
public final class FocusScreenTimeManager: ObservableObject {
    @Published public var isAuthorized = false
    @Published public var selection = FamilyActivitySelection()
    @Published public var isShieldActive = false

    private let store = ManagedSettingsStore()
    private let activityCenter = DeviceActivityCenter()

    public init() {}

    public func requestScreenTimeAuthorization() async throws {
        try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
        isAuthorized = (AuthorizationCenter.shared.authorizationStatus == .approved)
    }

    public func activateFocusShield(durationMinutes: Int) {
        guard isAuthorized else { return }

        store.shield.applications = selection.applicationTokens.isEmpty
            ? nil
            : selection.applicationTokens
        store.shield.webDomains = selection.webDomainTokens.isEmpty
            ? nil
            : selection.webDomainTokens
        store.shield.applicationCategories = selection.categoryTokens.isEmpty
            ? nil
            : .specific(selection.categoryTokens)

        // Schedule automatic release via DeviceActivity in case the app is terminated
        let now = Calendar.current.dateComponents([.hour, .minute, .second], from: Date())
        let end = Calendar.current.dateComponents(
            [.hour, .minute, .second],
            from: Date().addingTimeInterval(TimeInterval(max(1, durationMinutes) * 60))
        )
        let schedule = DeviceActivitySchedule(
            intervalStart: now,
            intervalEnd: end,
            repeats: false
        )
        try? activityCenter.startMonitoring(DeviceActivityName("focus.session"), during: schedule)
        isShieldActive = true
    }

    public func pauseShieldTemporarily() {
        store.shield.applications = nil
        store.shield.webDomains = nil
        store.shield.applicationCategories = nil
        activityCenter.stopMonitoring([DeviceActivityName("focus.session")])
        isShieldActive = false
    }

    public func deactivateFocusShield() {
        store.shield.applications = nil
        store.shield.webDomains = nil
        store.shield.applicationCategories = nil
        store.clearAllSettings()
        activityCenter.stopMonitoring([DeviceActivityName("focus.session")])
        isShieldActive = false
    }
}

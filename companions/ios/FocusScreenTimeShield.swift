// FOCUS iOS Screen Time Companion Starter (Swift / iOS 16+)
// Frameworks required: FamilyControls, ManagedSettings, DeviceActivity, ManagedSettingsUI
// Xcode Capability required: Family Controls (com.apple.developer.family-controls)
// Note: Screen Time shielding requires a physical iOS device and will not shield apps in iOS Simulator.

import Foundation
import SwiftUI
import FamilyControls
import ManagedSettings
import DeviceActivity

@MainActor
final class FocusScreenTimeManager: ObservableObject {
    @Published var isAuthorized = false
    @Published var selection = FamilyActivitySelection()
    @Published var isShieldActive = false

    private let store = ManagedSettingsStore()
    private let activityCenter = DeviceActivityCenter()

    func requestScreenTimeAuthorization() async throws {
        try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
        isAuthorized = (AuthorizationCenter.shared.authorizationStatus == .approved)
    }

    func activateFocusShield(durationMinutes: Int) {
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
            from: Date().addingTimeInterval(TimeInterval(durationMinutes * 60))
        )
        let schedule = DeviceActivitySchedule(
            intervalStart: now,
            intervalEnd: end,
            repeats: false
        )
        try? activityCenter.startMonitoring(DeviceActivityName("focus.session"), during: schedule)
        isShieldActive = true
    }

    func deactivateFocusShield() {
        store.shield.applications = nil
        store.shield.webDomains = nil
        store.shield.applicationCategories = nil
        store.clearAllSettings()
        activityCenter.stopMonitoring([DeviceActivityName("focus.session")])
        isShieldActive = false
    }
}

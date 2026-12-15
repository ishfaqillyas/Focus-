// FOCUS iOS Companion — Live Activity (Lock Screen) & Dynamic Island Widget (iOS 17+)
import SwiftUI
import WidgetKit
import ActivityKit
import AppIntents

@available(iOS 17.0, *)
public struct FocusLiveActivityWidget: Widget {
    public init() {}

    public var body: some WidgetConfiguration {
        ActivityConfiguration(for: FocusSessionAttributes.self) { context in
            LockScreenBannerView(context: context)
                .activityBackgroundTint(Color(red: 0.09, green: 0.098, blue: 0.122)) // #17191F Deep Graphite
                .activitySystemActionForegroundColor(Color(red: 0.961, green: 0.773, blue: 0.259)) // #F5C542 Luminous Gold
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(context.attributes.mode == .break ? "Break" : (context.state.status == .paused ? "Paused" : "Focusing"))
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(context.attributes.mode == .break ? FocusBrandColors.cyan : FocusBrandColors.gold)
                        Text(context.attributes.focusName)
                            .font(.headline)
                            .foregroundStyle(.white)
                            .lineLimit(1)
                    }
                }

                DynamicIslandExpandedRegion(.trailing) {
                    TimerDisplayText(context: context, font: .title2.monospacedDigit().weight(.semibold))
                        .foregroundStyle(.white)
                }

                DynamicIslandExpandedRegion(.bottom) {
                    HStack(spacing: 10) {
                        Button(intent: TogglePauseFocusIntent(sessionId: context.attributes.sessionId)) {
                            Label(
                                context.state.status == .paused ? "Resume" : "Pause",
                                systemImage: context.state.status == .paused ? "play.fill" : "pause.fill"
                            )
                            .font(.caption.weight(.semibold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 8)
                            .background(FocusBrandColors.gold, in: Capsule())
                            .foregroundStyle(FocusBrandColors.graphite)
                        }
                        .buttonStyle(.plain)

                        Button(intent: StopFocusIntent(sessionId: context.attributes.sessionId)) {
                            Label("Stop", systemImage: "stop.fill")
                                .font(.caption.weight(.medium))
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 8)
                                .background(Color.white.opacity(0.14), in: Capsule())
                                .foregroundStyle(.white)
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(.top, 4)
                }
            } compactLeading: {
                Image(systemName: context.state.shieldActive ? "shield.fill" : "timer")
                    .foregroundStyle(context.attributes.mode == .break ? FocusBrandColors.cyan : FocusBrandColors.gold)
            } compactTrailing: {
                TimerDisplayText(context: context, font: .caption.monospacedDigit().weight(.semibold))
                    .foregroundStyle(.white)
                    .frame(minWidth: 42, alignment: .trailing)
            } minimal: {
                Image(systemName: context.state.status == .paused ? "pause.fill" : "circle.inset.filled")
                    .foregroundStyle(context.attributes.mode == .break ? FocusBrandColors.cyan : FocusBrandColors.gold)
            }
            .keylineTint(FocusBrandColors.gold)
        }
    }
}

@available(iOS 17.0, *)
private struct LockScreenBannerView: View {
    let context: ActivityViewContext<FocusSessionAttributes>

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 6) {
                        Circle()
                            .fill(context.attributes.mode == .break ? FocusBrandColors.cyan : FocusBrandColors.gold)
                            .frame(width: 7, height: 7)
                        Text(statusText)
                            .font(.caption.weight(.medium))
                            .foregroundStyle(Color.white.opacity(0.74))
                    }
                    Text(context.attributes.focusName)
                        .font(.headline.weight(.semibold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                }

                Spacer()

                TimerDisplayText(context: context, font: .system(size: 32, weight: .semibold, design: .monospaced))
                    .foregroundStyle(.white)
            }

            HStack(spacing: 10) {
                Button(intent: TogglePauseFocusIntent(sessionId: context.attributes.sessionId)) {
                    Label(
                        context.state.status == .paused ? "Resume" : "Pause",
                        systemImage: context.state.status == .paused ? "play.fill" : "pause.fill"
                    )
                    .font(.subheadline.weight(.semibold))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 9)
                    .background(FocusBrandColors.gold, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .foregroundStyle(FocusBrandColors.graphite)
                }
                .buttonStyle(.plain)

                Button(intent: StopFocusIntent(sessionId: context.attributes.sessionId)) {
                    Label("Stop", systemImage: "stop.fill")
                        .font(.subheadline.weight(.medium))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 9)
                        .background(Color.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .foregroundStyle(.white)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(16)
    }

    private var statusText: String {
        if context.attributes.mode == .break {
            return context.state.status == .paused ? "Break Paused" : "Break"
        }
        if context.state.status == .paused {
            return "Paused"
        }
        return context.state.shieldActive ? "Focusing · Shield Active" : "Focusing"
    }
}

@available(iOS 17.0, *)
private struct TimerDisplayText: View {
    let context: ActivityViewContext<FocusSessionAttributes>
    let font: Font

    var body: some View {
        if context.state.status == .running && context.state.targetEndAt > Date() {
            Text(
                timerInterval: context.state.startedAt...context.state.targetEndAt,
                countsDown: true
            )
            .font(font)
        } else {
            Text(context.state.formattedRemaining())
                .font(font)
        }
    }
}

private enum FocusBrandColors {
    static let gold = Color(red: 0.961, green: 0.773, blue: 0.259)     // #F5C542
    static let graphite = Color(red: 0.090, green: 0.098, blue: 0.122) // #17191F
    static let cyan = Color(red: 0.412, green: 0.784, blue: 0.910)     // #69C8E8
}

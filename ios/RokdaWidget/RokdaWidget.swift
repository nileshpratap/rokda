import WidgetKit
import SwiftUI

// MARK: - Timeline Entry

/// Entry that holds the budget data displayed by the widget.
struct BudgetEntry: TimelineEntry {
    let date: Date
    let dailyBudget: Double
    let dailyBalance: Double
}

// MARK: - Timeline Provider

/// Provides timeline entries by reading values from the shared UserDefaults app group.
/// The React Native app writes values here via the WidgetModule native module.
struct BudgetTimelineProvider: TimelineProvider {
    private let appGroupID = "group.com.rokda.shared"
    private let keyDailyBudget = "daily_budget"
    private let keyDailyBalance = "daily_balance"

    func placeholder(in context: Context) -> BudgetEntry {
        BudgetEntry(date: Date(), dailyBudget: 0, dailyBalance: 0)
    }

    func getSnapshot(in context: Context, completion: @escaping (BudgetEntry) -> Void) {
        let entry = readEntry()
        completion(entry)
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<BudgetEntry>) -> Void) {
        let entry = readEntry()
        // Refresh at the start of the next day (midnight) to recalculate daily budget
        let nextMidnight = Calendar.current.startOfDay(for: Calendar.current.date(byAdding: .day, value: 1, to: Date())!)
        let timeline = Timeline(entries: [entry], policy: .after(nextMidnight))
        completion(timeline)
    }

    /// Reads the current daily budget and daily balance from the shared app group UserDefaults.
    private func readEntry() -> BudgetEntry {
        let defaults = UserDefaults(suiteName: appGroupID)
        let dailyBudget = defaults?.double(forKey: keyDailyBudget) ?? 0
        let dailyBalance = defaults?.double(forKey: keyDailyBalance) ?? 0
        return BudgetEntry(date: Date(), dailyBudget: dailyBudget, dailyBalance: dailyBalance)
    }
}

// MARK: - Widget View

/// The SwiftUI view displayed by the homescreen widget.
/// Shows Daily Budget, Daily Balance, and a link to open the app for quick expense entry.
///
/// Validates: Requirements 3.1, 3.2, 3.3, 3.4, 4.1, 4.2, 4.3, 4.5
struct RokdaWidgetEntryView: View {
    var entry: BudgetEntry

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            // Daily Budget (fixed at midnight)
            HStack {
                Text("Daily Budget:")
                    .font(.caption)
                    .foregroundColor(.secondary)
                Spacer()
                Text(formatCurrency(entry.dailyBudget))
                    .font(.subheadline)
                    .fontWeight(.semibold)
            }

            // Daily Balance (updates in real-time)
            HStack {
                Text("Daily Balance:")
                    .font(.caption)
                    .foregroundColor(.secondary)
                Spacer()
                Text(formatCurrency(entry.dailyBalance))
                    .font(.subheadline)
                    .fontWeight(.semibold)
                    .foregroundColor(entry.dailyBalance >= 0 ? .green : .red)
            }

            Divider()

            // Deep-link to open the app for quick expense entry
            // WidgetKit doesn't support inline text input, so we use a Link
            Link(destination: URL(string: "rokda://quick-add")!) {
                HStack {
                    Image(systemName: "plus.circle.fill")
                        .foregroundColor(.blue)
                    Text("Add Expense")
                        .font(.caption)
                        .fontWeight(.medium)
                        .foregroundColor(.blue)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 4)
            }
        }
        .padding()
    }

    /// Formats a number as Indian Rupee currency string.
    private func formatCurrency(_ value: Double) -> String {
        let formatter = NumberFormatter()
        formatter.numberStyle = .currency
        formatter.currencySymbol = "₹"
        formatter.maximumFractionDigits = 0
        return formatter.string(from: NSNumber(value: value)) ?? "₹0"
    }
}

// MARK: - Widget Configuration

/// The WidgetKit widget configuration for the Rokda budget tracker.
@main
struct RokdaWidget: Widget {
    let kind: String = "RokdaWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: BudgetTimelineProvider()) { entry in
            RokdaWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("Rokda Budget")
        .description("View your daily budget and balance at a glance.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

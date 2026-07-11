import Foundation
import WidgetKit

/// React Native native module that bridges the JS layer with the iOS WidgetKit widget.
///
/// Provides methods to:
/// - Write daily budget and daily balance to shared UserDefaults (read by the widget)
/// - Trigger a widget timeline refresh so displayed values update immediately
///
/// The JS side calls these methods via NativeModules.WidgetModule.
///
/// Validates: Requirements 3.3, 6.2
@objc(WidgetModule)
class WidgetModule: NSObject {

    private static let appGroupID = "group.com.rokda.shared"
    private static let keyDailyBudget = "daily_budget"
    private static let keyDailyBalance = "daily_balance"

    /// Required by React Native to indicate this module needs main queue setup.
    @objc
    static func requiresMainQueueSetup() -> Bool {
        return false
    }

    /// Writes daily budget and daily balance to the shared app group UserDefaults.
    /// The WidgetKit widget reads these values when rendering its timeline.
    ///
    /// - Parameters:
    ///   - dailyBudget: The current daily budget (fixed at midnight)
    ///   - dailyBalance: The current daily balance (updates with each transaction)
    ///   - resolve: Promise resolve callback
    ///   - reject: Promise reject callback
    @objc
    func updateWidgetData(
        _ dailyBudget: Double,
        dailyBalance: Double,
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        guard let defaults = UserDefaults(suiteName: WidgetModule.appGroupID) else {
            reject("WIDGET_UPDATE_ERROR", "Failed to access shared app group UserDefaults", nil)
            return
        }

        defaults.set(dailyBudget, forKey: WidgetModule.keyDailyBudget)
        defaults.set(dailyBalance, forKey: WidgetModule.keyDailyBalance)
        defaults.synchronize()

        resolve(nil)
    }

    /// Triggers all Rokda widget instances to refresh their displayed data.
    /// Calls WidgetCenter.shared.reloadAllTimelines() to force a timeline update.
    ///
    /// - Parameters:
    ///   - resolve: Promise resolve callback
    ///   - reject: Promise reject callback
    @objc
    func triggerWidgetRefresh(
        _ resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        if #available(iOS 14.0, *) {
            WidgetCenter.shared.reloadAllTimelines()
            resolve(nil)
        } else {
            // WidgetKit requires iOS 14+; no-op on older versions
            resolve(nil)
        }
    }
}

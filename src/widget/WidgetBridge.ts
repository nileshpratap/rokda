import { NativeModules } from 'react-native';

/**
 * WidgetBridge provides communication between the React Native JS side
 * and the native homescreen widget.
 *
 * Since native widgets run in a separate process, data is shared via:
 * - Android: SharedPreferences (written by JS via NativeModules, read by AppWidgetProvider)
 * - iOS: UserDefaults in a shared app group (written by JS via NativeModules, read by WidgetKit)
 *
 * The native module "WidgetModule" must expose:
 * - updateWidgetData(dailyBudget: number, dailyBalance: number): Promise<void>
 * - triggerWidgetRefresh(): Promise<void>
 *
 * Validates: Requirements 3.3, 6.2
 */

interface WidgetModuleInterface {
  updateWidgetData(dailyBudget: number, dailyBalance: number): Promise<void>;
  triggerWidgetRefresh(): Promise<void>;
}

const { WidgetModule } = NativeModules as { WidgetModule?: WidgetModuleInterface };

/**
 * Returns true if the native WidgetModule is available.
 * It may be unavailable during testing or in environments without native code.
 */
export function isWidgetModuleAvailable(): boolean {
  return WidgetModule != null;
}

/**
 * Writes daily budget and daily balance to shared storage via the native module.
 * This data is read by the native widget to display current values.
 *
 * On Android: writes to SharedPreferences accessible by AppWidgetProvider.
 * On iOS: writes to UserDefaults in the shared app group for WidgetKit.
 *
 * No-ops gracefully if the native module is not available (e.g., during testing).
 */
export async function updateWidgetData(
  dailyBudget: number,
  dailyBalance: number,
): Promise<void> {
  if (!WidgetModule) {
    return;
  }
  await WidgetModule.updateWidgetData(dailyBudget, dailyBalance);
}

/**
 * Triggers the native widget to refresh its display.
 *
 * On Android: calls AppWidgetManager.notifyAppWidgetViewDataChanged()
 * On iOS: calls WidgetCenter.shared.reloadAllTimelines()
 *
 * No-ops gracefully if the native module is not available (e.g., during testing).
 */
export async function triggerWidgetRefresh(): Promise<void> {
  if (!WidgetModule) {
    return;
  }
  await WidgetModule.triggerWidgetRefresh();
}

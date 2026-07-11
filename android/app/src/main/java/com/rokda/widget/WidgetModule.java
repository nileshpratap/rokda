package com.rokda.widget;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;

/**
 * WidgetModule is a React Native native module that bridges the JS layer
 * with the native Android widget.
 *
 * Provides methods to:
 * - Write daily budget and daily balance to SharedPreferences (read by the widget)
 * - Trigger a widget refresh so displayed values update immediately
 *
 * The JS side calls these methods via NativeModules.WidgetModule.
 *
 * Validates: Requirements 3.3, 6.2
 */
public class WidgetModule extends ReactContextBaseJavaModule {

    private static final String MODULE_NAME = "WidgetModule";
    private static final String PREFS_NAME = "RokdaWidgetPrefs";
    private static final String KEY_DAILY_BUDGET = "daily_budget";
    private static final String KEY_DAILY_BALANCE = "daily_balance";

    public WidgetModule(ReactApplicationContext reactContext) {
        super(reactContext);
    }

    @Override
    public String getName() {
        return MODULE_NAME;
    }

    /**
     * Writes daily budget and daily balance to SharedPreferences.
     * The widget reads these values in onUpdate to display current figures.
     *
     * @param dailyBudget  The current daily budget (fixed at midnight)
     * @param dailyBalance The current daily balance (updates with each transaction)
     * @param promise      Resolved on success
     */
    @ReactMethod
    public void updateWidgetData(double dailyBudget, double dailyBalance, Promise promise) {
        try {
            Context context = getReactApplicationContext();
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            SharedPreferences.Editor editor = prefs.edit();
            editor.putFloat(KEY_DAILY_BUDGET, (float) dailyBudget);
            editor.putFloat(KEY_DAILY_BALANCE, (float) dailyBalance);
            editor.apply();
            promise.resolve(null);
        } catch (Exception e) {
            promise.reject("WIDGET_UPDATE_ERROR", "Failed to update widget data", e);
        }
    }

    /**
     * Triggers all budget widget instances to refresh their displayed data.
     * This calls AppWidgetManager to notify widgets that data has changed.
     *
     * @param promise Resolved on success
     */
    @ReactMethod
    public void triggerWidgetRefresh(Promise promise) {
        try {
            Context context = getReactApplicationContext();
            BudgetWidgetProvider.refreshAllWidgets(context);
            promise.resolve(null);
        } catch (Exception e) {
            promise.reject("WIDGET_REFRESH_ERROR", "Failed to refresh widget", e);
        }
    }
}

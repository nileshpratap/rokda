package com.rokda.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import com.rokda.R;

/**
 * BudgetWidgetProvider is the AppWidgetProvider for the Rokda homescreen widget.
 *
 * Displays:
 * - Daily Budget (fixed at midnight)
 * - Daily Balance (updates after each transaction)
 * - A "+" button that opens the app for quick expense entry
 *
 * Reads values from SharedPreferences written by WidgetModule on the JS side.
 *
 * Validates: Requirements 3.1, 3.2, 3.3, 3.4, 4.1, 4.2, 4.3, 4.5
 */
public class BudgetWidgetProvider extends AppWidgetProvider {

    private static final String PREFS_NAME = "RokdaWidgetPrefs";
    private static final String KEY_DAILY_BUDGET = "daily_budget";
    private static final String KEY_DAILY_BALANCE = "daily_balance";
    private static final String ACTION_OPEN_APP = "com.rokda.widget.ACTION_OPEN_APP";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            try {
                updateAppWidget(context, appWidgetManager, appWidgetId);
            } catch (Exception e) {
                // Log but don't crash — widget will show stale data
                android.util.Log.e("RokdaWidget", "Failed to update widget", e);
            }
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);

        if (ACTION_OPEN_APP.equals(intent.getAction())) {
            // Open the quick-add overlay for inline expense entry
            Intent quickAddIntent = new Intent(context, QuickAddActivity.class);
            quickAddIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(quickAddIntent);
        }
    }

    /**
     * Updates a single widget instance with current daily budget and balance values.
     */
    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        float dailyBudget = prefs.getFloat(KEY_DAILY_BUDGET, 0f);
        float dailyBalance = prefs.getFloat(KEY_DAILY_BALANCE, 0f);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_budget);

        // Set daily balance text only
        views.setTextViewText(R.id.widget_daily_balance_value,
                String.format("₹%.0f", dailyBalance));

        // Set up PendingIntent for the add button to open the app
        Intent intent = new Intent(context, BudgetWidgetProvider.class);
        intent.setAction(ACTION_OPEN_APP);
        PendingIntent pendingIntent = PendingIntent.getBroadcast(
                context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_add_button, pendingIntent);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    /**
     * Refreshes all widget instances. Called from WidgetModule when data changes.
     */
    public static void refreshAllWidgets(Context context) {
        AppWidgetManager appWidgetManager = AppWidgetManager.getInstance(context);
        ComponentName widgetComponent = new ComponentName(context, BudgetWidgetProvider.class);
        int[] appWidgetIds = appWidgetManager.getAppWidgetIds(widgetComponent);

        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }
}

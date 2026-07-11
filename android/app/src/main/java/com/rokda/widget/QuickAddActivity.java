package com.rokda.widget;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.Gravity;
import android.view.Window;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

import com.rokda.R;

import java.util.UUID;

/**
 * QuickAddActivity is a transparent floating overlay that appears when
 * the widget's submit button is tapped. It shows a number input + submit
 * button, saves the expense to SQLite, updates SharedPreferences for the
 * widget, and closes immediately.
 *
 * This gives the UX of typing directly on the home screen.
 */
public class QuickAddActivity extends Activity {

    private static final String PREFS_NAME = "RokdaWidgetPrefs";
    private static final String KEY_DAILY_BALANCE = "daily_balance";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Make the activity look like a floating dialog
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        setContentView(R.layout.activity_quick_add);

        // Position at center of screen
        Window window = getWindow();
        if (window != null) {
            WindowManager.LayoutParams params = window.getAttributes();
            params.gravity = Gravity.CENTER;
            params.width = WindowManager.LayoutParams.WRAP_CONTENT;
            params.height = WindowManager.LayoutParams.WRAP_CONTENT;
            params.dimAmount = 0.5f;
            window.setAttributes(params);
            window.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        }

        EditText input = findViewById(R.id.quick_add_input);
        TextView submitBtn = findViewById(R.id.quick_add_submit);

        // Auto-show keyboard
        input.requestFocus();
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE);

        submitBtn.setOnClickListener(v -> {
            String text = input.getText().toString().trim();
            if (text.isEmpty()) {
                Toast.makeText(this, "Enter an amount", Toast.LENGTH_SHORT).show();
                return;
            }

            try {
                double amount = Double.parseDouble(text);
                if (amount <= 0) {
                    Toast.makeText(this, "Enter a positive amount", Toast.LENGTH_SHORT).show();
                    return;
                }

                // Save transaction to SharedPreferences pending queue
                // The app will pick it up on next refresh
                savePendingTransaction(amount);

                // Update widget balance immediately
                updateWidgetBalance(amount);

                // Refresh widget display
                BudgetWidgetProvider.refreshAllWidgets(this);

                // Close
                finish();
            } catch (NumberFormatException e) {
                Toast.makeText(this, "Invalid number", Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void savePendingTransaction(double amount) {
        SharedPreferences prefs = getSharedPreferences("RokdaPendingTransactions", Context.MODE_PRIVATE);
        String id = UUID.randomUUID().toString();
        // Store as "id:amount:timestamp"
        String existing = prefs.getString("pending", "");
        String entry = id + ":" + amount + ":" + System.currentTimeMillis();
        String updated = existing.isEmpty() ? entry : existing + "|" + entry;
        prefs.edit().putString("pending", updated).apply();
    }

    private void updateWidgetBalance(double amount) {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        float currentBalance = prefs.getFloat(KEY_DAILY_BALANCE, 0f);
        float newBalance = currentBalance - (float) amount;
        prefs.edit().putFloat(KEY_DAILY_BALANCE, newBalance).apply();
    }
}

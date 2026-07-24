package com.rokda.sms

import android.Manifest
import android.content.pm.PackageManager
import android.preference.PreferenceManager
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.*

/**
 * Native module exposing SMS permission checks and tracking toggle to JS.
 */
class SmsModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    companion object {
        private const val PREF_TRACKING_ENABLED = "sms_tracking_enabled"
    }

    override fun getName(): String = "SmsModule"

    /**
     * Check if SMS permissions are granted.
     * Returns: { read: boolean, receive: boolean }
     */
    @ReactMethod
    fun checkSmsPermissions(promise: Promise) {
        try {
            val context = reactApplicationContext
            val readGranted = ContextCompat.checkSelfPermission(
                context, Manifest.permission.READ_SMS
            ) == PackageManager.PERMISSION_GRANTED

            val receiveGranted = ContextCompat.checkSelfPermission(
                context, Manifest.permission.RECEIVE_SMS
            ) == PackageManager.PERMISSION_GRANTED

            val result = Arguments.createMap().apply {
                putBoolean("read", readGranted)
                putBoolean("receive", receiveGranted)
                putString("status", if (readGranted && receiveGranted) "granted" else "denied")
            }
            promise.resolve(result)
        } catch (e: Exception) {
            promise.reject("PERMISSION_CHECK_ERROR", e.message)
        }
    }

    /**
     * Request SMS permissions from the user.
     * Must be called from an Activity context.
     */
    @ReactMethod
    fun requestSmsPermissions(promise: Promise) {
        try {
            val activity = currentActivity
            if (activity == null) {
                promise.reject("NO_ACTIVITY", "No activity available to request permissions")
                return
            }

            val permissions = arrayOf(
                Manifest.permission.READ_SMS,
                Manifest.permission.RECEIVE_SMS
            )

            // Check if already granted
            val allGranted = permissions.all {
                ContextCompat.checkSelfPermission(activity, it) == PackageManager.PERMISSION_GRANTED
            }

            if (allGranted) {
                val result = Arguments.createMap().apply {
                    putString("status", "granted")
                }
                promise.resolve(result)
                return
            }

            // Request permissions — the result comes back via onRequestPermissionsResult
            // For simplicity, we use a direct check after request
            activity.requestPermissions(permissions, 1001)

            // Return pending status — the JS layer should re-check after user responds
            val result = Arguments.createMap().apply {
                putString("status", "requesting")
            }
            promise.resolve(result)
        } catch (e: Exception) {
            promise.reject("PERMISSION_REQUEST_ERROR", e.message)
        }
    }

    /**
     * Enable or disable SMS tracking.
     * Updates SharedPreferences which the BroadcastReceiver checks.
     */
    @ReactMethod
    fun setTrackingEnabled(enabled: Boolean, promise: Promise) {
        try {
            val prefs = PreferenceManager.getDefaultSharedPreferences(reactApplicationContext)
            prefs.edit().putBoolean(PREF_TRACKING_ENABLED, enabled).apply()
            promise.resolve(enabled)
        } catch (e: Exception) {
            promise.reject("SET_TRACKING_ERROR", e.message)
        }
    }

    /**
     * Get current tracking enabled state.
     */
    @ReactMethod
    fun isTrackingEnabled(promise: Promise) {
        try {
            val prefs = PreferenceManager.getDefaultSharedPreferences(reactApplicationContext)
            promise.resolve(prefs.getBoolean(PREF_TRACKING_ENABLED, false))
        } catch (e: Exception) {
            promise.reject("GET_TRACKING_ERROR", e.message)
        }
    }
}

package com.rokda.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.preference.PreferenceManager
import android.telephony.SmsMessage
import android.util.Log
import com.facebook.react.ReactApplication
import com.facebook.react.bridge.Arguments
import com.facebook.react.modules.core.DeviceEventManagerModule

/**
 * Intercepts incoming SMS and emits them to the React Native JS layer.
 * Does NO parsing — just extracts body, sender, timestamp and forwards.
 */
class SmsBroadcastReceiver : BroadcastReceiver() {

    companion object {
        const val TAG = "SmsBroadcastReceiver"
        const val EVENT_NAME = "onSmsReceived"
        private const val PREF_TRACKING_ENABLED = "sms_tracking_enabled"
    }

    override fun onReceive(context: Context, intent: Intent) {
        Log.d(TAG, "onReceive called, action=${intent.action}")

        if (intent.action != "android.provider.Telephony.SMS_RECEIVED") {
            Log.d(TAG, "Ignoring non-SMS intent")
            return
        }

        // Check if tracking is enabled (default to TRUE for development)
        val prefs = PreferenceManager.getDefaultSharedPreferences(context)
        val trackingEnabled = prefs.getBoolean(PREF_TRACKING_ENABLED, true)
        Log.d(TAG, "Tracking enabled: $trackingEnabled")

        if (!trackingEnabled) {
            Log.d(TAG, "Tracking disabled — discarding SMS")
            return
        }

        try {
            val bundle = intent.extras ?: run {
                Log.w(TAG, "No extras in intent")
                return
            }
            val pdus = bundle.get("pdus") as? Array<*> ?: run {
                Log.w(TAG, "No PDUs in bundle")
                return
            }
            val format = bundle.getString("format") ?: "3gpp"

            Log.d(TAG, "Processing ${pdus.size} PDU(s), format=$format")

            // Reassemble multi-part SMS
            val builder = StringBuilder()
            var sender = ""
            var timestamp = System.currentTimeMillis()

            for (pdu in pdus) {
                val smsMessage = SmsMessage.createFromPdu(pdu as ByteArray, format)
                builder.append(smsMessage.messageBody)
                sender = smsMessage.originatingAddress ?: ""
                timestamp = smsMessage.timestampMillis
            }

            val body = builder.toString()
            Log.d(TAG, "SMS received: sender=$sender, bodyLength=${body.length}")

            if (body.isBlank()) {
                Log.w(TAG, "Empty SMS body — ignoring")
                return
            }

            // Emit to JS layer
            emitToJs(context, body, sender, timestamp)
        } catch (e: Exception) {
            Log.e(TAG, "Error processing SMS", e)
        }
    }

    private fun emitToJs(context: Context, body: String, sender: String, timestamp: Long) {
        try {
            val reactApp = context.applicationContext as? ReactApplication
            if (reactApp == null) {
                Log.w(TAG, "ReactApplication not available")
                return
            }

            val reactContext = reactApp.reactNativeHost
                .reactInstanceManager
                .currentReactContext

            if (reactContext == null) {
                Log.w(TAG, "ReactContext not available — JS layer unreachable")
                return
            }

            val params = Arguments.createMap().apply {
                putString("body", body)
                putString("sender", sender)
                putDouble("timestamp", timestamp.toDouble())
            }

            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(EVENT_NAME, params)

            Log.d(TAG, "Emitted to JS: sender=$sender, bodyLength=${body.length}")
        } catch (e: Exception) {
            Log.e(TAG, "Error emitting to JS", e)
        }
    }
}

package com.rokda.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.preference.PreferenceManager
import android.telephony.SmsMessage
import com.facebook.react.ReactApplication
import com.facebook.react.bridge.Arguments
import com.facebook.react.modules.core.DeviceEventManagerModule

/**
 * Intercepts incoming SMS and emits them to the React Native JS layer.
 * Does NO parsing — just extracts body, sender, timestamp and forwards.
 */
class SmsBroadcastReceiver : BroadcastReceiver() {

    companion object {
        const val EVENT_NAME = "onSmsReceived"
        private const val PREF_TRACKING_ENABLED = "sms_tracking_enabled"
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != "android.provider.Telephony.SMS_RECEIVED") return

        // Check if tracking is enabled
        val prefs = PreferenceManager.getDefaultSharedPreferences(context)
        if (!prefs.getBoolean(PREF_TRACKING_ENABLED, false)) return

        try {
            val bundle = intent.extras ?: return
            val pdus = bundle.get("pdus") as? Array<*> ?: return
            val format = bundle.getString("format") ?: "3gpp"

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
            if (body.isBlank()) return

            // Emit to JS layer
            emitToJs(context, body, sender, timestamp)
        } catch (_: Exception) {
            // Never crash the BroadcastReceiver — silently fail
        }
    }

    private fun emitToJs(context: Context, body: String, sender: String, timestamp: Long) {
        try {
            val reactApp = context.applicationContext as? ReactApplication ?: return
            val reactContext = reactApp.reactNativeHost
                .reactInstanceManager
                .currentReactContext ?: return

            val params = Arguments.createMap().apply {
                putString("body", body)
                putString("sender", sender)
                putDouble("timestamp", timestamp.toDouble())
            }

            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(EVENT_NAME, params)
        } catch (_: Exception) {
            // JS layer unreachable — silently drop
        }
    }
}

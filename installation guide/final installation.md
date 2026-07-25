# Rokda — Full Installation Guide (New Device)

## Prerequisites

- Node.js 18+
- Android SDK (API 34+)
- USB debugging enabled on device
- adb available in PATH

## Step 1: Clone and Install Dependencies

```bash
git clone <repo-url> rokda
cd rokda
npm install
```

## Step 2: Build and Install on Device

Connect phone via USB, then:

```bash
# Terminal 1 — Start Metro
npx react-native start --reset-cache

# Terminal 2 — Build and install
npx react-native run-android
```

## Step 3: Grant SMS Permissions

Android 11+ restricts SMS permissions for non-default SMS apps. Grant via adb:

```bash
adb shell pm grant com.rokda android.permission.READ_SMS
adb shell pm grant com.rokda android.permission.RECEIVE_SMS
```

If those fail, try:

```bash
adb shell appops set com.rokda READ_SMS allow
adb shell appops set com.rokda RECEIVE_SMS allow
```

## Step 4: Install LLM Model (Optional — for fallback extraction)

The LLM fallback uses Qwen2.5-1.5B-Instruct (Q4_K_M quantization, ~1GB).
Without it, the regex PatternEngine still handles 99%+ of bank SMS.

1. Download the model:
   ```
   https://huggingface.co/enacimie/Qwen2.5-1.5B-Instruct-Q4_K_M-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m-00001-of-00001.gguf
   ```

2. Push to device:
   ```bash
   # Create app-specific directory
   adb shell mkdir -p /sdcard/Android/data/com.rokda/files/models/

   # Push model (rename to expected filename)
   adb push qwen2.5-1.5b-instruct-q4_k_m-00001-of-00001.gguf /sdcard/Android/data/com.rokda/files/models/qwen2.5-1.5b-instruct.gguf
   ```

   Or download directly on phone and move to `/sdcard/Android/data/com.rokda/files/models/qwen2.5-1.5b-instruct.gguf`

## Step 5: Verify SMS Pipeline

1. Open app → Settings → confirm "Permission: granted" and "SMS Auto-Tracking" is on
2. Tap "🧪 Simulate Bank SMS" button (dev builds only) — should see transaction created
3. Watch logs: `adb logcat -s SmsBroadcastReceiver ReactNativeJS`
4. Do a real UPI transaction (₹1 to yourself) — real SMS should be intercepted and processed

## Viewing Logs

```bash
# JS logs only
adb logcat -s ReactNativeJS

# Native + JS SMS logs
adb logcat -s SmsBroadcastReceiver ReactNativeJS

# All logs (verbose)
adb logcat | grep -i "sms\|pipeline\|llm\|permission"
```

## Release Build (Standalone APK)

To run without Metro/USB:

```bash
cd rokda
npx react-native bundle --platform android --dev false --entry-file index.js --bundle-output android/app/src/main/assets/index.android.bundle --assets-dest android/app/src/main/res
cd android
./gradlew assembleDebug
```

APK at: `android/app/build/outputs/apk/debug/app-debug.apk`

Install via: `adb install app-debug.apk`

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Permission shows "denied" | Run adb pm grant commands from Step 3 |
| Simulate works but real SMS don't | Ensure BroadcastReceiver registered + tracking pref is true |
| LLM says "Model not found" | Check model file at `/sdcard/Android/data/com.rokda/files/models/` |
| LLM "Failed to initialize context" | Model file may be corrupt — redownload |
| "UNIQUE constraint" error | Duplicate SMS — expected behavior, tap simulate again for new amount |
| Unhandled promise rejection SQLite | Run `adb shell pm clear com.rokda` then reinstall |

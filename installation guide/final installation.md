That's because you installed a **debug build** — it requires Metro bundler running on your machine + USB connection to serve the JavaScript bundle.

To run the app without USB/Metro, you need a **release build** that bundles all JS inside the APK:

```bash
cd ~/rokda/android
./gradlew assembleRelease
```

The APK will be at:
```
android/app/build/outputs/apk/release/app-release.apk
```

Transfer that to your phone (email it to yourself, Google Drive, or USB copy) and install it. It'll work completely standalone — no Metro, no USB, no computer needed.

If the release build fails due to signing, use the debug keystore for now:

```bash
./gradlew assembleDebug -PbundleInDebug=true
```

Or simpler — just bundle the JS into the debug APK:

```bash
cd ~/rokda
npx react-native bundle --platform android --dev false --entry-file index.js --bundle-output android/app/src/main/assets/index.android.bundle --assets-dest android/app/src/main/res
```

Then:

```bash
cd android
./gradlew assembleDebug
```

This debug APK now has the JS bundle baked in and won't need Metro. Install it and disconnect freely.
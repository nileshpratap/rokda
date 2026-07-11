Here's the step-by-step to go from code → APK on your phone:

## Prerequisites to Install

1. **Node.js** (already installed via nvm during setup)
2. **Java Development Kit (JDK 17)** — Android builds need this
   ```bash
   sudo apt install openjdk-17-jdk
   ```
3. **Android SDK** — easiest via Android Studio, but you can do CLI-only too

## Option A: Android Studio (recommended for first-timers)

This is the path of least resistance:

1. **Download Android Studio** from https://developer.android.com/studio
2. Install it, open it, and let it download the Android SDK (it'll prompt you)
3. Open the `rokda/android` folder as a project in Android Studio
4. Connect your phone via USB (enable "USB Debugging" in Developer Options — search your phone settings for "Build number" and tap it 7 times to unlock Developer Options)
5. Click the green ▶️ Run button — it'll build and install directly on your phone

## Option B: CLI-only (no Android Studio GUI)

If you prefer terminal:

1. **Install Android command-line tools:**
   ```bash
   # Download command-line tools from Google
   mkdir -p ~/Android/Sdk/cmdline-tools
   # Download from: https://developer.android.com/studio#command-line-tools-only
   # Unzip to ~/Android/Sdk/cmdline-tools/latest/
   ```

2. **Set environment variables** (add to `~/.bashrc`):
   ```bash
   export ANDROID_HOME=~/Android/Sdk
   export PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin
   export PATH=$PATH:$ANDROID_HOME/platform-tools
   ```

3. **Install required SDK packages:**
   ```bash
   sdkmanager "platform-tools" "platforms;android-34" "build-tools;34.0.0"
   ```

4. **Install dependencies and build:**
   ```bash
   cd ~/rokda
   npm install
   ```

5. **Connect phone via USB** (USB Debugging enabled), then:
   ```bash
   npx react-native run-android
   ```
   This builds the debug APK and installs it directly on your phone.

6. **Or generate a standalone APK:**
   ```bash
   cd android
   ./gradlew assembleDebug
   ```
   The APK will be at `android/app/build/outputs/apk/debug/app-debug.apk`. Transfer it to your phone and install.

## Before building — one thing to wire up

The `WidgetPackage` needs to be registered. Open `rokda/android/app/src/main/java/com/rokda/MainApplication.java` (this file gets created when you first run the react-native CLI setup) and add:

```java
import com.rokda.widget.WidgetPackage;

// Inside getPackages():
packages.add(new WidgetPackage());
```

## On your phone

- After installing, long-press your home screen → Widgets → find "Rokda Budget" → add it
- First launch: go to Settings in the app and set your monthly budget (e.g., 30000)
- The widget will show your daily budget and balance from that point

## Quick summary of the flow

```
Your Linux machine → build APK → transfer to phone (USB or file share) → install → done
```

My recommendation: go with Android Studio. It handles SDK setup, build toolchain, and device connection with minimal fuss. As a data engineer you'll appreciate that it "just works" without chasing environment variable issues.

Want me to help with any specific step once you've got the SDK set up?
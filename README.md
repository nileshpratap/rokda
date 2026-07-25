# Rokda

A minimal daily budget tracker with a homescreen widget. Set your monthly budget, track expenses on the go, and always know how much you can spend today — right from your home screen.

## Features

- **Daily budget auto-calculation** — (Monthly budget − spends so far) ÷ days remaining. Recalculates at midnight.
- **Real-time daily balance** — updates instantly as you add, edit, or delete expenses.
- **Homescreen widget** — inline bar showing your daily balance + quick-add button.
- **Quick-add overlay** — tap the widget button, type the amount, submit. No app navigation needed.
- **Transaction management** — view, edit, delete today's expenses from the app.
- **Net spends tracking** — running total for the month, visible in the app.
- **Automatic SMS expense tracking** — intercepts bank SMS, extracts debit amounts, creates transactions automatically.
- **Hybrid extraction** — regex Pattern Engine for known bank formats (instant, 0.95 confidence) + on-device LLM fallback for unknown formats (Qwen2.5-1.5B, 0.75 confidence).
- **Supported banks** — ICICI, Slice, Kotak, Airtel Payments Bank, Axio Pay Later + generic fallback for any format.
- **Confidence-based routing** — high confidence auto-creates expenses, low confidence asks for user confirmation.
- **Privacy-first** — all SMS processing happens entirely on-device. Zero network requests. No data leaves your phone.
- **Fully offline** — all data stored locally on device (SQLite). No account, no internet.
- **Dark theme** — pitch grey background, purple accent (#890CBD), easy on the eyes.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | React Native 0.74 |
| Language | TypeScript |
| Local DB | SQLite (react-native-sqlite-storage) |
| State | Zustand |
| Navigation | React Navigation (native-stack) |
| Widget | Native Android (AppWidgetProvider + RemoteViews) |
| SMS Reception | Kotlin BroadcastReceiver + RCTDeviceEventEmitter |
| LLM Inference | llama.rn (llama.cpp binding) + Qwen2.5-1.5B-Instruct Q4_K_M |
| Permissions | react-native-permissions |
| File System | react-native-fs |
| Testing | Jest + fast-check (property-based) |

## Installation (Development)

### Prerequisites

- Node.js 18+
- Java JDK 17 or 21
- Android SDK (platform-tools, platforms;android-34, build-tools;34.0.0)
- An Android phone with USB Debugging enabled

### Setup

```bash
git clone <repo-url> rokda
cd rokda
npm install
```

### Run on device

```bash
# Ensure phone is connected
adb devices

# Port forwarding for Metro
adb reverse tcp:8081 tcp:8081

# Start Metro bundler
npx react-native start --reset-cache

# In another terminal — build and install
npx react-native run-android
```

### Widget setup

After install:
1. Long-press your home screen → Widgets
2. Find "Rokda Budget" → drag to home screen
3. Tap the ↑ button to quick-add expenses

## Phone Requirements

- Android 8.0 (API 26) or higher
- 4GB+ RAM recommended (for LLM fallback; regex extraction works on any device)
- Supports home screen widgets (most launchers do)
- ~50 MB storage (+ ~1GB if using LLM model)
- No internet required

## Limitations

- **No iOS support yet** — widget and SMS code exists but isn't wired up for iOS build
- **SMS permissions require ADB grant** — Android 11+ restricts SMS permissions for non-default SMS apps; grant via `adb shell pm grant` for development
- **LLM model not bundled** — ~1GB GGUF file must be downloaded separately and placed on device
- **Widget can't have inline text input** — Android OS restriction on RemoteViews. Uses a floating overlay instead.
- **Data is device-local only** — no sync, no backup. Uninstalling the app deletes all data.
- **Single user, single budget** — no multi-account or category support (intentional — keeps it minimal)

## Project Structure

```
rokda/
├── src/
│   ├── database/       # SQLite schema, repos
│   ├── domain/         # Budget calculator, validators
│   ├── store/          # Zustand state + midnight refresh
│   ├── screens/        # HomeScreen, TransactionList, Settings, PendingTransactions
│   ├── sms/            # SMS pipeline (classifier, pattern engine, LLM fallback, queue)
│   ├── services/       # Permission service
│   ├── widget/         # JS-side widget bridge
│   └── utils/          # Date helpers
├── android/            # Native Android (widget, SMS receiver, LLM module)
├── App.tsx             # Entry point + navigation + SMS listener bootstrap
├── __tests__/          # Unit, integration, and property-based tests
└── .kiro/specs/        # Spec docs (requirements, design, tasks)
```

## License

MIT

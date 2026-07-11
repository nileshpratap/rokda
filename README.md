# Rokda

A minimal daily budget tracker with a homescreen widget. Set your monthly budget, track expenses on the go, and always know how much you can spend today — right from your home screen.

## Features

- **Daily budget auto-calculation** — (Monthly budget − spends so far) ÷ days remaining. Recalculates at midnight.
- **Real-time daily balance** — updates instantly as you add, edit, or delete expenses.
- **Homescreen widget** — inline bar showing your daily balance + quick-add button.
- **Quick-add overlay** — tap the widget button, type the amount, submit. No app navigation needed.
- **Transaction management** — view, edit, delete today's expenses from the app.
- **Net spends tracking** — running total for the month, visible in the app.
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
- Supports home screen widgets (most launchers do)
- ~50 MB storage
- No internet required

## Limitations

- **No iOS support yet** — widget code exists but isn't wired up for build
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
│   ├── screens/        # HomeScreen, TransactionList, Settings
│   ├── widget/         # JS-side widget bridge
│   └── utils/          # Date helpers
├── android/            # Native Android (widget provider, quick-add overlay)
├── App.tsx             # Entry point + navigation
└── budget-tracker-widget/  # Spec docs (requirements, design, tasks)
```

## License

MIT

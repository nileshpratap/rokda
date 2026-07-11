# Design Document: Budget Tracker Widget

## Overview

A minimal mobile budget tracker app with a homescreen widget built using React Native and a local SQLite database. The app allows users to set a monthly budget, automatically calculates a daily budget, and tracks expenses. A homescreen widget provides at-a-glance daily balance info and quick expense entry without opening the app.

The architecture prioritizes simplicity, real-time reactivity, and offline-first local storage. All data lives on-device with no network dependency.

## Architecture

### High-Level Architecture

```mermaid
graph TD
    subgraph Device
        W[Homescreen Widget] -->|read/write| Bridge[Native Bridge]
        Bridge -->|events| App[React Native App]
        App -->|read/write| DB[(SQLite Local DB)]
        Bridge -->|read/write| DB
        App -->|notify| W
    end
```

### Technology Choices

| Layer | Technology | Rationale |
|-------|-----------|-----------|
| App Framework | React Native | Cross-platform, large ecosystem, good widget support via native modules |
| Local Database | SQLite (via `expo-sqlite` or `react-native-sqlite-storage`) | Lightweight, no server needed, ACID transactions, widely supported |
| State Management | Zustand | Minimal boilerplate, supports subscriptions for reactivity |
| Widget | Native module (Android: AppWidgetProvider, iOS: WidgetKit) | Platform-native widget APIs required for homescreen widgets |
| Widget Bridge | `react-native-shared-group-preferences` or custom native module | Shares SQLite DB path between app and widget process |

### Data Flow

```mermaid
sequenceDiagram
    participant User
    participant Widget
    participant App
    participant Store
    participant DB

    User->>Widget: Enter expense amount
    Widget->>DB: Insert transaction
    Widget->>App: Notify via shared storage event
    App->>DB: Read updated transactions
    App->>Store: Update state
    Store->>App: Re-render UI
    App->>Widget: Trigger widget refresh
    Widget->>DB: Read daily balance
    Widget->>User: Display updated balance
```

### Widget-App Communication

The widget and app share the same SQLite database file via a shared app group (iOS) or shared preferences directory (Android). When a transaction is modified:

1. The modifier (widget or app) writes to SQLite directly
2. The modifier sends a broadcast/notification to trigger the other component to refresh
3. Android: `AppWidgetManager.notifyAppWidgetViewDataChanged()`
4. iOS: `WidgetCenter.shared.reloadAllTimelines()`

## Components and Interfaces

### Core Modules

```
src/
├── database/
│   ├── schema.ts          # Table definitions and migrations
│   ├── transactionRepo.ts # Transaction CRUD operations
│   └── budgetRepo.ts      # Budget read/write operations
├── domain/
│   ├── budgetCalculator.ts # Daily budget and balance logic
│   └── validators.ts       # Input validation
├── store/
│   └── budgetStore.ts     # Zustand store with reactive state
├── screens/
│   ├── HomeScreen.tsx     # Main app screen: daily budget, daily balance, net spends, expense input
│   ├── TransactionList.tsx # Today's transactions with edit/delete actions
│   └── SettingsScreen.tsx  # Monthly budget configuration
├── widget/
│   ├── WidgetBridge.ts    # JS-side widget communication
│   └── native/            # Platform-specific widget code
└── utils/
    └── dateUtils.ts       # Month day count, date helpers
```

### UI Components

#### Homescreen Widget (compact)

```
┌──────────────────────────────┐
│  Daily Budget:    ₹1,000     │
│  Daily Balance:   ₹720       │
├──────────────────────────────┤
│  ┌────────────────┐ ┌─────┐ │
│  │ Enter amount   │ │  +  │ │
│  └────────────────┘ └─────┘ │
└──────────────────────────────┘
```

- Top section: Two read-only labels showing Daily Budget and Daily Balance
- Bottom section: Text input (numeric keyboard) + Submit button
- Daily Balance updates instantly after submit; Daily Budget stays fixed
- Tapping anywhere outside the input opens the full app

#### App - Home Screen

```
┌──────────────────────────────┐
│         Rokda                 │
├──────────────────────────────┤
│  Daily Budget      ₹1,000    │
│  Daily Balance     ₹720      │
│  Net Spends (month) ₹8,280   │
├──────────────────────────────┤
│  ┌────────────────┐ ┌─────┐ │
│  │ Enter amount   │ │ Add │ │
│  └────────────────┘ └─────┘ │
├──────────────────────────────┤
│  Today's Transactions        │
│  ┌──────────────────────────┐│
│  │ ₹150  10:32 AM   ✏️ 🗑️ ││
│  │ ₹80   12:15 PM   ✏️ 🗑️ ││
│  │ ₹50   2:45 PM    ✏️ 🗑️ ││
│  └──────────────────────────┘│
├──────────────────────────────┤
│  [⚙️ Settings]               │
└──────────────────────────────┘
```

- Summary section: Daily Budget, Daily Balance, Net Spends — all visible at once
- Quick add section: Same text input + button as widget
- Transaction list: Today's expenses, each row has amount, time, edit icon, delete icon
- Edit: Tapping ✏️ opens inline edit (replaces amount with editable input + save/cancel)
- Delete: Tapping 🗑️ shows confirmation, then removes
- All three summary values update instantly on any CRUD action
- Settings link at bottom to change monthly budget

#### App - Settings Screen

```
┌──────────────────────────────┐
│  ← Settings                  │
├──────────────────────────────┤
│  Monthly Budget              │
│  ┌────────────────┐ ┌─────┐ │
│  │ 30000          │ │Save │ │
│  └────────────────┘ └─────┘ │
│                              │
│  Current: ₹30,000           │
└──────────────────────────────┘
```

- Single input to set/update the monthly budget
- Save persists to local storage and triggers Daily Budget recalculation
- Shows current value for reference

### Key Interfaces

```typescript
// domain/budgetCalculator.ts
interface BudgetCalculator {
  /**
   * Calculate daily budget: (monthlyBudget - spendsUntilYesterday) / daysRemainingIncludingToday
   * spendsUntilYesterday = sum of all transactions from day 1 of month through end of previous day
   * daysRemainingIncludingToday = days left in month including today (e.g., June 10 = 21 days)
   * Recalculated at midnight only.
   */
  calculateDailyBudget(monthlyBudget: number, spendsUntilYesterday: number, daysRemainingIncludingToday: number): number;
  /**
   * Daily balance = dailyBudget - sum of today's transactions
   * Updates in real-time with each transaction.
   */
  calculateDailyBalance(dailyBudget: number, todayTransactions: Transaction[]): number;
  /**
   * Net spends = sum of all transactions from day 1 of current month through the latest transaction (including today)
   * This is the real-time running total displayed to the user.
   */
  calculateNetSpends(allTransactionsThisMonth: Transaction[]): number;
}

// database/transactionRepo.ts
interface TransactionRepository {
  create(amount: number, description?: string): Promise<Transaction>;
  getById(id: string): Promise<Transaction | null>;
  getByDate(date: string): Promise<Transaction[]>;
  getByDateRange(startDate: string, endDate: string): Promise<Transaction[]>;
  update(id: string, amount: number, description?: string): Promise<Transaction>;
  delete(id: string): Promise<void>;
}

// database/budgetRepo.ts
interface BudgetRepository {
  getMonthlyBudget(): Promise<number | null>;
  setMonthlyBudget(amount: number): Promise<void>;
}

// store/budgetStore.ts
interface BudgetState {
  monthlyBudget: number;
  dailyBudget: number;      // Frozen at midnight, does not change during the day
  dailyBalance: number;     // Real-time: dailyBudget - today's spends
  netSpends: number;        // Sum of all spends from day 1 through yesterday
  todayTransactions: Transaction[];
  setMonthlyBudget(amount: number): Promise<void>;
  addTransaction(amount: number, description?: string): Promise<void>;
  editTransaction(id: string, amount: number, description?: string): Promise<void>;
  deleteTransaction(id: string): Promise<void>;
  refreshDailyBudget(): Promise<void>;  // Called at midnight
  refresh(): Promise<void>;
}

// validators.ts
interface Validators {
  isValidExpenseAmount(input: string): boolean;
  isValidBudgetAmount(input: string): boolean;
}
```

## Data Models

### SQLite Schema

```sql
CREATE TABLE IF NOT EXISTS budget (
  id INTEGER PRIMARY KEY DEFAULT 1,
  monthly_amount REAL NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  amount REAL NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_transactions_date ON transactions(date(created_at));
```

### TypeScript Models

```typescript
interface Transaction {
  id: string;          // UUID
  amount: number;      // Positive number representing expense
  description?: string;
  createdAt: Date;
}

interface Budget {
  id: number;          // Always 1 (single row)
  monthlyAmount: number;
  updatedAt: Date;
}
```

### Derived Values (not stored, computed)

```typescript
interface DailySnapshot {
  dailyBudget: number;    // (monthlyBudget - spendsDay1ToYesterday) / daysRemainingIncludingToday — frozen at midnight
  dailyBalance: number;   // dailyBudget - sum(today's transactions) — real-time
  netSpends: number;      // sum of ALL transactions from day 1 through latest (including today) — real-time
  todaySpent: number;     // sum of today's transaction amounts
}
```

### Midnight Refresh Logic

At midnight (or on app/widget foreground if date has changed since last calculation):
1. Daily_Budget is recalculated: `(monthlyBudget - allSpendsFromDay1ThroughYesterday) / daysRemainingIncludingToday`
   - Example: June 10 at midnight → (budget − spends June 1–9) ÷ 21
2. Daily_Balance resets to new Daily_Budget (no transactions yet for the new day)
3. Net_Spends continues as running total (same value, just today's spends start at 0)
4. Widget and App UI are updated


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Daily budget calculation invariant

*For any* positive monthly budget, any non-negative spends-until-yesterday less than the monthly budget, and any valid days remaining including today (1–31), the calculated daily budget SHALL equal `(monthlyBudget - spendsUntilYesterday) / daysRemainingIncludingToday`, with no rounding loss beyond floating-point precision.

**Validates: Requirements 1.3, 2.1**

### Property 2: Budget persistence round-trip

*For any* valid positive monthly budget value, setting the budget and then reading it back from local storage SHALL return the exact same value.

**Validates: Requirements 1.2**

### Property 3: Transaction creation round-trip

*For any* valid positive expense amount and optional description string, creating a transaction and then retrieving it by ID SHALL return a transaction with the same amount and description, and a timestamp within 1 second of the creation time.

**Validates: Requirements 4.3, 5.2**

### Property 4: Transaction edit persistence

*For any* existing transaction and any new valid positive amount, editing the transaction and then reading it back SHALL reflect the updated amount.

**Validates: Requirements 5.3**

### Property 5: Transaction deletion removes record

*For any* existing transaction, after deletion, querying for that transaction by ID SHALL return null/not found.

**Validates: Requirements 5.4**

### Property 6: Daily balance invariant

*For any* daily budget value and any set of today's transactions, the daily balance SHALL always equal `dailyBudget - sum(today's transaction amounts)`. The daily budget itself SHALL remain constant throughout the day regardless of transaction operations. This invariant must hold after any sequence of create, edit, or delete operations on today's transactions.

**Validates: Requirements 5.5, 2.3**

### Property 7: Input validation rejects invalid values

*For any* string that is non-numeric, negative, or zero, the expense/budget validator SHALL reject the input and no state change shall occur.

**Validates: Requirements 1.1, 4.5**

## Error Handling

| Scenario | Handling Strategy |
|----------|------------------|
| Invalid expense input (non-numeric, negative, zero) | Show inline validation error, do not create transaction |
| SQLite write failure | Retry once, then show error toast. Do not update UI state until write succeeds |
| Monthly budget not set | Show onboarding prompt to set budget. Daily budget and balance display as 0 |
| Widget cannot read shared DB | Display stale cached values with a "tap to refresh" indicator |
| Month boundary transition | On app foreground or widget refresh, check current date and recalculate if month changed |
| Corrupted/missing DB file | Recreate schema on app start. Lost data is unrecoverable (acceptable for local-only app) |

## Testing Strategy

### Unit Tests (Example-Based)

- Month boundary recalculation triggers (Req 1.4, 2.2)
- Widget renders daily balance and daily budget values (Req 2.3, 3.1, 3.2)
- Widget input field and submit button exist (Req 4.1, 4.2)
- Input field clears after submit (Req 4.4)
- Transaction list displays today's transactions (Req 5.1)
- App restores data after restart (Req 7.3)

### Integration Tests

- Widget-to-app communication: transaction created in widget triggers app state refresh (Req 3.3, 3.4)
- Real-time update latency < 1 second after CRUD operations (Req 6.1–6.4)
- App operates fully offline (Req 7.4)

### Property-Based Tests

**Library:** `fast-check` (TypeScript)

Each property test runs a minimum of 100 iterations with generated inputs.

| Property | Test Description | Tag |
|----------|-----------------|-----|
| 1 | Generate random positive budgets, spends-until-yesterday (< budget), and days remaining including today (1–31), verify formula: (budget - spendsUntilYesterday) / daysRemainingIncludingToday | Feature: budget-tracker-widget, Property 1: Daily budget calculation invariant |
| 2 | Generate random positive budget values, set/get round-trip | Feature: budget-tracker-widget, Property 2: Budget persistence round-trip |
| 3 | Generate random valid amounts and descriptions, create/read round-trip | Feature: budget-tracker-widget, Property 3: Transaction creation round-trip |
| 4 | Generate random existing transactions and new amounts, edit/read round-trip | Feature: budget-tracker-widget, Property 4: Transaction edit persistence |
| 5 | Generate random transactions, delete/query returns null | Feature: budget-tracker-widget, Property 5: Transaction deletion removes record |
| 6 | Generate random transaction sequences (create/edit/delete), verify balance invariant holds after each operation | Feature: budget-tracker-widget, Property 6: Daily balance invariant |
| 7 | Generate random invalid strings (whitespace, letters, negatives, zero), verify rejection | Feature: budget-tracker-widget, Property 7: Input validation rejects invalid values |

### Test File Structure

```
__tests__/
├── unit/
│   ├── budgetCalculator.test.ts
│   ├── validators.test.ts
│   └── transactionList.test.tsx
├── property/
│   ├── budgetCalculator.property.test.ts
│   ├── transactionCrud.property.test.ts
│   └── validators.property.test.ts
└── integration/
    ├── widgetBridge.test.ts
    └── realTimeUpdates.test.ts
```

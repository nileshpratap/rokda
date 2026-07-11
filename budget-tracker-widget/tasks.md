# Implementation Plan: Budget Tracker Widget

## Overview

Implement a React Native budget tracker app with a homescreen widget. The app uses SQLite for local storage, Zustand for state management, and native widget modules for Android/iOS. Implementation proceeds bottom-up: database layer → domain logic → state management → UI screens → widget integration → wiring and real-time updates.

## Tasks

- [x] 1. Set up project structure, SQLite schema, and database layer
  - [x] 1.1 Initialize React Native project and install dependencies
    - Create React Native project in `rokda/` workspace
    - Install: `expo-sqlite` or `react-native-sqlite-storage`, `zustand`, `uuid`, `fast-check` (dev)
    - Set up directory structure: `src/database/`, `src/domain/`, `src/store/`, `src/screens/`, `src/widget/`, `src/utils/`
    - _Requirements: 7.4_

  - [x] 1.2 Create SQLite schema and migration
    - Create `src/database/schema.ts` with `budget` and `transactions` table definitions
    - Implement `initializeDatabase()` that creates tables if not exist
    - Add index on `date(created_at)` for transactions
    - _Requirements: 7.1, 7.2_

  - [x] 1.3 Implement TransactionRepository
    - Create `src/database/transactionRepo.ts` implementing the `TransactionRepository` interface
    - Methods: `create(amount, description?)`, `getById(id)`, `getByDate(date)`, `getByDateRange(start, end)`, `update(id, amount, description?)`, `delete(id)`
    - Use UUID for transaction IDs, auto-set `created_at` timestamp
    - _Requirements: 5.2, 5.3, 5.4_

  - [x] 1.4 Implement BudgetRepository
    - Create `src/database/budgetRepo.ts` implementing the `BudgetRepository` interface
    - Methods: `getMonthlyBudget()`, `setMonthlyBudget(amount)`
    - Use single-row pattern (id=1) with upsert logic
    - _Requirements: 1.2, 7.2_

  - [ ]* 1.5 Write property test for budget persistence round-trip
    - **Property 2: Budget persistence round-trip**
    - Generate random positive budget values, verify set/get returns same value
    - **Validates: Requirements 1.2**

  - [ ]* 1.6 Write property test for transaction creation round-trip
    - **Property 3: Transaction creation round-trip**
    - Generate random valid amounts and descriptions, verify create/read returns matching data
    - **Validates: Requirements 4.3, 5.2**

  - [ ]* 1.7 Write property test for transaction edit persistence
    - **Property 4: Transaction edit persistence**
    - Generate random existing transactions and new amounts, verify edit/read round-trip
    - **Validates: Requirements 5.3**

  - [ ]* 1.8 Write property test for transaction deletion
    - **Property 5: Transaction deletion removes record**
    - Generate random transactions, delete, verify query returns null
    - **Validates: Requirements 5.4**

- [x] 2. Implement domain logic (calculators and validators)
  - [x] 2.1 Implement BudgetCalculator
    - Create `src/domain/budgetCalculator.ts` with functions:
      - `calculateDailyBudget(monthlyBudget, spendsUntilYesterday, daysRemainingIncludingToday)` → number
      - `calculateDailyBalance(dailyBudget, todayTransactions)` → number
      - `calculateNetSpends(allTransactionsThisMonth)` → number
    - Daily budget formula: `(monthlyBudget - spendsUntilYesterday) / daysRemainingIncludingToday`
    - Daily balance: `dailyBudget - sum(todayTransactions.amount)`
    - Net spends: `sum(allTransactionsThisMonth.amount)`
    - _Requirements: 1.3, 2.1, 2.5_

  - [ ]* 2.2 Write property test for daily budget calculation invariant
    - **Property 1: Daily budget calculation invariant**
    - Generate random positive budgets, spends-until-yesterday (< budget), days remaining (1–31)
    - Verify formula: `(budget - spendsUntilYesterday) / daysRemainingIncludingToday`
    - **Validates: Requirements 1.3, 2.1**

  - [ ]* 2.3 Write property test for daily balance invariant
    - **Property 6: Daily balance invariant**
    - Generate random transaction sequences (create/edit/delete), verify balance = `dailyBudget - sum(today's amounts)` after each operation
    - **Validates: Requirements 5.5, 2.3**

  - [x] 2.4 Implement input validators
    - Create `src/domain/validators.ts` with:
      - `isValidExpenseAmount(input: string)` → boolean (rejects non-numeric, negative, zero)
      - `isValidBudgetAmount(input: string)` → boolean (rejects non-numeric, negative, zero)
    - _Requirements: 1.1, 4.5_

  - [ ]* 2.5 Write property test for input validation
    - **Property 7: Input validation rejects invalid values**
    - Generate random invalid strings (whitespace, letters, negatives, zero), verify rejection
    - **Validates: Requirements 1.1, 4.5**

  - [x] 2.6 Implement date utilities
    - Create `src/utils/dateUtils.ts` with:
      - `getDaysRemainingIncludingToday(date)` → number
      - `getStartOfMonth(date)` → Date
      - `getStartOfDay(date)` → Date
      - `isNewDay(lastCalculationDate, currentDate)` → boolean
    - _Requirements: 2.1, 2.2_

- [x] 3. Checkpoint
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Implement Zustand store and state management
  - [x] 4.1 Create budget store with Zustand
    - Create `src/store/budgetStore.ts` implementing `BudgetState` interface
    - State: `monthlyBudget`, `dailyBudget`, `dailyBalance`, `netSpends`, `todayTransactions`
    - Actions: `setMonthlyBudget`, `addTransaction`, `editTransaction`, `deleteTransaction`, `refreshDailyBudget`, `refresh`
    - On any transaction CRUD: recalculate `dailyBalance` and `netSpends` immediately
    - On `refreshDailyBudget`: recalculate using formula with spends through yesterday
    - _Requirements: 5.5, 6.1, 6.3_

  - [x] 4.2 Implement midnight refresh logic
    - Add date-change detection: compare stored last-calculation date with current date
    - On app foreground or widget refresh: if date changed, call `refreshDailyBudget()`
    - Reset today's transactions list for the new day
    - Handle month boundary: reset net spends calculation scope
    - _Requirements: 1.4, 2.2, 2.3, 6.4_

  - [ ]* 4.3 Write unit tests for store actions
    - Test addTransaction updates dailyBalance and netSpends
    - Test editTransaction recalculates values correctly
    - Test deleteTransaction recalculates values correctly
    - Test refreshDailyBudget recalculates on date change
    - _Requirements: 5.5, 6.1_

- [x] 5. Implement app UI screens
  - [x] 5.1 Implement HomeScreen
    - Create `src/screens/HomeScreen.tsx`
    - Display: Daily Budget, Daily Balance, Net Spends in summary section
    - Add expense input field (numeric) + "Add" button
    - On submit: validate input, call store `addTransaction`, clear input
    - Show validation error for invalid input
    - Connect to Zustand store for reactive updates
    - _Requirements: 2.4, 2.5, 3.1, 3.2, 4.1, 4.2, 4.3, 4.4, 4.5_

  - [x] 5.2 Implement TransactionList component
    - Create `src/screens/TransactionList.tsx`
    - Display today's transactions: amount, time, edit icon, delete icon
    - Edit: inline edit mode with editable amount input + save/cancel
    - Delete: confirmation prompt then remove
    - On edit/delete: store actions trigger immediate UI update
    - _Requirements: 5.1, 5.3, 5.4, 5.5_

  - [x] 5.3 Implement SettingsScreen
    - Create `src/screens/SettingsScreen.tsx`
    - Input field for monthly budget amount + Save button
    - Display current monthly budget value
    - On save: validate, persist via store `setMonthlyBudget`, trigger daily budget recalculation
    - _Requirements: 1.1, 1.2, 1.3_

  - [ ]* 5.4 Write unit tests for UI components
    - Test HomeScreen renders budget values from store
    - Test TransactionList renders today's transactions with edit/delete
    - Test SettingsScreen saves budget and triggers recalculation
    - Test input field clears after successful submit
    - _Requirements: 3.1, 3.2, 4.4, 5.1_

- [x] 6. Checkpoint
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Implement homescreen widget and native bridge
  - [x] 7.1 Create widget bridge module
    - Create `src/widget/WidgetBridge.ts`
    - Implement shared storage communication (read/write daily budget, daily balance)
    - Implement widget refresh trigger: Android `AppWidgetManager.notifyAppWidgetViewDataChanged()`, iOS `WidgetCenter.shared.reloadAllTimelines()`
    - Expose methods: `updateWidgetData()`, `triggerWidgetRefresh()`
    - _Requirements: 3.3, 6.2_

  - [x] 7.2 Implement Android widget (AppWidgetProvider)
    - Create native Android widget in `src/widget/native/`
    - Layout: Daily Budget label, Daily Balance label, text input, submit button
    - Read displayed values from shared SQLite database
    - On submit: validate input, write transaction to SQLite, trigger app notification, refresh widget
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 4.1, 4.2, 4.3, 4.5_

  - [x] 7.3 Implement iOS widget (WidgetKit)
    - Create native iOS widget in `src/widget/native/`
    - Layout: Daily Budget label, Daily Balance label, text input, submit button
    - Read displayed values from shared SQLite via app group
    - On submit: validate input, write transaction to SQLite, trigger app notification, refresh timeline
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 4.1, 4.2, 4.3, 4.5_

  - [ ]* 7.4 Write integration tests for widget-app communication
    - Test: transaction created in widget triggers app state refresh
    - Test: app transaction creation triggers widget refresh
    - Test: widget displays updated daily balance after expense entry
    - _Requirements: 3.3, 6.2_

- [x] 8. Wire everything together and implement real-time updates
  - [x] 8.1 Connect store to widget bridge
    - After any store mutation (add/edit/delete transaction, set budget): call `WidgetBridge.updateWidgetData()` and `triggerWidgetRefresh()`
    - On app foreground: call `store.refresh()` to sync any widget-created transactions
    - _Requirements: 6.1, 6.2, 6.3, 6.4_

  - [x] 8.2 Implement app navigation
    - Set up navigation between HomeScreen, TransactionList (or as section of Home), and SettingsScreen
    - Ensure store hydrates from SQLite on app launch (restore persisted data)
    - _Requirements: 7.3_

  - [x] 8.3 Implement midnight scheduler
    - Use background task or app-foreground check to detect date change
    - On date change: recalculate daily budget, reset today's transaction view, update widget
    - Handle month boundary: recalculate with reset scope
    - _Requirements: 2.2, 6.4, 1.4_

  - [ ]* 8.4 Write integration tests for real-time updates
    - Test: CRUD operations update Daily Balance within expected timeframe
    - Test: midnight transition recalculates Daily Budget correctly
    - Test: app restores all data from SQLite on relaunch
    - _Requirements: 6.1, 6.2, 6.4, 7.3_

- [x] 9. Final checkpoint
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests use `fast-check` library and validate correctness properties from the design document
- Widget implementation requires platform-specific native code (Java/Kotlin for Android, Swift for iOS)
- All data is local-only, no network dependencies

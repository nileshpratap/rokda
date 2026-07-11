# Requirements Document

## Introduction

A minimal mobile budget tracker app with a homescreen widget. The app manages a fixed monthly budget, calculates a daily budget, and provides real-time updates on daily balance remaining and daily average expense. Users can add, edit, and delete expenses directly from the widget or the app. All data is stored locally on the device.

## Glossary

- **App**: The mobile budget tracker application installed on the user's phone
- **Widget**: A homescreen widget that displays budget information and allows quick expense entry
- **Monthly_Budget**: A fixed budget amount set by the user for the current month (e.g., 30,000)
- **Net_Spends**: The total sum of all transaction amounts from day 1 of the current month up to and including the latest transaction (real-time running total for the month)
- **Daily_Budget**: Calculated at midnight as (Monthly_Budget − all spends from day 1 through end of previous day) ÷ days remaining in the month including today. For example, on June 10 at midnight: (Budget − spends June 1–9) ÷ 21. Remains fixed for the entire day.
- **Daily_Balance**: The remaining amount available for today, calculated as Daily_Budget minus the sum of today's transactions. Updates in real-time with each transaction.
- **Transaction**: A single expense entry containing an amount, timestamp, and optional description
- **Local_Storage**: The device's local database used to persist all budget and transaction data

## Requirements

### Requirement 1: Monthly Budget Configuration

**User Story:** As a user, I want to set a fixed monthly budget, so that the app can calculate my daily spending allowance.

#### Acceptance Criteria

1. THE App SHALL allow the user to set a Monthly_Budget as a positive numeric value
2. THE App SHALL persist the Monthly_Budget value in Local_Storage
3. WHEN the Monthly_Budget is set, THE App SHALL calculate Daily_Budget as (Monthly_Budget − all spends from day 1 through end of previous day) divided by the number of days remaining in the current month including today
4. WHEN a new month begins, THE App SHALL reset Net_Spends to zero and recalculate Daily_Budget

### Requirement 2: Daily Budget Calculation

**User Story:** As a user, I want an automatically calculated daily budget that accounts for my spending so far this month, so that I know how much I can spend each day going forward.

#### Acceptance Criteria

1. THE App SHALL calculate Daily_Budget at midnight as (Monthly_Budget − all spends from day 1 through end of previous day) divided by the number of days remaining in the current month including today
2. THE App SHALL recalculate Daily_Budget at midnight each day
3. THE App SHALL NOT recalculate Daily_Budget during the day — it remains fixed from midnight to midnight
4. THE Widget SHALL display the current Daily_Budget value
5. THE App SHALL display the current Net_Spends value (running total from day 1 of month including today's transactions)

### Requirement 3: Widget Display

**User Story:** As a user, I want a homescreen widget showing my daily balance and daily budget, so that I can monitor spending without opening the app.

#### Acceptance Criteria

1. THE Widget SHALL display the Daily_Balance remaining for today
2. THE Widget SHALL display the Daily_Budget for today (fixed at midnight)
3. WHEN a Transaction is added via the widget, THE Widget SHALL update Daily_Balance in real-time
4. THE Widget SHALL NOT update Daily_Budget during the day — it only changes at midnight
5. THE Widget SHALL NOT display Net_Spends (Net_Spends is shown in the full app only)

### Requirement 4: Add Expense from Widget

**User Story:** As a user, I want to add an expense directly from the widget, so that I can log spending quickly without opening the app.

#### Acceptance Criteria

1. THE Widget SHALL provide a text input field for entering an expense amount
2. THE Widget SHALL provide a submit button to confirm the expense entry
3. WHEN the user submits an expense amount, THE App SHALL create a new Transaction with the entered amount and the current timestamp
4. WHEN the user submits an expense amount, THE Widget SHALL clear the text input field
5. IF the user submits a non-numeric or negative value, THEN THE App SHALL reject the entry and display a validation error

### Requirement 5: Transaction CRUD Operations

**User Story:** As a user, I want to view, add, edit, and delete my transactions, so that I can correct mistakes and manage my expense history.

#### Acceptance Criteria

1. THE App SHALL display a list of all Transactions for the current day
2. WHEN the user creates a Transaction, THE App SHALL store it in Local_Storage with the amount and timestamp
3. WHEN the user edits a Transaction amount, THE App SHALL update the stored Transaction in Local_Storage
4. WHEN the user deletes a Transaction, THE App SHALL remove the Transaction from Local_Storage
5. WHEN a Transaction is created, edited, or deleted, THE App SHALL recalculate Daily_Balance immediately

### Requirement 6: Real-Time Display Updates

**User Story:** As a user, I want all financial values to update instantly so that I always see accurate figures on both the app and widget.

#### Acceptance Criteria

1. WHEN a Transaction is created, edited, or deleted, THE App SHALL recalculate and display the updated Daily_Balance within 1 second
2. WHEN a Transaction is created, edited, or deleted, THE Widget SHALL reflect the updated Daily_Balance within 1 second
3. WHEN a Transaction is created, edited, or deleted, THE App and Widget SHALL update Net_Spends within 1 second
4. AT midnight, THE App SHALL recalculate Daily_Budget (incorporating all of the previous day's transactions into Net_Spends) and update both the App and Widget displays
5. THE App and Widget SHALL always display current values for Daily_Budget, Daily_Balance, and Net_Spends whenever they are visible to the user

### Requirement 7: Local Data Persistence

**User Story:** As a user, I want all my budget and transaction data stored locally on my phone, so that I don't need an internet connection or account to use the app.

#### Acceptance Criteria

1. THE App SHALL store all Transaction data in Local_Storage on the device
2. THE App SHALL store the Monthly_Budget setting in Local_Storage on the device
3. WHEN the app is closed and reopened, THE App SHALL restore all previously stored data from Local_Storage
4. THE App SHALL operate without requiring network connectivity

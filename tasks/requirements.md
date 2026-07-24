# Requirements Document

## Introduction

Automatic expense tracking via SMS for the Rokda budget tracker app. Instead of manually adding expenses, the app listens for incoming bank/payment SMS messages in real-time, classifies them as debit transactions, extracts the debited amount, and auto-creates a transaction in the existing system. The feature handles the wide variety of SMS formats across Indian banks (SBI, HDFC, ICICI, Axis, Kotak, etc.) and payment services (Google Pay, PhonePe, Paytm UPI, NEFT, IMPS, card swipes, ATM withdrawals). All processing happens on-device with no internet dependency, preserving user privacy. A hybrid parsing approach combines regex pattern matching with an on-device lightweight LLM for robust extraction from unfamiliar formats.

## Glossary

- **App**: The Rokda mobile budget tracker application installed on the user's Android phone
- **SMS_Listener**: A background Android BroadcastReceiver service that intercepts incoming SMS messages in real-time
- **SMS_Classifier**: The module that determines whether an incoming SMS is a debit transaction message (vs credit, OTP, promotional, informational)
- **Amount_Extractor**: The module that parses and extracts the debited monetary amount from a classified debit SMS
- **Pattern_Engine**: A regex-based parser that matches known SMS formats from Indian banks and payment services using a library of predefined patterns
- **On_Device_NER**: A lightweight Named Entity Recognition model (~5MB) running locally on the device, trained specifically on Indian bank/payment SMS patterns, that extracts transaction details (amount, type, bank) from SMS messages that the Pattern_Engine cannot confidently parse. Processes in ~100ms per message with minimal resource usage.
- **Debit_SMS**: An SMS message that indicates money has been debited from the user's account (includes UPI, NEFT, IMPS, card swipe, ATM withdrawal, auto-debit)
- **Credit_SMS**: An SMS message that indicates money has been credited/received — these are excluded from auto-tracking
- **OTP_SMS**: A one-time password message from a bank or service — these are excluded from processing
- **Promo_SMS**: A promotional or marketing SMS — these are excluded from processing
- **Confidence_Score**: A numeric value (0.0 to 1.0) representing how confident the system is in its extraction of the debited amount from an SMS
- **Transaction**: A single expense entry in the existing Rokda system containing an amount, timestamp, optional description, and source indicator
- **Local_Storage**: The device's local SQLite database used to persist all budget and transaction data
- **Processed_SMS_Log**: A local record of hashes of already-processed SMS messages, used to prevent reprocessing the same message twice
- **Auto_Mode**: A user preference where parsed SMS transactions are automatically added without user confirmation
- **Confirm_Mode**: A user preference where parsed SMS transactions require explicit user approval before being added
- **Widget**: The homescreen widget that displays budget information and reflects real-time transaction updates

## Requirements

### Requirement 1: SMS Permission Management

**User Story:** As a user, I want the app to request SMS permissions clearly, so that I understand why access is needed and can grant it confidently.

#### Acceptance Criteria

1. WHEN the user enables SMS tracking for the first time, THE App SHALL request Android READ_SMS and RECEIVE_SMS runtime permissions
2. THE App SHALL display a clear explanation of why SMS permissions are needed before requesting them
3. IF the user denies SMS permissions, THEN THE App SHALL continue to function with manual expense entry only and display a message explaining that SMS tracking is unavailable
4. IF the user revokes SMS permissions after granting them, THEN THE App SHALL stop the SMS_Listener service and notify the user that SMS tracking has been disabled
5. THE App SHALL provide a settings toggle to enable or disable SMS tracking independently of system permissions
6. WHEN the user re-enables SMS tracking after previously disabling it, THE App SHALL check whether system permissions are still granted before restarting the SMS_Listener

### Requirement 2: Real-Time SMS Listening

**User Story:** As a user, I want the app to automatically detect incoming SMS messages in real-time, so that my expenses are tracked without manual intervention.

#### Acceptance Criteria

1. WHILE SMS tracking is enabled and permissions are granted, THE SMS_Listener SHALL run as a background BroadcastReceiver that intercepts incoming SMS messages
2. WHEN a new SMS is received, THE SMS_Listener SHALL pass the message body and sender address to the SMS_Classifier within 2 seconds of receipt
3. THE SMS_Listener SHALL operate without requiring network connectivity
4. THE SMS_Listener SHALL continue to function when the App is in the background or the screen is off
5. IF the SMS_Listener encounters an error processing a message, THEN THE SMS_Listener SHALL log the error locally and continue listening for subsequent messages without interruption
6. THE SMS_Listener SHALL NOT process SMS messages that were received before the feature was enabled (no historical backfill)

### Requirement 3: SMS Classification

**User Story:** As a user, I want the app to correctly identify which SMS messages are debit transactions, so that only actual expenses are tracked and irrelevant messages are ignored.

#### Acceptance Criteria

1. WHEN the SMS_Classifier receives a message, THE SMS_Classifier SHALL classify it into exactly one category: Debit_SMS, Credit_SMS, OTP_SMS, Promo_SMS, or Unrelated
2. THE SMS_Classifier SHALL identify Debit_SMS messages from all major Indian banks including SBI, HDFC, ICICI, Axis, Kotak, PNB, BOB, IndusInd, Yes Bank, and Federal Bank
3. THE SMS_Classifier SHALL identify Debit_SMS messages from UPI payment services including Google Pay, PhonePe, Paytm, BHIM, and Amazon Pay
4. THE SMS_Classifier SHALL identify Debit_SMS messages for transaction types including UPI transfers, NEFT transfers, IMPS transfers, card swipes (credit and debit), ATM withdrawals, auto-debit mandates, and EMI debits
5. THE SMS_Classifier SHALL NOT classify Credit_SMS messages as Debit_SMS
6. THE SMS_Classifier SHALL NOT classify OTP_SMS messages as Debit_SMS
7. THE SMS_Classifier SHALL process each message entirely on-device without network access
8. IF the SMS_Classifier cannot confidently classify a message, THEN THE SMS_Classifier SHALL categorize it as Unrelated rather than risk a false positive

### Requirement 4: Amount Extraction

**User Story:** As a user, I want the app to accurately extract the debited amount from transaction SMS messages, so that the correct expense amount is recorded.

#### Acceptance Criteria

1. WHEN a message is classified as Debit_SMS, THE Amount_Extractor SHALL extract the debited amount as a positive numeric value in INR
2. THE Amount_Extractor SHALL handle amount formats including "Rs.500", "Rs 500.00", "INR 1,500.50", "₹2000", "Rs.1,23,456.78" (Indian number formatting with lakhs and crores)
3. THE Amount_Extractor SHALL correctly distinguish between the debited amount and other numeric values in the SMS (such as account numbers, reference numbers, or balance amounts)
4. THE Amount_Extractor SHALL produce a Confidence_Score for each extraction
5. IF the Confidence_Score is below 0.7, THEN THE Amount_Extractor SHALL flag the extraction as uncertain and require user confirmation regardless of the user's Auto_Mode or Confirm_Mode setting
6. THE Amount_Extractor SHALL extract amounts entirely on-device without network access
7. IF the Amount_Extractor cannot determine any amount from a Debit_SMS, THEN THE Amount_Extractor SHALL log the failure and notify the user with the original SMS text for manual entry

### Requirement 5: Hybrid Parsing Strategy (Pattern Engine + On-Device NER)

**User Story:** As a user, I want reliable and resource-efficient parsing across all bank formats, so that my expenses are tracked accurately without draining phone resources.

#### Acceptance Criteria

1. THE Pattern_Engine SHALL maintain a library of regex patterns covering known SMS formats from at least 10 major Indian banks and 5 UPI payment services
2. WHEN a Debit_SMS matches a known pattern, THE Pattern_Engine SHALL extract the amount using regex with a Confidence_Score of 0.9 or above
3. IF the Pattern_Engine cannot match a Debit_SMS to any known pattern, THEN THE Amount_Extractor SHALL delegate extraction to the On_Device_NER model
4. THE On_Device_NER SHALL be a lightweight Named Entity Recognition model with a size no larger than 5MB, trained specifically on Indian bank and payment SMS patterns
5. THE On_Device_NER SHALL produce extraction results within 100 milliseconds per message on mid-range Android devices (4GB RAM)
6. THE On_Device_NER SHALL consume no more than 50MB of RAM during inference and SHALL release memory immediately after processing completes
7. WHEN the On_Device_NER extracts an amount, THE On_Device_NER SHALL assign a Confidence_Score based on extraction certainty
8. THE Pattern_Engine SHALL be updatable by shipping new pattern definitions in app updates without requiring a full app reinstall
9. THE Amount_Extractor SHALL log all SMS texts that neither the Pattern_Engine nor the On_Device_NER can parse, for future pattern improvement
10. WHEN multiple SMS messages arrive simultaneously (burst scenario), THE App SHALL queue them and process sequentially — one message at a time, with a 50ms delay between processing each, to prevent CPU/memory spikes
11. IF the On_Device_NER fails to load or encounters a runtime error, THE App SHALL fall back to Pattern_Engine-only mode and log the NER failure without crashing or blocking subsequent SMS processing
12. THE On_Device_NER SHALL be loaded lazily (only when the Pattern_Engine fails to match) and unloaded from memory after 30 seconds of inactivity

### Requirement 6: Transaction Creation from SMS

**User Story:** As a user, I want parsed SMS expenses to be automatically added to my transaction history, so that my budget tracking stays accurate without manual effort.

#### Acceptance Criteria

1. WHEN the Amount_Extractor successfully extracts an amount with Confidence_Score at or above 0.7, THE App SHALL create a Transaction in Local_Storage with the extracted amount, the current timestamp, a description derived from the SMS (bank name and transaction type), and a source field indicating "sms"
2. WHEN a Transaction is created from SMS, THE App SHALL update the Zustand store (dailyBalance, netSpends, todayTransactions) using the existing addTransaction action
3. WHEN a Transaction is created from SMS, THE Widget SHALL reflect the updated Daily_Balance within 1 second
4. WHILE the user preference is set to Confirm_Mode, THE App SHALL present a notification or in-app prompt showing the extracted amount and SMS summary, and wait for user approval before creating the Transaction
5. WHILE the user preference is set to Auto_Mode, THE App SHALL create the Transaction immediately without user confirmation (provided Confidence_Score is at or above 0.7)
6. WHEN a Transaction is created from SMS in Auto_Mode, THE App SHALL display a brief notification showing the amount added, allowing the user to undo within 5 seconds

### Requirement 7: SMS Processing Idempotency and Logging

**User Story:** As a user, I want the app to never reprocess an SMS that was already handled, and maintain a processing log for debugging, so that no transaction is created twice from the same message.

#### Acceptance Criteria

1. THE App SHALL maintain a `sms_processing_log` table in Local_Storage with columns: id (UUID), message_body (full SMS text), message_hash (hash of body), sender (sender address), processing_comment (classification result and extraction outcome or failure reason), amount (extracted debit amount if Debit_SMS, NULL otherwise), arrived_at (timestamp when SMS was received), processed_at (timestamp when processing completed)
2. WHEN a new SMS arrives, THE SMS_Listener SHALL compute a hash of the message body and check it against existing hashes in the `sms_processing_log` before passing it to the classifier
3. IF the hash already exists in the `sms_processing_log`, THEN THE SMS_Listener SHALL discard the message without further processing
4. WHEN an SMS is processed (whether a transaction is created, user dismisses it, or parsing fails), THE App SHALL insert a record into `sms_processing_log` with the full SMS content, processing outcome comment, arrival timestamp, and processing timestamp
5. THE `sms_processing_log` SHALL retain entries for 30 days, after which they are purged from Local_Storage
6. Manual transactions and SMS-created transactions are always treated as independent entities — no cross-source deduplication is performed

### Requirement 8: User Preferences and Settings

**User Story:** As a user, I want control over how SMS tracking works, so that I can choose between automatic and manual confirmation of expenses.

#### Acceptance Criteria

1. THE App SHALL provide a settings screen for SMS tracking with toggles for enabling/disabling the feature
2. THE App SHALL allow the user to choose between Auto_Mode and Confirm_Mode for SMS-parsed transactions
3. THE App SHALL default to Confirm_Mode when SMS tracking is first enabled
4. THE App SHALL persist user preferences for SMS tracking in Local_Storage
5. WHEN the user changes SMS tracking preferences, THE App SHALL apply the new preference immediately to subsequent SMS messages without requiring an app restart

### Requirement 9: Error Handling and User Notification

**User Story:** As a user, I want to be informed when the app cannot parse an SMS correctly, so that I can manually add the expense if needed.

#### Acceptance Criteria

1. IF the Amount_Extractor fails to extract an amount from a Debit_SMS, THEN THE App SHALL send a local notification informing the user that a potential transaction SMS could not be parsed
2. THE notification SHALL include a summary of the SMS sender and a prompt to open the app for manual entry
3. IF the On_Device_NER fails to load or encounters a runtime error, THEN THE App SHALL fall back to Pattern_Engine-only mode and log the NER failure
4. IF the SMS_Listener service is killed by the Android system, THEN THE App SHALL attempt to restart the service when the app is next brought to the foreground
5. THE App SHALL maintain a local error log of the last 100 parsing failures accessible from the SMS tracking settings screen

### Requirement 10: Privacy and On-Device Processing

**User Story:** As a user, I want all SMS processing to happen locally on my device, so that my financial data remains private and secure.

#### Acceptance Criteria

1. THE App SHALL process all SMS messages entirely on-device without transmitting SMS content, extracted amounts, or transaction data to any external server
2. THE App SHALL NOT store the full SMS body in Local_Storage beyond the SMS_Log retention period (30 days)
3. THE App SHALL encrypt the SMS_Log entries at rest using Android Keystore-backed encryption
4. THE App SHALL NOT include SMS content in any crash reports or analytics
5. WHEN the user disables SMS tracking, THE App SHALL offer the option to delete all SMS_Log data from Local_Storage

### Requirement 11: Integration with Existing Transaction System

**User Story:** As a user, I want SMS-created transactions to behave identically to manually added transactions, so that my budget calculations and widget display remain consistent.

#### Acceptance Criteria

1. THE App SHALL store SMS-created Transactions in the same SQLite transactions table used by manual entries
2. THE App SHALL add a "source" column to the transactions table to distinguish between "manual" and "sms" origins
3. WHEN an SMS-created Transaction is stored, THE App SHALL trigger the same Zustand store updates (dailyBalance, netSpends, todayTransactions) as a manual transaction
4. THE App SHALL allow the user to edit or delete SMS-created Transactions using the same CRUD operations available for manual transactions
5. WHEN an SMS-created Transaction is edited or deleted, THE App SHALL update the Widget display within 1 second
6. THE App SHALL visually distinguish SMS-created transactions from manual ones in the transaction list (e.g., with an SMS icon indicator)

### Requirement 12: SMS Amount Extraction Pretty Printer and Round-Trip

**User Story:** As a developer, I want to verify that the amount extraction logic is correct by ensuring extracted amounts can be formatted back and re-extracted consistently.

#### Acceptance Criteria

1. THE Pattern_Engine SHALL parse SMS text into a structured extraction result containing: amount (number), currency indicator (string), bank name (string), transaction type (string), and raw matched substring
2. THE Pretty_Printer SHALL format a structured extraction result back into a canonical SMS-like string representation
3. FOR ALL valid extraction results, parsing the pretty-printed output SHALL produce an equivalent extraction result (round-trip property)
4. FOR ALL known SMS formats in the pattern library, THE Pattern_Engine SHALL extract an amount that matches the expected value for that format


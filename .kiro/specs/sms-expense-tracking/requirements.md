# Requirements Document

## Introduction

This document specifies the requirements for automatic SMS-based expense tracking in the Rokda budget tracker app. The feature intercepts incoming bank and payment SMS messages on Android, classifies them, extracts debit amounts using a hybrid approach (regex Pattern Engine + on-device LLM fallback), and creates transactions through the existing budget system. All processing is fully offline and privacy-first.

## Glossary

- **SMS_Listener**: The JavaScript-layer service that subscribes to native SMS events and enqueues messages for processing
- **BroadcastReceiver**: The native Android (Kotlin) component that intercepts incoming SMS via the `SMS_RECEIVED` broadcast intent
- **SMS_Queue**: The sequential processing queue that handles one message at a time with inter-message delay
- **SMS_Classifier**: The TypeScript module that categorizes SMS messages into debit, credit, otp, promo, or unrelated
- **Pattern_Engine**: The regex-based extraction module that matches known bank SMS formats and extracts amounts with high confidence
- **Amount_Parser**: The module that converts Indian currency format strings (Rs., INR, ₹ with comma grouping) into numeric values
- **LLM_Fallback**: The on-device Qwen2.5-1.5B-Instruct GGUF model that extracts amounts from unknown SMS formats when the Pattern_Engine fails
- **Model_Manager**: The module managing LLM lifecycle (lazy load, idle unload, single inference thread)
- **Validation_Layer**: The module that validates extraction outputs from both Pattern_Engine and LLM_Fallback before creating expenses
- **Processing_Pipeline**: The complete flow from SMS reception through classification, extraction, validation, to transaction creation
- **SMS_Log**: The `sms_processing_log` SQLite table used for deduplication and audit
- **Confidence_Score**: A numeric value in [0.0, 1.0] indicating extraction reliability
- **Auto_Mode**: Processing mode where high-confidence extractions automatically create transactions
- **Confirm_Mode**: Processing mode where all extractions require user approval before creating transactions
- **Pretty_Printer**: The module that formats ExtractionResult objects back to canonical SMS-like strings for round-trip testing
- **Dedup_Hash**: SHA-256 hash of the SMS message body used for duplicate detection

## Requirements

### Requirement 1: SMS Reception

**User Story:** As a Rokda user, I want the app to automatically receive incoming SMS messages on Android, so that bank transaction messages can be processed without manual intervention.

#### Acceptance Criteria

1. WHEN an SMS message is received by the device AND SMS tracking is enabled, THE BroadcastReceiver SHALL emit an event to the JavaScript layer containing the message body, sender address, and timestamp.
2. WHILE SMS tracking is disabled in settings, THE BroadcastReceiver SHALL discard all received SMS messages without emitting events.
3. THE BroadcastReceiver SHALL return immediately after emitting the event without performing any parsing or classification in the native layer.
4. IF the JavaScript layer is not reachable when an SMS arrives, THEN THE BroadcastReceiver SHALL drop the message silently without crashing.

### Requirement 2: SMS Permissions

**User Story:** As a Rokda user, I want to control SMS access permissions explicitly, so that I maintain control over my privacy.

#### Acceptance Criteria

1. WHEN the user enables SMS tracking for the first time, THE app SHALL request Android RECEIVE_SMS and READ_SMS permissions.
2. IF the user denies SMS permissions, THEN THE app SHALL disable SMS tracking gracefully and display an informational message in the Settings screen.
3. IF SMS permissions are revoked while the app is running, THEN THE SMS_Listener SHALL stop listening and display a notification indicating SMS tracking is inactive.
4. THE app SHALL expose a permission status indicator in the Settings screen showing the current state of SMS permissions.

### Requirement 3: SMS Classification

**User Story:** As a Rokda user, I want only debit transaction SMS messages to be processed for expense creation, so that non-financial and credit messages do not create false expenses.

#### Acceptance Criteria

1. WHEN an SMS message is received, THE SMS_Classifier SHALL assign exactly one category from the set {debit, credit, otp, promo, unrelated}.
2. THE SMS_Classifier SHALL identify the originating bank from the sender address using known bank sender codes (ICICIT, SLCBNK, KOTAKB, AIRBNK, AxioPe, axioFS).
3. WHEN an SMS body contains OTP patterns (4-8 digit codes with "OTP", "verification", or "one time" keywords), THE SMS_Classifier SHALL classify the message as otp.
4. WHEN an SMS body contains "not debited", "will be debited", "was not completed", "could not be completed", or "declined" patterns, THE SMS_Classifier SHALL classify the message as unrelated.
5. WHEN an SMS body contains credit keywords ("credited", "received", "refund", "cashback") without preceding debit keywords, THE SMS_Classifier SHALL classify the message as credit.
6. WHEN an SMS body contains debit keywords ("debited", "sent from", "spent", "paid", "purchase", "withdraw"), THE SMS_Classifier SHALL classify the message as debit.
7. WHEN an SMS body contains both debit and credit keywords, THE SMS_Classifier SHALL assign the category based on which keyword type appears first in the message body.
8. IF an SMS body does not match any financial pattern, THEN THE SMS_Classifier SHALL classify the message as unrelated.
9. WHEN an SMS is classified as anything other than debit, THE Processing_Pipeline SHALL log the message to SMS_Log and discard it without further extraction.

### Requirement 4: Amount Extraction

**User Story:** As a Rokda user, I want the app to accurately extract the debited amount from bank SMS messages, so that my expenses are recorded with correct values.

#### Acceptance Criteria

1. WHEN a debit SMS matches a known bank pattern in the Pattern_Engine, THE Pattern_Engine SHALL extract the transaction amount as a positive finite number greater than zero.
2. THE Amount_Parser SHALL parse Indian currency format strings including "Rs.", "Rs", "INR", "₹" prefixes with Indian comma grouping (e.g., 1,23,456.78) and zero-width Unicode characters.
3. WHEN an SMS body contains multiple numeric values (account numbers, reference numbers, balance amounts), THE Pattern_Engine SHALL extract only the debited amount and not any ancillary numbers.
4. THE Pattern_Engine SHALL assign a Confidence_Score of at least 0.90 to any amount extracted via a bank-specific regex pattern match.
5. IF the extracted amount has a Confidence_Score strictly less than 0.70, THEN THE Processing_Pipeline SHALL require user confirmation regardless of the current processing mode setting.
6. THE Validation_Layer SHALL reject any extracted amount that is zero, negative, non-finite, or exceeds 10,00,000 (10 lakh INR).

### Requirement 5: LLM Fallback Extraction

**User Story:** As a Rokda user, I want the app to handle unfamiliar bank SMS formats using on-device AI, so that new bank messages are still processed without requiring app updates.

#### Acceptance Criteria

1. WHEN the Pattern_Engine fails to match a debit-classified SMS, THE Processing_Pipeline SHALL delegate extraction to the LLM_Fallback.
2. THE Model_Manager SHALL load the Qwen2.5-1.5B-Instruct model lazily only when the LLM_Fallback is first needed.
3. WHILE the LLM model has had no inference requests for 5 minutes, THE Model_Manager SHALL unload the model from memory.
4. THE LLM_Fallback SHALL produce a structured JSON response containing is_transaction, type, amount, merchant, and bank fields.
5. THE LLM_Fallback SHALL complete inference within 500 milliseconds per message on a device with 4 GB RAM.
6. THE LLM_Fallback SHALL operate entirely on-device with no network requests.
7. WHEN the LLM_Fallback produces a valid extraction, THE Processing_Pipeline SHALL assign a Confidence_Score of 0.75 to the result.
8. IF the LLM_Fallback fails to load or produces a runtime error, THEN THE Processing_Pipeline SHALL continue processing subsequent messages and log the failure without crashing.

### Requirement 6: Validation

**User Story:** As a Rokda user, I want all extracted transaction data to be validated before creating expenses, so that incorrect or malformed data never enters my budget.

#### Acceptance Criteria

1. WHEN an extraction result is produced by either the Pattern_Engine or the LLM_Fallback, THE Validation_Layer SHALL verify the amount is a positive finite number between 0.01 and 10,00,000 INR.
2. THE Validation_Layer SHALL verify the extracted transaction type is debit before allowing expense creation.
3. IF any validation rule fails, THEN THE Validation_Layer SHALL reject the extraction and log the failure with a descriptive reason.
4. THE Validation_Layer SHALL check for duplicate messages by computing the SHA-256 hash of the SMS body and querying the SMS_Log before processing.

### Requirement 7: Deduplication and Logging

**User Story:** As a Rokda user, I want duplicate SMS messages to be silently ignored, so that the same transaction is never recorded twice.

#### Acceptance Criteria

1. THE Processing_Pipeline SHALL compute a SHA-256 hash of each SMS message body as the Dedup_Hash.
2. WHEN an SMS message has a Dedup_Hash already present in the SMS_Log, THE Processing_Pipeline SHALL discard the message without further processing.
3. IF the same SMS body is submitted to the Processing_Pipeline twice, THEN THE Processing_Pipeline SHALL create at most one transaction and one log entry.
4. WHEN an SMS message passes through the Processing_Pipeline (regardless of outcome), THE Processing_Pipeline SHALL write a record to the SMS_Log containing message_hash, sender, arrived_at, and processed_at fields.
5. WHILE the SMS_Log contains entries older than 30 days, THE app SHALL delete those entries on startup.

### Requirement 8: Transaction Creation

**User Story:** As a Rokda user, I want extracted expenses to flow through the existing budget system, so that my daily balance, net spends, and widget update automatically.

#### Acceptance Criteria

1. WHEN a validated extraction is approved (automatically or by user), THE Processing_Pipeline SHALL call the existing `addTransaction(amount, description)` function on the budget store.
2. THE Processing_Pipeline SHALL set the transaction source to 'sms' to distinguish it from manually entered transactions.
3. WHILE the user is in Auto_Mode, THE Processing_Pipeline SHALL automatically create transactions for extractions with Confidence_Score of 0.90 or higher.
4. WHILE the user is in Confirm_Mode, THE Processing_Pipeline SHALL present all extractions to the user for approval before creating transactions.
5. THE Processing_Pipeline SHALL not modify the existing budget engine, daily budget calculator, or widget communication code.

### Requirement 9: User Confirmation

**User Story:** As a Rokda user, I want to review and approve low-confidence or all (in confirm mode) extracted expenses before they are recorded, so that I can correct errors or dismiss false positives.

#### Acceptance Criteria

1. WHEN a transaction requires user confirmation, THE app SHALL display a confirmation card showing the extracted amount, merchant name, bank name, and transaction type.
2. WHEN the user confirms a pending transaction, THE Processing_Pipeline SHALL create the transaction via the existing budget store.
3. WHEN the user edits a pending transaction, THE app SHALL allow modification of the amount and description before creating the transaction.
4. WHEN the user dismisses a pending transaction, THE Processing_Pipeline SHALL mark the SMS_Log entry as ignored without creating a transaction.

### Requirement 10: Settings Integration

**User Story:** As a Rokda user, I want to control SMS tracking behavior from the Settings screen, so that I can enable/disable the feature and choose my preferred processing mode.

#### Acceptance Criteria

1. THE Settings screen SHALL provide a toggle to enable or disable SMS tracking.
2. THE Settings screen SHALL provide a mode selector to switch between Auto_Mode and Confirm_Mode.
3. WHEN SMS tracking is toggled off, THE SMS_Listener SHALL stop listening for new messages immediately.
4. WHEN SMS tracking is toggled on, THE SMS_Listener SHALL begin listening for new messages immediately (provided permissions are granted).
5. THE app SHALL persist SMS settings in the sms_settings SQLite table.

### Requirement 11: Sequential Queue Processing

**User Story:** As a Rokda user, I want SMS processing to be efficient and not drain my battery, so that the app remains lightweight.

#### Acceptance Criteria

1. THE SMS_Queue SHALL process messages one at a time, ensuring no two messages are processed concurrently.
2. THE SMS_Queue SHALL introduce a minimum 50 millisecond delay between the completion of one message and the start of processing the next.
3. WHEN multiple SMS messages arrive simultaneously (burst scenario), THE SMS_Queue SHALL enqueue all messages and process them sequentially without dropping any.
4. IF processing of a single message fails, THEN THE SMS_Queue SHALL log the error and continue processing the next message in the queue.

### Requirement 12: Pattern Engine Round-Trip and Extensibility

**User Story:** As a developer, I want the Pattern Engine to be verifiable via round-trip testing and easy to extend with new bank formats, so that correctness is maintained as patterns are added.

#### Acceptance Criteria

1. THE Pattern_Engine SHALL support patterns for ICICI Bank, Slice, Kotak Bank, Airtel Payments Bank, and Axio Pay Later.
2. WHEN a new bank SMS format is identified, THE Pattern_Engine SHALL allow adding a new pattern definition without modifying existing patterns.
3. FOR ALL valid ExtractionResult objects, THE Pretty_Printer SHALL format the result into a string that, when parsed by the Pattern_Engine, produces an equivalent amount value (round-trip property).
4. FOR ALL pattern definitions and any positive amount, constructing an SMS from the pattern template with the amount inserted SHALL result in the Pattern_Engine extracting that exact amount within a tolerance of 0.01.

### Requirement 13: Privacy and Data Security

**User Story:** As a Rokda user, I want my SMS data to remain private and secure on my device, so that no personal financial information is exposed.

#### Acceptance Criteria

1. THE Processing_Pipeline SHALL perform all SMS processing entirely on-device with zero network requests.
2. THE app SHALL encrypt SMS message bodies stored in the SMS_Log using Android Keystore encryption.
3. THE app SHALL not transmit SMS content, extracted amounts, or any financial data to any external server or service.
4. WHILE the app is uninstalled, THE operating system SHALL delete all SMS_Log data along with the app's private storage.

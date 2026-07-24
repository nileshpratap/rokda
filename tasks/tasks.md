# Implementation Plan: SMS Expense Tracking

## Overview

Add automatic expense tracking via SMS to the Rokda Android app. Native Kotlin modules handle SMS reception and NER inference; TypeScript handles classification, pattern matching, queue processing, and transaction integration. All processing is on-device with no network dependency.

## Tasks

- [x] 1. Schema migrations and database repositories
  - [x] 1.1 Add `source` column to existing `transactions` table
    - Add migration in `src/database/schema.ts` to ALTER TABLE transactions ADD COLUMN source TEXT NOT NULL DEFAULT 'manual'
    - Update `transactionRepo.create()` to accept an optional `source` parameter
    - Update the `Transaction` type to include `source: 'manual' | 'sms'`
    - _Requirements: 11.1, 11.2_

  - [x] 1.2 Create `sms_processing_log` table
    - Add CREATE TABLE statement in schema.ts migration
    - Include columns: id (UUID), message_body, message_hash (UNIQUE), sender, processing_comment, amount, arrived_at, processed_at
    - Create indexes on message_hash and arrived_at
    - _Requirements: 7.1_

  - [x] 1.3 Create `sms_settings` table
    - Add CREATE TABLE with columns: id, tracking_enabled, processing_mode, updated_at
    - Default tracking_enabled=0, processing_mode='confirm'
    - _Requirements: 8.4_

  - [x] 1.4 Create `smsLogRepo.ts` repository module
    - Implement: insert(entry), findByHash(hash), purgeOlderThan(days), getRecentFailures(limit)
    - _Requirements: 7.1, 7.4, 7.5, 9.5_

  - [x] 1.5 Create `smsSettingsRepo.ts` repository module
    - Implement: getSettings(), updateTrackingEnabled(bool), updateProcessingMode(mode)
    - _Requirements: 8.1, 8.2, 8.4_

- [x] 2. SMS Permissions Native Module (Kotlin)
  - [x] 2.1 Create `SmsPermissionModule.kt` native module
    - Register as a React Native native module under `com.rokda.sms`
    - Implement `checkSmsPermissions()` → returns {read: boolean, receive: boolean}
    - Implement `requestSmsPermissions()` → triggers Android runtime permission flow, returns result
    - _Requirements: 1.1, 1.6_

  - [x] 2.2 Create `SmsPermissionPackage.kt` to register the module
    - Wire into `MainApplication.kt` packages list
    - _Requirements: 1.1_

  - [x] 2.3 Create TypeScript wrapper `src/sms/SmsPermissionBridge.ts`
    - Typed wrapper around NativeModules.SmsPermissionModule
    - Export functions: checkPermissions(), requestPermissions()
    - _Requirements: 1.1, 1.3, 1.6_

- [x] 3. BroadcastReceiver — Native SMS Listener (Kotlin)
  - [x] 3.1 Create `SmsBroadcastReceiver.kt`
    - Extend BroadcastReceiver, extract SMS body + sender from PDU
    - Emit `onSmsReceived` event via RCTDeviceEventEmitter with {body, sender, timestamp}
    - Register in AndroidManifest.xml with RECEIVE_SMS intent filter
    - _Requirements: 2.1, 2.2, 2.4_

  - [x] 3.2 Create `SmsListenerModule.kt` native module
    - Expose start/stop methods to JS for controlling listener lifecycle
    - Handle errors gracefully, log locally, continue listening
    - _Requirements: 2.5, 9.4_

  - [x] 3.3 Create TypeScript event subscription `src/sms/SmsEventBridge.ts`
    - Subscribe to `onSmsReceived` native event
    - Type the event payload as RawSms interface
    - _Requirements: 2.2_

- [x] 4. SMS Classifier (TypeScript)
  - [x] 4.1 Implement `src/sms/SmsClassifier.ts`
    - Define SmsCategory type: 'debit' | 'credit' | 'otp' | 'promo' | 'unrelated'
    - Implement sender-based filtering (bank sender codes: SBI, HDFC, ICICI, Axis, Kotak, PNB, BOB, IndusInd, Yes Bank, Federal Bank, UPI services)
    - Implement keyword-based classification (debited/debit for debit, credited/received/refund for credit, OTP/verification for otp, offer/discount/cashback for promo)
    - Return 'unrelated' as safe default for unrecognized messages
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_

  - [ ]* 4.2 Write property tests for SmsClassifier (Properties 1, 2, 3)
    - **Property 1: Classification Completeness** — classifySms always returns exactly one valid category, never throws
    - **Property 2: Non-Debit Exclusion** — credit/OTP patterns never classified as debit
    - **Property 3: Unrelated Default Safety** — random gibberish always returns 'unrelated'
    - **Validates: Requirements 3.1, 3.5, 3.6, 3.8**

- [x] 5. Pattern Engine with regex library (TypeScript)
  - [x] 5.1 Create pattern definitions `src/sms/patterns/index.ts`
    - Define PatternDefinition interface with id, bankCode, senderPattern, amountPattern, transactionType, priority
    - Implement 50+ patterns covering SBI, HDFC, ICICI, Axis, Kotak, PNB, BOB, IndusInd, Yes Bank, Federal Bank
    - Cover UPI (GPay, PhonePe, Paytm, BHIM, Amazon Pay), NEFT, IMPS, card swipe, ATM, auto-debit, EMI
    - _Requirements: 5.1_

  - [x] 5.2 Implement `src/sms/PatternEngine.ts`
    - Implement `extractAmount(body, sender): ExtractionResult | null`
    - Try patterns sorted by priority, return first match with confidence ≥ 0.9
    - Handle Indian amount formats: Rs.500, Rs 500.00, INR 1,500.50, ₹2000, Rs.1,23,456.78
    - Implement `parseAmount(amountString): number` helper for Indian number formatting
    - _Requirements: 5.2, 4.1, 4.2, 4.3_

  - [x] 5.3 Implement `src/sms/PrettyPrinter.ts`
    - Format ExtractionResult back to canonical SMS-like string
    - Used for round-trip verification
    - _Requirements: 12.2, 12.3_

  - [ ]* 5.4 Write property tests for PatternEngine (Properties 4, 5, 6, 7, 9, 13, 14)
    - **Property 4: Extracted Amount Positivity** — extracted amount always > 0
    - **Property 5: Amount Format Parsing Round-Trip** — Indian currency formats parse correctly
    - **Property 6: Amount Disambiguation** — debit amount extracted, not noise numbers
    - **Property 7: Confidence Score Invariant** — confidence always in [0.0, 1.0]
    - **Property 9: Pattern Match High Confidence** — regex matches always ≥ 0.9
    - **Property 13: Extraction Result Round-Trip** — prettyPrint → parse yields equivalent amount
    - **Property 14: Pattern Library Correctness** — templates with inserted amounts extract correctly
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 5.2, 5.7, 12.3, 12.4**

- [x] 6. Checkpoint - Ensure classifier and pattern engine tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. NER Native Module with TFLite (Kotlin)
  - [x] 7.1 Create `NerNativeModule.kt`
    - Load TFLite model from `assets/models/sms_ner.tflite` lazily (only on first call)
    - Implement `extractAmount(smsText): Promise<{amount, confidence}>` method
    - Implement 30-second idle timer — unload model from memory after inactivity
    - Enforce ≤50MB RAM, ≤100ms inference constraint
    - Implement `isModelLoaded()` and `releaseModel()` methods
    - _Requirements: 5.4, 5.5, 5.6, 5.7, 5.12_

  - [x] 7.2 Create `NerPackage.kt` and register in MainApplication
    - _Requirements: 5.4_

  - [x] 7.3 Create TypeScript wrapper `src/sms/NerBridge.ts`
    - Typed wrapper: extractAmount(text), isModelLoaded(), releaseModel()
    - Handle native promise rejection gracefully (NER fail → return null)
    - _Requirements: 5.11, 9.3_

- [x] 8. Queue Processor (TypeScript)
  - [x] 8.1 Implement `src/sms/SmsQueue.ts`
    - Sequential processing: one message at a time
    - 50ms delay between messages (burst protection)
    - Expose: enqueue(sms), isProcessing(), getQueueLength()
    - Errors in one message must not block subsequent messages
    - _Requirements: 5.10, 2.5_

  - [ ]* 8.2 Write property test for queue (Property 10)
    - **Property 10: Queue Sequential Processing** — N messages processed one at a time with ≥50ms between completions
    - **Validates: Requirements 5.10**

- [x] 9. SMS Processing Service — wires everything together
  - [x] 9.1 Implement `src/sms/SmsProcessingService.ts`
    - initialize(): subscribe to native onSmsReceived event, start processing
    - shutdown(): unsubscribe, clear queue
    - processMessage(sms): orchestrate full pipeline:
      1. Compute hash, check sms_processing_log for duplicates
      2. If duplicate → discard
      3. Classify via SmsClassifier
      4. If debit → extract via PatternEngine
      5. If no pattern match → delegate to NerBridge
      6. Apply confidence threshold logic (≥0.7 auto, <0.7 force confirm)
      7. Create transaction or prompt for confirmation based on mode
      8. Log to sms_processing_log in all cases
    - _Requirements: 2.2, 3.1, 4.4, 4.5, 5.3, 5.11, 7.2, 7.3, 7.4_

  - [ ]* 9.2 Write property tests for deduplication and logging (Properties 11, 12)
    - **Property 11: Deduplication Idempotency** — same SMS body submitted twice never creates duplicate transaction
    - **Property 12: Processing Log Completeness** — every processed SMS has a log entry with required fields
    - **Validates: Requirements 7.2, 7.3, 7.4**

  - [ ]* 9.3 Write property test for confidence threshold (Property 8)
    - **Property 8: Low Confidence Forces Confirmation** — confidence < 0.7 always flags for confirmation regardless of mode
    - **Validates: Requirements 4.5**

- [x] 10. Transaction integration
  - [x] 10.1 Extend `addTransaction` in budgetStore to accept source parameter
    - Update addTransaction signature: `(amount, description?, source?: 'manual' | 'sms')`
    - Pass source to transactionRepo.create()
    - Existing callers default to 'manual'
    - Trigger widget update (already happens)
    - _Requirements: 6.1, 6.2, 6.3, 11.3_

  - [x] 10.2 Create `src/sms/SmsTransactionCreator.ts`
    - Takes ExtractionResult + classification + RawSms
    - Constructs description from bank name + transaction type
    - Calls budgetStore.addTransaction(amount, description, 'sms')
    - Returns created transaction ID
    - _Requirements: 6.1, 6.5_

- [x] 11. Checkpoint - Ensure full pipeline tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 12. Settings UI for SMS tracking
  - [x] 12.1 Create `src/screens/SmsSettingsScreen.tsx`
    - Toggle: Enable/disable SMS tracking
    - Radio/toggle: Auto_Mode vs Confirm_Mode
    - Permission status indicator with re-request button
    - Show last 100 parsing failures (from smsLogRepo)
    - On enable: check permissions → request if needed → start listener
    - On disable: stop listener, offer to delete SMS log data
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 8.1, 8.2, 8.3, 8.5, 9.5, 10.5_

  - [x] 12.2 Add SMS icon indicator to transaction list items
    - Show a small SMS icon for transactions where source === 'sms'
    - _Requirements: 11.6_

  - [ ]* 12.3 Write unit tests for SmsSettingsScreen
    - Test toggle interactions, permission states, mode switching
    - _Requirements: 8.1, 8.2, 8.3_

- [x] 13. Notifications — confirm mode prompts and failure notifications
  - [x] 13.1 Implement confirmation notification/prompt for Confirm_Mode
    - Show notification with extracted amount + SMS summary
    - User can approve → creates transaction, or dismiss → logs as dismissed
    - _Requirements: 6.4_

  - [x] 13.2 Implement undo notification for Auto_Mode
    - Show brief notification after auto-creating transaction
    - Allow undo within 5 seconds (delete the created transaction)
    - _Requirements: 6.6_

  - [x] 13.3 Implement parse failure notification
    - When extraction fails completely, notify user with sender info + prompt for manual entry
    - _Requirements: 4.7, 9.1, 9.2_

- [x] 14. Encryption for SMS log
  - [x] 14.1 Add encryption methods to NER native module (or separate CryptoModule)
    - Expose encrypt(plaintext) and decrypt(ciphertext) via Android Keystore
    - _Requirements: 10.3_

  - [x] 14.2 Integrate encryption in smsLogRepo
    - Encrypt message_body before writing to SQLite
    - Decrypt when reading for the error log screen
    - _Requirements: 10.3_

- [x] 15. 30-day purge
  - [x] 15.1 Implement purge logic in smsLogRepo
    - DELETE FROM sms_processing_log WHERE arrived_at < datetime('now', '-30 days')
    - Call on app startup (in SmsProcessingService.initialize or schema.ts init)
    - _Requirements: 7.5, 10.2_

- [x] 16. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate the 14 correctness properties defined in the design document
- Native modules (Kotlin) are in `android/app/src/main/java/com/rokda/sms/`
- TypeScript modules are in `src/sms/`
- Test files follow existing project structure: `__tests__/property/` and `__tests__/unit/`

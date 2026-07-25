# Implementation Plan: SMS Expense Tracking

## Overview

Implement automatic SMS-based expense tracking for the Rokda budget app. The system intercepts Android bank SMS, classifies them, extracts debit amounts via a regex Pattern Engine (ported from existing JS scripts in `scripts/sms-extraction/`), and creates transactions through the existing Zustand budget store. An optional on-device LLM fallback handles unknown formats. All processing is offline and privacy-first.

The existing classifier, pattern engine, and amount parser scripts serve as reference implementations to be ported to TypeScript in `src/sms/`.

## Tasks

- [x] 1. Foundation — Types, DB migration, and SMS log repository
  - [x] 1.1 Create `src/sms/types.ts` with all SMS-related type definitions
    - Define RawSms, SmsCategory, ClassificationResult, ExtractionResult, ProcessingResult, PatternDefinition, SmsLogEntry, SmsSettings interfaces
    - _Requirements: 3.1, 4.1, 7.4, 10.1_

  - [x] 1.2 Add database migration for SMS tables and source column
    - Add `source TEXT NOT NULL DEFAULT 'manual'` column to transactions table in `src/database/schema.ts`
    - Create `sms_processing_log` table with id, message_body, message_hash (UNIQUE), sender, processing_status, extracted_amount, confidence, processing_comment, arrived_at, processed_at
    - Create `sms_settings` table with id, tracking_enabled, processing_mode, updated_at
    - Add indexes on message_hash and arrived_at
    - _Requirements: 7.4, 8.2, 10.5, 13.2_

  - [x] 1.3 Implement `src/sms/SmsLogRepo.ts`
    - Implement insertLog, findByHash, purgeOlderThan, computeHash (SHA-256) functions
    - Use existing SQLite database instance from `src/database/schema.ts`
    - Implement 30-day purge logic
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [x]* 1.4 Write unit tests for SmsLogRepo
    - Test insertLog, findByHash, purgeOlderThan, computeHash
    - Test hash uniqueness constraint
    - _Requirements: 7.1, 7.2, 7.3_

- [x] 2. SMS Classification — Port classifier to TypeScript
  - [x] 2.1 Implement `src/sms/SmsClassifier.ts`
    - Port logic from `scripts/sms-extraction/classifier.js` to TypeScript
    - Implement classifySms(body, sender) → ClassificationResult
    - Include all existing patterns: OTP, NOT_DEBITED, PROMO, UPI_LITE_SUMMARY, MANDATE, INTERNAL_TRANSFER, DEBIT_KEYWORDS, CREDIT_KEYWORDS
    - Include bank sender identification (ICICIT, SLCBNK, KOTAKB, AIRBNK, AxioPe, axioFS)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_

  - [ ]* 2.2 Write property test: Classification Completeness (Property 1)
    - **Property 1: Classification Completeness**
    - For any string body and sender, classifySms always returns exactly one category from {debit, credit, otp, promo, unrelated}
    - **Validates: Requirements 3.1**

  - [ ]* 2.3 Write property test: OTP Classification Priority (Property 2)
    - **Property 2: OTP Classification Priority**
    - For any body with 4-8 digit number + OTP/verification keywords, classifier returns 'otp'
    - **Validates: Requirements 3.3**

  - [ ]* 2.4 Write property test: Negation Pattern Exclusion (Property 3)
    - **Property 3: Negation Pattern Exclusion**
    - For any body containing negation phrases, classifier SHALL NOT return 'debit'
    - **Validates: Requirements 3.4**

  - [ ]* 2.5 Write property test: Credit Keyword Classification (Property 4)
    - **Property 4: Credit Keyword Classification**
    - For body with credit keywords and no debit/OTP/negation patterns → returns 'credit'
    - **Validates: Requirements 3.5**

  - [ ]* 2.6 Write property test: Debit Keyword Classification (Property 5)
    - **Property 5: Debit Keyword Classification**
    - For body with debit keywords and no preceding credit/OTP/negation → returns 'debit'
    - **Validates: Requirements 3.6**

  - [ ]* 2.7 Write property test: Keyword Precedence (Property 6)
    - **Property 6: Keyword Precedence**
    - For body with both debit and credit keywords, category matches whichever appears first
    - **Validates: Requirements 3.7**

  - [ ]* 2.8 Write property test: Non-Financial Default (Property 7)
    - **Property 7: Non-Financial Default**
    - For body with no financial keywords → returns 'unrelated'
    - **Validates: Requirements 3.8**

  - [x]* 2.9 Write unit tests for SmsClassifier
    - Test with real SMS samples from corpus per bank
    - Test edge cases: empty body, unicode, sender without bank code
    - _Requirements: 3.1–3.9_

- [x] 3. Amount Parsing — Port parser to TypeScript
  - [x] 3.1 Implement `src/sms/AmountParser.ts`
    - Port logic from `scripts/sms-extraction/amountParser.js` to TypeScript
    - Handle Rs., Rs, INR, ₹ prefixes
    - Handle Indian comma grouping (1,23,456.78)
    - Handle zero-width Unicode characters (Slice uses \u200C)
    - Export parseAmountString(raw: string): number | null
    - _Requirements: 4.2_

  - [ ]* 3.2 Write property test: Amount Parsing Round-Trip (Property 9)
    - **Property 9: Amount Parsing Round-Trip**
    - For any positive N in [0.01, 10_00_000], formatting with random valid prefix + Indian comma grouping + optional zero-width chars, parsing yields N
    - **Validates: Requirements 4.2**

  - [ ]* 3.3 Write unit tests for AmountParser
    - Test edge cases: max amounts, single digit, no decimal, zero-width chars, invalid inputs
    - _Requirements: 4.2_

- [x] 4. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Pattern Engine — Port regex extraction to TypeScript
  - [x] 5.1 Implement `src/sms/PatternEngine.ts` and bank-specific pattern files
    - Port from `scripts/sms-extraction/patternEngine.js`
    - Create `src/sms/patterns/icici.ts`, `slice.ts`, `kotak.ts`, `airtel.ts`, `axio.ts`
    - Implement extractAmount(body, sender) → ExtractionResult | null
    - Implement extractAmountGeneric(body) → ExtractionResult | null
    - Bank-specific matches get confidence 0.95, generic matches get 0.70
    - _Requirements: 4.1, 4.3, 4.4, 12.1, 12.2_

  - [ ]* 5.2 Write property test: Pattern Engine Extraction Validity (Property 8)
    - **Property 8: Pattern Engine Extraction Validity**
    - For any body matching a bank pattern: amount > 0, isFinite, confidence ≥ 0.90, currency = 'INR'
    - **Validates: Requirements 4.1, 4.4**

  - [ ]* 5.3 Write property test: Pattern Template Round-Trip (Property 18)
    - **Property 18: Pattern Template Round-Trip**
    - For any pattern definition + any amount in [0.01, 10_00_000], constructing SMS from template with amount → extracting yields same amount ± 0.01
    - **Validates: Requirements 12.4**

  - [ ]* 5.4 Write unit tests for PatternEngine
    - Test one sample per bank pattern using real SMS from corpus
    - Test generic fallback extraction
    - Test that non-debit amounts (balance, ref numbers) are not extracted
    - _Requirements: 4.1, 4.3, 12.1_

- [x] 6. Validation Layer
  - [x] 6.1 Implement `src/sms/ValidationLayer.ts`
    - Implement validateExtraction(result: ExtractionResult) → ValidationResult
    - Rules: amount > 0, amount ≤ 10_00_000, isFinite(amount), not NaN
    - Return descriptive reason string on failure
    - _Requirements: 4.6, 6.1, 6.2, 6.3_

  - [ ]* 6.2 Write property test: Validation Bounds (Property 10)
    - **Property 10: Validation Bounds**
    - Accept amounts in [0.01, 10_00_000], reject zero, negative, NaN, Infinity, >10_00_000
    - **Validates: Requirements 4.6, 6.1**

  - [ ]* 6.3 Write unit tests for ValidationLayer
    - Test boundary values: 0, 0.01, 10_00_000, 10_00_001, NaN, Infinity, -1
    - _Requirements: 4.6, 6.1, 6.2, 6.3_

- [x] 7. PrettyPrinter and Round-Trip
  - [x] 7.1 Implement `src/sms/PrettyPrinter.ts`
    - Implement prettyPrint(result: ExtractionResult) → string
    - Format ExtractionResult back into canonical SMS-like string for each bank pattern
    - _Requirements: 12.3_

  - [ ]* 7.2 Write property test: PrettyPrinter Round-Trip (Property 17)
    - **Property 17: PrettyPrinter Round-Trip**
    - For valid ExtractionResult, prettyPrint → PatternEngine extract → amount matches ± 0.01
    - **Validates: Requirements 12.3**

- [x] 8. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. SMS Queue — Sequential processing with error isolation
  - [x] 9.1 Implement `src/sms/SmsQueue.ts`
    - Implement FIFO queue that processes one message at a time
    - 50ms minimum delay between consecutive message processing
    - Error in one message does not block subsequent messages
    - Expose enqueue(sms), isProcessing(), getQueueLength(), clear()
    - _Requirements: 11.1, 11.2, 11.3, 11.4_

  - [ ]* 9.2 Write property test: Queue Sequential Processing Without Drops (Property 15)
    - **Property 15: Queue Sequential Processing Without Drops**
    - For N messages enqueued: all processed, one at a time, 50ms delay maintained
    - **Validates: Requirements 11.1, 11.2, 11.3**

  - [ ]* 9.3 Write property test: Queue Error Isolation (Property 16)
    - **Property 16: Queue Error Isolation**
    - If one message throws, remaining messages still get processed
    - **Validates: Requirements 11.4**

  - [ ]* 9.4 Write unit tests for SmsQueue
    - Test empty queue, single message, burst of messages, error in middle
    - _Requirements: 11.1, 11.2, 11.3, 11.4_

- [x] 10. Processing Pipeline — Wire classification, extraction, validation, and creation
  - [x] 10.1 Implement the full processing pipeline in `src/sms/SmsQueue.ts` processMessage handler
    - Dedup check (hash lookup in SmsLogRepo)
    - Classify via SmsClassifier
    - If not debit → log and discard
    - If debit → extract via PatternEngine, fall through to generic if no match
    - Validate extraction via ValidationLayer
    - Route based on confidence + processing mode
    - Auto-create transaction via `useBudgetStore.getState().addTransaction(amount, merchant)` for high confidence + Auto_Mode
    - Queue for user confirmation otherwise
    - Log all outcomes to sms_processing_log
    - _Requirements: 3.9, 4.5, 6.4, 7.1, 7.2, 8.1, 8.2, 8.3, 8.4_

  - [ ]* 10.2 Write property test: Deduplication Idempotency (Property 13)
    - **Property 13: Deduplication Idempotency**
    - Same SMS body submitted twice → at most one transaction + one log entry
    - **Validates: Requirements 7.2, 7.3, 6.4**

  - [ ]* 10.3 Write property test: Processing Log Completeness (Property 14)
    - **Property 14: Processing Log Completeness**
    - Every SMS entering pipeline → record in sms_processing_log with non-null hash, sender, arrived_at
    - **Validates: Requirements 7.4**

  - [ ]* 10.4 Write property test: Low Confidence Forces Confirmation (Property 11)
    - **Property 11: Low Confidence Forces Confirmation**
    - Confidence < 0.70 → always routes to user confirmation regardless of mode
    - **Validates: Requirements 4.5**

  - [ ]* 10.5 Write property test: Confidence-Based Routing (Property 12)
    - **Property 12: Confidence-Based Routing**
    - Confidence ≥ 0.90 + Auto_Mode → auto-create; Confirm_Mode → always confirm
    - **Validates: Requirements 8.3, 8.4**

- [x] 11. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 12. Android Native — BroadcastReceiver and SmsModule
  - [x] 12.1 Create `android/app/src/main/java/com/rokda/sms/SmsBroadcastReceiver.kt`
    - Listen for SMS_RECEIVED broadcast
    - Extract sender, body, timestamp from PDU
    - Check if tracking enabled via SharedPreferences
    - Emit to JS via RCTDeviceEventEmitter("onSmsReceived", {body, sender, timestamp})
    - Return immediately — no parsing in native layer
    - Handle JS layer unreachable gracefully (try/catch, no crash)
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

  - [x] 12.2 Create `android/app/src/main/java/com/rokda/sms/SmsModule.kt` and `SmsPackage.kt`
    - Expose checkSmsPermissions() and requestSmsPermissions() to JS
    - Expose setTrackingEnabled(enabled: Boolean) to update SharedPreferences
    - Register in SmsPackage, add to MainApplication packages list
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 12.3 Register SMS permission in AndroidManifest.xml
    - Add `<uses-permission android:name="android.permission.RECEIVE_SMS" />`
    - Add `<uses-permission android:name="android.permission.READ_SMS" />`
    - Register SmsBroadcastReceiver with intent-filter for SMS_RECEIVED
    - _Requirements: 2.1_

- [x] 13. SMS Listener and Settings Store
  - [x] 13.1 Implement `src/sms/SmsListener.ts`
    - Subscribe to "onSmsReceived" native event via DeviceEventEmitter
    - Enqueue received SMS into SmsQueue
    - Expose start(), stop(), isListening()
    - Respect tracking enabled state from SmsSettingsStore
    - _Requirements: 1.1, 10.3, 10.4_

  - [x] 13.2 Implement `src/sms/SmsSettingsStore.ts`
    - Zustand store for SMS settings (trackingEnabled, processingMode, permissionStatus)
    - Persist to sms_settings SQLite table
    - Expose setTrackingEnabled, setProcessingMode, loadSettings
    - Call NativeModules.SmsModule.setTrackingEnabled on toggle
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_

- [x] 14. User Confirmation UI
  - [x] 14.1 Implement `src/screens/PendingTransactionsScreen.tsx`
    - Display pending transactions as confirmation cards
    - Each card shows: extracted amount, merchant, bank, transaction type
    - Confirm button → create transaction via budget store
    - Edit button → allow amount/description modification then create
    - Dismiss button → mark as ignored in sms_processing_log
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [x] 14.2 Integrate SMS settings into existing `src/screens/SettingsScreen.tsx`
    - Add SMS tracking toggle
    - Add Auto_Mode / Confirm_Mode selector
    - Add permission status indicator
    - Add permission request button
    - Wire to SmsSettingsStore and NativeModules.SmsModule
    - _Requirements: 2.2, 2.4, 10.1, 10.2_

  - [x] 14.3 Add navigation to PendingTransactionsScreen
    - Register in React Navigation stack
    - Add entry point from HomeScreen or Settings
    - _Requirements: 9.1_

- [x] 15. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 16. LLM Fallback (Optional)
  - [ ]* 16.1 Create `android/app/src/main/java/com/rokda/sms/LlmModule.kt`
    - Wrap llama.cpp for Qwen2.5-1.5B-Instruct GGUF model
    - Expose loadModel(), unloadModel(), isLoaded(), generate(prompt, maxTokens) to JS
    - Register in SmsPackage
    - _Requirements: 5.2, 5.5, 5.6_

  - [ ]* 16.2 Implement `src/sms/LlmFallback.ts` with ModelManager
    - Lazy load model on first need via NativeModules.LlmModule.loadModel()
    - 5-minute idle timer → unload model from memory
    - Build extraction prompt (temperature 0, max 100 tokens, JSON-only output)
    - Parse LLM JSON response into ExtractionResult with confidence 0.75
    - Handle load failures and runtime errors gracefully (log, continue)
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8_

  - [x]* 16.3 Wire LLM fallback into processing pipeline
    - After PatternEngine returns null → delegate to LlmFallback.extractWithLlm()
    - Pass result through same ValidationLayer
    - _Requirements: 5.1, 5.7_

  - [ ]* 16.4 Write unit tests for LlmFallback
    - Mock NativeModules.LlmModule
    - Test valid JSON response, invalid JSON, timeout, load failure
    - Test idle unload timer
    - _Requirements: 5.2, 5.3, 5.4, 5.8_

- [x] 17. Polish — Purge, encryption, and lifecycle
  - [x] 17.1 Implement 30-day log purge on app startup
    - Call SmsLogRepo.purgeOlderThan(30) during app initialization
    - _Requirements: 7.5_

  - [x] 17.2 Add encryption for SMS message bodies in sms_processing_log
    - Use Android Keystore for encryption key
    - Encrypt message_body before storage, decrypt on read
    - Graceful fallback if Keystore unavailable (store unencrypted + log warning)
    - _Requirements: 13.1, 13.2, 13.3_

  - [x] 17.3 Wire SmsListener start/stop into app lifecycle
    - Start listener on app launch if tracking enabled + permissions granted
    - Stop listener when tracking disabled
    - Handle permission revocation at runtime
    - _Requirements: 1.1, 2.3, 10.3, 10.4_

- [x] 18. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- The LLM fallback (task 16) is entirely optional — the regex engine covers 99%+ of real SMS
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate the 18 correctness properties defined in the design document
- Existing scripts in `scripts/sms-extraction/` serve as reference implementations for porting
- All SMS transactions flow through the existing `addTransaction()` — no parallel write paths

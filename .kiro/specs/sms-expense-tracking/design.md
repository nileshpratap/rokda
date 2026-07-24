# Design Document: SMS Expense Tracking

## Overview

This feature adds automatic expense tracking by intercepting incoming bank/payment SMS messages on Android, classifying them, extracting debit amounts using a hybrid approach (regex Pattern Engine + on-device LLM fallback), and creating transactions through the existing Rokda budget system. All processing is fully offline and privacy-first.

The system integrates with the existing SQLite database, Zustand store, and homescreen widget — SMS-created transactions flow through the same `addTransaction()` path as manual entries, ensuring automatic daily balance recalculation and widget updates.

### Key Design Decisions

1. **Hybrid extraction**: Regex Pattern Engine for known formats (0.95 confidence, <5ms) with Qwen2.5-1.5B LLM fallback for unknown formats (0.75 confidence, <500ms). This gives immediate coverage for 99%+ of real SMS while remaining extensible.
2. **Same transaction path**: SMS transactions call the existing `useBudgetStore.addTransaction()` — no parallel write paths, no budget engine modifications.
3. **Confidence-based routing**: High confidence (≥0.90) auto-creates in Auto_Mode; low confidence (<0.70) always requires user confirmation regardless of mode.
4. **Sequential queue**: One message at a time with 50ms inter-message delay prevents CPU spikes during burst scenarios (e.g., phone turned on after flight mode).
5. **SHA-256 deduplication**: Hash of SMS body checked before any processing, preventing duplicate transactions reliably.

## Architecture

```mermaid
flowchart TD
    SMS[Incoming SMS] --> BR[BroadcastReceiver<br/>Kotlin Native]
    BR -->|RCTDeviceEventEmitter| SL[SmsListener<br/>JS Layer]
    SL --> Q[SmsQueue<br/>Sequential + 50ms delay]
    Q --> DEDUP{Dedup Check<br/>SHA-256 hash}
    DEDUP -->|Duplicate| DROP[Discard silently]
    DEDUP -->|New| CLASS[SmsClassifier]
    CLASS -->|debit| PE[PatternEngine<br/>Bank-specific regex]
    CLASS -->|credit/otp/promo/unrelated| LOG[Log & Discard]
    PE -->|Match: confidence ≥0.90| VAL[ValidationLayer]
    PE -->|No Match| LLM[LLM Fallback<br/>Qwen2.5-1.5B]
    LLM -->|Valid JSON: confidence 0.75| VAL
    LLM -->|Fail/Invalid| FAIL[Log failure]
    VAL -->|Pass| ROUTE{Confidence Router}
    VAL -->|Fail| REJECT[Log rejection reason]
    ROUTE -->|≥0.90 + Auto_Mode| CREATE[addTransaction]
    ROUTE -->|≥0.70 + Auto_Mode| CREATE
    ROUTE -->|<0.70 OR Confirm_Mode| CONFIRM[User Confirmation UI]
    CONFIRM -->|Approve/Edit| CREATE
    CONFIRM -->|Dismiss| IGNORE[Log as ignored]
    CREATE --> STORE[Zustand + SQLite + Widget auto-update]
```

### Layer Boundaries

| Layer | Technology | Responsibility |
|-------|-----------|----------------|
| SMS Reception | Kotlin BroadcastReceiver | Intercept SMS, emit to JS via RCTDeviceEventEmitter |
| Event Listener | TypeScript | Subscribe to native events, enqueue messages |
| Processing Queue | TypeScript | Sequential FIFO processing, 50ms delay, error isolation |
| Classification | TypeScript | Sender filtering, keyword matching, category assignment |
| Pattern Engine | TypeScript | Regex-based amount extraction from known bank formats |
| LLM Fallback | Kotlin + llama.cpp | On-device inference for unknown formats |
| Validation | TypeScript | Amount bounds, type check, dedup hash verification |
| Transaction Creation | TypeScript (existing Zustand store) | `addTransaction()` → SQLite + widget |
| Persistence | SQLite (existing + 2 new tables) | Transactions, sms_processing_log, sms_settings |

### Native ↔ JS Communication

Uses the same `RCTDeviceEventEmitter` pattern as the existing `WidgetModule`:

1. **Native → JS** (SMS received): `RCTDeviceEventEmitter.emit("onSmsReceived", {body, sender, timestamp})`
2. **JS → Native** (LLM inference): `NativeModules.LlmModule.generate(prompt): Promise<string>`
3. **JS → Native** (LLM lifecycle): `NativeModules.LlmModule.loadModel()`, `unloadModel()`, `isLoaded()`
4. **JS → Native** (Permissions): `NativeModules.SmsModule.checkPermissions()`, `requestPermissions()`

## Components and Interfaces

### 1. SmsBroadcastReceiver (Kotlin)

```kotlin
// android/app/src/main/java/com/rokda/sms/SmsBroadcastReceiver.kt
class SmsBroadcastReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        // Extract body, sender, timestamp from PDU
        // Check if tracking enabled (shared prefs)
        // Emit to JS via RCTDeviceEventEmitter
        // Return immediately — no parsing in native layer
    }
}
```

### 2. SmsModule (Kotlin)

```kotlin
// android/app/src/main/java/com/rokda/sms/SmsModule.kt
interface SmsModule {
    fun checkSmsPermissions(): Promise<PermissionStatus>
    fun requestSmsPermissions(): Promise<PermissionStatus>
    fun setTrackingEnabled(enabled: Boolean)
}
```

### 3. LlmModule (Kotlin)

```kotlin
// android/app/src/main/java/com/rokda/sms/LlmModule.kt
// Wraps llama.cpp for Qwen2.5-1.5B-Instruct GGUF
interface LlmModule {
    fun loadModel(): Promise<Boolean>       // Lazy load
    fun unloadModel(): Promise<void>        // Explicit unload
    fun isLoaded(): Promise<Boolean>
    fun generate(prompt: String, maxTokens: Int): Promise<String>
}
```

### 4. SmsListener (TypeScript)

```typescript
// src/sms/SmsListener.ts
import { DeviceEventEmitter } from 'react-native';

interface SmsListener {
  start(): void;           // Subscribe to "onSmsReceived" event
  stop(): void;            // Unsubscribe
  isListening(): boolean;
}
```

### 5. SmsQueue (TypeScript)

```typescript
// src/sms/SmsQueue.ts
interface SmsQueue {
  enqueue(sms: RawSms): void;
  isProcessing(): boolean;
  getQueueLength(): number;
  clear(): void;
}

// Invariant: processes one message at a time, 50ms delay between completions
```

### 6. SmsClassifier (TypeScript)

```typescript
// src/sms/SmsClassifier.ts
type SmsCategory = 'debit' | 'credit' | 'otp' | 'promo' | 'unrelated';

interface ClassificationResult {
  category: SmsCategory;
  bankName?: string;
}

function classifySms(body: string, sender: string): ClassificationResult;
```

### 7. PatternEngine (TypeScript)

```typescript
// src/sms/PatternEngine.ts
interface ExtractionResult {
  amount: number;
  confidence: number;       // 0.90–0.95 for regex matches
  currency: string;         // 'INR'
  bankName: string;
  merchant: string;
  transactionType: string;
  rawMatch: string;
}

interface PatternDefinition {
  id: string;
  bankName: string;
  senderPattern: RegExp;
  amountPattern: RegExp;
  merchantPattern?: RegExp;
  transactionType: string;
  priority: number;
}

function extractAmount(body: string, sender: string): ExtractionResult | null;
function extractAmountGeneric(body: string): ExtractionResult | null;
```

### 8. AmountParser (TypeScript)

```typescript
// src/sms/AmountParser.ts
// Handles Rs., INR, ₹ prefixes, Indian comma grouping, zero-width chars
function parseAmountString(raw: string): number | null;
```

### 9. LlmFallback (TypeScript)

```typescript
// src/sms/LlmFallback.ts
interface LlmExtractionResult {
  is_transaction: boolean;
  type: 'debit' | 'credit' | null;
  amount: number | null;
  merchant: string | null;
  bank: string | null;
}

interface ModelManager {
  loadIfNeeded(): Promise<void>;
  unloadIfIdle(): void;         // Called on 5-min timer
  generate(prompt: string): Promise<string>;
  isLoaded(): boolean;
}

function extractWithLlm(body: string): Promise<ExtractionResult | null>;
```

### 10. ValidationLayer (TypeScript)

```typescript
// src/sms/ValidationLayer.ts
interface ValidationResult {
  valid: boolean;
  reason?: string;          // Failure reason if invalid
}

function validateExtraction(result: ExtractionResult): ValidationResult;
// Rules: amount > 0, amount <= 10_00_000, isFinite, type === 'debit'
```

### 11. PrettyPrinter (TypeScript)

```typescript
// src/sms/PrettyPrinter.ts
// Formats ExtractionResult back to canonical SMS-like string for round-trip testing
function prettyPrint(result: ExtractionResult): string;
```

### 12. SmsLogRepo (TypeScript)

```typescript
// src/sms/SmsLogRepo.ts
interface SmsLogEntry {
  id: string;
  messageBody: string;
  messageHash: string;
  sender: string;
  processingStatus: 'pending' | 'parsed' | 'failed' | 'ignored';
  extractedAmount: number | null;
  confidence: number | null;
  processingComment: string | null;
  arrivedAt: string;
  processedAt: string | null;
}

function insertLog(entry: Omit<SmsLogEntry, 'id'>): Promise<string>;
function findByHash(hash: string): Promise<SmsLogEntry | null>;
function purgeOlderThan(days: number): Promise<number>;
function computeHash(body: string): string;  // SHA-256
```

### 13. SmsSettingsStore (Zustand)

```typescript
// src/sms/SmsSettingsStore.ts
interface SmsSettings {
  trackingEnabled: boolean;
  processingMode: 'auto' | 'confirm';
  permissionStatus: 'granted' | 'denied' | 'not_requested';
}

interface SmsSettingsActions {
  setTrackingEnabled(enabled: boolean): Promise<void>;
  setProcessingMode(mode: 'auto' | 'confirm'): Promise<void>;
  loadSettings(): Promise<void>;
}
```

## Data Models

### Schema Migration: Add `source` column to existing transactions table

```sql
ALTER TABLE transactions ADD COLUMN source TEXT NOT NULL DEFAULT 'manual';
-- Values: 'manual' | 'sms'
```

### New Table: sms_processing_log

```sql
CREATE TABLE IF NOT EXISTS sms_processing_log (
  id TEXT PRIMARY KEY,
  message_body TEXT NOT NULL,
  message_hash TEXT NOT NULL UNIQUE,
  sender TEXT NOT NULL,
  processing_status TEXT NOT NULL DEFAULT 'pending',
  extracted_amount REAL,
  confidence REAL,
  processing_comment TEXT,
  arrived_at TEXT NOT NULL,
  processed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_sms_log_hash ON sms_processing_log(message_hash);
CREATE INDEX IF NOT EXISTS idx_sms_log_arrived ON sms_processing_log(arrived_at);
```

`processing_status` values: `pending | parsed | failed | ignored`

### New Table: sms_settings

```sql
CREATE TABLE IF NOT EXISTS sms_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  tracking_enabled INTEGER NOT NULL DEFAULT 0,
  processing_mode TEXT NOT NULL DEFAULT 'confirm',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### TypeScript Types

```typescript
// src/sms/types.ts
export interface RawSms {
  body: string;
  sender: string;
  timestamp: number;
}

export type SmsCategory = 'debit' | 'credit' | 'otp' | 'promo' | 'unrelated';

export interface ClassificationResult {
  category: SmsCategory;
  bankName?: string;
}

export interface ExtractionResult {
  amount: number;
  confidence: number;
  currency: string;
  bankName: string;
  merchant: string;
  transactionType: string;
  rawMatch: string;
}

export interface ProcessingResult {
  status: 'transaction_created' | 'needs_confirmation' | 'discarded' | 'failed';
  amount?: number;
  confidence?: number;
  classification?: SmsCategory;
  transactionId?: string;
  reason?: string;
}
```

### Confidence Assignment

| Source | Confidence | Auto_Mode Behavior |
|--------|-----------|-------------------|
| PatternEngine bank-specific match | 0.95 | Auto-create |
| PatternEngine generic match | 0.70 | Auto-create |
| LLM Fallback valid extraction | 0.75 | Auto-create |
| LLM Fallback partial/uncertain | 0.50 | Force confirmation |
| Extraction failure | — | Discard + log |

### Processing Mode Behavior

| Confidence | Auto_Mode | Confirm_Mode |
|-----------|-----------|-------------|
| ≥ 0.90 | Auto-create transaction | Show confirmation UI |
| 0.70–0.89 | Auto-create transaction | Show confirmation UI |
| < 0.70 | Force confirmation UI | Show confirmation UI |


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Classification Completeness

*For any* SMS message (any string body and any string sender), the `classifySms` function SHALL return exactly one category from the set {debit, credit, otp, promo, unrelated}. The function must be total — it never throws, never returns undefined, and always returns a value from the valid set.

**Validates: Requirements 3.1**

### Property 2: OTP Classification Priority

*For any* SMS body containing a 4-8 digit number adjacent to the keywords "OTP", "verification", or "one time" (regardless of surrounding text content), the classifier SHALL return category 'otp'.

**Validates: Requirements 3.3**

### Property 3: Negation Pattern Exclusion

*For any* SMS body containing the phrases "not debited", "will be debited", "was not completed", "could not be completed", or "declined" (even if debit keywords are also present), the classifier SHALL NOT return category 'debit'.

**Validates: Requirements 3.4**

### Property 4: Credit Keyword Classification

*For any* SMS body that contains at least one credit keyword ("credited", "received", "refund", "cashback") and does NOT contain any debit keywords or OTP patterns or negation patterns, the classifier SHALL return category 'credit'.

**Validates: Requirements 3.5**

### Property 5: Debit Keyword Classification

*For any* SMS body that contains at least one debit keyword ("debited", "sent from", "spent", "paid", "purchase", "withdraw") and does NOT contain any credit keywords preceding it, OTP patterns, or negation patterns, the classifier SHALL return category 'debit'.

**Validates: Requirements 3.6**

### Property 6: Keyword Precedence

*For any* SMS body containing both a debit keyword and a credit keyword, the classifier SHALL assign the category corresponding to whichever keyword type appears at the earlier string index.

**Validates: Requirements 3.7**

### Property 7: Non-Financial Default

*For any* string that contains no financial keywords (no debit keywords, no credit keywords, no OTP patterns, no currency amounts), the classifier SHALL return category 'unrelated'.

**Validates: Requirements 3.8**

### Property 8: Pattern Engine Extraction Validity

*For any* SMS body that matches a bank-specific pattern in the Pattern Engine, the extraction result SHALL have: (a) amount > 0, (b) amount is finite, (c) confidence ≥ 0.90, and (d) currency = 'INR'.

**Validates: Requirements 4.1, 4.4**

### Property 9: Amount Parsing Round-Trip

*For any* positive finite number N (where 0.01 ≤ N ≤ 10,00,000), formatting N in any valid Indian currency notation (random choice of "Rs.", "Rs", "INR", "₹" prefix, with proper Indian comma grouping and optional zero-width characters) and parsing it with `parseAmountString` SHALL yield a value equal to N.

**Validates: Requirements 4.2**

### Property 10: Validation Bounds

*For any* ExtractionResult, the Validation Layer SHALL accept it if and only if: the amount is a positive finite number in the range [0.01, 10,00,000]. Amounts that are zero, negative, NaN, Infinity, or exceed 10,00,000 SHALL be rejected with a descriptive reason.

**Validates: Requirements 4.6, 6.1**

### Property 11: Low Confidence Forces Confirmation

*For any* ExtractionResult with confidence strictly less than 0.70, the processing pipeline SHALL route it to user confirmation, regardless of whether the user is in Auto_Mode or Confirm_Mode.

**Validates: Requirements 4.5**

### Property 12: Confidence-Based Routing

*For any* validated ExtractionResult with confidence ≥ 0.90 in Auto_Mode, the pipeline SHALL auto-create a transaction without user confirmation. *For any* validated ExtractionResult (regardless of confidence) in Confirm_Mode, the pipeline SHALL require user approval before creating a transaction.

**Validates: Requirements 8.3, 8.4**

### Property 13: Deduplication Idempotency

*For any* SMS message body, if it is submitted to the processing pipeline twice (identical body content), the pipeline SHALL create at most one transaction and at most one log entry. The second submission SHALL be discarded without further processing.

**Validates: Requirements 7.2, 7.3, 6.4**

### Property 14: Processing Log Completeness

*For any* SMS message that enters the processing pipeline (regardless of whether it results in a transaction, rejection, or failure), a corresponding record SHALL exist in the sms_processing_log table with non-null message_hash, sender, and arrived_at fields.

**Validates: Requirements 7.4**

### Property 15: Queue Sequential Processing Without Drops

*For any* sequence of N SMS messages enqueued simultaneously, the queue SHALL: (a) process all N messages (no drops), (b) process them one at a time with no concurrent execution, and (c) maintain a minimum 50ms delay between consecutive processing completions and starts.

**Validates: Requirements 11.1, 11.2, 11.3**

### Property 16: Queue Error Isolation

*For any* sequence of SMS messages where one message causes a processing error (throws an exception), the queue SHALL continue processing all remaining messages in the sequence. A single failure SHALL NOT block or prevent subsequent messages from being processed.

**Validates: Requirements 11.4**

### Property 17: PrettyPrinter Round-Trip

*For any* valid ExtractionResult (positive amount, non-empty bankName and transactionType), formatting it with `prettyPrint` and then parsing the output string with the Pattern Engine SHALL produce an ExtractionResult with an amount value equal to the original within a tolerance of 0.01.

**Validates: Requirements 12.3**

### Property 18: Pattern Template Round-Trip

*For any* pattern definition in the Pattern Engine's library and *for any* positive amount (0.01 ≤ amount ≤ 10,00,000), constructing an SMS string from that pattern's template with the amount inserted SHALL result in the Pattern Engine extracting that exact amount within a tolerance of 0.01.

**Validates: Requirements 12.4**

## Error Handling

| Scenario | Handling | User Impact |
|----------|----------|-------------|
| SMS permission denied | Feature disabled gracefully, manual entry works | Info message in Settings |
| SMS permission revoked at runtime | SmsListener stops, status indicator updated | Notification shown |
| PatternEngine: no match | Delegate to LLM Fallback | Transparent, slightly higher latency |
| LLM: fails to load | Log error, skip LLM for this message, continue queue | Message logged as failed |
| LLM: runtime error during inference | Catch, log, continue with next message | No crash, failure logged |
| LLM: invalid JSON response | Parse error caught, treat as extraction failure | Same as no match |
| Extraction: confidence < 0.70 | Force user confirmation regardless of mode | Confirmation card shown |
| Validation: amount out of bounds | Reject extraction, log descriptive reason | No transaction, logged |
| Validation: duplicate hash | Discard silently | No impact (expected for re-delivered SMS) |
| Queue: message processing throws | Catch, log error, continue with next message | One SMS missed, rest processed |
| Queue: burst of 50+ messages | All enqueued, processed sequentially with 50ms delay | Brief processing delay, no loss |
| SQLite write failure | Retry once, then log error | Notification of failure |
| Encryption: Android Keystore unavailable | Store with encryption flag = false, log warning | Data stored unencrypted |
| JS bridge unreachable from native | BroadcastReceiver drops message silently | SMS lost (phone was off) |
| App killed by OS | Queue lost in memory | Missed SMS while killed |

### Error Propagation Strategy

- Native layer errors (BroadcastReceiver, LLM module) caught in Kotlin, communicated to JS via rejected Promises or error events
- JS layer errors caught per-message in queue processor — one message failure never blocks the queue
- All processing errors logged to sms_processing_log with `processing_status = 'failed'` and descriptive `processing_comment`
- Critical failures (listener death, persistent LLM failures) update the SmsSettingsStore so UI can reflect status

## Testing Strategy

### Property-Based Tests (fast-check)

The project already has `fast-check@^3.19.0` as a devDependency and a `__tests__/property/` directory. All 18 correctness properties will be implemented as property-based tests.

**Configuration:**
- Minimum 100 iterations per property (fast-check default)
- Each test tagged with: `Feature: sms-expense-tracking, Property {N}: {title}`
- Test file: `__tests__/property/smsProcessing.property.test.ts`

**Generators needed:**
- Random SMS bodies (template-based with injected keywords + noise)
- Random positive amounts in Indian currency format (various prefix/comma/zero-width combinations)
- Random sender addresses (with/without bank codes)
- Random ExtractionResult objects (valid and invalid)
- Random queue burst sizes (1-100 messages)

### Unit Tests (Jest)

Focus on specific examples and edge cases that complement properties:

| Test File | Coverage |
|-----------|----------|
| `smsClassifier.test.ts` | Real SMS samples per bank, edge cases (empty body, unicode) |
| `patternEngine.test.ts` | One sample per bank pattern, generic fallback examples |
| `amountParser.test.ts` | Edge cases: max amounts, single digit, no decimal, zero-width chars |
| `validationLayer.test.ts` | Boundary values: 0, 0.01, 10_00_000, 10_00_001, NaN, Infinity |
| `smsQueue.test.ts` | Empty queue, single message, error in middle of batch |
| `smsLogRepo.test.ts` | CRUD operations, purge behavior, hash collision (impossible but tested) |
| `llmFallback.test.ts` | Mock LLM responses: valid JSON, invalid JSON, timeout, load failure |

### Integration Tests

| Test File | Coverage |
|-----------|----------|
| `smsEndToEnd.test.ts` | Full pipeline: SMS → classification → extraction → transaction creation |
| `smsDedup.test.ts` | Duplicate detection across pipeline restarts |
| `smsSettings.test.ts` | Settings persistence round-trip, mode switching behavior |

### Test Organization

```
__tests__/
├── property/
│   └── smsProcessing.property.test.ts    # All 18 correctness properties
├── unit/
│   ├── smsClassifier.test.ts
│   ├── patternEngine.test.ts
│   ├── amountParser.test.ts
│   ├── validationLayer.test.ts
│   ├── smsQueue.test.ts
│   ├── smsLogRepo.test.ts
│   └── llmFallback.test.ts
└── integration/
    ├── smsEndToEnd.test.ts
    ├── smsDedup.test.ts
    └── smsSettings.test.ts
```

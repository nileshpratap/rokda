# Design Document: SMS Expense Tracking

## Overview

This feature adds automatic expense tracking by intercepting incoming bank/payment SMS messages on Android, classifying them, extracting debit amounts, and creating transactions in the existing Rokda system. The architecture uses a hybrid parsing approach: a regex Pattern Engine handles known SMS formats (90%+ coverage), with an on-device NER model as fallback for unfamiliar formats. All processing is on-device, privacy-first, with no network dependency.

The system integrates with the existing SQLite database, Zustand store, and homescreen widget — SMS-created transactions flow through the same `addTransaction` path as manual entries.

## Architecture

```mermaid
flowchart TD
    SMS[Incoming SMS] --> BR[BroadcastReceiver<br/>Native Android]
    BR --> DEDUP{Hash Check<br/>sms_processing_log}
    DEDUP -->|Duplicate| DROP[Discard]
    DEDUP -->|New| QUEUE[Processing Queue]
    QUEUE --> CLASS[SMS Classifier<br/>Sender Filter + Keywords]
    CLASS -->|Debit_SMS| PE[Pattern Engine<br/>Regex Library]
    CLASS -->|Other| LOG[Log & Discard]
    PE -->|Match ≥0.9| TX[Create Transaction]
    PE -->|No Match| NER[On-Device NER<br/>TFLite ~5MB]
    NER -->|Score ≥0.7| TX
    NER -->|Score <0.7| CONFIRM[Force User Confirmation]
    NER -->|Fail| NOTIFY[Notify User for Manual Entry]
    TX --> MODE{User Mode?}
    MODE -->|Auto_Mode| STORE[addTransaction → Zustand + SQLite + Widget]
    MODE -->|Confirm_Mode| PROMPT[Show Confirmation Prompt]
    PROMPT -->|Approved| STORE
    PROMPT -->|Dismissed| LOG2[Log Dismissed]
```

### Layer Boundaries

| Layer | Technology | Responsibility |
|-------|-----------|----------------|
| SMS Reception | Native Android (Kotlin) BroadcastReceiver | Intercept SMS, emit to JS via RCTDeviceEventEmitter |
| Processing Queue | TypeScript (React Native JS) | Deduplication, sequential queue, burst control |
| Classification | TypeScript | Sender filtering, keyword matching, category assignment |
| Pattern Engine | TypeScript | Regex-based amount extraction from known formats |
| NER Fallback | Native Android (Kotlin) + TFLite | On-device inference for unknown formats |
| Transaction Integration | TypeScript (existing Zustand store) | Create transaction, update widget |
| Persistence | SQLite (existing + new tables) | Transactions, sms_processing_log, preferences |

### Native ↔ JS Communication

The SMS BroadcastReceiver runs in the native Android layer. It communicates with React Native JS using the same pattern as the existing `WidgetModule`:

1. **Native → JS (SMS received):** `RCTDeviceEventEmitter.emit("onSmsReceived", {body, sender, timestamp})`
2. **JS → Native (NER inference):** `NativeModules.SmsNerModule.extractAmount(smsText): Promise<{amount, confidence}>`
3. **JS → Native (Permissions):** `NativeModules.SmsPermissionModule.checkPermissions(): Promise<{read, receive}>`

## Components and Interfaces

### 1. SmsBroadcastReceiver (Native Android - Kotlin)

```kotlin
// android/app/src/main/java/com/rokda/sms/SmsBroadcastReceiver.kt
class SmsBroadcastReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        // Extract SMS body and sender from PDU
        // Emit event to JS layer via RCTDeviceEventEmitter
    }
}
```

### 2. SmsNativeModule (Native Android - Kotlin)

```kotlin
// Exposes NER model to JS and manages SMS permissions
interface SmsNativeModule {
    fun checkSmsPermissions(): Promise<PermissionStatus>
    fun requestSmsPermissions(): Promise<PermissionStatus>
}
```

### 3. NerNativeModule (Native Android - Kotlin)

```kotlin
// Manages TFLite NER model lifecycle (lazy load, 30s idle release)
interface NerNativeModule {
    fun extractAmount(smsText: String): Promise<NerResult>
    fun isModelLoaded(): Promise<Boolean>
    fun releaseModel(): Promise<void>
}
```

### 4. SmsProcessingService (TypeScript - JS Layer)

```typescript
// src/sms/SmsProcessingService.ts
interface SmsProcessingService {
  initialize(): void;           // Subscribe to native SMS events
  shutdown(): void;             // Unsubscribe, clear queue
  processMessage(sms: RawSms): Promise<ProcessingResult>;
}

interface RawSms {
  body: string;
  sender: string;
  timestamp: number;
}

interface ProcessingResult {
  status: 'transaction_created' | 'needs_confirmation' | 'discarded' | 'parse_failed';
  amount?: number;
  confidence?: number;
  classification?: SmsCategory;
  transactionId?: string;
}
```

### 5. SmsQueue (TypeScript)

```typescript
// src/sms/SmsQueue.ts
interface SmsQueue {
  enqueue(sms: RawSms): void;
  isProcessing(): boolean;
  getQueueLength(): number;
}
// Processes one message at a time with 50ms delay between items
```

### 6. SmsClassifier (TypeScript)

```typescript
// src/sms/SmsClassifier.ts
type SmsCategory = 'debit' | 'credit' | 'otp' | 'promo' | 'unrelated';

interface ClassificationResult {
  category: SmsCategory;
  bankName?: string;
  transactionType?: string; // 'upi' | 'neft' | 'imps' | 'card' | 'atm' | 'auto_debit' | 'emi'
}

function classifySms(body: string, sender: string): ClassificationResult;
```

### 7. PatternEngine (TypeScript)

```typescript
// src/sms/PatternEngine.ts
interface ExtractionResult {
  amount: number;
  confidence: number;         // 0.9+ for regex matches
  currency: string;           // 'INR'
  bankName: string;
  transactionType: string;
  rawMatch: string;           // The substring that matched
}

interface PatternDefinition {
  id: string;
  bankCode: string;           // 'SBI', 'HDFC', etc.
  senderPattern: RegExp;      // Matches sender address
  amountPattern: RegExp;      // Captures amount group
  transactionType: string;
  priority: number;           // Higher priority patterns tried first
}

function extractAmount(body: string, sender: string): ExtractionResult | null;
```

### 8. PrettyPrinter (TypeScript)

```typescript
// src/sms/PrettyPrinter.ts
// Formats ExtractionResult back to canonical SMS-like string (for round-trip testing)
function prettyPrint(result: ExtractionResult): string;
```

### 9. SmsSettingsStore (Zustand slice or separate store)

```typescript
// src/sms/SmsSettingsStore.ts
interface SmsSettings {
  smsTrackingEnabled: boolean;
  processingMode: 'auto' | 'confirm';
  permissionsGranted: boolean;
}
```

## Data Models

### Schema Migration: Add `source` column to transactions

```sql
ALTER TABLE transactions ADD COLUMN source TEXT NOT NULL DEFAULT 'manual';
-- Values: 'manual' | 'sms'
```

### New Table: sms_processing_log

```sql
CREATE TABLE IF NOT EXISTS sms_processing_log (
  id TEXT PRIMARY KEY,                    -- UUID
  message_body TEXT NOT NULL,             -- Full SMS text (encrypted at rest)
  message_hash TEXT NOT NULL UNIQUE,      -- SHA-256 of body for dedup
  sender TEXT NOT NULL,                   -- Sender address
  processing_comment TEXT,                -- Classification result + outcome
  amount REAL,                            -- Extracted amount (NULL if not debit)
  arrived_at TEXT NOT NULL,               -- ISO timestamp when received
  processed_at TEXT NOT NULL              -- ISO timestamp when processing completed
);

CREATE INDEX IF NOT EXISTS idx_sms_log_hash ON sms_processing_log(message_hash);
CREATE INDEX IF NOT EXISTS idx_sms_log_arrived ON sms_processing_log(arrived_at);
```

### New Table: sms_settings

```sql
CREATE TABLE IF NOT EXISTS sms_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  tracking_enabled INTEGER NOT NULL DEFAULT 0,  -- boolean
  processing_mode TEXT NOT NULL DEFAULT 'confirm', -- 'auto' | 'confirm'
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### TypeScript Types

```typescript
interface SmsLogEntry {
  id: string;
  messageBody: string;
  messageHash: string;
  sender: string;
  processingComment: string;
  amount: number | null;
  arrivedAt: Date;
  processedAt: Date;
}

interface ExtractionResult {
  amount: number;
  confidence: number;
  currency: string;
  bankName: string;
  transactionType: string;
  rawMatch: string;
}
```

### Pattern Library Structure

Patterns are defined as a JSON-like array in a TypeScript module, making them easy to extend in app updates:

```typescript
// src/sms/patterns/index.ts
export const BANK_PATTERNS: PatternDefinition[] = [
  {
    id: 'sbi-upi-debit-01',
    bankCode: 'SBI',
    senderPattern: /^(SBI|SBIINB|ATMSBI)/i,
    amountPattern: /(?:debited|debit)\s*(?:by\s*)?(?:Rs\.?|INR|₹)\s*([\d,]+(?:\.\d{2})?)/i,
    transactionType: 'upi',
    priority: 10,
  },
  // ... 50+ patterns covering 10+ banks and 5+ UPI services
];
```

### NER Model Details

| Property | Value |
|----------|-------|
| Format | TensorFlow Lite (.tflite) |
| Size | ≤5MB |
| Location | Bundled in APK `assets/models/sms_ner.tflite` |
| Loading | Lazy — only when Pattern Engine fails |
| Unloading | After 30s of inactivity (timer-based) |
| RAM usage | ≤50MB during inference |
| Latency | ≤100ms per message on 4GB RAM device |
| Input | Tokenized SMS text |
| Output | Named entities: AMOUNT, BANK, TXN_TYPE with confidence scores |

### Confidence Scoring

| Source | Score Range | Behavior |
|--------|-------------|----------|
| Pattern Engine (exact regex match) | 0.90 – 1.0 | Auto-create in Auto_Mode |
| NER model (high confidence) | 0.70 – 0.89 | Auto-create in Auto_Mode |
| NER model (low confidence) | < 0.70 | Always require user confirmation |
| Parse failure | 0.0 | Notify user, log for manual entry |

### Queue Processing (Burst Scenario)

```typescript
// Sequential processing with 50ms inter-message delay
class SmsQueue {
  private queue: RawSms[] = [];
  private processing = false;

  async enqueue(sms: RawSms): void {
    this.queue.push(sms);
    if (!this.processing) this.processNext();
  }

  private async processNext(): Promise<void> {
    this.processing = true;
    while (this.queue.length > 0) {
      const sms = this.queue.shift()!;
      await processSms(sms);
      await delay(50); // Prevent CPU/memory spikes
    }
    this.processing = false;
  }
}
```

### Encryption

SMS log entries are encrypted at rest using Android Keystore:
- The `NerNativeModule` exposes `encrypt(plaintext): Promise<string>` and `decrypt(ciphertext): Promise<string>`
- The JS layer encrypts `message_body` before writing to SQLite
- Decryption happens only when the user views the error log screen

### 30-Day Purge

A cleanup runs on app startup:
```sql
DELETE FROM sms_processing_log WHERE arrived_at < datetime('now', '-30 days');
```


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Classification Completeness

*For any* SMS message (body and sender), the `classifySms` function SHALL return exactly one category from the set {debit, credit, otp, promo, unrelated}. The function must be total — it never throws and never returns undefined.

**Validates: Requirements 3.1**

### Property 2: Non-Debit Exclusion

*For any* SMS message whose body matches credit patterns (contains "credited", "received", "refund") or OTP patterns (contains a 4-8 digit code with "OTP", "verification", "one time"), the classifier SHALL NOT return 'debit'.

**Validates: Requirements 3.5, 3.6**

### Property 3: Unrelated Default Safety

*For any* string that does not contain bank sender codes, financial keywords, or amount patterns (random alphanumeric gibberish), the classifier SHALL return 'unrelated'.

**Validates: Requirements 3.8**

### Property 4: Extracted Amount Positivity

*For any* SMS classified as debit where the Amount_Extractor produces a result, the extracted amount SHALL be a positive finite number greater than zero.

**Validates: Requirements 4.1**

### Property 5: Amount Format Parsing Round-Trip

*For any* positive number formatted in Indian currency notation (using any combination of Rs., INR, ₹ prefixes and Indian comma grouping like 1,23,456.78), the `parseAmount` function SHALL extract a numeric value equal to the original number.

**Validates: Requirements 4.2**

### Property 6: Amount Disambiguation

*For any* SMS template containing a known debit amount plus random noise numbers (account numbers of 10+ digits, reference numbers, balance amounts prefixed differently), the Amount_Extractor SHALL extract the debit amount and not any of the noise numbers.

**Validates: Requirements 4.3**

### Property 7: Confidence Score Invariant

*For any* extraction result produced by either the Pattern Engine or the NER model, the confidence score SHALL be a number in the closed interval [0.0, 1.0].

**Validates: Requirements 4.4, 5.7**

### Property 8: Low Confidence Forces Confirmation

*For any* extraction result with a confidence score strictly less than 0.7, the processing pipeline SHALL flag the result as requiring user confirmation, regardless of the user's Auto_Mode or Confirm_Mode setting.

**Validates: Requirements 4.5**

### Property 9: Pattern Match High Confidence

*For any* SMS body that matches a regex pattern in the Pattern Engine's library, the extraction confidence score SHALL be at least 0.9.

**Validates: Requirements 5.2**

### Property 10: Queue Sequential Processing

*For any* sequence of N SMS messages enqueued simultaneously (burst), the queue SHALL process them one at a time such that no two messages are ever being processed concurrently, and a minimum 50ms delay separates each processing completion from the next start.

**Validates: Requirements 5.10**

### Property 11: Deduplication Idempotency

*For any* SMS message, if it is submitted to the processing pipeline twice (same body content), the second submission SHALL be discarded without creating a duplicate transaction or duplicate log entry. The hash of the body determines uniqueness.

**Validates: Requirements 7.2, 7.3**

### Property 12: Processing Log Completeness

*For any* SMS message that passes through the processing pipeline (whether it results in a transaction, a dismissal, or a parse failure), a corresponding record SHALL exist in the `sms_processing_log` table with non-null `message_hash`, `sender`, `arrived_at`, and `processed_at` fields.

**Validates: Requirements 7.4**

### Property 13: Extraction Result Round-Trip

*For any* valid `ExtractionResult` (positive amount, non-empty currency/bankName/transactionType/rawMatch), formatting it with `prettyPrint` and then parsing the output with the Pattern Engine SHALL produce an `ExtractionResult` with an equivalent amount value.

**Validates: Requirements 12.3**

### Property 14: Pattern Library Correctness

*For any* pattern definition in the pattern library and any randomly generated positive amount, constructing an SMS string from that pattern's template with the amount inserted SHALL result in the Pattern Engine extracting that exact amount (within floating point tolerance of 0.01).

**Validates: Requirements 12.4**

## Error Handling

| Scenario | Handling | User Impact |
|----------|----------|-------------|
| SMS permission denied | Feature disabled gracefully, manual entry works | Info message in settings |
| SMS permission revoked | Listener stops, user notified | Notification + settings indicator |
| Pattern Engine: no match | Delegate to NER model | Transparent, slightly higher latency |
| NER model: fails to load | Fall back to Pattern_Engine-only mode, log error | No user impact unless pattern also fails |
| NER model: runtime error | Catch, log, continue with next message | No crash, message logged for manual entry |
| Extraction: confidence < 0.7 | Force user confirmation regardless of mode | Confirmation prompt shown |
| Extraction: complete failure | Log failure, send notification, retain SMS text | User prompted for manual entry |
| Queue overflow (burst) | Messages queued in memory, processed sequentially | Brief delay, no loss |
| SMS_Listener killed by OS | Restart on next app foreground | Possible missed SMS while killed |
| SQLite write failure | Retry once, then log error | Notification of failure |
| Encryption failure | Store unencrypted with flag, log security warning | Data still stored, warning logged |
| 30-day purge failure | Retry on next app start | Log grows slightly beyond 30 days |

### Error Propagation Strategy

- Native layer errors (BroadcastReceiver, NER) are caught in Kotlin and communicated to JS via rejected promises or error events
- JS layer errors are caught per-message in the queue processor — one message failure never blocks subsequent messages
- All errors are logged to a local error store (last 100 entries viewable in settings)
- Critical failures (listener death, persistent NER failures) trigger user-visible notifications

## Testing Strategy

### Property-Based Tests (fast-check)

The project already has `fast-check` as a devDependency and a `__tests__/property/` directory. All 14 correctness properties will be implemented as property-based tests using `fast-check`.

**Configuration:**
- Minimum 100 iterations per property (fast-check default: 100)
- Each test tagged with: `Feature: sms-expense-tracking, Property {N}: {title}`
- Test file: `__tests__/property/smsProcessing.property.test.ts`

**What to generate:**
- Random SMS bodies (using templates from pattern library + random noise)
- Random amounts in various Indian format patterns
- Random sender addresses matching bank codes
- Random ExtractionResult objects for round-trip testing
- Random queue lengths for sequential processing verification

### Unit Tests (Jest)

Focus on specific examples and edge cases not covered by properties:

- **Classifier examples:** Real SMS samples from each of the 10 banks and 5 UPI services
- **Format edge cases:** Zero amounts, maximum amounts (₹99,99,99,999.99), single digit, amounts with no decimal
- **Permission flows:** Grant, deny, revoke scenarios
- **Settings:** Default values, persistence, mode switching
- **Error scenarios:** NER load failure, malformed SMS, empty body

### Integration Tests

- Native BroadcastReceiver → JS event emission
- End-to-end: SMS received → transaction in SQLite + store updated + widget refreshed
- NER model load/unload lifecycle (30s idle timer)
- Encryption round-trip with Android Keystore
- 30-day purge behavior

### Test Organization

```
__tests__/
├── property/
│   └── smsProcessing.property.test.ts    # All 14 correctness properties
├── unit/
│   ├── smsClassifier.test.ts             # Classification examples
│   ├── patternEngine.test.ts             # Pattern matching examples
│   ├── amountParser.test.ts              # Format parsing edge cases
│   ├── smsQueue.test.ts                  # Queue behavior
│   └── smsSettings.test.ts              # Settings store
└── integration/
    └── smsEndToEnd.test.ts              # Full pipeline integration
```

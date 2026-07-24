# Rokda AI Roadmap — Local SMS Intelligence

## Objective

Replace manual expense entry with automatic transaction extraction from Android bank SMS using a hybrid approach: regex Pattern Engine for known formats + on-device LLM (Qwen2.5-1.5B-Instruct GGUF) for unknown formats.

**Constraints**

* Fully offline — no cloud APIs
* No user account
* Minimal battery usage
* Existing budget engine (`budgetCalculator.ts`) remains untouched
* Existing widget (`WidgetBridge.ts`) continues working without modification
* SMS-created transactions flow through the existing `addTransaction` in Zustand store

---

## Overall Architecture

```
                 Android SMS
                       │
                       ▼
            BroadcastReceiver (Kotlin)
                       │
                       ▼
         RCTDeviceEventEmitter → JS Layer
                       │
                       ▼
              Hash-Based Dedup Check
              (sms_processing_log)
                       │
                       ▼
              SMS Classifier
              (sender + keywords)
                       │
          ┌────────────┴────────────┐
          │                         │
      Debit SMS                Non-Debit
          │                    (log & discard)
          ▼
    Regex Pattern Engine
          │
    ┌─────┴─────┐
    │           │
  Match      No Match
  (≥0.90)       │
    │           ▼
    │     Qwen2.5-1.5B (Local GGUF)
    │           │
    │     ┌─────┴─────┐
    │     │           │
    │   Valid       Invalid
    │   (≥0.70)    (discard)
    │     │
    └─────┴─────┐
                │
          Validation Layer
                │
          ┌─────┴─────┐
          │           │
     High Conf    Low Conf
     (≥0.90)      (<0.90)
          │           │
          ▼           ▼
  Auto-create    User Confirmation
   expense            UI
          │           │
          └─────┬─────┘
                ▼
    useBudgetStore.addTransaction()
                ▼
    Widget + Daily Balance auto-update
```

---

## Integration with Existing Codebase

### Existing Architecture (DO NOT MODIFY)

| File | Role |
|------|------|
| `src/store/budgetStore.ts` | Zustand store with `addTransaction()` |
| `src/domain/budgetCalculator.ts` | Daily budget math |
| `src/database/schema.ts` | SQLite schema (budget + transactions tables) |
| `src/database/transactionRepo.ts` | Transaction CRUD |
| `src/widget/WidgetBridge.ts` | Android widget communication |
| `src/utils/dateUtils.ts` | Date formatting |

### How SMS integrates

SMS-extracted expenses call the **existing** `useBudgetStore.getState().addTransaction(amount, merchantName)`. This automatically:
- Writes to SQLite via `transactionRepo.create()`
- Recalculates `dailyBalance` and `netSpends`
- Updates the Android widget via `WidgetBridge`

No new expense repository needed. No parallel write path.

---

## Database Changes

### Migration: Add `source` column to existing transactions table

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

processing_status: `pending | processing | parsed | failed | ignored`

### New Table: sms_settings

```sql
CREATE TABLE IF NOT EXISTS sms_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  tracking_enabled INTEGER NOT NULL DEFAULT 0,
  processing_mode TEXT NOT NULL DEFAULT 'confirm',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

---

## Milestone 1 — SMS Ingestion

### Goal
Receive incoming SMS on Android and forward to JS layer.

### Android Native

```
android/app/src/main/java/com/rokda/sms/
  SmsBroadcastReceiver.kt
  SmsModule.kt
  SmsPackage.kt
```

**SmsBroadcastReceiver.kt**
- Listen for `SMS_RECEIVED` broadcast
- Extract sender, body, timestamp
- Emit to JS via `RCTDeviceEventEmitter.emit("onSmsReceived", {body, sender, timestamp})`
- Do NOT parse. Return immediately.

**SmsModule.kt**
- Expose `checkSmsPermissions()` and `requestSmsPermissions()` to JS
- Register in `SmsPackage.kt`

### JS Layer

```
src/sms/
  SmsListener.ts       — subscribes to native event, enqueues messages
  SmsQueue.ts          — sequential processing queue
  SmsLogRepo.ts        — sms_processing_log CRUD
```

**SmsQueue** processes one message at a time with 50ms delay between items to prevent CPU spikes during burst (e.g., phone turned on after flight mode).

---

## Milestone 2 — Classification

### Goal
Determine if an SMS is a debit transaction worth extracting.

```
src/sms/
  SmsClassifier.ts
```

**Classification categories:** `debit | credit | otp | promo | unrelated`

**Logic:**
1. Check OTP patterns first (highest priority)
2. Check "not debited" / "will be debited" → unrelated
3. Check UPI Lite summary → unrelated
4. Check internal transfers (e.g., "transferred from Emergency fund") → unrelated
5. Check credit keywords → credit
6. Check debit keywords → debit
7. Default → unrelated

**Sender-based bank identification:**
```
ICICIT → ICICI Bank
SLCBNK → Slice
KOTAKB → Kotak Bank
AIRBNK → Airtel Payments Bank
AxioPe → Axio Pay Later
```

Only `debit` messages proceed to extraction.

---

## Milestone 3 — Regex Pattern Engine

### Goal
Extract amount from known bank SMS formats with high confidence (≥0.90).

```
src/sms/
  PatternEngine.ts
  AmountParser.ts
  patterns/
    icici.ts
    slice.ts
    kotak.ts
    airtel.ts
    axio.ts
```

**AmountParser** handles:
- `Rs 1000.00`, `Rs. 1,000.00`, `Rs.1000`
- `INR 1,23,456.78` (Indian grouping)
- `₹540.00`
- Zero-width characters in amounts (Slice uses `\u200C`)

**Pattern priority order:**
1. Bank-specific sender match + debit pattern → confidence 0.95
2. Generic debit keyword + amount pattern → confidence 0.70

**Known patterns from your actual SMS:**

| Bank | Format | Example |
|------|--------|---------|
| ICICI | `debited for Rs X; MERCHANT credited` | Row 19, 55, 70 |
| ICICI | `Rs X debited from ICICI Bank...towards MERCHANT` | Row 2, 136 |
| ICICI | `debited Rs. X,XXX.XX...NFS*CASH WDL*` | Row 101, 286 |
| ICICI | `debited with INR X` | Row 125 |
| Slice | `Rs. X sent from a/c...to MERCHANT` | Row 5, 16, 36 |
| Kotak | `Sent Rs.X from Kotak Bank AC` | Row 15, 28, 151 |
| Airtel | `Rs. X debited from Airtel Payments Bank` | Row 9, 42 |
| Axio | `Pay Later credit of RsX` | Row 0, 45 |

If Pattern Engine matches → skip LLM entirely (fast path).

---

## Milestone 4 — Local LLM Integration

### Goal
Handle unknown SMS formats that regex can't match.

```
src/ai/
  ModelManager.ts
  SmsExtractor.ts
  PromptBuilder.ts
```

**Model:** Qwen2.5-1.5B-Instruct (GGUF, Q4_K_M quantization)

**Runtime:** `llama.cpp` via React Native binding (e.g., `react-native-llama` or custom native module)

**ModelManager responsibilities:**
- `loadModel()` — lazy load on first need
- `unloadModel()` — after 5 minutes idle
- `generate(prompt)` — single inference thread
- `isLoaded()` — check state

**Requirements:**
- Load time: <3 sec
- Inference: <500 ms per message
- Memory: ~1.5-2.5 GB (Q4_K_M)
- Only loaded when Pattern Engine fails (most users will rarely trigger this)

---

## Milestone 5 — Prompt Engineering

**PromptBuilder** generates deterministic extraction prompts:

```
You are an information extraction engine.
Extract transaction details from this Indian bank SMS.
Return ONLY valid JSON. No explanation.

Schema:
{
  "is_transaction": boolean,
  "type": "debit" | "credit" | null,
  "amount": number | null,
  "merchant": string | null,
  "bank": string | null
}

If a field is unavailable, return null.

SMS:
<message>
```

Temperature: `0`
Max tokens: `100`
No reasoning. No chain-of-thought. JSON only.

---

## Milestone 6 — Validation Layer

### Goal
Never trust extraction output from either regex or LLM.

```
src/sms/
  Validator.ts
```

**Rules:**
- `amount > 0` and `amount < 10,00,000` (10 lakh cap — sanity check)
- `amount` is finite number
- Not a duplicate (hash check against `sms_processing_log`)
- Transaction type must be `debit`
- Timestamp (if extracted) cannot be future date

**If validation fails → status = `failed`, do not create expense.**

---

## Milestone 7 — Confidence & Auto-Create

### Confidence assignment

| Source | Confidence | Behavior |
|--------|-----------|----------|
| Pattern Engine (exact regex match) | 0.95 | Auto-create if mode=auto |
| LLM output (passes validation) | 0.75 | Auto-create if mode=auto |
| LLM output (partial fields) | 0.50 | Always confirm |
| Parse failure | 0.0 | Discard |

### Auto-create logic

```
if (confidence >= 0.90 && mode === 'auto') {
  useBudgetStore.getState().addTransaction(amount, merchantDescription);
  // Widget + balance update happens automatically
} else {
  // Store as pending confirmation
}
```

---

## Milestone 8 — User Confirmation Screen

```
src/screens/
  PendingTransactionsScreen.tsx
```

**Card UI:**
```
┌─────────────────────────────┐
│  ₹540.00                    │
│  BLINKIT • Debit • UPI      │
│  ICICI Bank • 21-Jul-26     │
│                             │
│  ✓ Confirm  ✎ Edit  ✕ Skip │
└─────────────────────────────┘
```

- **Confirm** → `addTransaction(amount, merchant)` → update sms_log status to `parsed`
- **Edit** → let user correct amount/description → then add
- **Skip** → update sms_log status to `ignored`

---

## Milestone 9 — Settings Screen Integration

Add to existing `SettingsScreen.tsx`:

- Toggle: SMS Tracking (enabled/disabled)
- Mode: Auto / Confirm
- Permission status indicator
- Button: Request SMS permissions

Stored in `sms_settings` table.

---

## Milestone 10 — Duplicate Detection

**Method:** SHA-256 hash of SMS body.

Before processing any message:
1. Compute hash of `body`
2. Check if hash exists in `sms_processing_log`
3. If exists → discard immediately
4. If new → proceed with processing

This is simpler and more reliable than timestamp-based heuristics.

---

## Milestone 11 — Cleanup & Lifecycle

**30-day purge** on app startup:
```sql
DELETE FROM sms_processing_log WHERE arrived_at < datetime('now', '-30 days');
```

**LLM lifecycle:**
- Load only when regex fails
- Unload after 5 minutes of no inference
- Single model instance (singleton)

---

## Folder Structure

```
src/
  sms/
    SmsListener.ts              # Native event subscription
    SmsQueue.ts                 # Sequential processing queue
    SmsClassifier.ts            # Category classification
    PatternEngine.ts            # Regex-based extraction
    AmountParser.ts             # Currency string → number
    Validator.ts                # Output validation
    SmsLogRepo.ts               # sms_processing_log CRUD
    SmsSettingsStore.ts         # Zustand slice for SMS settings
    patterns/
      icici.ts
      slice.ts
      kotak.ts
      airtel.ts
      axio.ts

  ai/
    ModelManager.ts             # LLM lifecycle (load/unload/generate)
    SmsExtractor.ts             # LLM-based extraction interface
    PromptBuilder.ts            # Prompt templates

  screens/
    PendingTransactionsScreen.tsx  # User confirmation UI

android/
  app/src/main/java/com/rokda/sms/
    SmsBroadcastReceiver.kt
    SmsModule.kt
    SmsPackage.kt
```

---

## Development Order

```
Phase 1 — Foundation
  ✔ SMS BroadcastReceiver (Android native)
  ✔ SmsModule + event emission to JS
  ✔ SmsListener + SmsQueue
  ✔ Database migration (source column + new tables)
  ✔ SmsLogRepo (hash-based dedup)

Phase 2 — Classification + Regex
  ✔ SmsClassifier
  ✔ AmountParser
  ✔ PatternEngine + bank-specific patterns
  ✔ Validator

Phase 3 — LLM Integration
  ✔ ModelManager (load/unload/generate)
  ✔ PromptBuilder
  ✔ SmsExtractor (LLM fallback)
  ✔ Wire into processing pipeline after regex fails

Phase 4 — Expense Creation
  ✔ Auto-create via existing addTransaction()
  ✔ Confidence-based routing
  ✔ Pending transaction storage

Phase 5 — UI
  ✔ PendingTransactionsScreen
  ✔ Settings screen integration
  ✔ Permission request flow

Phase 6 — Polish
  ✔ 30-day log purge
  ✔ LLM idle unload (5 min)
  ✔ Duplicate detection edge cases
  ✔ Error handling + logging
```

---

## Testing Strategy

### Test Harness (scripts/sms-extraction/)

Standalone Node.js scripts that test the classifier + pattern engine against the real SMS corpus (`scripts/sms-corpus-raw.txt`). Run before touching app code.

### Unit Tests (__tests__/unit/)

- `smsClassifier.test.ts` — category classification
- `patternEngine.test.ts` — amount extraction per bank
- `amountParser.test.ts` — currency format parsing
- `validator.test.ts` — validation rules

### Property-Based Tests (__tests__/property/)

Using existing `fast-check` dependency:
- Classification completeness (always returns one category)
- Amount positivity (extracted amount always > 0)
- Dedup idempotency (same SMS never creates duplicate)
- Confidence bounds (always in [0, 1])

---

## Performance Targets

| Metric | Target |
|--------|--------|
| Regex extraction | <5ms per message |
| LLM model load | <3 sec (first use only) |
| LLM inference | <500ms per message |
| LLM memory | <2.5 GB |
| LLM idle timeout | 5 minutes → unload |
| Queue burst handling | Sequential, 50ms delay |
| Dedup hash check | <1ms |

---

## Future Enhancements (Out of Scope)

* Merchant normalization (`AMZN` → `Amazon`)
* Automatic expense categorization
* Income detection and budget auto-adjustment
* Subscription detection (Netflix, Spotify)
* Monthly spending insights
* Fine-tuning a smaller model from user confirmations over time
* iOS SMS support (requires different approach — no BroadcastReceiver)

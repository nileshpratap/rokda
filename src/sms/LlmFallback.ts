/**
 * LLM Fallback — On-device Qwen2.5-1.5B-Instruct inference for unknown SMS formats.
 *
 * Uses llama.rn (React Native binding of llama.cpp) to run the model locally.
 * Assigns confidence 0.75 to valid extraction results.
 *
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8
 */

import { initLlama, LlamaContext } from 'llama.rn';
import { ExtractionResult } from './types';
import RNFS from 'react-native-fs';

const LLM_CONFIDENCE = 0.75;
const MAX_TOKENS = 100;
const IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

// Model file — checked in multiple locations for flexibility
const MODEL_FILENAME = 'qwen2.5-1.5b-instruct.gguf';

async function getModelPath(): Promise<string | null> {
  // Check app's internal documents directory first
  const internalPath = `${RNFS.DocumentDirectoryPath}/models/${MODEL_FILENAME}`;
  if (await RNFS.exists(internalPath)) return internalPath;

  // Check external files directory (accessible via adb push without root)
  const externalPath = `${RNFS.ExternalDirectoryPath}/models/${MODEL_FILENAME}`;
  if (await RNFS.exists(externalPath)) return externalPath;

  // Check app-specific external storage (Android/data/com.rokda/files/)
  const appExternalPath = `/sdcard/Android/data/com.rokda/files/models/${MODEL_FILENAME}`;
  if (await RNFS.exists(appExternalPath)) return appExternalPath;

  // Check Downloads folder on sdcard (may not be accessible on Android 11+)
  const sdcardPath = `/sdcard/Download/${MODEL_FILENAME}`;
  if (await RNFS.exists(sdcardPath)) return sdcardPath;

  console.log('[LlmFallback] Model not found in any location. Checked:', internalPath, externalPath, appExternalPath, sdcardPath);
  return null;
}

let context: LlamaContext | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Build the extraction prompt for the LLM.
 */
function buildPrompt(body: string): string {
  return `<|im_start|>system
You extract transaction details from Indian bank SMS messages. Respond ONLY with a JSON object, no other text.
Fields: is_transaction (bool), type ("debit"|"credit"|null), amount (number|null), merchant (string|null), bank (string|null).
<|im_end|>
<|im_start|>user
${body}
<|im_end|>
<|im_start|>assistant
`;
}

/**
 * Load the model if not already loaded.
 */
async function loadIfNeeded(): Promise<boolean> {
  if (context) {
    resetIdleTimer();
    return true;
  }

  const modelPath = await getModelPath();
  if (!modelPath) {
    console.log('[LlmFallback] Model not found in any expected location');
    return false;
  }

  try {
    console.log('[LlmFallback] Loading model from:', modelPath);
    context = await initLlama({
      model: modelPath,
      n_ctx: 256,
      n_gpu_layers: 0,
      n_threads: 2,
    });
    console.log('[LlmFallback] Model loaded successfully');
    resetIdleTimer();
    return true;
  } catch (error) {
    console.warn('[LlmFallback] Failed to load model:', error);
    context = null;
    return false;
  }
}

/**
 * Reset idle timer — unload model after 5 minutes of no use.
 */
function resetIdleTimer(): void {
  if (idleTimer) {
    clearTimeout(idleTimer);
  }
  idleTimer = setTimeout(async () => {
    if (context) {
      console.log('[LlmFallback] Idle timeout — unloading model');
      try {
        await context.release();
      } catch {
        // Ignore release errors
      }
      context = null;
    }
  }, IDLE_TIMEOUT_MS);
}

interface LlmJsonResponse {
  is_transaction: boolean;
  type: 'debit' | 'credit' | null;
  amount: number | null;
  merchant: string | null;
  bank: string | null;
}

/**
 * Extract amount from an SMS body using the on-device LLM.
 * Returns null on any failure (model not available, invalid JSON, etc.)
 */
export async function extractWithLlm(body: string): Promise<ExtractionResult | null> {
  try {
    const loaded = await loadIfNeeded();
    if (!loaded) {
      return null;
    }

    const prompt = buildPrompt(body);

    const result = await context!.completion({
      prompt,
      n_predict: MAX_TOKENS,
      stop: ['<|im_end|>', '\n\n'],
      temperature: 0,
    });

    const responseText = result.text.trim();
    console.log('[LlmFallback] Raw response:', responseText);

    // Parse JSON response
    const parsed: LlmJsonResponse = JSON.parse(responseText);

    if (
      !parsed.is_transaction ||
      parsed.type !== 'debit' ||
      parsed.amount == null ||
      parsed.amount <= 0 ||
      !isFinite(parsed.amount)
    ) {
      return null;
    }

    return {
      amount: parsed.amount,
      confidence: LLM_CONFIDENCE,
      currency: 'INR',
      bankName: parsed.bank || 'Unknown',
      merchant: parsed.merchant || 'Unknown',
      transactionType: 'debit',
      rawMatch: body,
    };
  } catch (error) {
    console.warn('[LlmFallback] Extraction failed:', error);
    return null;
  }
}

/**
 * Check if the LLM model is currently loaded.
 */
export function isModelLoaded(): boolean {
  return context !== null;
}

/**
 * Manually unload the model (e.g., on app background).
 */
export async function unloadModel(): Promise<void> {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  if (context) {
    try {
      await context.release();
    } catch {
      // Ignore
    }
    context = null;
  }
}

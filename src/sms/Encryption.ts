/**
 * Encryption helper for SMS message bodies.
 * Uses Android Keystore via CryptoModule for AES-256-GCM encryption.
 * Falls back gracefully if native module is unavailable (e.g., in tests).
 */

import { NativeModules } from 'react-native';

const { CryptoModule } = NativeModules;

/**
 * Encrypt a string. Returns the ciphertext or the original plaintext
 * if encryption is unavailable (with a logged warning).
 */
export async function encrypt(plaintext: string): Promise<{ encrypted: string; isEncrypted: boolean }> {
  if (!CryptoModule) {
    return { encrypted: plaintext, isEncrypted: false };
  }

  try {
    const encrypted = await CryptoModule.encrypt(plaintext);
    return { encrypted, isEncrypted: true };
  } catch (_) {
    console.warn('[Encryption] Keystore unavailable, storing unencrypted');
    return { encrypted: plaintext, isEncrypted: false };
  }
}

/**
 * Decrypt a string. Returns the plaintext.
 * If decryption fails (wrong key, corrupted data), returns the raw input.
 */
export async function decrypt(ciphertext: string, isEncrypted: boolean): Promise<string> {
  if (!isEncrypted || !CryptoModule) {
    return ciphertext;
  }

  try {
    return await CryptoModule.decrypt(ciphertext);
  } catch (_) {
    console.warn('[Encryption] Decryption failed, returning raw data');
    return ciphertext;
  }
}

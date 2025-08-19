import * as crypto from 'crypto';

// Dynamically import keytar as it's an optional dependency
let keytar: any = null;
try {
  keytar = require('keytar');
} catch (error) {
  console.warn('[EncryptionService] keytar is not available. Will use in-memory key for this session. Restarting the app might be required for data persistence after login.');
}

const permissionService = require('./permissionService').default;

/**
 * Service name used for keychain storage
 */
const SERVICE_NAME = 'com.pickle.glass';

/**
 * Encryption algorithm configuration
 */
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16; // For AES, this is always 16
const AUTH_TAG_LENGTH = 16;

/**
 * In-memory session key fallback
 */
let sessionKey: string | null = null;

/**
 * User identifier type
 */
export type UserId = string;

/**
 * Encryptable data types
 */
export type EncryptableData = string | null | undefined;

/**
 * Keytar interface for type safety
 */
interface KeytarInterface {
  getPassword(service: string, account: string): Promise<string | null>;
  setPassword(service: string, account: string, password: string): Promise<void>;
}

/**
 * Encryption service interface
 */
export interface EncryptionServiceInterface {
  initializeKey: (userId: UserId) => Promise<void>;
  resetSessionKey: () => void;
  encrypt: (text: EncryptableData) => EncryptableData;
  decrypt: (encryptedText: EncryptableData) => EncryptableData;
  looksEncrypted: (str: unknown) => str is string;
}

/**
 * Initializes the encryption key for a given user.
 * It first tries to get the key from the OS keychain.
 * If that fails, it generates a new key.
 * If keytar is available, it saves the new key.
 * Otherwise, it uses an in-memory key for the session.
 *
 * @param userId - The unique identifier for the user (e.g., Firebase UID)
 */
export async function initializeKey(userId: UserId): Promise<void> {
  if (!userId) {
    throw new Error('A user ID must be provided to initialize the encryption key.');
  }

  let keyRetrieved = false;

  if (keytar) {
    try {
      const typedKeytar = keytar as KeytarInterface;
      let key = await typedKeytar.getPassword(SERVICE_NAME, userId);
      if (!key) {
        console.log(`[EncryptionService] No key found for ${userId}. Creating a new one.`);
        key = crypto.randomBytes(32).toString('hex');
        await typedKeytar.setPassword(SERVICE_NAME, userId, key);
        console.log(`[EncryptionService] New key securely stored in keychain for ${userId}.`);
      } else {
        console.log(`[EncryptionService] Encryption key successfully retrieved from keychain for ${userId}.`);
        keyRetrieved = true;
      }
      sessionKey = key;
    } catch (error) {
      console.error('[EncryptionService] keytar failed. Falling back to in-memory key for this session.', error);
      keytar = null; // Disable keytar for the rest of the session to avoid repeated errors
      sessionKey = crypto.randomBytes(32).toString('hex');
    }
  } else {
    // keytar is not available
    if (!sessionKey) {
      console.warn('[EncryptionService] Using in-memory session key. Data will not persist across restarts without keytar.');
      sessionKey = crypto.randomBytes(32).toString('hex');
    }
  }

  // Mark keychain completed in permissions DB if this is the first successful retrieval or storage
  try {
    await permissionService.markKeychainCompleted(userId);
    if (keyRetrieved) {
      console.log(`[EncryptionService] Keychain completion marked in DB for ${userId}.`);
    }
  } catch (permErr) {
    console.error('[EncryptionService] Failed to mark keychain completion:', permErr);
  }

  if (!sessionKey) {
    throw new Error('Failed to initialize encryption key.');
  }
}

/**
 * Resets the session key (for logout scenarios)
 */
export function resetSessionKey(): void {
  sessionKey = null;
}

/**
 * Encrypts a given text using AES-256-GCM.
 * @param text - The text to encrypt
 * @returns The encrypted data as a base64 string containing iv, authTag, and content, or the original value if it cannot be encrypted
 */
export function encrypt(text: EncryptableData): EncryptableData {
  if (!sessionKey) {
    console.error('[EncryptionService] Encryption key is not initialized. Cannot encrypt.');
    return text; // Return original if key is missing
  }
  if (text == null) { // checks for null or undefined
    return text;
  }

  try {
    const key = Buffer.from(sessionKey, 'hex');
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    
    let encrypted = cipher.update(String(text), 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag();

    // Prepend IV and AuthTag to the encrypted content, then encode as base64.
    return Buffer.concat([iv, authTag, Buffer.from(encrypted, 'hex')]).toString('base64');
  } catch (error) {
    console.error('[EncryptionService] Encryption failed:', error);
    return text; // Return original on error
  }
}

/**
 * Decrypts a given encrypted string.
 * @param encryptedText - The base64 encrypted text
 * @returns The decrypted text, or the original value if it cannot be decrypted
 */
export function decrypt(encryptedText: EncryptableData): EncryptableData {
  if (!sessionKey) {
    console.error('[EncryptionService] Encryption key is not initialized. Cannot decrypt.');
    return encryptedText; // Return original if key is missing
  }
  if (encryptedText == null || typeof encryptedText !== 'string') {
    return encryptedText;
  }

  try {
    const data = Buffer.from(encryptedText, 'base64');
    if (data.length < IV_LENGTH + AUTH_TAG_LENGTH) {
      // This is not a valid encrypted string, likely plain text.
      return encryptedText;
    }
    
    const key = Buffer.from(sessionKey, 'hex');
    const iv = data.slice(0, IV_LENGTH);
    const authTag = data.slice(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
    const encryptedContent = data.slice(IV_LENGTH + AUTH_TAG_LENGTH);

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    
    let decrypted = decipher.update(encryptedContent, undefined, 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (error) {
    // It's common for this to fail if the data is not encrypted (e.g., legacy data).
    // In that case, we return the original value.
    console.error('[EncryptionService] Decryption failed:', error);
    return encryptedText;
  }
}

/**
 * Checks if a string looks like it's encrypted (base64 format with sufficient length)
 * @param str - The string to check
 * @returns true if the string appears to be encrypted
 */
export function looksEncrypted(str: unknown): str is string {
  if (!str || typeof str !== 'string') return false;
  // Base64 chars + optional '=' padding
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(str)) return false;
  try {
    const buf = Buffer.from(str, 'base64');
    // Our AES-GCM cipher text must be at least 32 bytes (IV 16 + TAG 16)
    return buf.length >= 32;
  } catch {
    return false;
  }
}

/**
 * Default export for compatibility
 */
const encryptionService: EncryptionServiceInterface = {
  initializeKey,
  resetSessionKey,
  encrypt,
  decrypt,
  looksEncrypted,
};

export default encryptionService;
module.exports = encryptionService;

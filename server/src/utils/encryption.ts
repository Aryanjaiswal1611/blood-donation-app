import crypto from 'crypto';
import { config } from '../config/environment';

/**
 * Encryption utility for AES-256 encryption of sensitive data at rest
 * Implements requirement 7.5: AES-256 encryption for sensitive data
 */

export interface EncryptedData {
  encryptedContent: string;
  iv: string;
  authTag?: string; // For GCM mode
}

/**
 * Encrypt data using AES-256-GCM (provides both confidentiality and authenticity)
 * GCM mode is preferred over CBC as it provides authenticated encryption
 */
export function encryptData(plaintext: string, key?: string): EncryptedData {
  try {
    const encryptionKey = key || config.ENCRYPTION_KEY;

    // Validate key length (must be 32 bytes for AES-256)
    const keyBuffer = Buffer.from(encryptionKey, 'hex');
    if (keyBuffer.length !== 32) {
      throw new Error(
        'Encryption key must be 32 bytes (64 hex characters) for AES-256'
      );
    }

    // Generate random IV (12 bytes is standard for GCM)
    const iv = crypto.randomBytes(12);

    // Create cipher with AES-256-GCM
    const cipher = crypto.createCipheriv('aes-256-gcm', keyBuffer, iv);

    // Encrypt the data
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    // Get authentication tag (provides integrity verification)
    const authTag = cipher.getAuthTag().toString('hex');

    return {
      encryptedContent: encrypted,
      iv: iv.toString('hex'),
      authTag,
    };
  } catch (error) {
    throw new Error(
      `Encryption failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Decrypt data using AES-256-GCM
 */
export function decryptData(
  encryptedData: EncryptedData,
  key?: string
): string {
  try {
    const encryptionKey = key || config.ENCRYPTION_KEY;

    // Validate key length
    const keyBuffer = Buffer.from(encryptionKey, 'hex');
    if (keyBuffer.length !== 32) {
      throw new Error(
        'Encryption key must be 32 bytes (64 hex characters) for AES-256'
      );
    }

    // Convert IV from hex string back to buffer
    const iv = Buffer.from(encryptedData.iv, 'hex');

    // Create decipher with AES-256-GCM
    const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuffer, iv);

    // Set authentication tag for integrity verification
    if (encryptedData.authTag) {
      decipher.setAuthTag(Buffer.from(encryptedData.authTag, 'hex'));
    }

    // Decrypt the data
    let decrypted = decipher.update(
      encryptedData.encryptedContent,
      'hex',
      'utf8'
    );
    decrypted += decipher.final('utf8');

    return decrypted;
  } catch (error) {
    throw new Error(
      `Decryption failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Encrypt coordinates using AES-256-GCM for location privacy
 */
export function encryptCoordinates(
  latitude: number,
  longitude: number,
  key?: string
): EncryptedData {
  const coordinatesJson = JSON.stringify({ latitude, longitude });
  return encryptData(coordinatesJson, key);
}

/**
 * Decrypt coordinates
 */
export function decryptCoordinates(
  encryptedData: EncryptedData,
  key?: string
): { latitude: number; longitude: number } {
  const decrypted = decryptData(encryptedData, key);
  return JSON.parse(decrypted);
}

/**
 * Encrypt sensitive user data (e.g., medical information, contact details)
 */
export function encryptSensitiveField(
  value: string,
  key?: string
): EncryptedData {
  return encryptData(value, key);
}

/**
 * Decrypt sensitive user data
 */
export function decryptSensitiveField(
  encryptedData: EncryptedData,
  key?: string
): string {
  return decryptData(encryptedData, key);
}

/**
 * Generate a secure random encryption key for AES-256 (32 bytes)
 */
export function generateEncryptionKey(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Hash sensitive data for comparison without storing plaintext
 * Useful for anonymization in analytics
 */
export function hashForAnalytics(data: string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Anonymize user data for analytics by hashing identifiable information
 */
export function anonymizeForAnalytics(data: {
  userId?: string;
  email?: string;
  location?: { latitude: number; longitude: number };
  [key: string]: any;
}): any {
  const anonymized: any = { ...data };

  // Hash user identifiers
  if (anonymized.userId) {
    anonymized.userId = hashForAnalytics(anonymized.userId);
  }

  if (anonymized.email) {
    anonymized.email = hashForAnalytics(anonymized.email);
  }

  // Generalize location to city level (remove precise coordinates)
  if (anonymized.location) {
    delete anonymized.location.latitude;
    delete anonymized.location.longitude;
    // Keep only city/region level data if available
  }

  // Remove other PII fields
  delete anonymized.firstName;
  delete anonymized.lastName;
  delete anonymized.phoneNumber;
  delete anonymized.address;

  return anonymized;
}

/**
 * Secure key derivation from password (for user-specific encryption)
 * Uses PBKDF2 with high iteration count
 */
export function deriveKeyFromPassword(password: string, salt: string): string {
  const iterations = 100000; // High iteration count for security
  const keyLength = 32; // 32 bytes for AES-256
  const digest = 'sha256';

  const derivedKey = crypto.pbkdf2Sync(
    password,
    salt,
    iterations,
    keyLength,
    digest
  );
  return derivedKey.toString('hex');
}

/**
 * Generate a secure random salt for key derivation
 */
export function generateSalt(): string {
  return crypto.randomBytes(16).toString('hex');
}

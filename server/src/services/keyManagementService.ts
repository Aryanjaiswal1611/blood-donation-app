import crypto from 'crypto';
import { redis } from '../config/redis';
import { config } from '../config/environment';

/**
 * Secure Key Management Service
 * Implements requirement 7.5: Create secure key management system
 *
 * This service manages encryption keys with the following security features:
 * - Key rotation support
 * - Secure key storage in Redis with encryption
 * - Key versioning for backward compatibility
 * - Automatic key expiration and cleanup
 */

export interface KeyMetadata {
  keyId: string;
  version: number;
  createdAt: Date;
  expiresAt?: Date | undefined;
  purpose: 'chat' | 'location' | 'user-data' | 'analytics';
  status: 'active' | 'rotated' | 'expired';
}

export class KeyManagementService {
  private readonly KEY_PREFIX = 'encryption:key:';
  private readonly METADATA_PREFIX = 'encryption:metadata:';
  private readonly MASTER_KEY: string;

  constructor() {
    // Master key for encrypting stored keys (key encryption key)
    this.MASTER_KEY = config.ENCRYPTION_KEY;
  }

  /**
   * Generate a new encryption key with metadata
   */
  async generateKey(
    purpose: 'chat' | 'location' | 'user-data' | 'analytics',
    expiresInDays?: number
  ): Promise<KeyMetadata> {
    const keyId = crypto.randomUUID();
    const encryptionKey = crypto.randomBytes(32).toString('hex');

    // Encrypt the key before storing (key encryption key pattern)
    const encryptedKey = this.encryptKey(encryptionKey);

    const metadata: KeyMetadata = {
      keyId,
      version: 1,
      createdAt: new Date(),
      expiresAt: expiresInDays
        ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000)
        : undefined,
      purpose,
      status: 'active',
    };

    // Store encrypted key and metadata in Redis
    await redis.set(`${this.KEY_PREFIX}${keyId}`, encryptedKey);
    await redis.set(
      `${this.METADATA_PREFIX}${keyId}`,
      JSON.stringify(metadata)
    );

    // Set expiration if specified
    if (expiresInDays) {
      await redis.expire(
        `${this.KEY_PREFIX}${keyId}`,
        expiresInDays * 24 * 60 * 60
      );
      await redis.expire(
        `${this.METADATA_PREFIX}${keyId}`,
        expiresInDays * 24 * 60 * 60
      );
    }

    return metadata;
  }

  /**
   * Retrieve a key by ID
   */
  async getKey(keyId: string): Promise<string | null> {
    const encryptedKey = await redis.get(`${this.KEY_PREFIX}${keyId}`);

    if (!encryptedKey) {
      return null;
    }

    // Decrypt the key before returning
    return this.decryptKey(encryptedKey);
  }

  /**
   * Get key metadata
   */
  async getKeyMetadata(keyId: string): Promise<KeyMetadata | null> {
    const metadataJson = await redis.get(`${this.METADATA_PREFIX}${keyId}`);

    if (!metadataJson) {
      return null;
    }

    return JSON.parse(metadataJson);
  }

  /**
   * Rotate a key (create new version and mark old as rotated)
   */
  async rotateKey(oldKeyId: string): Promise<KeyMetadata> {
    const oldMetadata = await this.getKeyMetadata(oldKeyId);

    if (!oldMetadata) {
      throw new Error('Key not found');
    }

    // Generate new key with incremented version
    const newKeyId = crypto.randomUUID();
    const encryptionKey = crypto.randomBytes(32).toString('hex');
    const encryptedKey = this.encryptKey(encryptionKey);

    const newMetadata: KeyMetadata = {
      keyId: newKeyId,
      version: oldMetadata.version + 1,
      createdAt: new Date(),
      expiresAt: oldMetadata.expiresAt,
      purpose: oldMetadata.purpose,
      status: 'active',
    };

    // Store new key
    await redis.set(`${this.KEY_PREFIX}${newKeyId}`, encryptedKey);
    await redis.set(
      `${this.METADATA_PREFIX}${newKeyId}`,
      JSON.stringify(newMetadata)
    );

    // Mark old key as rotated
    oldMetadata.status = 'rotated';
    await redis.set(
      `${this.METADATA_PREFIX}${oldKeyId}`,
      JSON.stringify(oldMetadata)
    );

    return newMetadata;
  }

  /**
   * Delete a key (use with caution - may make encrypted data unrecoverable)
   */
  async deleteKey(keyId: string): Promise<void> {
    await redis.del(`${this.KEY_PREFIX}${keyId}`);
    await redis.del(`${this.METADATA_PREFIX}${keyId}`);
  }

  /**
   * List all keys by purpose
   */
  async listKeysByPurpose(
    purpose: 'chat' | 'location' | 'user-data' | 'analytics'
  ): Promise<KeyMetadata[]> {
    const keys = await redis.keys(`${this.METADATA_PREFIX}*`);
    const metadataList: KeyMetadata[] = [];

    for (const key of keys) {
      const metadataJson = await redis.get(key);
      if (metadataJson) {
        const metadata = JSON.parse(metadataJson);
        if (metadata.purpose === purpose) {
          metadataList.push(metadata);
        }
      }
    }

    return metadataList;
  }

  /**
   * Clean up expired keys
   */
  async cleanupExpiredKeys(): Promise<number> {
    const keys = await redis.keys(`${this.METADATA_PREFIX}*`);
    let deletedCount = 0;

    for (const key of keys) {
      const metadataJson = await redis.get(key);
      if (metadataJson) {
        const metadata: KeyMetadata = JSON.parse(metadataJson);

        if (metadata.expiresAt && new Date(metadata.expiresAt) < new Date()) {
          const keyId = metadata.keyId;
          await this.deleteKey(keyId);
          deletedCount++;
        }
      }
    }

    return deletedCount;
  }

  /**
   * Encrypt a key using the master key (key encryption key pattern)
   */
  private encryptKey(key: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(
      'aes-256-gcm',
      Buffer.from(this.MASTER_KEY, 'hex'),
      iv
    );

    let encrypted = cipher.update(key, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag().toString('hex');

    // Return as JSON with IV and auth tag
    return JSON.stringify({
      encryptedContent: encrypted,
      iv: iv.toString('hex'),
      authTag,
    });
  }

  /**
   * Decrypt a key using the master key
   */
  private decryptKey(encryptedKeyJson: string): string {
    const { encryptedContent, iv, authTag } = JSON.parse(encryptedKeyJson);

    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      Buffer.from(this.MASTER_KEY, 'hex'),
      Buffer.from(iv, 'hex')
    );
    decipher.setAuthTag(Buffer.from(authTag, 'hex'));

    let decrypted = decipher.update(encryptedContent, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }

  /**
   * Get statistics about key usage
   */
  async getKeyStatistics(): Promise<{
    totalKeys: number;
    activeKeys: number;
    rotatedKeys: number;
    expiredKeys: number;
    keysByPurpose: Record<string, number>;
  }> {
    const keys = await redis.keys(`${this.METADATA_PREFIX}*`);

    let totalKeys = 0;
    let activeKeys = 0;
    let rotatedKeys = 0;
    let expiredKeys = 0;
    const keysByPurpose: Record<string, number> = {
      chat: 0,
      location: 0,
      'user-data': 0,
      analytics: 0,
    };

    for (const key of keys) {
      const metadataJson = await redis.get(key);
      if (metadataJson) {
        const metadata: KeyMetadata = JSON.parse(metadataJson);
        totalKeys++;

        if (metadata.status === 'active') activeKeys++;
        if (metadata.status === 'rotated') rotatedKeys++;
        if (metadata.expiresAt && new Date(metadata.expiresAt) < new Date())
          expiredKeys++;

        keysByPurpose[metadata.purpose] =
          (keysByPurpose[metadata.purpose] || 0) + 1;
      }
    }

    return {
      totalKeys,
      activeKeys,
      rotatedKeys,
      expiredKeys,
      keysByPurpose,
    };
  }
}

// Export singleton instance
export const keyManagementService = new KeyManagementService();

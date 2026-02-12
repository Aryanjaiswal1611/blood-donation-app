import { keyManagementService } from '../keyManagementService';
import { redis } from '../../config/redis';

describe('KeyManagementService', () => {
  beforeAll(async () => {
    // Ensure Redis is connected
    if (!redis.getConnectionStatus()) {
      await redis.connect();
    }
  });

  afterEach(async () => {
    // Clean up test keys
    const keys = await redis.keys('encryption:*');
    if (keys.length > 0) {
      await Promise.all(keys.map(key => redis.del(key)));
    }
  });

  afterAll(async () => {
    await redis.disconnect();
  });

  describe('generateKey', () => {
    it('should generate a new encryption key with metadata', async () => {
      const metadata = await keyManagementService.generateKey('chat');

      expect(metadata).toHaveProperty('keyId');
      expect(metadata).toHaveProperty('version', 1);
      expect(metadata).toHaveProperty('createdAt');
      expect(metadata).toHaveProperty('purpose', 'chat');
      expect(metadata).toHaveProperty('status', 'active');
    });

    it('should generate keys for different purposes', async () => {
      const purposes: Array<'chat' | 'location' | 'user-data' | 'analytics'> = [
        'chat',
        'location',
        'user-data',
        'analytics'
      ];

      for (const purpose of purposes) {
        const metadata = await keyManagementService.generateKey(purpose);
        expect(metadata.purpose).toBe(purpose);
      }
    });

    it('should set expiration when specified', async () => {
      const expiresInDays = 30;
      const metadata = await keyManagementService.generateKey('chat', expiresInDays);

      expect(metadata.expiresAt).toBeDefined();
      const expectedExpiry = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
      const actualExpiry = new Date(metadata.expiresAt!);

      // Allow 1 second tolerance
      expect(Math.abs(actualExpiry.getTime() - expectedExpiry.getTime())).toBeLessThan(1000);
    });

    it('should generate unique key IDs', async () => {
      const metadata1 = await keyManagementService.generateKey('chat');
      const metadata2 = await keyManagementService.generateKey('chat');

      expect(metadata1.keyId).not.toBe(metadata2.keyId);
    });
  });

  describe('getKey', () => {
    it('should retrieve a stored key', async () => {
      const metadata = await keyManagementService.generateKey('location');
      const retrievedKey = await keyManagementService.getKey(metadata.keyId);

      expect(retrievedKey).toBeDefined();
      expect(retrievedKey).toHaveLength(64); // 32 bytes = 64 hex characters
    });

    it('should return null for non-existent key', async () => {
      const key = await keyManagementService.getKey('non-existent-key-id');
      expect(key).toBeNull();
    });

    it('should decrypt stored keys correctly', async () => {
      const metadata = await keyManagementService.generateKey('user-data');
      const key1 = await keyManagementService.getKey(metadata.keyId);
      const key2 = await keyManagementService.getKey(metadata.keyId);

      expect(key1).toBe(key2);
    });
  });

  describe('getKeyMetadata', () => {
    it('should retrieve key metadata', async () => {
      const originalMetadata = await keyManagementService.generateKey('analytics');
      const retrievedMetadata = await keyManagementService.getKeyMetadata(originalMetadata.keyId);

      expect(retrievedMetadata).toBeDefined();
      expect(retrievedMetadata!.keyId).toBe(originalMetadata.keyId);
      expect(retrievedMetadata!.purpose).toBe('analytics');
      expect(retrievedMetadata!.status).toBe('active');
    });

    it('should return null for non-existent metadata', async () => {
      const metadata = await keyManagementService.getKeyMetadata('non-existent-key-id');
      expect(metadata).toBeNull();
    });
  });

  describe('rotateKey', () => {
    it('should create a new key version and mark old as rotated', async () => {
      const oldMetadata = await keyManagementService.generateKey('chat');
      const newMetadata = await keyManagementService.rotateKey(oldMetadata.keyId);

      expect(newMetadata.keyId).not.toBe(oldMetadata.keyId);
      expect(newMetadata.version).toBe(oldMetadata.version + 1);
      expect(newMetadata.purpose).toBe(oldMetadata.purpose);
      expect(newMetadata.status).toBe('active');

      // Check old key is marked as rotated
      const oldMetadataUpdated = await keyManagementService.getKeyMetadata(oldMetadata.keyId);
      expect(oldMetadataUpdated!.status).toBe('rotated');
    });

    it('should throw error when rotating non-existent key', async () => {
      await expect(
        keyManagementService.rotateKey('non-existent-key-id')
      ).rejects.toThrow('Key not found');
    });

    it('should preserve expiration settings during rotation', async () => {
      const oldMetadata = await keyManagementService.generateKey('location', 30);
      const newMetadata = await keyManagementService.rotateKey(oldMetadata.keyId);

      expect(newMetadata.expiresAt).toBeDefined();
    });
  });

  describe('deleteKey', () => {
    it('should delete a key and its metadata', async () => {
      const metadata = await keyManagementService.generateKey('user-data');
      await keyManagementService.deleteKey(metadata.keyId);

      const key = await keyManagementService.getKey(metadata.keyId);
      const retrievedMetadata = await keyManagementService.getKeyMetadata(metadata.keyId);

      expect(key).toBeNull();
      expect(retrievedMetadata).toBeNull();
    });

    it('should not throw error when deleting non-existent key', async () => {
      await expect(
        keyManagementService.deleteKey('non-existent-key-id')
      ).resolves.not.toThrow();
    });
  });

  describe('listKeysByPurpose', () => {
    it('should list all keys for a specific purpose', async () => {
      await keyManagementService.generateKey('chat');
      await keyManagementService.generateKey('chat');
      await keyManagementService.generateKey('location');

      const chatKeys = await keyManagementService.listKeysByPurpose('chat');
      expect(chatKeys).toHaveLength(2);
      expect(chatKeys.every(k => k.purpose === 'chat')).toBe(true);
    });

    it('should return empty array when no keys exist for purpose', async () => {
      const keys = await keyManagementService.listKeysByPurpose('analytics');
      expect(keys).toEqual([]);
    });
  });

  describe('cleanupExpiredKeys', () => {
    it('should delete expired keys', async () => {
      // Create a key that expires immediately (for testing)
      const metadata = await keyManagementService.generateKey('chat', 0);
      
      // Wait a bit to ensure expiration
      await new Promise(resolve => setTimeout(resolve, 100));

      // Manually set expiration in the past
      const updatedMetadata = { ...metadata, expiresAt: new Date(Date.now() - 1000) };
      await redis.set(`encryption:metadata:${metadata.keyId}`, JSON.stringify(updatedMetadata));

      const deletedCount = await keyManagementService.cleanupExpiredKeys();
      expect(deletedCount).toBeGreaterThan(0);

      const key = await keyManagementService.getKey(metadata.keyId);
      expect(key).toBeNull();
    });

    it('should not delete non-expired keys', async () => {
      const metadata = await keyManagementService.generateKey('location', 30);
      await keyManagementService.cleanupExpiredKeys();

      const key = await keyManagementService.getKey(metadata.keyId);
      expect(key).not.toBeNull();
    });
  });

  describe('getKeyStatistics', () => {
    it('should return accurate statistics', async () => {
      await keyManagementService.generateKey('chat');
      await keyManagementService.generateKey('chat');
      await keyManagementService.generateKey('location');
      
      const chatMetadata = await keyManagementService.generateKey('chat');
      await keyManagementService.rotateKey(chatMetadata.keyId);

      const stats = await keyManagementService.getKeyStatistics();

      expect(stats.totalKeys).toBeGreaterThanOrEqual(4);
      expect(stats.activeKeys).toBeGreaterThanOrEqual(3);
      expect(stats.rotatedKeys).toBeGreaterThanOrEqual(1);
      expect(stats.keysByPurpose.chat).toBeGreaterThanOrEqual(3);
      expect(stats.keysByPurpose.location).toBeGreaterThanOrEqual(1);
    });

    it('should return zero statistics when no keys exist', async () => {
      const stats = await keyManagementService.getKeyStatistics();

      expect(stats.totalKeys).toBe(0);
      expect(stats.activeKeys).toBe(0);
      expect(stats.rotatedKeys).toBe(0);
      expect(stats.expiredKeys).toBe(0);
    });
  });

  describe('Security properties', () => {
    it('should store keys encrypted in Redis', async () => {
      const metadata = await keyManagementService.generateKey('chat');
      
      // Get raw value from Redis
      const rawValue = await redis.get(`encryption:key:${metadata.keyId}`);
      expect(rawValue).toBeDefined();
      
      // Raw value should be JSON with encrypted content
      const parsed = JSON.parse(rawValue!);
      expect(parsed).toHaveProperty('encryptedContent');
      expect(parsed).toHaveProperty('iv');
      expect(parsed).toHaveProperty('authTag');
    });

    it('should not expose plaintext keys in metadata', async () => {
      const metadata = await keyManagementService.generateKey('user-data');
      
      // Metadata should not contain the actual encryption key
      expect(JSON.stringify(metadata)).not.toMatch(/[0-9a-f]{64}/);
    });

    it('should use different encryption for each stored key', async () => {
      const metadata1 = await keyManagementService.generateKey('chat');
      const metadata2 = await keyManagementService.generateKey('chat');

      const raw1 = await redis.get(`encryption:key:${metadata1.keyId}`);
      const raw2 = await redis.get(`encryption:key:${metadata2.keyId}`);

      expect(raw1).not.toBe(raw2);
    });
  });
});

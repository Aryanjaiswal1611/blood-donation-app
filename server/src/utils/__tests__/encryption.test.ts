import {
  encryptData,
  decryptData,
  encryptCoordinates,
  decryptCoordinates,
  encryptSensitiveField,
  decryptSensitiveField,
  generateEncryptionKey,
  hashForAnalytics,
  anonymizeForAnalytics,
  deriveKeyFromPassword,
  generateSalt
} from '../encryption';

describe('Encryption Utilities', () => {
  describe('encryptData and decryptData', () => {
    it('should encrypt and decrypt data correctly', () => {
      const plaintext = 'Sensitive medical information';
      const encrypted = encryptData(plaintext);

      expect(encrypted).toHaveProperty('encryptedContent');
      expect(encrypted).toHaveProperty('iv');
      expect(encrypted).toHaveProperty('authTag');
      expect(encrypted.encryptedContent).not.toBe(plaintext);

      const decrypted = decryptData(encrypted);
      expect(decrypted).toBe(plaintext);
    });

    it('should produce different ciphertext for same plaintext (due to random IV)', () => {
      const plaintext = 'Test data';
      const encrypted1 = encryptData(plaintext);
      const encrypted2 = encryptData(plaintext);

      expect(encrypted1.encryptedContent).not.toBe(encrypted2.encryptedContent);
      expect(encrypted1.iv).not.toBe(encrypted2.iv);

      // But both should decrypt to same plaintext
      expect(decryptData(encrypted1)).toBe(plaintext);
      expect(decryptData(encrypted2)).toBe(plaintext);
    });

    it('should handle empty strings', () => {
      const plaintext = '';
      const encrypted = encryptData(plaintext);
      const decrypted = decryptData(encrypted);
      expect(decrypted).toBe(plaintext);
    });

    it('should handle special characters and unicode', () => {
      const plaintext = 'Test 测试 🩸 émojis & spëcial çhars!';
      const encrypted = encryptData(plaintext);
      const decrypted = decryptData(encrypted);
      expect(decrypted).toBe(plaintext);
    });

    it('should throw error on tampered ciphertext', () => {
      const plaintext = 'Sensitive data';
      const encrypted = encryptData(plaintext);

      // Tamper with the encrypted content
      encrypted.encryptedContent = encrypted.encryptedContent.slice(0, -2) + 'XX';

      expect(() => decryptData(encrypted)).toThrow();
    });

    it('should throw error on tampered auth tag', () => {
      const plaintext = 'Sensitive data';
      const encrypted = encryptData(plaintext);

      // Tamper with the auth tag (make it invalid)
      const tamperedTag = '0'.repeat(encrypted.authTag!.length);
      encrypted.authTag = tamperedTag;

      expect(() => decryptData(encrypted)).toThrow();
    });
  });

  describe('encryptCoordinates and decryptCoordinates', () => {
    it('should encrypt and decrypt coordinates correctly', () => {
      const latitude = 40.7128;
      const longitude = -74.0060;

      const encrypted = encryptCoordinates(latitude, longitude);
      expect(encrypted).toHaveProperty('encryptedContent');
      expect(encrypted).toHaveProperty('iv');

      const decrypted = decryptCoordinates(encrypted);
      expect(decrypted.latitude).toBe(latitude);
      expect(decrypted.longitude).toBe(longitude);
    });

    it('should handle negative coordinates', () => {
      const latitude = -33.8688;
      const longitude = 151.2093;

      const encrypted = encryptCoordinates(latitude, longitude);
      const decrypted = decryptCoordinates(encrypted);

      expect(decrypted.latitude).toBe(latitude);
      expect(decrypted.longitude).toBe(longitude);
    });

    it('should handle edge case coordinates', () => {
      const testCases = [
        { latitude: 0, longitude: 0 },
        { latitude: 90, longitude: 180 },
        { latitude: -90, longitude: -180 },
      ];

      testCases.forEach(coords => {
        const encrypted = encryptCoordinates(coords.latitude, coords.longitude);
        const decrypted = decryptCoordinates(encrypted);
        expect(decrypted.latitude).toBe(coords.latitude);
        expect(decrypted.longitude).toBe(coords.longitude);
      });
    });
  });

  describe('encryptSensitiveField and decryptSensitiveField', () => {
    it('should encrypt and decrypt sensitive fields', () => {
      const sensitiveData = 'Patient medical record #12345';
      const encrypted = encryptSensitiveField(sensitiveData);
      const decrypted = decryptSensitiveField(encrypted);

      expect(decrypted).toBe(sensitiveData);
      expect(encrypted.encryptedContent).not.toContain(sensitiveData);
    });
  });

  describe('generateEncryptionKey', () => {
    it('should generate a valid 32-byte key', () => {
      const key = generateEncryptionKey();
      expect(key).toHaveLength(64); // 32 bytes = 64 hex characters
      expect(/^[0-9a-f]+$/i.test(key)).toBe(true);
    });

    it('should generate unique keys', () => {
      const key1 = generateEncryptionKey();
      const key2 = generateEncryptionKey();
      expect(key1).not.toBe(key2);
    });

    it('should generate keys that work with encryption', () => {
      const key = generateEncryptionKey();
      const plaintext = 'Test with custom key';
      const encrypted = encryptData(plaintext, key);
      const decrypted = decryptData(encrypted, key);
      expect(decrypted).toBe(plaintext);
    });
  });

  describe('hashForAnalytics', () => {
    it('should produce consistent hashes for same input', () => {
      const data = 'user@example.com';
      const hash1 = hashForAnalytics(data);
      const hash2 = hashForAnalytics(data);
      expect(hash1).toBe(hash2);
    });

    it('should produce different hashes for different inputs', () => {
      const hash1 = hashForAnalytics('user1@example.com');
      const hash2 = hashForAnalytics('user2@example.com');
      expect(hash1).not.toBe(hash2);
    });

    it('should produce irreversible hashes', () => {
      const email = 'sensitive@example.com';
      const hash = hashForAnalytics(email);
      expect(hash).not.toContain(email);
      expect(hash).toHaveLength(64); // SHA-256 produces 64 hex characters
    });
  });

  describe('anonymizeForAnalytics', () => {
    it('should remove PII from user data', () => {
      const userData = {
        userId: '507f1f77bcf86cd799439011',
        email: 'john.doe@example.com',
        firstName: 'John',
        lastName: 'Doe',
        phoneNumber: '+1234567890',
        address: '123 Main St',
        bloodGroup: 'O+',
        donationCount: 5
      };

      const anonymized = anonymizeForAnalytics(userData);

      // Should hash identifiers
      expect(anonymized.userId).not.toBe(userData.userId);
      expect(anonymized.email).not.toBe(userData.email);

      // Should remove PII
      expect(anonymized.firstName).toBeUndefined();
      expect(anonymized.lastName).toBeUndefined();
      expect(anonymized.phoneNumber).toBeUndefined();
      expect(anonymized.address).toBeUndefined();

      // Should keep non-PII data
      expect(anonymized.bloodGroup).toBe('O+');
      expect(anonymized.donationCount).toBe(5);
    });

    it('should generalize location data', () => {
      const userData = {
        userId: '507f1f77bcf86cd799439011',
        location: {
          latitude: 40.7128,
          longitude: -74.0060,
          city: 'New York',
          state: 'NY'
        }
      };

      const anonymized = anonymizeForAnalytics(userData);

      // Should remove precise coordinates
      expect(anonymized.location).toBeDefined();
      expect(anonymized.location.latitude).toBeUndefined();
      expect(anonymized.location.longitude).toBeUndefined();
    });

    it('should handle missing fields gracefully', () => {
      const userData = {
        bloodGroup: 'A+',
        donationCount: 3
      };

      const anonymized = anonymizeForAnalytics(userData);
      expect(anonymized.bloodGroup).toBe('A+');
      expect(anonymized.donationCount).toBe(3);
    });
  });

  describe('deriveKeyFromPassword and generateSalt', () => {
    it('should derive consistent keys from same password and salt', () => {
      const password = 'SecurePassword123!';
      const salt = generateSalt();

      const key1 = deriveKeyFromPassword(password, salt);
      const key2 = deriveKeyFromPassword(password, salt);

      expect(key1).toBe(key2);
      expect(key1).toHaveLength(64); // 32 bytes = 64 hex characters
    });

    it('should derive different keys for different passwords', () => {
      const salt = generateSalt();
      const key1 = deriveKeyFromPassword('password1', salt);
      const key2 = deriveKeyFromPassword('password2', salt);

      expect(key1).not.toBe(key2);
    });

    it('should derive different keys for different salts', () => {
      const password = 'SamePassword';
      const salt1 = generateSalt();
      const salt2 = generateSalt();

      const key1 = deriveKeyFromPassword(password, salt1);
      const key2 = deriveKeyFromPassword(password, salt2);

      expect(key1).not.toBe(key2);
    });

    it('should generate unique salts', () => {
      const salt1 = generateSalt();
      const salt2 = generateSalt();
      expect(salt1).not.toBe(salt2);
      expect(salt1).toHaveLength(32); // 16 bytes = 32 hex characters
    });

    it('should work with derived keys for encryption', () => {
      const password = 'UserPassword123';
      const salt = generateSalt();
      const key = deriveKeyFromPassword(password, salt);

      const plaintext = 'Sensitive user data';
      const encrypted = encryptData(plaintext, key);
      const decrypted = decryptData(encrypted, key);

      expect(decrypted).toBe(plaintext);
    });
  });

  describe('Security properties', () => {
    it('should use different IVs for each encryption', () => {
      const plaintext = 'Same data';
      const encrypted1 = encryptData(plaintext);
      const encrypted2 = encryptData(plaintext);

      expect(encrypted1.iv).not.toBe(encrypted2.iv);
    });

    it('should not leak plaintext in encrypted output', () => {
      const plaintext = 'VerySecretData123';
      const encrypted = encryptData(plaintext);

      expect(encrypted.encryptedContent).not.toContain(plaintext);
      expect(encrypted.iv).not.toContain(plaintext);
      expect(encrypted.authTag).not.toContain(plaintext);
    });

    it('should handle large data', () => {
      const largeData = 'A'.repeat(10000);
      const encrypted = encryptData(largeData);
      const decrypted = decryptData(encrypted);

      expect(decrypted).toBe(largeData);
      expect(decrypted).toHaveLength(10000);
    });
  });
});

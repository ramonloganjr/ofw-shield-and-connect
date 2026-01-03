import { encrypt, decrypt, encryptBuffer, decryptBuffer, generateKey } from '../utils/encryption';

describe('Encryption Utilities', () => {
  const testPassword = 'test-password-123';
  
  describe('encrypt and decrypt', () => {
    it('should encrypt and decrypt string data correctly', () => {
      const originalData = 'Hello, World! This is sensitive data.';
      const encrypted = encrypt(originalData, testPassword);
      
      expect(encrypted.encrypted).toBeDefined();
      expect(encrypted.iv).toBeDefined();
      expect(encrypted.salt).toBeDefined();
      expect(encrypted.tag).toBeDefined();
      expect(encrypted.encrypted).not.toBe(originalData);
      
      const decrypted = decrypt(encrypted, testPassword);
      expect(decrypted).toBe(originalData);
    });

    it('should produce different ciphertext for same plaintext', () => {
      const data = 'Same data';
      const encrypted1 = encrypt(data, testPassword);
      const encrypted2 = encrypt(data, testPassword);
      
      expect(encrypted1.encrypted).not.toBe(encrypted2.encrypted);
      expect(encrypted1.iv).not.toBe(encrypted2.iv);
      expect(encrypted1.salt).not.toBe(encrypted2.salt);
    });

    it('should fail decryption with wrong password', () => {
      const data = 'Secret data';
      const encrypted = encrypt(data, testPassword);
      
      expect(() => decrypt(encrypted, 'wrong-password')).toThrow();
    });

    it('should handle empty string', () => {
      const data = '';
      const encrypted = encrypt(data, testPassword);
      const decrypted = decrypt(encrypted, testPassword);
      expect(decrypted).toBe(data);
    });

    it('should handle unicode characters', () => {
      const data = '你好世界 🌍 مرحبا';
      const encrypted = encrypt(data, testPassword);
      const decrypted = decrypt(encrypted, testPassword);
      expect(decrypted).toBe(data);
    });
  });


  describe('encryptBuffer and decryptBuffer', () => {
    it('should encrypt and decrypt buffer data correctly', () => {
      const originalData = Buffer.from('Binary data for testing');
      const { encrypted, metadata } = encryptBuffer(originalData, testPassword);
      
      expect(encrypted).toBeInstanceOf(Buffer);
      expect(metadata.iv).toBeDefined();
      expect(metadata.salt).toBeDefined();
      expect(metadata.tag).toBeDefined();
      
      const decrypted = decryptBuffer(encrypted, metadata, testPassword);
      expect(decrypted.equals(originalData)).toBe(true);
    });

    it('should handle large buffers', () => {
      const largeData = Buffer.alloc(1024 * 1024, 'x'); // 1MB
      const { encrypted, metadata } = encryptBuffer(largeData, testPassword);
      const decrypted = decryptBuffer(encrypted, metadata, testPassword);
      expect(decrypted.equals(largeData)).toBe(true);
    });
  });

  describe('generateKey', () => {
    it('should generate a key of correct length', () => {
      const key = generateKey();
      expect(key).toBeDefined();
      expect(typeof key).toBe('string');
      expect(key.length).toBe(64); // 32 bytes = 64 hex chars
    });

    it('should generate unique keys', () => {
      const key1 = generateKey();
      const key2 = generateKey();
      expect(key1).not.toBe(key2);
    });
  });
});

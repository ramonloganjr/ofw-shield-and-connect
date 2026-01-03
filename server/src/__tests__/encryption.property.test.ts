import fc from 'fast-check';
import { encrypt, decrypt, encryptBuffer, decryptBuffer } from '../utils/encryption';

/**
 * **Feature: ofw-shield-connect, Property 3: Emergency media encryption round-trip**
 * **Feature: ofw-shield-connect, Property 11: Document vault round-trip**
 * **Validates: Requirements 1.4, 4.1, 4.2**
 * 
 * For any audio/video recording or document, encrypting then decrypting 
 * with the correct key shall produce data identical to the original.
 */
describe('Encryption Property Tests', () => {
  // **Feature: ofw-shield-connect, Property 3: Emergency media encryption round-trip**
  // **Feature: ofw-shield-connect, Property 11: Document vault round-trip**
  // **Validates: Requirements 1.4, 4.1, 4.2**
  describe('Property 3 & 11: Encryption round-trip', () => {
    it('should round-trip any string data through encryption/decryption', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 0, maxLength: 10000 }),
          fc.string({ minLength: 8, maxLength: 64 }),
          (plaintext, password) => {
            const encrypted = encrypt(plaintext, password);
            const decrypted = decrypt(encrypted, password);
            return decrypted === plaintext;
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should round-trip any buffer data through encryption/decryption', () => {
      fc.assert(
        fc.property(
          fc.uint8Array({ minLength: 0, maxLength: 10000 }),
          fc.string({ minLength: 8, maxLength: 64 }),
          (data, password) => {
            const buffer = Buffer.from(data);
            const { encrypted, metadata } = encryptBuffer(buffer, password);
            const decrypted = decryptBuffer(encrypted, metadata, password);
            return decrypted.equals(buffer);
          }
        ),
        { numRuns: 100 }
      );
    });


    it('should produce different ciphertext for same plaintext (semantic security)', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 1000 }),
          fc.string({ minLength: 8, maxLength: 64 }),
          (plaintext, password) => {
            const encrypted1 = encrypt(plaintext, password);
            const encrypted2 = encrypt(plaintext, password);
            // Different IV and salt should produce different ciphertext
            return encrypted1.encrypted !== encrypted2.encrypted ||
                   encrypted1.iv !== encrypted2.iv ||
                   encrypted1.salt !== encrypted2.salt;
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should fail decryption with wrong password', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 1000 }),
          fc.string({ minLength: 8, maxLength: 64 }),
          fc.string({ minLength: 8, maxLength: 64 }),
          (plaintext, correctPassword, wrongPassword) => {
            fc.pre(correctPassword !== wrongPassword);
            const encrypted = encrypt(plaintext, correctPassword);
            try {
              decrypt(encrypted, wrongPassword);
              return false; // Should have thrown
            } catch {
              return true; // Expected behavior
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle unicode and special characters', () => {
      fc.assert(
        fc.property(
          fc.unicodeString({ minLength: 0, maxLength: 5000 }),
          fc.string({ minLength: 8, maxLength: 64 }),
          (plaintext, password) => {
            const encrypted = encrypt(plaintext, password);
            const decrypted = decrypt(encrypted, password);
            return decrypted === plaintext;
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});

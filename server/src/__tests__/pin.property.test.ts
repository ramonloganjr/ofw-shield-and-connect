import fc from 'fast-check';
import { isValidPinFormat, hashPin, verifyPin, generateRandomPin } from '../utils/pin';

/**
 * **Feature: ofw-shield-connect, Property 44: PIN format enforcement**
 * **Feature: ofw-shield-connect, Property 45: Credential validation correctness**
 * **Validates: Requirements 13.1, 13.2**
 */
describe('PIN Property Tests', () => {
  // **Feature: ofw-shield-connect, Property 44: PIN format enforcement**
  // **Validates: Requirements 13.1**
  describe('Property 44: PIN format enforcement', () => {
    it('should accept only 6-digit numeric PINs', () => {
      fc.assert(
        fc.property(
          fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), { minLength: 6, maxLength: 6 }),
          (validPin) => {
            return isValidPinFormat(validPin) === true;
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should reject PINs with wrong length', () => {
      fc.assert(
        fc.property(
          fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), { minLength: 0, maxLength: 5 }),
          (shortPin) => {
            return isValidPinFormat(shortPin) === false;
          }
        ),
        { numRuns: 100 }
      );

      fc.assert(
        fc.property(
          fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), { minLength: 7, maxLength: 20 }),
          (longPin) => {
            return isValidPinFormat(longPin) === false;
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should reject PINs with non-numeric characters', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 6, maxLength: 6 }).filter(s => /[^0-9]/.test(s)),
          (invalidPin) => {
            return isValidPinFormat(invalidPin) === false;
          }
        ),
        { numRuns: 100 }
      );
    });
  });


  // **Feature: ofw-shield-connect, Property 45: Credential validation correctness**
  // **Validates: Requirements 13.2**
  describe('Property 45: Credential validation correctness', () => {
    it('should verify correct PIN against its hash', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), { minLength: 6, maxLength: 6 }),
          async (pin) => {
            const hash = await hashPin(pin);
            const isValid = await verifyPin(pin, hash);
            return isValid === true;
          }
        ),
        { numRuns: 10 }
      );
    }, 60000);

    it('should reject incorrect PIN against hash', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), { minLength: 6, maxLength: 6 }),
          fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), { minLength: 6, maxLength: 6 }),
          async (correctPin, wrongPin) => {
            fc.pre(correctPin !== wrongPin);
            const hash = await hashPin(correctPin);
            const isValid = await verifyPin(wrongPin, hash);
            return isValid === false;
          }
        ),
        { numRuns: 10 }
      );
    }, 60000);

    it('should produce different hashes for same PIN (salting)', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), { minLength: 6, maxLength: 6 }),
          async (pin) => {
            const hash1 = await hashPin(pin);
            const hash2 = await hashPin(pin);
            return hash1 !== hash2;
          }
        ),
        { numRuns: 5 }
      );
    }, 60000);
  });

  describe('generateRandomPin', () => {
    it('should generate valid 6-digit PINs', () => {
      fc.assert(
        fc.property(
          fc.constant(null),
          () => {
            const pin = generateRandomPin();
            return isValidPinFormat(pin);
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});

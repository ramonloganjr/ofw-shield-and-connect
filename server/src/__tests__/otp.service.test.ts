import { 
  generateOTPCode, 
  isValidPhoneNumber, 
  normalizePhoneNumber 
} from '../services/otp.service';

describe('OTP Service Utilities', () => {
  describe('generateOTPCode', () => {
    it('should generate a 6-digit code', () => {
      const code = generateOTPCode();
      expect(code).toMatch(/^\d{6}$/);
    });

    it('should generate codes within valid range (100000-999999)', () => {
      for (let i = 0; i < 100; i++) {
        const code = generateOTPCode();
        const numCode = parseInt(code, 10);
        expect(numCode).toBeGreaterThanOrEqual(100000);
        expect(numCode).toBeLessThanOrEqual(999999);
      }
    });

    it('should generate different codes on subsequent calls', () => {
      const codes = new Set<string>();
      for (let i = 0; i < 50; i++) {
        codes.add(generateOTPCode());
      }
      // With cryptographic randomness, we expect most codes to be unique
      expect(codes.size).toBeGreaterThan(40);
    });
  });

  describe('isValidPhoneNumber', () => {
    it('should accept valid international phone numbers', () => {
      expect(isValidPhoneNumber('+639123456789')).toBe(true);
      expect(isValidPhoneNumber('+14155551234')).toBe(true);
      expect(isValidPhoneNumber('+447911123456')).toBe(true);
      expect(isValidPhoneNumber('+8613912345678')).toBe(true);
    });

    it('should accept phone numbers with spaces and dashes', () => {
      expect(isValidPhoneNumber('+63 912 345 6789')).toBe(true);
      expect(isValidPhoneNumber('+1-415-555-1234')).toBe(true);
      expect(isValidPhoneNumber('+44 (791) 112-3456')).toBe(true);
    });

    it('should reject invalid phone numbers', () => {
      expect(isValidPhoneNumber('')).toBe(false);
      expect(isValidPhoneNumber('123456789')).toBe(false);
      expect(isValidPhoneNumber('+0123456789')).toBe(false);
      expect(isValidPhoneNumber('+1')).toBe(false);
      expect(isValidPhoneNumber('phone')).toBe(false);
    });

    it('should reject phone numbers without country code', () => {
      expect(isValidPhoneNumber('09123456789')).toBe(false);
      expect(isValidPhoneNumber('4155551234')).toBe(false);
    });
  });

  describe('normalizePhoneNumber', () => {
    it('should remove spaces, dashes, and parentheses', () => {
      expect(normalizePhoneNumber('+63 912 345 6789')).toBe('+639123456789');
      expect(normalizePhoneNumber('+1-415-555-1234')).toBe('+14155551234');
      expect(normalizePhoneNumber('+44 (791) 112-3456')).toBe('+447911123456');
    });

    it('should not modify already normalized numbers', () => {
      expect(normalizePhoneNumber('+639123456789')).toBe('+639123456789');
    });
  });
});

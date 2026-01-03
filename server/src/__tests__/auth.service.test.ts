/**
 * Unit tests for authentication flows
 * **Validates: Requirements 13.1, 13.2, 13.3**
 * 
 * Tests registration, login, and session management functionality.
 * Note: These tests focus on the PIN utility functions and JWT service
 * since the full auth service requires MongoDB connection.
 */

import { isValidPinFormat, hashPin, verifyPin, generateRandomPin } from '../utils/pin';
import jwtService from '../services/jwt.service';

describe('Authentication Flows Unit Tests', () => {
  describe('Registration Flow - PIN Validation (Requirement 13.1)', () => {
    it('should validate 6-digit PIN format', () => {
      // Valid PINs
      expect(isValidPinFormat('123456')).toBe(true);
      expect(isValidPinFormat('000000')).toBe(true);
      expect(isValidPinFormat('999999')).toBe(true);
    });

    it('should reject invalid PIN formats', () => {
      // Too short
      expect(isValidPinFormat('12345')).toBe(false);
      expect(isValidPinFormat('')).toBe(false);
      
      // Too long
      expect(isValidPinFormat('1234567')).toBe(false);
      
      // Non-numeric
      expect(isValidPinFormat('12345a')).toBe(false);
      expect(isValidPinFormat('abcdef')).toBe(false);
      expect(isValidPinFormat('12 456')).toBe(false);
    });

    it('should generate valid random PINs', () => {
      for (let i = 0; i < 10; i++) {
        const pin = generateRandomPin();
        expect(isValidPinFormat(pin)).toBe(true);
        expect(pin.length).toBe(6);
      }
    });

    it('should hash PIN securely', async () => {
      const pin = '123456';
      const hash = await hashPin(pin);
      
      // Hash should be different from original
      expect(hash).not.toBe(pin);
      
      // Hash should be a non-empty string
      expect(typeof hash).toBe('string');
      expect(hash.length).toBeGreaterThan(0);
    });

    it('should produce different hashes for same PIN (salting)', async () => {
      const pin = '123456';
      const hash1 = await hashPin(pin);
      const hash2 = await hashPin(pin);
      
      // Hashes should be different due to salting
      expect(hash1).not.toBe(hash2);
    });
  });

  describe('Login Flow - Credential Validation (Requirement 13.2)', () => {
    it('should verify correct PIN against hash', async () => {
      const pin = '654321';
      const hash = await hashPin(pin);
      
      const isValid = await verifyPin(pin, hash);
      expect(isValid).toBe(true);
    });

    it('should reject incorrect PIN', async () => {
      const correctPin = '123456';
      const wrongPin = '654321';
      const hash = await hashPin(correctPin);
      
      const isValid = await verifyPin(wrongPin, hash);
      expect(isValid).toBe(false);
    });

    it('should reject empty PIN', async () => {
      const pin = '123456';
      const hash = await hashPin(pin);
      
      const isValid = await verifyPin('', hash);
      expect(isValid).toBe(false);
    });
  });

  describe('Session Management - JWT Tokens (Requirement 13.2)', () => {
    const testUserId = 'user-123';
    const testPhone = '+639123456789';

    it('should generate token pair on successful login', () => {
      const tokens = jwtService.generateTokenPair(testUserId, testPhone);
      
      expect(tokens.accessToken).toBeDefined();
      expect(tokens.refreshToken).toBeDefined();
      expect(tokens.accessTokenExpiresAt).toBeInstanceOf(Date);
      expect(tokens.refreshTokenExpiresAt).toBeInstanceOf(Date);
    });

    it('should verify access token contains correct user info', () => {
      const tokens = jwtService.generateTokenPair(testUserId, testPhone);
      const result = jwtService.verifyAccessToken(tokens.accessToken);
      
      expect(result.valid).toBe(true);
      expect(result.payload?.userId).toBe(testUserId);
      expect(result.payload?.phone).toBe(testPhone);
    });

    it('should allow token refresh with valid refresh token', () => {
      const tokens = jwtService.generateTokenPair(testUserId, testPhone);
      const result = jwtService.refreshTokens(tokens.refreshToken);
      
      expect(result.success).toBe(true);
      expect(result.tokens?.accessToken).toBeDefined();
      expect(result.tokens?.refreshToken).toBeDefined();
    });

    it('should revoke tokens on logout', () => {
      const tokens = jwtService.generateTokenPair(testUserId, testPhone);
      
      // Revoke all tokens
      jwtService.revokeAllUserTokens(testUserId);
      
      // Refresh should fail after revocation
      const result = jwtService.refreshTokens(tokens.refreshToken);
      expect(result.success).toBe(false);
    });

    it('should detect token reuse (security)', () => {
      const tokens = jwtService.generateTokenPair(testUserId, testPhone);
      
      // First refresh succeeds
      const firstRefresh = jwtService.refreshTokens(tokens.refreshToken);
      expect(firstRefresh.success).toBe(true);
      
      // Second refresh with same token fails (reuse detection)
      const secondRefresh = jwtService.refreshTokens(tokens.refreshToken);
      expect(secondRefresh.success).toBe(false);
      expect(secondRefresh.error).toBe('TOKEN_REUSED');
    });
  });

  describe('PIN Reset Flow (Requirement 13.5)', () => {
    it('should allow setting new PIN after verification', async () => {
      const oldPin = '111111';
      const newPin = '222222';
      
      // Hash old PIN
      const oldHash = await hashPin(oldPin);
      
      // Verify old PIN works
      expect(await verifyPin(oldPin, oldHash)).toBe(true);
      
      // Hash new PIN (simulating reset)
      const newHash = await hashPin(newPin);
      
      // Old PIN should not work with new hash
      expect(await verifyPin(oldPin, newHash)).toBe(false);
      
      // New PIN should work with new hash
      expect(await verifyPin(newPin, newHash)).toBe(true);
    });

    it('should validate new PIN format during reset', () => {
      // Valid new PINs
      expect(isValidPinFormat('999999')).toBe(true);
      expect(isValidPinFormat('000001')).toBe(true);
      
      // Invalid new PINs should be rejected
      expect(isValidPinFormat('12345')).toBe(false);
      expect(isValidPinFormat('abc123')).toBe(false);
    });
  });
});

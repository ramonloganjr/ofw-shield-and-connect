import jwtService from '../services/jwt.service';
import { __resetRefreshTokenStoreForTests } from '../services/refresh-token-store';

describe('JWT Service', () => {
  const testUserId = 'test-user-123';
  const testPhone = '+639123456789';

  beforeEach(() => {
    __resetRefreshTokenStoreForTests();
  });

  describe('generateTokenPair', () => {
    it('should generate valid access and refresh tokens', async () => {
      const tokens = await jwtService.generateTokenPair(testUserId, testPhone);

      expect(tokens).toHaveProperty('accessToken');
      expect(tokens).toHaveProperty('refreshToken');
      expect(tokens).toHaveProperty('accessTokenExpiresAt');
      expect(tokens).toHaveProperty('refreshTokenExpiresAt');
      expect(typeof tokens.accessToken).toBe('string');
      expect(typeof tokens.refreshToken).toBe('string');
      expect(tokens.accessToken).not.toBe(tokens.refreshToken);
    });

    it('should set expiration dates in the future', async () => {
      const tokens = await jwtService.generateTokenPair(testUserId, testPhone);
      const now = new Date();

      expect(tokens.accessTokenExpiresAt.getTime()).toBeGreaterThan(now.getTime());
      expect(tokens.refreshTokenExpiresAt.getTime()).toBeGreaterThan(now.getTime());
      expect(tokens.refreshTokenExpiresAt.getTime()).toBeGreaterThan(
        tokens.accessTokenExpiresAt.getTime()
      );
    });
  });

  describe('verifyAccessToken', () => {
    it('should verify a valid access token', async () => {
      const tokens = await jwtService.generateTokenPair(testUserId, testPhone);
      const result = jwtService.verifyAccessToken(tokens.accessToken);

      expect(result.valid).toBe(true);
      expect(result.payload).toBeDefined();
      expect(result.payload?.userId).toBe(testUserId);
      expect(result.payload?.phone).toBe(testPhone);
      expect(result.payload?.type).toBe('access');
    });

    it('should reject an invalid token', () => {
      const result = jwtService.verifyAccessToken('invalid-token');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('INVALID_TOKEN');
    });

    it('should reject a refresh token used as access token', async () => {
      const tokens = await jwtService.generateTokenPair(testUserId, testPhone);
      const result = jwtService.verifyAccessToken(tokens.refreshToken);

      expect(result.valid).toBe(false);
    });
  });

  describe('verifyRefreshToken', () => {
    it('should verify a valid refresh token', async () => {
      const tokens = await jwtService.generateTokenPair(testUserId, testPhone);
      const result = jwtService.verifyRefreshToken(tokens.refreshToken);

      expect(result.valid).toBe(true);
      expect(result.payload).toBeDefined();
      expect(result.payload?.userId).toBe(testUserId);
      expect(result.payload?.phone).toBe(testPhone);
      expect(result.payload?.type).toBe('refresh');
      expect(result.tokenId).toBeDefined();
      expect(result.family).toBeDefined();
    });

    it('should reject an access token used as refresh token', async () => {
      const tokens = await jwtService.generateTokenPair(testUserId, testPhone);
      const result = jwtService.verifyRefreshToken(tokens.accessToken);

      expect(result.valid).toBe(false);
    });
  });

  describe('refreshTokens', () => {
    it('should generate new token pair with valid refresh token', async () => {
      const originalTokens = await jwtService.generateTokenPair(testUserId, testPhone);
      const result = await jwtService.refreshTokens(originalTokens.refreshToken);

      expect(result.success).toBe(true);
      expect(result.tokens).toBeDefined();
      expect(result.tokens?.accessToken).not.toBe(originalTokens.accessToken);
      expect(result.tokens?.refreshToken).not.toBe(originalTokens.refreshToken);
    });

    it('should invalidate old refresh token after rotation', async () => {
      const originalTokens = await jwtService.generateTokenPair(testUserId, testPhone);

      // First refresh should succeed
      const firstRefresh = await jwtService.refreshTokens(originalTokens.refreshToken);
      expect(firstRefresh.success).toBe(true);

      // Second refresh with same token should fail (token reuse detection)
      const secondRefresh = await jwtService.refreshTokens(originalTokens.refreshToken);
      expect(secondRefresh.success).toBe(false);
      expect(secondRefresh.error).toBe('TOKEN_REUSED');
    });

    it('should reject invalid refresh token', async () => {
      const result = await jwtService.refreshTokens('invalid-token');

      expect(result.success).toBe(false);
      expect(result.error).toBe('INVALID_TOKEN');
    });
  });

  describe('revokeAllUserTokens', () => {
    it('should revoke all tokens for a user', async () => {
      const tokens1 = await jwtService.generateTokenPair(testUserId, testPhone);
      const tokens2 = await jwtService.generateTokenPair(testUserId, testPhone);

      // Revoke all tokens
      await jwtService.revokeAllUserTokens(testUserId);

      // Both refresh tokens should now fail
      const result1 = await jwtService.refreshTokens(tokens1.refreshToken);
      const result2 = await jwtService.refreshTokens(tokens2.refreshToken);

      expect(result1.success).toBe(false);
      expect(result2.success).toBe(false);
    });
  });
});

import jwt, { JwtPayload, SignOptions } from 'jsonwebtoken';
import crypto from 'crypto';
import config from '../config';
import { logger } from '../utils/logger';
import { getRefreshTokenStore, RefreshTokenStore } from './refresh-token-store';

export interface TokenPayload {
  userId: string;
  phone: string;
  type: 'access' | 'refresh';
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: Date;
  refreshTokenExpiresAt: Date;
}

export interface VerifyResult {
  valid: boolean;
  payload?: TokenPayload;
  error?: string;
}

function parseDuration(duration: string): number {
  const match = duration.match(/^(\d+)([smhd])$/);
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const value = parseInt(match[1], 10);
  switch (match[2]) {
    case 's': return value * 1000;
    case 'm': return value * 60 * 1000;
    case 'h': return value * 60 * 60 * 1000;
    case 'd': return value * 24 * 60 * 60 * 1000;
    default: return 7 * 24 * 60 * 60 * 1000;
  }
}

class JWTService {
  private readonly accessTokenSecret: string;
  private readonly refreshTokenSecret: string;
  private readonly accessTokenExpiry: string;
  private readonly refreshTokenExpiry: string;
  private store: RefreshTokenStore | null = null;

  constructor() {
    this.accessTokenSecret = config.jwt.secret;
    this.refreshTokenSecret = crypto
      .createHash('sha256')
      .update(config.jwt.secret + '_refresh')
      .digest('hex');
    this.accessTokenExpiry = config.jwt.expiresIn;
    this.refreshTokenExpiry = config.jwt.refreshExpiresIn;
  }

  private getStore(): RefreshTokenStore {
    if (!this.store) this.store = getRefreshTokenStore();
    return this.store;
  }

  async generateTokenPair(userId: string, phone: string): Promise<TokenPair> {
    const now = new Date();
    const accessExpiresMs = parseDuration(this.accessTokenExpiry);
    const refreshExpiresMs = parseDuration(this.refreshTokenExpiry);
    const refreshExpiresSeconds = Math.ceil(refreshExpiresMs / 1000);

    const accessTokenId = crypto.randomUUID();
    const refreshTokenId = crypto.randomUUID();
    const familyId = crypto.randomUUID();

    const accessPayload: TokenPayload & { jti: string } = {
      userId, phone, type: 'access', jti: accessTokenId,
    };
    const refreshPayload: TokenPayload & { jti: string; family: string } = {
      userId, phone, type: 'refresh', jti: refreshTokenId, family: familyId,
    };

    const signOpts: SignOptions = {
      issuer: 'ofw-shield-connect',
      subject: userId,
    };

    const accessToken = jwt.sign(accessPayload, this.accessTokenSecret, {
      ...signOpts,
      expiresIn: this.accessTokenExpiry as SignOptions['expiresIn'],
    });
    const refreshToken = jwt.sign(refreshPayload, this.refreshTokenSecret, {
      ...signOpts,
      expiresIn: this.refreshTokenExpiry as SignOptions['expiresIn'],
    });

    const store = this.getStore();
    await store.putToken(
      refreshTokenId,
      { userId, issuedAt: now.getTime(), revoked: false, family: familyId },
      refreshExpiresSeconds
    );
    await store.putFamily(
      familyId,
      { userId, latestTokenId: refreshTokenId, compromised: false },
      refreshExpiresSeconds
    );

    logger.debug(`Token pair generated for user: ${userId}`);

    return {
      accessToken,
      refreshToken,
      accessTokenExpiresAt: new Date(now.getTime() + accessExpiresMs),
      refreshTokenExpiresAt: new Date(now.getTime() + refreshExpiresMs),
    };
  }

  verifyAccessToken(token: string): VerifyResult {
    try {
      const decoded = jwt.verify(token, this.accessTokenSecret, {
        issuer: 'ofw-shield-connect',
      }) as JwtPayload & TokenPayload;
      if (decoded.type !== 'access') return { valid: false, error: 'INVALID_TOKEN_TYPE' };
      return {
        valid: true,
        payload: { userId: decoded.userId, phone: decoded.phone, type: decoded.type },
      };
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) return { valid: false, error: 'TOKEN_EXPIRED' };
      if (error instanceof jwt.JsonWebTokenError) return { valid: false, error: 'INVALID_TOKEN' };
      logger.error('Token verification error:', error);
      return { valid: false, error: 'VERIFICATION_ERROR' };
    }
  }

  verifyRefreshToken(token: string): VerifyResult & { tokenId?: string; family?: string } {
    try {
      const decoded = jwt.verify(token, this.refreshTokenSecret, {
        issuer: 'ofw-shield-connect',
      }) as JwtPayload & TokenPayload & { jti: string; family: string };
      if (decoded.type !== 'refresh') return { valid: false, error: 'INVALID_TOKEN_TYPE' };
      return {
        valid: true,
        payload: { userId: decoded.userId, phone: decoded.phone, type: decoded.type },
        tokenId: decoded.jti,
        family: decoded.family,
      };
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) return { valid: false, error: 'TOKEN_EXPIRED' };
      if (error instanceof jwt.JsonWebTokenError) return { valid: false, error: 'INVALID_TOKEN' };
      logger.error('Refresh token verification error:', error);
      return { valid: false, error: 'VERIFICATION_ERROR' };
    }
  }

  async refreshTokens(
    refreshToken: string
  ): Promise<{ success: boolean; tokens?: TokenPair; error?: string }> {
    const verifyResult = this.verifyRefreshToken(refreshToken);
    if (!verifyResult.valid || !verifyResult.payload || !verifyResult.tokenId || !verifyResult.family) {
      return { success: false, error: verifyResult.error || 'INVALID_REFRESH_TOKEN' };
    }

    const { userId, phone } = verifyResult.payload;
    const tokenId = verifyResult.tokenId;
    const familyId = verifyResult.family;
    const store = this.getStore();

    const storedToken = await store.getToken(tokenId);
    if (!storedToken) return { success: false, error: 'TOKEN_NOT_FOUND' };

    if (storedToken.revoked) {
      await store.compromiseFamily(familyId);
      logger.warn(`Refresh token reuse detected for user: ${userId}`);
      return { success: false, error: 'TOKEN_REUSED' };
    }

    const family = await store.getFamily(familyId);
    if (family?.compromised) return { success: false, error: 'TOKEN_FAMILY_COMPROMISED' };

    await store.revokeToken(tokenId);

    const now = new Date();
    const accessExpiresMs = parseDuration(this.accessTokenExpiry);
    const refreshExpiresMs = parseDuration(this.refreshTokenExpiry);
    const refreshExpiresSeconds = Math.ceil(refreshExpiresMs / 1000);

    const newAccessTokenId = crypto.randomUUID();
    const newRefreshTokenId = crypto.randomUUID();

    const signOpts: SignOptions = {
      issuer: 'ofw-shield-connect',
      subject: userId,
    };

    const accessToken = jwt.sign(
      { userId, phone, type: 'access', jti: newAccessTokenId },
      this.accessTokenSecret,
      { ...signOpts, expiresIn: this.accessTokenExpiry as SignOptions['expiresIn'] }
    );
    const newRefreshToken = jwt.sign(
      { userId, phone, type: 'refresh', jti: newRefreshTokenId, family: familyId },
      this.refreshTokenSecret,
      { ...signOpts, expiresIn: this.refreshTokenExpiry as SignOptions['expiresIn'] }
    );

    await store.putToken(
      newRefreshTokenId,
      { userId, issuedAt: now.getTime(), revoked: false, family: familyId },
      refreshExpiresSeconds
    );
    await store.setFamilyLatest(familyId, newRefreshTokenId);

    logger.debug(`Tokens refreshed for user: ${userId}`);

    return {
      success: true,
      tokens: {
        accessToken,
        refreshToken: newRefreshToken,
        accessTokenExpiresAt: new Date(now.getTime() + accessExpiresMs),
        refreshTokenExpiresAt: new Date(now.getTime() + refreshExpiresMs),
      },
    };
  }

  async revokeRefreshToken(tokenId: string): Promise<boolean> {
    return this.getStore().revokeToken(tokenId);
  }

  async revokeTokenFamily(familyId: string): Promise<void> {
    await this.getStore().compromiseFamily(familyId);
    logger.warn(`Token family revoked: ${familyId}`);
  }

  async revokeAllUserTokens(userId: string): Promise<void> {
    await this.getStore().revokeAllForUser(userId);
    logger.info(`All tokens revoked for user: ${userId}`);
  }
}

export const jwtService = new JWTService();
export default jwtService;

import jwt, { JwtPayload, SignOptions, Secret } from 'jsonwebtoken';
import crypto from 'crypto';
import config from '../config';
import { logger } from '../utils/logger';

// Type for duration strings like '7d', '30d', '1h'
type DurationString = `${number}${'s' | 'm' | 'h' | 'd'}`;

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

// In-memory store for refresh token tracking (in production, use Redis)
// Maps refreshTokenId -> { userId, issuedAt, revoked }
const refreshTokenStore = new Map<string, {
  userId: string;
  issuedAt: Date;
  revoked: boolean;
  family: string; // Token family for rotation tracking
}>();

// Track token families to detect reuse attacks
const tokenFamilies = new Map<string, {
  userId: string;
  latestTokenId: string;
  compromised: boolean;
}>();

/**
 * Parse duration string to milliseconds
 */
function parseDuration(duration: string): number {
  const match = duration.match(/^(\d+)([smhd])$/);
  if (!match) {
    return 7 * 24 * 60 * 60 * 1000; // Default 7 days
  }
  
  const value = parseInt(match[1], 10);
  const unit = match[2];
  
  switch (unit) {
    case 's': return value * 1000;
    case 'm': return value * 60 * 1000;
    case 'h': return value * 60 * 60 * 1000;
    case 'd': return value * 24 * 60 * 60 * 1000;
    default: return 7 * 24 * 60 * 60 * 1000;
  }
}

/**
 * JWT Service - handles token generation, validation, and refresh token rotation
 * Requirements: 13.2 - validate credentials and establish secure session
 */
class JWTService {
  private readonly accessTokenSecret: string;
  private readonly refreshTokenSecret: string;
  private readonly accessTokenExpiry: string;
  private readonly refreshTokenExpiry: string;

  constructor() {
    this.accessTokenSecret = config.jwt.secret;
    // Use a different secret for refresh tokens (derived from main secret)
    this.refreshTokenSecret = crypto
      .createHash('sha256')
      .update(config.jwt.secret + '_refresh')
      .digest('hex');
    this.accessTokenExpiry = config.jwt.expiresIn;
    this.refreshTokenExpiry = config.jwt.refreshExpiresIn;
  }

  /**
   * Generate a token pair (access + refresh tokens)
   */
  generateTokenPair(userId: string, phone: string): TokenPair {
    const now = new Date();
    const accessExpiresMs = parseDuration(this.accessTokenExpiry);
    const refreshExpiresMs = parseDuration(this.refreshTokenExpiry);

    // Generate unique IDs for tokens
    const accessTokenId = crypto.randomUUID();
    const refreshTokenId = crypto.randomUUID();
    const familyId = crypto.randomUUID();

    // Access token payload
    const accessPayload: TokenPayload & { jti: string } = {
      userId,
      phone,
      type: 'access',
      jti: accessTokenId,
    };

    // Refresh token payload
    const refreshPayload: TokenPayload & { jti: string; family: string } = {
      userId,
      phone,
      type: 'refresh',
      jti: refreshTokenId,
      family: familyId,
    };

    const accessTokenOptions: SignOptions = {
      expiresIn: this.accessTokenExpiry as jwt.SignOptions['expiresIn'],
      issuer: 'ofw-shield-connect',
      subject: userId,
    };

    const refreshTokenOptions: SignOptions = {
      expiresIn: this.refreshTokenExpiry as jwt.SignOptions['expiresIn'],
      issuer: 'ofw-shield-connect',
      subject: userId,
    };

    const accessToken = jwt.sign(accessPayload, this.accessTokenSecret, accessTokenOptions);
    const refreshToken = jwt.sign(refreshPayload, this.refreshTokenSecret, refreshTokenOptions);

    // Store refresh token metadata
    refreshTokenStore.set(refreshTokenId, {
      userId,
      issuedAt: now,
      revoked: false,
      family: familyId,
    });

    // Initialize token family
    tokenFamilies.set(familyId, {
      userId,
      latestTokenId: refreshTokenId,
      compromised: false,
    });

    const accessTokenExpiresAt = new Date(now.getTime() + accessExpiresMs);
    const refreshTokenExpiresAt = new Date(now.getTime() + refreshExpiresMs);

    logger.debug(`Token pair generated for user: ${userId}`);

    return {
      accessToken,
      refreshToken,
      accessTokenExpiresAt,
      refreshTokenExpiresAt,
    };
  }

  /**
   * Verify an access token
   */
  verifyAccessToken(token: string): VerifyResult {
    try {
      const decoded = jwt.verify(token, this.accessTokenSecret, {
        issuer: 'ofw-shield-connect',
      }) as JwtPayload & TokenPayload;

      if (decoded.type !== 'access') {
        return { valid: false, error: 'INVALID_TOKEN_TYPE' };
      }

      return {
        valid: true,
        payload: {
          userId: decoded.userId,
          phone: decoded.phone,
          type: decoded.type,
        },
      };
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        return { valid: false, error: 'TOKEN_EXPIRED' };
      }
      if (error instanceof jwt.JsonWebTokenError) {
        return { valid: false, error: 'INVALID_TOKEN' };
      }
      logger.error('Token verification error:', error);
      return { valid: false, error: 'VERIFICATION_ERROR' };
    }
  }

  /**
   * Verify a refresh token
   */
  verifyRefreshToken(token: string): VerifyResult & { tokenId?: string; family?: string } {
    try {
      const decoded = jwt.verify(token, this.refreshTokenSecret, {
        issuer: 'ofw-shield-connect',
      }) as JwtPayload & TokenPayload & { jti: string; family: string };

      if (decoded.type !== 'refresh') {
        return { valid: false, error: 'INVALID_TOKEN_TYPE' };
      }

      return {
        valid: true,
        payload: {
          userId: decoded.userId,
          phone: decoded.phone,
          type: decoded.type,
        },
        tokenId: decoded.jti,
        family: decoded.family,
      };
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        return { valid: false, error: 'TOKEN_EXPIRED' };
      }
      if (error instanceof jwt.JsonWebTokenError) {
        return { valid: false, error: 'INVALID_TOKEN' };
      }
      logger.error('Refresh token verification error:', error);
      return { valid: false, error: 'VERIFICATION_ERROR' };
    }
  }

  /**
   * Refresh tokens using refresh token rotation
   * Returns new token pair and invalidates the old refresh token
   */
  refreshTokens(refreshToken: string): { success: boolean; tokens?: TokenPair; error?: string } {
    const verifyResult = this.verifyRefreshToken(refreshToken);

    if (!verifyResult.valid || !verifyResult.payload || !verifyResult.tokenId || !verifyResult.family) {
      return { success: false, error: verifyResult.error || 'INVALID_REFRESH_TOKEN' };
    }

    const { userId, phone } = verifyResult.payload;
    const tokenId = verifyResult.tokenId;
    const familyId = verifyResult.family;

    // Check if token exists in store
    const storedToken = refreshTokenStore.get(tokenId);
    if (!storedToken) {
      return { success: false, error: 'TOKEN_NOT_FOUND' };
    }

    // Check if token has been revoked
    if (storedToken.revoked) {
      // Token reuse detected - potential attack
      // Revoke entire token family
      this.revokeTokenFamily(familyId);
      logger.warn(`Refresh token reuse detected for user: ${userId}`);
      return { success: false, error: 'TOKEN_REUSED' };
    }

    // Check token family status
    const family = tokenFamilies.get(familyId);
    if (family?.compromised) {
      return { success: false, error: 'TOKEN_FAMILY_COMPROMISED' };
    }

    // Revoke the current refresh token
    storedToken.revoked = true;

    // Generate new token pair with same family
    const now = new Date();
    const accessExpiresMs = parseDuration(this.accessTokenExpiry);
    const refreshExpiresMs = parseDuration(this.refreshTokenExpiry);

    const newAccessTokenId = crypto.randomUUID();
    const newRefreshTokenId = crypto.randomUUID();

    const accessPayload: TokenPayload & { jti: string } = {
      userId,
      phone,
      type: 'access',
      jti: newAccessTokenId,
    };

    const refreshPayload: TokenPayload & { jti: string; family: string } = {
      userId,
      phone,
      type: 'refresh',
      jti: newRefreshTokenId,
      family: familyId,
    };

    const accessToken = jwt.sign(accessPayload, this.accessTokenSecret, {
      expiresIn: this.accessTokenExpiry as jwt.SignOptions['expiresIn'],
      issuer: 'ofw-shield-connect',
      subject: userId,
    });

    const refreshToken2 = jwt.sign(refreshPayload, this.refreshTokenSecret, {
      expiresIn: this.refreshTokenExpiry as jwt.SignOptions['expiresIn'],
      issuer: 'ofw-shield-connect',
      subject: userId,
    });

    // Store new refresh token
    refreshTokenStore.set(newRefreshTokenId, {
      userId,
      issuedAt: now,
      revoked: false,
      family: familyId,
    });

    // Update family's latest token
    if (family) {
      family.latestTokenId = newRefreshTokenId;
    }

    logger.debug(`Tokens refreshed for user: ${userId}`);

    return {
      success: true,
      tokens: {
        accessToken,
        refreshToken: refreshToken2,
        accessTokenExpiresAt: new Date(now.getTime() + accessExpiresMs),
        refreshTokenExpiresAt: new Date(now.getTime() + refreshExpiresMs),
      },
    };
  }

  /**
   * Revoke a specific refresh token
   */
  revokeRefreshToken(tokenId: string): boolean {
    const token = refreshTokenStore.get(tokenId);
    if (token) {
      token.revoked = true;
      return true;
    }
    return false;
  }

  /**
   * Revoke all tokens in a family (used when token reuse is detected)
   */
  revokeTokenFamily(familyId: string): void {
    const family = tokenFamilies.get(familyId);
    if (family) {
      family.compromised = true;
    }

    // Revoke all tokens in this family
    for (const [tokenId, tokenData] of refreshTokenStore.entries()) {
      if (tokenData.family === familyId) {
        tokenData.revoked = true;
      }
    }

    logger.warn(`Token family revoked: ${familyId}`);
  }

  /**
   * Revoke all refresh tokens for a user (e.g., on logout from all devices)
   */
  revokeAllUserTokens(userId: string): void {
    for (const [tokenId, tokenData] of refreshTokenStore.entries()) {
      if (tokenData.userId === userId) {
        tokenData.revoked = true;
      }
    }

    // Mark all user's families as compromised
    for (const [familyId, family] of tokenFamilies.entries()) {
      if (family.userId === userId) {
        family.compromised = true;
      }
    }

    logger.info(`All tokens revoked for user: ${userId}`);
  }

  /**
   * Clean up expired tokens from store (should be called periodically)
   */
  cleanupExpiredTokens(): void {
    const refreshExpiresMs = parseDuration(this.refreshTokenExpiry);
    const now = Date.now();

    for (const [tokenId, tokenData] of refreshTokenStore.entries()) {
      if (now - tokenData.issuedAt.getTime() > refreshExpiresMs) {
        refreshTokenStore.delete(tokenId);
      }
    }
  }
}

export const jwtService = new JWTService();
export default jwtService;

import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  VerifiedRegistrationResponse,
  VerifiedAuthenticationResponse,
} from '@simplewebauthn/server';
import type {
  RegistrationResponseJSON,
  AuthenticationResponseJSON,
  AuthenticatorTransportFuture,
} from '@simplewebauthn/types';
import User, { IUser, IBiometricCredential } from '../models/user.model';
import jwtService, { TokenPair } from './jwt.service';
import { logger } from '../utils/logger';
import config from '../config';

// WebAuthn configuration
const RP_NAME = 'OFW Shield & Connect';
const RP_ID = config.webauthn?.rpId || 'localhost';
const ORIGIN = config.webauthn?.origin || 'http://localhost:5173';

// In-memory challenge store (use Redis in production)
const challengeStore = new Map<string, { challenge: string; expiresAt: Date }>();
const CHALLENGE_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes

export interface RegistrationOptionsResult {
  success: boolean;
  options?: any;
  error?: string;
  message?: string;
}

export interface RegistrationVerifyResult {
  success: boolean;
  message: string;
  error?: string;
}

export interface AuthenticationOptionsResult {
  success: boolean;
  options?: any;
  error?: string;
  message?: string;
}

export interface AuthenticationVerifyResult {
  success: boolean;
  message: string;
  user?: Partial<IUser>;
  tokens?: TokenPair;
  error?: string;
}


/**
 * Biometric Service - handles WebAuthn registration and verification
 * Requirements: 13.3 - accept fingerprint or face recognition as alternative to PIN
 */
class BiometricService {
  /**
   * Generate registration options for WebAuthn credential creation
   */
  async generateRegistrationOptions(userId: string): Promise<RegistrationOptionsResult> {
    try {
      const user = await User.findById(userId);
      if (!user) {
        return {
          success: false,
          error: 'USER_NOT_FOUND',
          message: 'User not found',
        };
      }

      // Get existing credentials to exclude (use string IDs as expected by the library)
      const existingCredentials = user.biometricCredentials || [];
      const excludeCredentials = existingCredentials.map((cred) => ({
        id: cred.credentialId,
        transports: cred.transports as AuthenticatorTransportFuture[] | undefined,
      }));

      const options = await generateRegistrationOptions({
        rpName: RP_NAME,
        rpID: RP_ID,
        userID: new TextEncoder().encode(userId),
        userName: user.phone,
        userDisplayName: user.profile?.displayName || user.phone,
        attestationType: 'none',
        excludeCredentials,
        authenticatorSelection: {
          residentKey: 'preferred',
          userVerification: 'preferred',
          authenticatorAttachment: 'platform',
        },
        supportedAlgorithmIDs: [-7, -257], // ES256, RS256
      });

      // Store challenge for verification
      challengeStore.set(userId, {
        challenge: options.challenge,
        expiresAt: new Date(Date.now() + CHALLENGE_EXPIRY_MS),
      });

      logger.debug(`Biometric registration options generated for user: ${userId}`);

      return {
        success: true,
        options,
      };
    } catch (error) {
      logger.error('Generate registration options error:', error);
      return {
        success: false,
        error: 'INTERNAL_ERROR',
        message: 'Failed to generate registration options',
      };
    }
  }

  /**
   * Verify registration response and store credential
   */
  async verifyRegistration(
    userId: string,
    response: RegistrationResponseJSON
  ): Promise<RegistrationVerifyResult> {
    try {
      const user = await User.findById(userId);
      if (!user) {
        return {
          success: false,
          error: 'USER_NOT_FOUND',
          message: 'User not found',
        };
      }

      // Get stored challenge
      const storedChallenge = challengeStore.get(userId);
      if (!storedChallenge) {
        return {
          success: false,
          error: 'CHALLENGE_NOT_FOUND',
          message: 'Registration challenge not found or expired',
        };
      }

      // Check challenge expiry
      if (storedChallenge.expiresAt < new Date()) {
        challengeStore.delete(userId);
        return {
          success: false,
          error: 'CHALLENGE_EXPIRED',
          message: 'Registration challenge has expired',
        };
      }

      let verification: VerifiedRegistrationResponse;
      try {
        verification = await verifyRegistrationResponse({
          response,
          expectedChallenge: storedChallenge.challenge,
          expectedOrigin: ORIGIN,
          expectedRPID: RP_ID,
        });
      } catch (verifyError) {
        logger.error('WebAuthn verification error:', verifyError);
        return {
          success: false,
          error: 'VERIFICATION_FAILED',
          message: 'Failed to verify registration response',
        };
      }

      if (!verification.verified || !verification.registrationInfo) {
        return {
          success: false,
          error: 'VERIFICATION_FAILED',
          message: 'Registration verification failed',
        };
      }

      // Store the credential
      const { credential } = verification.registrationInfo;
      const newCredential: IBiometricCredential = {
        credentialId: Buffer.from(credential.id).toString('base64url'),
        publicKey: Buffer.from(credential.publicKey).toString('base64url'),
        counter: credential.counter,
        transports: response.response.transports,
        createdAt: new Date(),
      };

      // Initialize biometricCredentials array if not exists
      if (!user.biometricCredentials) {
        user.biometricCredentials = [];
      }
      user.biometricCredentials.push(newCredential);
      user.biometricEnabled = true;
      await user.save();

      // Clean up challenge
      challengeStore.delete(userId);

      logger.info(`Biometric credential registered for user: ${userId}`);

      return {
        success: true,
        message: 'Biometric authentication enabled successfully',
      };
    } catch (error) {
      logger.error('Verify registration error:', error);
      return {
        success: false,
        error: 'INTERNAL_ERROR',
        message: 'Failed to verify registration',
      };
    }
  }


  /**
   * Generate authentication options for WebAuthn login
   */
  async generateAuthenticationOptions(phone: string): Promise<AuthenticationOptionsResult> {
    try {
      const user = await User.findOne({ phone });
      if (!user) {
        return {
          success: false,
          error: 'USER_NOT_FOUND',
          message: 'User not found',
        };
      }

      if (!user.biometricEnabled || !user.biometricCredentials?.length) {
        return {
          success: false,
          error: 'BIOMETRIC_NOT_ENABLED',
          message: 'Biometric authentication is not enabled for this account',
        };
      }

      // Get allowed credentials (use string IDs as expected by the library)
      const allowCredentials = user.biometricCredentials.map((cred) => ({
        id: cred.credentialId,
        transports: cred.transports as AuthenticatorTransportFuture[] | undefined,
      }));

      const options = await generateAuthenticationOptions({
        rpID: RP_ID,
        allowCredentials,
        userVerification: 'preferred',
      });

      // Store challenge for verification (use phone as key for auth)
      challengeStore.set(`auth:${phone}`, {
        challenge: options.challenge,
        expiresAt: new Date(Date.now() + CHALLENGE_EXPIRY_MS),
      });

      logger.debug(`Biometric authentication options generated for phone: ${phone.slice(-4).padStart(phone.length, '*')}`);

      return {
        success: true,
        options,
      };
    } catch (error) {
      logger.error('Generate authentication options error:', error);
      return {
        success: false,
        error: 'INTERNAL_ERROR',
        message: 'Failed to generate authentication options',
      };
    }
  }

  /**
   * Verify authentication response and login user
   * Requirements: 13.3 - accept fingerprint or face recognition as alternative to PIN
   */
  async verifyAuthentication(
    phone: string,
    response: AuthenticationResponseJSON
  ): Promise<AuthenticationVerifyResult> {
    try {
      const user = await User.findOne({ phone });
      if (!user) {
        return {
          success: false,
          error: 'USER_NOT_FOUND',
          message: 'User not found',
        };
      }

      // Check if account is locked
      if (user.lockedUntil && user.lockedUntil > new Date()) {
        return {
          success: false,
          error: 'ACCOUNT_LOCKED',
          message: 'Account is temporarily locked',
        };
      }

      if (!user.biometricEnabled || !user.biometricCredentials?.length) {
        return {
          success: false,
          error: 'BIOMETRIC_NOT_ENABLED',
          message: 'Biometric authentication is not enabled',
        };
      }

      // Get stored challenge
      const storedChallenge = challengeStore.get(`auth:${phone}`);
      if (!storedChallenge) {
        return {
          success: false,
          error: 'CHALLENGE_NOT_FOUND',
          message: 'Authentication challenge not found or expired',
        };
      }

      // Check challenge expiry
      if (storedChallenge.expiresAt < new Date()) {
        challengeStore.delete(`auth:${phone}`);
        return {
          success: false,
          error: 'CHALLENGE_EXPIRED',
          message: 'Authentication challenge has expired',
        };
      }

      // Find the credential used
      const credentialId = response.id;
      const credential = user.biometricCredentials.find(
        (cred) => cred.credentialId === credentialId
      );

      if (!credential) {
        return {
          success: false,
          error: 'CREDENTIAL_NOT_FOUND',
          message: 'Credential not found',
        };
      }

      let verification: VerifiedAuthenticationResponse;
      try {
        verification = await verifyAuthenticationResponse({
          response,
          expectedChallenge: storedChallenge.challenge,
          expectedOrigin: ORIGIN,
          expectedRPID: RP_ID,
          credential: {
            id: credential.credentialId,
            publicKey: Buffer.from(credential.publicKey, 'base64url'),
            counter: credential.counter,
            transports: credential.transports as AuthenticatorTransportFuture[] | undefined,
          },
        });
      } catch (verifyError) {
        logger.error('WebAuthn authentication verification error:', verifyError);
        return {
          success: false,
          error: 'VERIFICATION_FAILED',
          message: 'Failed to verify authentication response',
        };
      }

      if (!verification.verified) {
        return {
          success: false,
          error: 'VERIFICATION_FAILED',
          message: 'Authentication verification failed',
        };
      }

      // Update credential counter to prevent replay attacks
      credential.counter = verification.authenticationInfo.newCounter;
      await user.save();

      // Clean up challenge
      challengeStore.delete(`auth:${phone}`);

      // Reset failed login attempts on successful biometric auth
      if (user.failedLoginAttempts > 0) {
        user.failedLoginAttempts = 0;
        user.lockedUntil = undefined;
        await user.save();
      }

      // Generate JWT tokens
      const tokens = await jwtService.generateTokenPair(user._id.toString(), user.phone);

      logger.info(`Biometric login successful for phone: ${phone.slice(-4).padStart(phone.length, '*')}`);

      return {
        success: true,
        message: 'Biometric authentication successful',
        user: {
          _id: user._id,
          phone: user.phone,
          phoneVerified: user.phoneVerified,
          biometricEnabled: user.biometricEnabled,
          profile: user.profile,
          settings: user.settings,
          trustedContacts: user.trustedContacts,
        },
        tokens,
      };
    } catch (error) {
      logger.error('Verify authentication error:', error);
      return {
        success: false,
        error: 'INTERNAL_ERROR',
        message: 'Failed to verify authentication',
      };
    }
  }


  /**
   * Disable biometric authentication for a user
   */
  async disableBiometric(userId: string): Promise<{ success: boolean; message: string; error?: string }> {
    try {
      const user = await User.findById(userId);
      if (!user) {
        return {
          success: false,
          error: 'USER_NOT_FOUND',
          message: 'User not found',
        };
      }

      user.biometricEnabled = false;
      user.biometricCredentials = [];
      await user.save();

      logger.info(`Biometric authentication disabled for user: ${userId}`);

      return {
        success: true,
        message: 'Biometric authentication disabled successfully',
      };
    } catch (error) {
      logger.error('Disable biometric error:', error);
      return {
        success: false,
        error: 'INTERNAL_ERROR',
        message: 'Failed to disable biometric authentication',
      };
    }
  }

  /**
   * Check if biometric is enabled for a phone number
   */
  async isBiometricEnabled(phone: string): Promise<boolean> {
    const user = await User.findOne({ phone });
    return user?.biometricEnabled === true && (user?.biometricCredentials?.length || 0) > 0;
  }

  /**
   * Clean up expired challenges (should be called periodically)
   */
  cleanupExpiredChallenges(): void {
    const now = new Date();
    for (const [key, value] of challengeStore.entries()) {
      if (value.expiresAt < now) {
        challengeStore.delete(key);
      }
    }
  }
}

export const biometricService = new BiometricService();
export default biometricService;

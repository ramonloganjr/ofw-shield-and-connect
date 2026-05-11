import User, { IUser } from '../models/user.model';
import otpService from './otp.service';
import { normalizePhoneNumber } from './otp.service';
import { hashPin, verifyPin, isValidPinFormat } from '../utils/pin';
import { logger } from '../utils/logger';
import jwtService, { TokenPair } from './jwt.service';

// Configuration
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MINUTES = 30;

export interface RegistrationResult {
  success: boolean;
  message: string;
  user?: Partial<IUser>;
  tokens?: TokenPair;
  error?: string;
}

export interface LoginResult {
  success: boolean;
  message: string;
  user?: Partial<IUser>;
  tokens?: TokenPair;
  error?: string;
  remainingAttempts?: number;
  lockedUntil?: Date;
}

export interface RefreshResult {
  success: boolean;
  message: string;
  tokens?: TokenPair;
  error?: string;
}

export interface LogoutResult {
  success: boolean;
  message: string;
  error?: string;
}

export interface PinResetResult {
  success: boolean;
  message: string;
  error?: string;
}

/**
 * Auth Service - handles user registration and login
 */
class AuthService {
  /**
   * Register a new user with verified phone and PIN
   * Requirements: 13.1 - verify phone via SMS OTP and require 6-digit PIN
   */
  async register(phone: string, pin: string): Promise<RegistrationResult> {
    try {
      const normalizedPhone = normalizePhoneNumber(phone);

      // Validate PIN format (6 digits)
      if (!isValidPinFormat(pin)) {
        return {
          success: false,
          message: 'PIN must be exactly 6 digits',
          error: 'INVALID_PIN_FORMAT',
        };
      }

      // Check if phone has a verified OTP for registration
      const hasVerifiedOTP = await otpService.hasVerifiedOTP(normalizedPhone, 'registration');
      if (!hasVerifiedOTP) {
        return {
          success: false,
          message: 'Phone number must be verified before registration',
          error: 'PHONE_NOT_VERIFIED',
        };
      }

      // Check if user already exists
      const existingUser = await User.findOne({ phone: normalizedPhone });
      if (existingUser) {
        return {
          success: false,
          message: 'An account with this phone number already exists',
          error: 'USER_EXISTS',
        };
      }

      // Hash the PIN
      const pinHash = await hashPin(pin);

      // Create new user
      const user = new User({
        phone: normalizedPhone,
        phoneVerified: true,
        pinHash,
        profile: {
          displayName: `User${normalizedPhone.slice(-4)}`,
        },
      });

      await user.save();

      // Invalidate the used OTP
      await otpService.invalidate(normalizedPhone, 'registration');

      // Generate JWT tokens
      const tokens = await jwtService.generateTokenPair(user._id.toString(), user.phone);

      logger.info(`User registered: ${normalizedPhone.slice(-4).padStart(normalizedPhone.length, '*')}`);

      return {
        success: true,
        message: 'Registration successful',
        user: {
          _id: user._id,
          phone: user.phone,
          phoneVerified: user.phoneVerified,
          profile: user.profile,
          settings: user.settings,
          createdAt: user.createdAt,
        },
        tokens,
      };
    } catch (error) {
      logger.error('Registration error:', error);
      return {
        success: false,
        message: 'An error occurred during registration',
        error: 'INTERNAL_ERROR',
      };
    }
  }

  /**
   * Login user with phone and PIN
   * Requirements: 13.2 - validate credentials within 3 seconds
   * Requirements: 13.4 - progressive delays and lockout after 5 failures
   */
  async login(phone: string, pin: string): Promise<LoginResult> {
    try {
      const normalizedPhone = normalizePhoneNumber(phone);

      // Validate PIN format
      if (!isValidPinFormat(pin)) {
        return {
          success: false,
          message: 'Invalid PIN format',
          error: 'INVALID_PIN_FORMAT',
        };
      }

      // Find user by phone
      const user = await User.findOne({ phone: normalizedPhone });
      if (!user) {
        return {
          success: false,
          message: 'Invalid phone number or PIN',
          error: 'INVALID_CREDENTIALS',
        };
      }

      // Check if account is locked
      if (user.lockedUntil && user.lockedUntil > new Date()) {
        return {
          success: false,
          message: 'Account is temporarily locked due to too many failed attempts',
          error: 'ACCOUNT_LOCKED',
          lockedUntil: user.lockedUntil,
        };
      }

      // Reset lockout if expired
      if (user.lockedUntil && user.lockedUntil <= new Date()) {
        user.lockedUntil = undefined;
        user.failedLoginAttempts = 0;
      }

      // Verify PIN
      const isValidPin = await verifyPin(pin, user.pinHash);

      if (!isValidPin) {
        // Increment failed attempts
        user.failedLoginAttempts += 1;

        // Check if should lock account
        if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
          user.lockedUntil = new Date(Date.now() + LOCKOUT_DURATION_MINUTES * 60 * 1000);
          await user.save();

          logger.warn(`Account locked: ${normalizedPhone.slice(-4).padStart(normalizedPhone.length, '*')}`);

          return {
            success: false,
            message: 'Account locked due to too many failed attempts',
            error: 'ACCOUNT_LOCKED',
            lockedUntil: user.lockedUntil,
          };
        }

        await user.save();

        const remainingAttempts = MAX_FAILED_ATTEMPTS - user.failedLoginAttempts;
        return {
          success: false,
          message: `Invalid phone number or PIN. ${remainingAttempts} attempts remaining.`,
          error: 'INVALID_CREDENTIALS',
          remainingAttempts,
        };
      }

      // Reset failed attempts on successful login
      user.failedLoginAttempts = 0;
      user.lockedUntil = undefined;
      await user.save();

      // Generate JWT tokens
      const tokens = await jwtService.generateTokenPair(user._id.toString(), user.phone);

      logger.info(`User logged in: ${normalizedPhone.slice(-4).padStart(normalizedPhone.length, '*')}`);

      return {
        success: true,
        message: 'Login successful',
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
      logger.error('Login error:', error);
      return {
        success: false,
        message: 'An error occurred during login',
        error: 'INTERNAL_ERROR',
      };
    }
  }

  /**
   * Check if a phone number is already registered
   */
  async isPhoneRegistered(phone: string): Promise<boolean> {
    const normalizedPhone = normalizePhoneNumber(phone);
    const user = await User.findOne({ phone: normalizedPhone });
    return !!user;
  }

  /**
   * Get user by phone number
   */
  async getUserByPhone(phone: string): Promise<IUser | null> {
    const normalizedPhone = normalizePhoneNumber(phone);
    return User.findOne({ phone: normalizedPhone });
  }

  /**
   * Get user by ID
   */
  async getUserById(userId: string): Promise<IUser | null> {
    return User.findById(userId);
  }

  /**
   * Refresh tokens using refresh token rotation
   * Requirements: 13.2 - maintain secure session
   */
  async refreshTokens(refreshToken: string): Promise<RefreshResult> {
    try {
      const result = await jwtService.refreshTokens(refreshToken);

      if (!result.success) {
        let message = 'Failed to refresh tokens';
        if (result.error === 'TOKEN_EXPIRED') {
          message = 'Refresh token has expired. Please log in again.';
        } else if (result.error === 'TOKEN_REUSED') {
          message = 'Security alert: Token reuse detected. Please log in again.';
        } else if (result.error === 'TOKEN_FAMILY_COMPROMISED') {
          message = 'Session has been invalidated for security reasons. Please log in again.';
        }

        return {
          success: false,
          message,
          error: result.error,
        };
      }

      logger.debug('Tokens refreshed successfully');

      return {
        success: true,
        message: 'Tokens refreshed successfully',
        tokens: result.tokens,
      };
    } catch (error) {
      logger.error('Token refresh error:', error);
      return {
        success: false,
        message: 'An error occurred while refreshing tokens',
        error: 'INTERNAL_ERROR',
      };
    }
  }

  /**
   * Logout user - revoke all tokens
   */
  async logout(userId: string): Promise<LogoutResult> {
    try {
      await jwtService.revokeAllUserTokens(userId);

      logger.info(`User logged out: ${userId}`);

      return {
        success: true,
        message: 'Logged out successfully',
      };
    } catch (error) {
      logger.error('Logout error:', error);
      return {
        success: false,
        message: 'An error occurred during logout',
        error: 'INTERNAL_ERROR',
      };
    }
  }

  /**
   * Reset PIN with phone re-verification
   * Requirements: 13.5 - initiate phone number re-verification before allowing PIN reset
   */
  async resetPin(phone: string, newPin: string): Promise<PinResetResult> {
    try {
      const normalizedPhone = normalizePhoneNumber(phone);

      // Validate new PIN format (6 digits)
      if (!isValidPinFormat(newPin)) {
        return {
          success: false,
          message: 'PIN must be exactly 6 digits',
          error: 'INVALID_PIN_FORMAT',
        };
      }

      // Check if phone has a verified OTP for pin_reset
      const hasVerifiedOTP = await otpService.hasVerifiedOTP(normalizedPhone, 'pin_reset');
      if (!hasVerifiedOTP) {
        return {
          success: false,
          message: 'Phone number must be re-verified before resetting PIN',
          error: 'PHONE_NOT_VERIFIED',
        };
      }

      // Find user by phone
      const user = await User.findOne({ phone: normalizedPhone });
      if (!user) {
        return {
          success: false,
          message: 'User not found',
          error: 'USER_NOT_FOUND',
        };
      }

      // Hash the new PIN
      const pinHash = await hashPin(newPin);

      // Update user's PIN
      user.pinHash = pinHash;
      // Reset lockout on PIN reset
      user.failedLoginAttempts = 0;
      user.lockedUntil = undefined;
      await user.save();

      // Invalidate the used OTP
      await otpService.invalidate(normalizedPhone, 'pin_reset');

      // Revoke all existing tokens for security
      await jwtService.revokeAllUserTokens(user._id.toString());

      logger.info(`PIN reset for user: ${normalizedPhone.slice(-4).padStart(normalizedPhone.length, '*')}`);

      return {
        success: true,
        message: 'PIN reset successful. Please log in with your new PIN.',
      };
    } catch (error) {
      logger.error('PIN reset error:', error);
      return {
        success: false,
        message: 'An error occurred during PIN reset',
        error: 'INTERNAL_ERROR',
      };
    }
  }
}

export const authService = new AuthService();
export default authService;

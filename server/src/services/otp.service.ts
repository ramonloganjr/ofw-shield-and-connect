import crypto from 'crypto';
import OTP, { IOTP } from '../models/otp.model';
import smsService from './sms.service';
import { logger } from '../utils/logger';

export type OTPPurpose = 'registration' | 'login' | 'pin_reset';

export interface OTPGenerationResult {
  success: boolean;
  message: string;
  expiresAt?: Date;
  error?: string;
}

export interface OTPVerificationResult {
  success: boolean;
  message: string;
  error?: string;
}

// Configuration
const OTP_LENGTH = 6;
const OTP_EXPIRY_MINUTES = 10;
const MAX_VERIFICATION_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MINUTES = 15;
const MAX_OTPS_PER_WINDOW = 3;

/**
 * Generates a cryptographically secure OTP code
 */
export const generateOTPCode = (): string => {
  // Generate random bytes and convert to 6-digit number
  const randomBytes = crypto.randomBytes(4);
  const randomNumber = randomBytes.readUInt32BE(0);
  const code = (randomNumber % 900000) + 100000;
  return code.toString();
};

/**
 * Validates phone number format (international format)
 */
export const isValidPhoneNumber = (phone: string): boolean => {
  // Basic international phone validation
  // Accepts formats: +1234567890, +12 345 678 90, etc.
  const phoneRegex = /^\+[1-9]\d{6,14}$/;
  const cleanedPhone = phone.replace(/[\s\-\(\)]/g, '');
  return phoneRegex.test(cleanedPhone);
};

/**
 * Normalizes phone number to standard format
 */
export const normalizePhoneNumber = (phone: string): string => {
  return phone.replace(/[\s\-\(\)]/g, '');
};

/**
 * OTP Service - handles OTP generation, sending, and verification
 */
class OTPService {
  /**
   * Generate and send OTP to phone number
   */
  async generateAndSend(phone: string, purpose: OTPPurpose): Promise<OTPGenerationResult> {
    try {
      const normalizedPhone = normalizePhoneNumber(phone);
      
      // Validate phone number
      if (!isValidPhoneNumber(normalizedPhone)) {
        return {
          success: false,
          message: 'Invalid phone number format',
          error: 'INVALID_PHONE',
        };
      }

      // Check rate limiting
      const rateLimitCheck = await this.checkRateLimit(normalizedPhone);
      if (!rateLimitCheck.allowed) {
        return {
          success: false,
          message: 'Too many OTP requests. Please try again later.',
          error: 'RATE_LIMITED',
        };
      }

      // Invalidate any existing unverified OTPs for this phone and purpose
      await OTP.updateMany(
        { phone: normalizedPhone, purpose, verified: false },
        { $set: { expiresAt: new Date() } }
      );

      // Generate new OTP
      const code = generateOTPCode();
      const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

      // Store OTP
      const otp = new OTP({
        phone: normalizedPhone,
        code,
        purpose,
        expiresAt,
      });
      await otp.save();

      // Send OTP via SMS
      const smsResult = await smsService.sendOTP(normalizedPhone, code);
      
      if (!smsResult.success) {
        logger.error(`Failed to send OTP SMS to ${normalizedPhone}: ${smsResult.error}`);
        return {
          success: false,
          message: 'Failed to send verification code. Please try again.',
          error: 'SMS_FAILED',
        };
      }

      logger.info(`OTP generated for ${normalizedPhone.slice(-4).padStart(normalizedPhone.length, '*')} (${purpose})`);
      
      return {
        success: true,
        message: 'Verification code sent successfully',
        expiresAt,
      };
    } catch (error) {
      logger.error('OTP generation error:', error);
      return {
        success: false,
        message: 'An error occurred. Please try again.',
        error: 'INTERNAL_ERROR',
      };
    }
  }

  /**
   * Verify OTP code
   */
  async verify(phone: string, code: string, purpose: OTPPurpose): Promise<OTPVerificationResult> {
    try {
      const normalizedPhone = normalizePhoneNumber(phone);

      // Validate inputs
      if (!isValidPhoneNumber(normalizedPhone)) {
        return {
          success: false,
          message: 'Invalid phone number format',
          error: 'INVALID_PHONE',
        };
      }

      if (!code || code.length !== OTP_LENGTH || !/^\d+$/.test(code)) {
        return {
          success: false,
          message: 'Invalid verification code format',
          error: 'INVALID_CODE_FORMAT',
        };
      }

      // Find the most recent unverified OTP for this phone and purpose
      const otp = await OTP.findOne({
        phone: normalizedPhone,
        purpose,
        verified: false,
        expiresAt: { $gt: new Date() },
      }).sort({ createdAt: -1 });

      if (!otp) {
        return {
          success: false,
          message: 'No valid verification code found. Please request a new one.',
          error: 'OTP_NOT_FOUND',
        };
      }

      // Check max attempts
      if (otp.attempts >= MAX_VERIFICATION_ATTEMPTS) {
        return {
          success: false,
          message: 'Too many failed attempts. Please request a new code.',
          error: 'MAX_ATTEMPTS_EXCEEDED',
        };
      }

      // Increment attempts
      otp.attempts += 1;
      await otp.save();

      // Verify code (timing-safe comparison)
      const isValid = crypto.timingSafeEqual(
        Buffer.from(code),
        Buffer.from(otp.code)
      );

      if (!isValid) {
        const remainingAttempts = MAX_VERIFICATION_ATTEMPTS - otp.attempts;
        return {
          success: false,
          message: `Invalid code. ${remainingAttempts} attempts remaining.`,
          error: 'INVALID_CODE',
        };
      }

      // Mark as verified
      otp.verified = true;
      await otp.save();

      logger.info(`OTP verified for ${normalizedPhone.slice(-4).padStart(normalizedPhone.length, '*')} (${purpose})`);

      return {
        success: true,
        message: 'Phone number verified successfully',
      };
    } catch (error) {
      logger.error('OTP verification error:', error);
      return {
        success: false,
        message: 'An error occurred. Please try again.',
        error: 'INTERNAL_ERROR',
      };
    }
  }

  /**
   * Check if phone has a verified OTP for the given purpose
   */
  async hasVerifiedOTP(phone: string, purpose: OTPPurpose): Promise<boolean> {
    const normalizedPhone = normalizePhoneNumber(phone);
    
    const verifiedOTP = await OTP.findOne({
      phone: normalizedPhone,
      purpose,
      verified: true,
      expiresAt: { $gt: new Date() },
    });

    return !!verifiedOTP;
  }

  /**
   * Invalidate all OTPs for a phone number and purpose
   */
  async invalidate(phone: string, purpose: OTPPurpose): Promise<void> {
    const normalizedPhone = normalizePhoneNumber(phone);
    
    await OTP.updateMany(
      { phone: normalizedPhone, purpose },
      { $set: { expiresAt: new Date() } }
    );
  }

  /**
   * Check rate limiting for OTP requests
   */
  private async checkRateLimit(phone: string): Promise<{ allowed: boolean; remaining: number }> {
    const windowStart = new Date(Date.now() - RATE_LIMIT_WINDOW_MINUTES * 60 * 1000);
    
    const recentOTPs = await OTP.countDocuments({
      phone,
      createdAt: { $gte: windowStart },
    });

    return {
      allowed: recentOTPs < MAX_OTPS_PER_WINDOW,
      remaining: Math.max(0, MAX_OTPS_PER_WINDOW - recentOTPs),
    };
  }
}

export const otpService = new OTPService();
export default otpService;

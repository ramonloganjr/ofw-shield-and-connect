import { Router, Request, Response } from 'express';
import otpService, { OTPPurpose } from '../services/otp.service';
import authService from '../services/auth.service';
import biometricService from '../services/biometric.service';
import { authenticate } from '../middleware/auth.middleware';
import { logger } from '../utils/logger';

const router = Router();

/**
 * POST /api/auth/otp/send
 * Send OTP to phone number for verification
 */
router.post('/otp/send', async (req: Request, res: Response) => {
  try {
    const { phone, purpose } = req.body;

    // Validate required fields
    if (!phone) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_PHONE',
          message: 'Phone number is required',
        },
      });
    }

    // Validate purpose
    const validPurposes: OTPPurpose[] = ['registration', 'login', 'pin_reset'];
    const otpPurpose: OTPPurpose = validPurposes.includes(purpose) ? purpose : 'registration';

    // Generate and send OTP
    const result = await otpService.generateAndSend(phone, otpPurpose);

    if (!result.success) {
      const statusCode = result.error === 'RATE_LIMITED' ? 429 : 400;
      return res.status(statusCode).json({
        success: false,
        error: {
          code: result.error,
          message: result.message,
        },
      });
    }

    return res.status(200).json({
      success: true,
      message: result.message,
      data: {
        expiresAt: result.expiresAt,
      },
    });
  } catch (error) {
    logger.error('OTP send endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

/**
 * POST /api/auth/otp/verify
 * Verify OTP code
 */
router.post('/otp/verify', async (req: Request, res: Response) => {
  try {
    const { phone, code, purpose } = req.body;

    // Validate required fields
    if (!phone || !code) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_FIELDS',
          message: 'Phone number and verification code are required',
        },
      });
    }

    // Validate purpose
    const validPurposes: OTPPurpose[] = ['registration', 'login', 'pin_reset'];
    const otpPurpose: OTPPurpose = validPurposes.includes(purpose) ? purpose : 'registration';

    // Verify OTP
    const result = await otpService.verify(phone, code, otpPurpose);

    if (!result.success) {
      const statusCode = result.error === 'MAX_ATTEMPTS_EXCEEDED' ? 429 : 400;
      return res.status(statusCode).json({
        success: false,
        error: {
          code: result.error,
          message: result.message,
        },
      });
    }

    return res.status(200).json({
      success: true,
      message: result.message,
      data: {
        verified: true,
      },
    });
  } catch (error) {
    logger.error('OTP verify endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

/**
 * POST /api/auth/otp/resend
 * Resend OTP to phone number
 */
router.post('/otp/resend', async (req: Request, res: Response) => {
  try {
    const { phone, purpose } = req.body;

    // Validate required fields
    if (!phone) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_PHONE',
          message: 'Phone number is required',
        },
      });
    }

    // Validate purpose
    const validPurposes: OTPPurpose[] = ['registration', 'login', 'pin_reset'];
    const otpPurpose: OTPPurpose = validPurposes.includes(purpose) ? purpose : 'registration';

    // Invalidate existing OTPs and generate new one
    await otpService.invalidate(phone, otpPurpose);
    const result = await otpService.generateAndSend(phone, otpPurpose);

    if (!result.success) {
      const statusCode = result.error === 'RATE_LIMITED' ? 429 : 400;
      return res.status(statusCode).json({
        success: false,
        error: {
          code: result.error,
          message: result.message,
        },
      });
    }

    return res.status(200).json({
      success: true,
      message: result.message,
      data: {
        expiresAt: result.expiresAt,
      },
    });
  } catch (error) {
    logger.error('OTP resend endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

/**
 * POST /api/auth/register
 * Register a new user with verified phone and PIN
 * Requirements: 13.1 - verify phone via SMS OTP and require 6-digit PIN
 */
router.post('/register', async (req: Request, res: Response) => {
  try {
    const { phone, pin } = req.body;

    // Validate required fields
    if (!phone || !pin) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_FIELDS',
          message: 'Phone number and PIN are required',
        },
      });
    }

    // Register user
    const result = await authService.register(phone, pin);

    if (!result.success) {
      const statusCode = result.error === 'USER_EXISTS' ? 409 : 400;
      return res.status(statusCode).json({
        success: false,
        error: {
          code: result.error,
          message: result.message,
        },
      });
    }

    return res.status(201).json({
      success: true,
      message: result.message,
      data: {
        user: result.user,
        tokens: result.tokens,
      },
    });
  } catch (error) {
    logger.error('Registration endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

/**
 * POST /api/auth/login
 * Login user with phone and PIN
 * Requirements: 13.2 - validate credentials within 3 seconds
 */
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { phone, pin } = req.body;

    // Validate required fields
    if (!phone || !pin) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_FIELDS',
          message: 'Phone number and PIN are required',
        },
      });
    }

    // Login user
    const result = await authService.login(phone, pin);

    if (!result.success) {
      let statusCode = 401;
      if (result.error === 'ACCOUNT_LOCKED') {
        statusCode = 423;
      }
      
      return res.status(statusCode).json({
        success: false,
        error: {
          code: result.error,
          message: result.message,
          ...(result.remainingAttempts !== undefined && { remainingAttempts: result.remainingAttempts }),
          ...(result.lockedUntil && { lockedUntil: result.lockedUntil }),
        },
      });
    }

    return res.status(200).json({
      success: true,
      message: result.message,
      data: {
        user: result.user,
        tokens: result.tokens,
      },
    });
  } catch (error) {
    logger.error('Login endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

/**
 * POST /api/auth/check-phone
 * Check if a phone number is already registered
 */
router.post('/check-phone', async (req: Request, res: Response) => {
  try {
    const { phone } = req.body;

    if (!phone) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_PHONE',
          message: 'Phone number is required',
        },
      });
    }

    const isRegistered = await authService.isPhoneRegistered(phone);

    return res.status(200).json({
      success: true,
      data: {
        registered: isRegistered,
      },
    });
  } catch (error) {
    logger.error('Check phone endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

/**
 * POST /api/auth/refresh
 * Refresh access token using refresh token
 * Requirements: 13.2 - maintain secure session with token rotation
 */
router.post('/refresh', async (req: Request, res: Response) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_REFRESH_TOKEN',
          message: 'Refresh token is required',
        },
      });
    }

    const result = await authService.refreshTokens(refreshToken);

    if (!result.success) {
      return res.status(401).json({
        success: false,
        error: {
          code: result.error,
          message: result.message,
        },
      });
    }

    return res.status(200).json({
      success: true,
      message: result.message,
      data: {
        tokens: result.tokens,
      },
    });
  } catch (error) {
    logger.error('Token refresh endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

/**
 * POST /api/auth/logout
 * Logout user and revoke all tokens
 * Requires authentication
 */
router.post('/logout', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'User not authenticated',
        },
      });
    }

    const result = await authService.logout(userId);

    if (!result.success) {
      return res.status(500).json({
        success: false,
        error: {
          code: result.error,
          message: result.message,
        },
      });
    }

    return res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    logger.error('Logout endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

/**
 * GET /api/auth/me
 * Get current authenticated user info
 * Requires authentication
 */
router.get('/me', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'User not authenticated',
        },
      });
    }

    const user = await authService.getUserById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'USER_NOT_FOUND',
          message: 'User not found',
        },
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        user: {
          _id: user._id,
          phone: user.phone,
          phoneVerified: user.phoneVerified,
          biometricEnabled: user.biometricEnabled,
          profile: user.profile,
          settings: user.settings,
          trustedContacts: user.trustedContacts,
        },
      },
    });
  } catch (error) {
    logger.error('Get user endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

/**
 * POST /api/auth/biometric/register/options
 * Generate WebAuthn registration options
 * Requirements: 13.3 - biometric authentication setup
 * Requires authentication
 */
router.post('/biometric/register/options', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'User not authenticated',
        },
      });
    }

    const result = await biometricService.generateRegistrationOptions(userId);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: result.error,
          message: result.message,
        },
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        options: result.options,
      },
    });
  } catch (error) {
    logger.error('Biometric registration options endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

/**
 * POST /api/auth/biometric/register/verify
 * Verify WebAuthn registration response
 * Requirements: 13.3 - biometric authentication setup
 * Requires authentication
 */
router.post('/biometric/register/verify', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { response } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'User not authenticated',
        },
      });
    }

    if (!response) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_RESPONSE',
          message: 'Registration response is required',
        },
      });
    }

    const result = await biometricService.verifyRegistration(userId, response);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: result.error,
          message: result.message,
        },
      });
    }

    return res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    logger.error('Biometric registration verify endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

/**
 * POST /api/auth/biometric/authenticate/options
 * Generate WebAuthn authentication options
 * Requirements: 13.3 - biometric login
 */
router.post('/biometric/authenticate/options', async (req: Request, res: Response) => {
  try {
    const { phone } = req.body;

    if (!phone) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_PHONE',
          message: 'Phone number is required',
        },
      });
    }

    const result = await biometricService.generateAuthenticationOptions(phone);

    if (!result.success) {
      const statusCode = result.error === 'BIOMETRIC_NOT_ENABLED' ? 400 : 404;
      return res.status(statusCode).json({
        success: false,
        error: {
          code: result.error,
          message: result.message,
        },
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        options: result.options,
      },
    });
  } catch (error) {
    logger.error('Biometric authentication options endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

/**
 * POST /api/auth/biometric/authenticate/verify
 * Verify WebAuthn authentication response and login
 * Requirements: 13.3 - accept fingerprint or face recognition as alternative to PIN
 */
router.post('/biometric/authenticate/verify', async (req: Request, res: Response) => {
  try {
    const { phone, response } = req.body;

    if (!phone || !response) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_FIELDS',
          message: 'Phone number and authentication response are required',
        },
      });
    }

    const result = await biometricService.verifyAuthentication(phone, response);

    if (!result.success) {
      let statusCode = 401;
      if (result.error === 'ACCOUNT_LOCKED') {
        statusCode = 423;
      } else if (result.error === 'BIOMETRIC_NOT_ENABLED') {
        statusCode = 400;
      }

      return res.status(statusCode).json({
        success: false,
        error: {
          code: result.error,
          message: result.message,
        },
      });
    }

    return res.status(200).json({
      success: true,
      message: result.message,
      data: {
        user: result.user,
        tokens: result.tokens,
      },
    });
  } catch (error) {
    logger.error('Biometric authentication verify endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

/**
 * POST /api/auth/biometric/disable
 * Disable biometric authentication
 * Requires authentication
 */
router.post('/biometric/disable', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'User not authenticated',
        },
      });
    }

    const result = await biometricService.disableBiometric(userId);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: result.error,
          message: result.message,
        },
      });
    }

    return res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    logger.error('Biometric disable endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

/**
 * GET /api/auth/biometric/status
 * Check if biometric is enabled for a phone number
 */
router.get('/biometric/status', async (req: Request, res: Response) => {
  try {
    const { phone } = req.query;

    if (!phone || typeof phone !== 'string') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_PHONE',
          message: 'Phone number is required',
        },
      });
    }

    const enabled = await biometricService.isBiometricEnabled(phone);

    return res.status(200).json({
      success: true,
      data: {
        biometricEnabled: enabled,
      },
    });
  } catch (error) {
    logger.error('Biometric status endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

/**
 * POST /api/auth/pin/reset
 * Reset PIN with phone re-verification
 * Requirements: 13.5 - initiate phone number re-verification before allowing PIN reset
 */
router.post('/pin/reset', async (req: Request, res: Response) => {
  try {
    const { phone, newPin } = req.body;

    // Validate required fields
    if (!phone || !newPin) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_FIELDS',
          message: 'Phone number and new PIN are required',
        },
      });
    }

    // Reset PIN
    const result = await authService.resetPin(phone, newPin);

    if (!result.success) {
      let statusCode = 400;
      if (result.error === 'USER_NOT_FOUND') {
        statusCode = 404;
      } else if (result.error === 'PHONE_NOT_VERIFIED') {
        statusCode = 403;
      }

      return res.status(statusCode).json({
        success: false,
        error: {
          code: result.error,
          message: result.message,
        },
      });
    }

    return res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    logger.error('PIN reset endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
});

export default router;

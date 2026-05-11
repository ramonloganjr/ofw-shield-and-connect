import rateLimit, { Options } from 'express-rate-limit';
import { Request } from 'express';

const standardOptions: Partial<Options> = {
  standardHeaders: true,
  legacyHeaders: false,
};

function rateLimitError(code: string, message: string) {
  return {
    success: false,
    error: { code, message },
  };
}

// Per-IP+phone key, used so a single attacker behind one IP can't exhaust OTPs for many phones,
// and one phone can't be hit by many IPs.
function ipPhoneKey(prefix: string) {
  return (req: Request) => {
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    return `${prefix}:${ip}:${phone}`;
  };
}

// OTP send/resend: 3 per hour per (IP, phone)
export const otpRequestLimiter = rateLimit({
  ...standardOptions,
  windowMs: 60 * 60 * 1000,
  max: 3,
  keyGenerator: ipPhoneKey('otp'),
  message: rateLimitError(
    'OTP_RATE_LIMITED',
    'Too many OTP requests. Please try again in an hour.'
  ),
});

// OTP verify: 10 per 15 minutes per (IP, phone), to allow legitimate retries but block brute force
export const otpVerifyLimiter = rateLimit({
  ...standardOptions,
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: ipPhoneKey('otp-verify'),
  message: rateLimitError(
    'OTP_VERIFY_RATE_LIMITED',
    'Too many verification attempts. Please request a new code.'
  ),
});

// Login: 10 per 15 minutes per (IP, phone)
export const loginLimiter = rateLimit({
  ...standardOptions,
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: ipPhoneKey('login'),
  message: rateLimitError('LOGIN_RATE_LIMITED', 'Too many login attempts. Please try again later.'),
});

// Register: 5 per hour per IP
export const registerLimiter = rateLimit({
  ...standardOptions,
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: rateLimitError(
    'REGISTER_RATE_LIMITED',
    'Too many registrations from this IP. Please try again later.'
  ),
});

// Refresh: generous, 60 per 15 min per IP — should not throttle normal usage
export const refreshLimiter = rateLimit({
  ...standardOptions,
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: rateLimitError('REFRESH_RATE_LIMITED', 'Too many token refresh attempts.'),
});

// SOS activate: prevent abuse, 20 per hour per IP
export const sosLimiter = rateLimit({
  ...standardOptions,
  windowMs: 60 * 60 * 1000,
  max: 20,
  message: rateLimitError('SOS_RATE_LIMITED', 'Too many SOS activations. Please contact support.'),
});

// Check-phone: 30 per 15 min per IP — supports new-user signup checks
export const checkPhoneLimiter = rateLimit({
  ...standardOptions,
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: rateLimitError('CHECK_PHONE_RATE_LIMITED', 'Too many phone checks.'),
});

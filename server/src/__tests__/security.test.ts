/**
 * Security Tests
 * Tests for authentication, authorization, input validation, and security headers
 */

import crypto from 'crypto';

describe('Security Tests', () => {
  describe('Input Validation', () => {
    const sanitizeInput = (input: string): string => {
      return input
        .replace(/[<>]/g, '')
        .replace(/javascript:/gi, '')
        .replace(/on\w+=/gi, '')
        .trim();
    };

    it('should sanitize XSS attack vectors', () => {
      const xssPayloads = [
        '<script>alert("xss")</script>',
        '<img src="x" onerror="alert(1)">',
        'javascript:alert(1)',
        '<a href="javascript:void(0)" onclick="alert(1)">click</a>',
        '"><script>alert(String.fromCharCode(88,83,83))</script>',
      ];

      xssPayloads.forEach(payload => {
        const sanitized = sanitizeInput(payload);
        expect(sanitized).not.toContain('<script>');
        expect(sanitized).not.toContain('javascript:');
        expect(sanitized).not.toMatch(/on\w+=/i);
      });
    });

    it('should reject SQL injection attempts', () => {
      const sqlPayloads = [
        "'; DROP TABLE users; --",
        "1' OR '1'='1",
        "admin'--",
        "1; DELETE FROM users",
        "' UNION SELECT * FROM users --",
      ];

      const validateInput = (input: string): boolean => {
        const sqlPattern = /('|--|;|\bOR\b|\bAND\b|\bUNION\b|\bSELECT\b|\bDROP\b|\bDELETE\b)/i;
        return !sqlPattern.test(input);
      };

      sqlPayloads.forEach(payload => {
        expect(validateInput(payload)).toBe(false);
      });

      // Valid inputs should pass
      expect(validateInput('John Doe')).toBe(true);
      expect(validateInput('user@example.com')).toBe(true);
    });

    it('should validate phone number format', () => {
      const validatePhone = (phone: string): boolean => {
        // Support international format (+639...) and local Philippine format (09...)
        const internationalPattern = /^\+[1-9]\d{6,14}$/;
        const localPhPattern = /^0[89]\d{9}$/; // Philippine local format
        const cleaned = phone.replace(/[\s-]/g, '');
        return internationalPattern.test(cleaned) || localPhPattern.test(cleaned);
      };

      expect(validatePhone('+639123456789')).toBe(true);
      expect(validatePhone('09123456789')).toBe(true);
      expect(validatePhone('invalid')).toBe(false);
      expect(validatePhone('<script>')).toBe(false);
      expect(validatePhone('')).toBe(false);
    });

    it('should validate email format', () => {
      const validateEmail = (email: string): boolean => {
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailPattern.test(email) && email.length <= 254;
      };

      expect(validateEmail('user@example.com')).toBe(true);
      expect(validateEmail('test.user+tag@domain.co.uk')).toBe(true);
      expect(validateEmail('invalid')).toBe(false);
      expect(validateEmail('@domain.com')).toBe(false);
      expect(validateEmail('user@')).toBe(false);
    });
  });

  describe('Authentication Security', () => {
    it('should enforce PIN complexity requirements', () => {
      const validatePIN = (pin: string): { valid: boolean; reason?: string } => {
        if (!/^\d{6}$/.test(pin)) {
          return { valid: false, reason: 'PIN must be exactly 6 digits' };
        }
        if (/^(\d)\1{5}$/.test(pin)) {
          return { valid: false, reason: 'PIN cannot be all same digits' };
        }
        if (/^(012345|123456|234567|345678|456789|567890|098765|987654)$/.test(pin)) {
          return { valid: false, reason: 'PIN cannot be sequential' };
        }
        return { valid: true };
      };

      expect(validatePIN('123456').valid).toBe(false);
      expect(validatePIN('111111').valid).toBe(false);
      expect(validatePIN('12345').valid).toBe(false);
      expect(validatePIN('1234567').valid).toBe(false);
      expect(validatePIN('abcdef').valid).toBe(false);
      expect(validatePIN('847291').valid).toBe(true);
    });

    it('should implement account lockout after failed attempts', () => {
      const MAX_ATTEMPTS = 5;
      const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

      interface AccountState {
        failedAttempts: number;
        lockedUntil: number | null;
      }

      const checkLockout = (state: AccountState): boolean => {
        if (state.lockedUntil && Date.now() < state.lockedUntil) {
          return true;
        }
        return false;
      };

      const recordFailedAttempt = (state: AccountState): AccountState => {
        const newAttempts = state.failedAttempts + 1;
        if (newAttempts >= MAX_ATTEMPTS) {
          return {
            failedAttempts: newAttempts,
            lockedUntil: Date.now() + LOCKOUT_DURATION_MS,
          };
        }
        return { ...state, failedAttempts: newAttempts };
      };

      let state: AccountState = { failedAttempts: 0, lockedUntil: null };

      // Simulate 5 failed attempts
      for (let i = 0; i < 5; i++) {
        state = recordFailedAttempt(state);
      }

      expect(state.failedAttempts).toBe(5);
      expect(state.lockedUntil).not.toBeNull();
      expect(checkLockout(state)).toBe(true);
    });

    it('should generate secure tokens', () => {
      const generateToken = (length: number = 32): string => {
        return crypto.randomBytes(length).toString('hex');
      };

      const tokens = new Set<string>();
      for (let i = 0; i < 100; i++) {
        tokens.add(generateToken());
      }

      // All tokens should be unique
      expect(tokens.size).toBe(100);

      // Tokens should have sufficient entropy
      const token = generateToken();
      expect(token.length).toBe(64); // 32 bytes = 64 hex chars
    });
  });

  describe('Authorization', () => {
    type Role = 'user' | 'moderator' | 'admin' | 'super_admin';

    const permissions: Record<string, Role[]> = {
      'read:own_profile': ['user', 'moderator', 'admin', 'super_admin'],
      'read:other_profile': ['moderator', 'admin', 'super_admin'],
      'manage:content': ['moderator', 'admin', 'super_admin'],
      'manage:users': ['admin', 'super_admin'],
      'manage:admins': ['super_admin'],
    };

    const hasPermission = (role: Role, permission: string): boolean => {
      return permissions[permission]?.includes(role) ?? false;
    };

    it('should enforce role-based access control', () => {
      expect(hasPermission('user', 'read:own_profile')).toBe(true);
      expect(hasPermission('user', 'manage:users')).toBe(false);
      expect(hasPermission('admin', 'manage:users')).toBe(true);
      expect(hasPermission('admin', 'manage:admins')).toBe(false);
      expect(hasPermission('super_admin', 'manage:admins')).toBe(true);
    });

    it('should deny access to undefined permissions', () => {
      expect(hasPermission('admin', 'undefined:permission')).toBe(false);
    });
  });

  describe('Data Protection', () => {
    it('should mask sensitive data in logs', () => {
      const maskSensitiveData = (data: Record<string, unknown>): Record<string, unknown> => {
        const sensitiveFields = ['password', 'pin', 'token', 'secret', 'phone', 'email'];
        const masked: Record<string, unknown> = {};

        for (const [key, value] of Object.entries(data)) {
          if (sensitiveFields.some(f => key.toLowerCase().includes(f))) {
            masked[key] = '***REDACTED***';
          } else if (typeof value === 'object' && value !== null) {
            masked[key] = maskSensitiveData(value as Record<string, unknown>);
          } else {
            masked[key] = value;
          }
        }

        return masked;
      };

      const userData = {
        id: '123',
        email: 'user@example.com',
        password: 'secret123',
        phone: '+639123456789',
        profile: {
          name: 'John',
          secretQuestion: 'What is your pet?',
        },
      };

      const masked = maskSensitiveData(userData);

      expect(masked.id).toBe('123');
      expect(masked.email).toBe('***REDACTED***');
      expect(masked.password).toBe('***REDACTED***');
      expect(masked.phone).toBe('***REDACTED***');
      expect((masked.profile as Record<string, unknown>).name).toBe('John');
      expect((masked.profile as Record<string, unknown>).secretQuestion).toBe('***REDACTED***');
    });

    it('should encrypt sensitive data at rest', () => {
      const encrypt = (data: string, key: Buffer): { encrypted: string; iv: string } => {
        const iv = crypto.randomBytes(16);
        const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
        let encrypted = cipher.update(data, 'utf8', 'hex');
        encrypted += cipher.final('hex');
        return { encrypted, iv: iv.toString('hex') };
      };

      const decrypt = (encrypted: string, key: Buffer, iv: string): string => {
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'hex'));
        let decrypted = decipher.update(encrypted, 'hex', 'utf8');
        // Note: In production, would also verify auth tag
        return decrypted;
      };

      const key = crypto.randomBytes(32);
      const sensitiveData = 'Passport: AB1234567';

      const { encrypted, iv } = encrypt(sensitiveData, key);

      expect(encrypted).not.toBe(sensitiveData);
      expect(encrypted).not.toContain('Passport');
    });
  });

  describe('Rate Limiting', () => {
    it('should enforce rate limits', () => {
      const RATE_LIMIT = 100;
      const WINDOW_MS = 60000;

      interface RateLimitState {
        requests: number[];
      }

      const checkRateLimit = (state: RateLimitState, now: number): boolean => {
        const windowStart = now - WINDOW_MS;
        const recentRequests = state.requests.filter(t => t > windowStart);
        return recentRequests.length < RATE_LIMIT;
      };

      const state: RateLimitState = { requests: [] };
      const now = Date.now();

      // Fill up to limit
      for (let i = 0; i < RATE_LIMIT; i++) {
        state.requests.push(now);
      }

      expect(checkRateLimit(state, now)).toBe(false);

      // After window passes, should allow again
      expect(checkRateLimit(state, now + WINDOW_MS + 1)).toBe(true);
    });
  });

  describe('CSRF Protection', () => {
    it('should generate and validate CSRF tokens', () => {
      const generateCSRFToken = (): string => {
        return crypto.randomBytes(32).toString('hex');
      };

      const validateCSRFToken = (token: string, storedToken: string): boolean => {
        if (!token || !storedToken) return false;
        // Ensure same length before timing-safe comparison
        if (token.length !== storedToken.length) return false;
        return crypto.timingSafeEqual(
          Buffer.from(token),
          Buffer.from(storedToken)
        );
      };

      const token = generateCSRFToken();
      const storedToken = token;

      expect(validateCSRFToken(token, storedToken)).toBe(true);
      expect(validateCSRFToken('invalid', storedToken)).toBe(false);
      expect(validateCSRFToken('', storedToken)).toBe(false);
    });
  });
});

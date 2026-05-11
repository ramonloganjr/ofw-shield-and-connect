/**
 * Request Validation Middleware
 * Uses Zod for runtime schema validation
 */

import { Request, Response, NextFunction } from 'express';
import { z, ZodError, ZodSchema } from 'zod';

// ===== Common Schemas =====

/**
 * Phone number validation - international format
 */
export const phoneSchema = z.string()
    .min(7, 'Phone number is too short')
    .max(16, 'Phone number is too long')
    .regex(/^\+?[1-9]\d{6,14}$/, 'Invalid phone number format');

/**
 * PIN validation - 6 digits, no sequential/repeated patterns
 */
export const pinSchema = z.string()
    .length(6, 'PIN must be exactly 6 digits')
    .regex(/^\d{6}$/, 'PIN must contain only digits')
    .refine((pin) => {
        // Check for sequential digits (123456, 654321)
        const sequential = ['012345', '123456', '234567', '345678', '456789', '567890',
            '098765', '987654', '876543', '765432', '654321', '543210'];
        if (sequential.includes(pin)) return false;

        // Check for all same digits (111111, 222222)
        if (/^(.)\1{5}$/.test(pin)) return false;

        return true;
    }, 'PIN cannot be sequential or all the same digits');

/**
 * Email validation
 */
export const emailSchema = z.string()
    .email('Invalid email format')
    .max(255, 'Email is too long');

/**
 * UUID v4 validation
 */
export const uuidSchema = z.string()
    .uuid('Invalid ID format');

/**
 * Name validation (for contacts, profiles)
 */
export const nameSchema = z.string()
    .min(1, 'Name is required')
    .max(100, 'Name is too long')
    .regex(/^[\p{L}\p{M}\s.\-']+$/u, 'Name contains invalid characters');

/**
 * Relationship type validation
 */
export const relationshipSchema = z.enum([
    'spouse',
    'parent',
    'sibling',
    'friend',
    'employer',
    'agency',
    'embassy',
    'other'
]);

/**
 * Country code (ISO 3166-1 alpha-2)
 */
export const countryCodeSchema = z.string()
    .length(2, 'Country code must be 2 characters')
    .regex(/^[A-Z]{2}$/, 'Invalid country code format');

/**
 * Language code (ISO 639-1)
 */
export const languageCodeSchema = z.enum([
    'en', 'tl', 'ceb', 'ilo', 'hil'
]);

// ===== Request Schemas =====

export const otpPurposeSchema = z.enum(['registration', 'login', 'pin_reset']);

export const otpSendSchema = z.object({
    phone: phoneSchema,
    purpose: otpPurposeSchema.optional(),
});

export const otpVerifySchema = z.object({
    phone: phoneSchema,
    code: z.string().regex(/^\d{4,8}$/, 'Verification code must be 4-8 digits'),
    purpose: otpPurposeSchema.optional(),
});

export const checkPhoneSchema = z.object({
    phone: phoneSchema,
});

export const registerSchema = z.object({
    phone: phoneSchema,
    pin: pinSchema,
    firstName: nameSchema.optional(),
    lastName: nameSchema.optional(),
});

export const loginSchema = z.object({
    phone: phoneSchema,
    pin: pinSchema,
});

export const refreshTokenSchema = z.object({
    refreshToken: z.string().min(1, 'Refresh token is required'),
});

export const addContactSchema = z.object({
    name: nameSchema,
    phone: phoneSchema,
    email: emailSchema.optional(),
    relationship: relationshipSchema,
    notifyOnSOS: z.boolean().default(true),
});

export const updateContactSchema = z.object({
    name: nameSchema.optional(),
    phone: phoneSchema.optional(),
    email: emailSchema.optional(),
    relationship: relationshipSchema.optional(),
    notifyOnSOS: z.boolean().optional(),
});

export const sosActivateSchema = z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    accuracy: z.number().positive().optional(),
    enableRecording: z.boolean().optional(),
    recordingType: z.enum(['audio', 'video']).optional(),
    customMessage: z.string().max(500).optional(),
});

export const documentUploadSchema = z.object({
    name: z.string().min(1).max(255),
    category: z.enum(['passport', 'visa', 'contract', 'certificate', 'medical', 'other']),
    notes: z.string().max(1000).optional(),
});

export const updateSettingsSchema = z.object({
    language: languageCodeSchema.optional(),
    notifications: z.object({
        pushEnabled: z.boolean().optional(),
        smsEnabled: z.boolean().optional(),
        quietHoursStart: z.string().regex(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).optional(),
        quietHoursEnd: z.string().regex(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).optional(),
    }).optional(),
    privacy: z.object({
        discoveryEnabled: z.boolean().optional(),
        discoveryRadius: z.number().min(1).max(500).optional(),
    }).optional(),
});

// ===== Pagination Schema =====
export const paginationSchema = z.object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
});

// ===== Validation Middleware Factory =====

interface ValidationOptions {
    source: 'body' | 'query' | 'params';
}

/**
 * Create validation middleware for a given schema
 */
export function validate<T extends ZodSchema>(
    schema: T,
    options: ValidationOptions = { source: 'body' }
) {
    return (req: Request, res: Response, next: NextFunction): void => {
        try {
            const data = req[options.source];
            const validated = schema.parse(data);

            // Replace with validated/sanitized data
            req[options.source] = validated;
            next();
        } catch (error) {
            if (error instanceof ZodError) {
                const errors = error.errors.map((e) => ({
                    field: e.path.join('.'),
                    message: e.message,
                }));

                res.status(400).json({
                    success: false,
                    error: {
                        code: 'VALIDATION_ERROR',
                        message: 'Request validation failed',
                        details: errors,
                    },
                });
                return;
            }
            next(error);
        }
    };
}

/**
 * Validate body
 */
export const validateBody = <T extends ZodSchema>(schema: T) =>
    validate(schema, { source: 'body' });

/**
 * Validate query params
 */
export const validateQuery = <T extends ZodSchema>(schema: T) =>
    validate(schema, { source: 'query' });

/**
 * Validate URL params
 */
export const validateParams = <T extends ZodSchema>(schema: T) =>
    validate(schema, { source: 'params' });

// ===== Sanitization Helpers =====

/**
 * Remove HTML tags and dangerous characters
 */
export function sanitizeString(input: string): string {
    return input
        .replace(/<[^>]*>/g, '') // Remove HTML tags
        .replace(/[<>'"\\]/g, '') // Remove dangerous chars
        .trim();
}

/**
 * Mask sensitive data for logging
 */
export function maskSensitive(data: Record<string, unknown>): Record<string, unknown> {
    const sensitiveKeys = ['pin', 'password', 'token', 'refreshToken', 'secret', 'key'];
    const masked: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(data)) {
        if (sensitiveKeys.some((k) => key.toLowerCase().includes(k))) {
            masked[key] = '***REDACTED***';
        } else if (typeof value === 'object' && value !== null) {
            masked[key] = maskSensitive(value as Record<string, unknown>);
        } else {
            masked[key] = value;
        }
    }

    return masked;
}

export default validate;

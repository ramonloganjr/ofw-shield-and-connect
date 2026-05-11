import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';
const isDev = nodeEnv === 'development';
const isTest = nodeEnv === 'test';

function requireSecret(name: string, minLength = 32): string {
  const value = process.env[name];
  if (value && value.length >= minLength) return value;
  if (isDev || isTest) {
    // Deterministic dev/test fallback — never used in any other env
    return `${name.toLowerCase()}-dev-only-${'x'.repeat(minLength)}`.slice(0, minLength);
  }
  throw new Error(
    `${name} must be set to a string of at least ${minLength} characters in ${nodeEnv}`
  );
}

const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

export const config = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv,
  isDev,
  isTest,
  isProd: nodeEnv === 'production',

  mongodb: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/ofw-shield-connect',
    options: {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    },
  },

  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    // In dev/test, allow the app to run without Redis (in-memory fallback)
    required: nodeEnv === 'production',
  },

  jwt: {
    secret: requireSecret('JWT_SECRET'),
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  },

  encryption: {
    algorithm: 'aes-256-gcm' as const,
    keyLength: 32,
    ivLength: 16,
    saltLength: 64,
    tagLength: 16,
    // OWASP 2023: PBKDF2-HMAC-SHA256 minimum 600,000 iterations
    iterations: parseInt(process.env.PBKDF2_ITERATIONS || '600000', 10),
  },

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || `${15 * 60 * 1000}`, 10),
    max: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
  },

  cors: {
    origin: corsOrigins.length === 1 ? corsOrigins[0] : corsOrigins,
    credentials: true,
  },

  webauthn: {
    rpId: process.env.WEBAUTHN_RP_ID || 'localhost',
    rpName: process.env.WEBAUTHN_RP_NAME || 'OFW Shield & Connect',
    origin: process.env.WEBAUTHN_ORIGIN || 'http://localhost:3000',
  },
};

export default config;

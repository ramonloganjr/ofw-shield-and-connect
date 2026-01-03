import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;
const PIN_REGEX = /^\d{6}$/;

/**
 * Validates PIN format (6 digits)
 */
export const isValidPinFormat = (pin: string): boolean => {
  return PIN_REGEX.test(pin);
};

/**
 * Hashes a PIN using bcrypt
 */
export const hashPin = async (pin: string): Promise<string> => {
  if (!isValidPinFormat(pin)) {
    throw new Error('PIN must be exactly 6 digits');
  }
  return bcrypt.hash(pin, SALT_ROUNDS);
};

/**
 * Verifies a PIN against its hash
 */
export const verifyPin = async (pin: string, hash: string): Promise<boolean> => {
  if (!isValidPinFormat(pin)) {
    return false;
  }
  return bcrypt.compare(pin, hash);
};

/**
 * Generates a random 6-digit PIN (for OTP or temporary PINs)
 */
export const generateRandomPin = (): string => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

export default { isValidPinFormat, hashPin, verifyPin, generateRandomPin };

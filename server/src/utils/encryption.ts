import crypto from 'crypto';
import config from '../config';

const { algorithm, keyLength, ivLength, saltLength, tagLength, iterations } = config.encryption;

export interface EncryptedData {
  encrypted: string;
  iv: string;
  salt: string;
  tag: string;
}

/**
 * Derives a key from a password using PBKDF2
 */
export const deriveKey = (password: string, salt: Buffer): Buffer => {
  return crypto.pbkdf2Sync(password, salt, iterations, keyLength, 'sha256');
};

/**
 * Encrypts data using AES-256-GCM
 */
export const encrypt = (data: string, password: string): EncryptedData => {
  const salt = crypto.randomBytes(saltLength);
  const iv = crypto.randomBytes(ivLength);
  const key = deriveKey(password, salt);
  
  const cipher = crypto.createCipheriv(algorithm, key, iv);
  let encrypted = cipher.update(data, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const tag = cipher.getAuthTag();
  
  return {
    encrypted,
    iv: iv.toString('hex'),
    salt: salt.toString('hex'),
    tag: tag.toString('hex'),
  };
};

/**
 * Decrypts data using AES-256-GCM
 */
export const decrypt = (encryptedData: EncryptedData, password: string): string => {
  const salt = Buffer.from(encryptedData.salt, 'hex');
  const iv = Buffer.from(encryptedData.iv, 'hex');
  const tag = Buffer.from(encryptedData.tag, 'hex');
  const key = deriveKey(password, salt);

  const decipher = crypto.createDecipheriv(algorithm, key, iv);
  decipher.setAuthTag(tag);
  
  let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
};

/**
 * Encrypts a buffer (for files/media)
 */
export const encryptBuffer = (data: Buffer, password: string): { encrypted: Buffer; metadata: Omit<EncryptedData, 'encrypted'> } => {
  const salt = crypto.randomBytes(saltLength);
  const iv = crypto.randomBytes(ivLength);
  const key = deriveKey(password, salt);
  
  const cipher = crypto.createCipheriv(algorithm, key, iv);
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
  const tag = cipher.getAuthTag();
  
  return {
    encrypted,
    metadata: {
      iv: iv.toString('hex'),
      salt: salt.toString('hex'),
      tag: tag.toString('hex'),
    },
  };
};

/**
 * Decrypts a buffer (for files/media)
 */
export const decryptBuffer = (
  encrypted: Buffer,
  metadata: Omit<EncryptedData, 'encrypted'>,
  password: string
): Buffer => {
  const salt = Buffer.from(metadata.salt, 'hex');
  const iv = Buffer.from(metadata.iv, 'hex');
  const tag = Buffer.from(metadata.tag, 'hex');
  const key = deriveKey(password, salt);
  
  const decipher = crypto.createDecipheriv(algorithm, key, iv);
  decipher.setAuthTag(tag);
  
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
};

/**
 * Generates a random encryption key
 */
export const generateKey = (): string => {
  return crypto.randomBytes(keyLength).toString('hex');
};

export default { encrypt, decrypt, encryptBuffer, decryptBuffer, generateKey, deriveKey };

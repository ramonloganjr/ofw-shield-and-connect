import Redis from 'ioredis';
import config from '../config';
import { logger } from '../utils/logger';

export interface RefreshTokenRecord {
  userId: string;
  issuedAt: number;
  revoked: boolean;
  family: string;
}

export interface FamilyRecord {
  userId: string;
  latestTokenId: string;
  compromised: boolean;
}

export interface RefreshTokenStore {
  putToken(tokenId: string, record: RefreshTokenRecord, ttlSeconds: number): Promise<void>;
  getToken(tokenId: string): Promise<RefreshTokenRecord | null>;
  revokeToken(tokenId: string): Promise<boolean>;
  putFamily(familyId: string, record: FamilyRecord, ttlSeconds: number): Promise<void>;
  getFamily(familyId: string): Promise<FamilyRecord | null>;
  setFamilyLatest(familyId: string, tokenId: string): Promise<void>;
  compromiseFamily(familyId: string): Promise<void>;
  revokeAllForUser(userId: string): Promise<void>;
}

const TOKEN_PREFIX = 'rt:token:';
const FAMILY_PREFIX = 'rt:family:';
const USER_TOKENS_PREFIX = 'rt:user-tokens:';
const USER_FAMILIES_PREFIX = 'rt:user-families:';

class RedisRefreshTokenStore implements RefreshTokenStore {
  constructor(private readonly redis: Redis) {}

  async putToken(tokenId: string, record: RefreshTokenRecord, ttlSeconds: number): Promise<void> {
    const key = TOKEN_PREFIX + tokenId;
    await this.redis
      .multi()
      .set(key, JSON.stringify(record), 'EX', ttlSeconds)
      .sadd(USER_TOKENS_PREFIX + record.userId, tokenId)
      .expire(USER_TOKENS_PREFIX + record.userId, ttlSeconds)
      .exec();
  }

  async getToken(tokenId: string): Promise<RefreshTokenRecord | null> {
    const raw = await this.redis.get(TOKEN_PREFIX + tokenId);
    return raw ? (JSON.parse(raw) as RefreshTokenRecord) : null;
  }

  async revokeToken(tokenId: string): Promise<boolean> {
    const key = TOKEN_PREFIX + tokenId;
    const raw = await this.redis.get(key);
    if (!raw) return false;
    const record = JSON.parse(raw) as RefreshTokenRecord;
    record.revoked = true;
    const ttl = await this.redis.ttl(key);
    if (ttl > 0) {
      await this.redis.set(key, JSON.stringify(record), 'EX', ttl);
    } else {
      await this.redis.set(key, JSON.stringify(record));
    }
    return true;
  }

  async putFamily(familyId: string, record: FamilyRecord, ttlSeconds: number): Promise<void> {
    await this.redis
      .multi()
      .set(FAMILY_PREFIX + familyId, JSON.stringify(record), 'EX', ttlSeconds)
      .sadd(USER_FAMILIES_PREFIX + record.userId, familyId)
      .expire(USER_FAMILIES_PREFIX + record.userId, ttlSeconds)
      .exec();
  }

  async getFamily(familyId: string): Promise<FamilyRecord | null> {
    const raw = await this.redis.get(FAMILY_PREFIX + familyId);
    return raw ? (JSON.parse(raw) as FamilyRecord) : null;
  }

  async setFamilyLatest(familyId: string, tokenId: string): Promise<void> {
    const family = await this.getFamily(familyId);
    if (!family) return;
    family.latestTokenId = tokenId;
    const ttl = await this.redis.ttl(FAMILY_PREFIX + familyId);
    if (ttl > 0) {
      await this.redis.set(FAMILY_PREFIX + familyId, JSON.stringify(family), 'EX', ttl);
    } else {
      await this.redis.set(FAMILY_PREFIX + familyId, JSON.stringify(family));
    }
  }

  async compromiseFamily(familyId: string): Promise<void> {
    const family = await this.getFamily(familyId);
    if (!family) return;
    family.compromised = true;
    const ttl = await this.redis.ttl(FAMILY_PREFIX + familyId);
    if (ttl > 0) {
      await this.redis.set(FAMILY_PREFIX + familyId, JSON.stringify(family), 'EX', ttl);
    }
    // Revoke all tokens in this family
    const tokenIds = await this.redis.smembers(USER_TOKENS_PREFIX + family.userId);
    for (const tokenId of tokenIds) {
      const raw = await this.redis.get(TOKEN_PREFIX + tokenId);
      if (!raw) continue;
      const record = JSON.parse(raw) as RefreshTokenRecord;
      if (record.family === familyId && !record.revoked) {
        record.revoked = true;
        const tokenTtl = await this.redis.ttl(TOKEN_PREFIX + tokenId);
        if (tokenTtl > 0) {
          await this.redis.set(TOKEN_PREFIX + tokenId, JSON.stringify(record), 'EX', tokenTtl);
        }
      }
    }
  }

  async revokeAllForUser(userId: string): Promise<void> {
    const [tokenIds, familyIds] = await Promise.all([
      this.redis.smembers(USER_TOKENS_PREFIX + userId),
      this.redis.smembers(USER_FAMILIES_PREFIX + userId),
    ]);

    for (const tokenId of tokenIds) {
      await this.revokeToken(tokenId);
    }
    for (const familyId of familyIds) {
      const family = await this.getFamily(familyId);
      if (!family) continue;
      family.compromised = true;
      const ttl = await this.redis.ttl(FAMILY_PREFIX + familyId);
      if (ttl > 0) {
        await this.redis.set(FAMILY_PREFIX + familyId, JSON.stringify(family), 'EX', ttl);
      }
    }
  }
}

class InMemoryRefreshTokenStore implements RefreshTokenStore {
  private tokens = new Map<string, RefreshTokenRecord>();
  private families = new Map<string, FamilyRecord>();

  async putToken(tokenId: string, record: RefreshTokenRecord): Promise<void> {
    this.tokens.set(tokenId, { ...record });
  }

  async getToken(tokenId: string): Promise<RefreshTokenRecord | null> {
    const record = this.tokens.get(tokenId);
    return record ? { ...record } : null;
  }

  async revokeToken(tokenId: string): Promise<boolean> {
    const record = this.tokens.get(tokenId);
    if (!record) return false;
    record.revoked = true;
    return true;
  }

  async putFamily(familyId: string, record: FamilyRecord): Promise<void> {
    this.families.set(familyId, { ...record });
  }

  async getFamily(familyId: string): Promise<FamilyRecord | null> {
    const record = this.families.get(familyId);
    return record ? { ...record } : null;
  }

  async setFamilyLatest(familyId: string, tokenId: string): Promise<void> {
    const family = this.families.get(familyId);
    if (family) family.latestTokenId = tokenId;
  }

  async compromiseFamily(familyId: string): Promise<void> {
    const family = this.families.get(familyId);
    if (family) family.compromised = true;
    for (const record of this.tokens.values()) {
      if (record.family === familyId) record.revoked = true;
    }
  }

  async revokeAllForUser(userId: string): Promise<void> {
    for (const record of this.tokens.values()) {
      if (record.userId === userId) record.revoked = true;
    }
    for (const family of this.families.values()) {
      if (family.userId === userId) family.compromised = true;
    }
  }

  // Test helper
  clear(): void {
    this.tokens.clear();
    this.families.clear();
  }
}

let storeInstance: RefreshTokenStore | null = null;
let memoryStoreInstance: InMemoryRefreshTokenStore | null = null;

export function getRefreshTokenStore(): RefreshTokenStore {
  if (storeInstance) return storeInstance;

  if (config.isTest || config.isDev) {
    memoryStoreInstance = new InMemoryRefreshTokenStore();
    storeInstance = memoryStoreInstance;
    logger.info('Refresh token store: in-memory (dev/test)');
    return storeInstance;
  }

  try {
    const redis = new Redis(config.redis.url, {
      lazyConnect: false,
      maxRetriesPerRequest: 3,
    });
    redis.on('error', (err) => logger.error('Redis error:', err));
    storeInstance = new RedisRefreshTokenStore(redis);
    logger.info('Refresh token store: Redis');
    return storeInstance;
  } catch (err) {
    if (config.redis.required) throw err;
    logger.warn('Falling back to in-memory refresh token store; Redis unavailable');
    memoryStoreInstance = new InMemoryRefreshTokenStore();
    storeInstance = memoryStoreInstance;
    return storeInstance;
  }
}

// Test helper — only resets the in-memory store
export function __resetRefreshTokenStoreForTests(): void {
  if (memoryStoreInstance) memoryStoreInstance.clear();
}

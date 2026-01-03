/**
 * Offline Cache Service
 * Requirements: 3.4 - Serve cached content and indicate last synchronization timestamp
 * Requirements: 15.4 - Prioritize emergency resources and user documents
 *
 * This service manages offline caching of resources with a priority system
 * to ensure critical content is available when offline.
 */

/**
 * Cache Priority Levels
 * Higher priority items are retained longer during cache eviction
 */
export enum CachePriority {
  CRITICAL = 100,    // Emergency resources, SOS-related content
  HIGH = 75,         // User documents, important guides
  MEDIUM = 50,       // General resources, helplines
  LOW = 25,          // FAQs, general content
  OPTIONAL = 0,      // Non-essential content
}

/**
 * Cached Item Metadata
 */
export interface CachedItemMeta {
  key: string;
  priority: CachePriority;
  cachedAt: Date;
  expiresAt?: Date;
  size: number;
  type: string;
  countryCode?: string;
  lastAccessed: Date;
}

/**
 * Cache Entry
 */
export interface CacheEntry<T = unknown> {
  data: T;
  meta: CachedItemMeta;
}

/**
 * Cache Statistics
 */
export interface CacheStats {
  totalItems: number;
  totalSize: number;
  maxSize: number;
  itemsByPriority: Record<CachePriority, number>;
  lastSyncTimestamp: Date | null;
}

const DB_NAME = 'ofw-shield-cache';
const DB_VERSION = 1;
const STORE_NAME = 'resources';
const META_STORE_NAME = 'metadata';
const DEFAULT_MAX_SIZE = 50 * 1024 * 1024; // 50MB default


/**
 * Open IndexedDB connection
 */
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      reject(new Error('Failed to open cache database'));
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      // Create resources store
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'meta.key' });
      }

      // Create metadata store for sync info
      if (!db.objectStoreNames.contains(META_STORE_NAME)) {
        const metaStore = db.createObjectStore(META_STORE_NAME, { keyPath: 'key' });
        metaStore.createIndex('priority', 'priority', { unique: false });
        metaStore.createIndex('type', 'type', { unique: false });
        metaStore.createIndex('countryCode', 'countryCode', { unique: false });
      }
    };
  });
}

/**
 * Offline Cache Service Class
 */
export class OfflineCacheService {
  private db: IDBDatabase | null = null;
  private isInitialized = false;
  private maxSize: number;
  private lastSyncTimestamp: Date | null = null;

  constructor(maxSize: number = DEFAULT_MAX_SIZE) {
    this.maxSize = maxSize;
  }

  /**
   * Initialize the cache service
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    try {
      this.db = await openDatabase();
      this.isInitialized = true;
      await this.loadSyncTimestamp();
    } catch (error) {
      console.error('Failed to initialize offline cache:', error);
      throw error;
    }
  }

  /**
   * Load the last sync timestamp from storage
   */
  private async loadSyncTimestamp(): Promise<void> {
    try {
      const syncMeta = await this.getMetadata('__sync_timestamp__');
      if (syncMeta) {
        this.lastSyncTimestamp = new Date(syncMeta.cachedAt);
      }
    } catch {
      // Ignore errors loading sync timestamp
    }
  }

  /**
   * Cache a resource with priority
   * Requirements: 15.4 - Cache resources with priority system
   */
  async cacheResource<T>(
    key: string,
    data: T,
    priority: CachePriority,
    type: string,
    countryCode?: string,
    expiresIn?: number // milliseconds
  ): Promise<void> {
    await this.ensureInitialized();

    const serialized = JSON.stringify(data);
    const size = new Blob([serialized]).size;

    // Check if we need to evict items
    await this.ensureSpace(size);

    const meta: CachedItemMeta = {
      key,
      priority,
      cachedAt: new Date(),
      expiresAt: expiresIn ? new Date(Date.now() + expiresIn) : undefined,
      size,
      type,
      countryCode,
      lastAccessed: new Date(),
    };

    const entry: CacheEntry<T> = {
      data,
      meta,
    };

    await this.saveEntry(entry);
    await this.saveMetadata(meta);
  }

  /**
   * Get a cached resource
   * Requirements: 3.4 - Serve cached content
   */
  async getResource<T>(key: string): Promise<CacheEntry<T> | null> {
    await this.ensureInitialized();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(key);

      request.onerror = () => {
        reject(new Error('Failed to get cached resource'));
      };

      request.onsuccess = async () => {
        const entry = request.result as CacheEntry<T> | undefined;

        if (!entry) {
          resolve(null);
          return;
        }

        // Check if expired
        if (entry.meta.expiresAt && new Date(entry.meta.expiresAt) < new Date()) {
          await this.removeResource(key);
          resolve(null);
          return;
        }

        // Update last accessed time
        entry.meta.lastAccessed = new Date();
        await this.saveEntry(entry);
        await this.saveMetadata(entry.meta);

        resolve(entry);
      };
    });
  }

  /**
   * Remove a cached resource
   */
  async removeResource(key: string): Promise<void> {
    await this.ensureInitialized();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME, META_STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const metaStore = transaction.objectStore(META_STORE_NAME);

      store.delete(key);
      metaStore.delete(key);

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(new Error('Failed to remove cached resource'));
    });
  }

  /**
   * Get all cached resources of a specific type
   */
  async getResourcesByType<T>(type: string): Promise<CacheEntry<T>[]> {
    await this.ensureInitialized();

    const allEntries = await this.getAllEntries<T>();
    return allEntries.filter((entry) => entry.meta.type === type);
  }

  /**
   * Get all cached resources for a country
   */
  async getResourcesByCountry<T>(countryCode: string): Promise<CacheEntry<T>[]> {
    await this.ensureInitialized();

    const allEntries = await this.getAllEntries<T>();
    return allEntries.filter(
      (entry) => entry.meta.countryCode?.toUpperCase() === countryCode.toUpperCase()
    );
  }

  /**
   * Get cache statistics
   */
  async getStats(): Promise<CacheStats> {
    await this.ensureInitialized();

    const allMeta = await this.getAllMetadata();
    const itemsByPriority: Record<CachePriority, number> = {
      [CachePriority.CRITICAL]: 0,
      [CachePriority.HIGH]: 0,
      [CachePriority.MEDIUM]: 0,
      [CachePriority.LOW]: 0,
      [CachePriority.OPTIONAL]: 0,
    };

    let totalSize = 0;

    for (const meta of allMeta) {
      totalSize += meta.size;
      itemsByPriority[meta.priority] = (itemsByPriority[meta.priority] || 0) + 1;
    }

    return {
      totalItems: allMeta.length,
      totalSize,
      maxSize: this.maxSize,
      itemsByPriority,
      lastSyncTimestamp: this.lastSyncTimestamp,
    };
  }

  /**
   * Get the last synchronization timestamp
   * Requirements: 3.4 - Indicate the last synchronization timestamp
   */
  getLastSyncTimestamp(): Date | null {
    return this.lastSyncTimestamp;
  }

  /**
   * Update the sync timestamp
   */
  async updateSyncTimestamp(): Promise<void> {
    this.lastSyncTimestamp = new Date();
    await this.cacheResource(
      '__sync_timestamp__',
      { timestamp: this.lastSyncTimestamp.toISOString() },
      CachePriority.CRITICAL,
      'system'
    );
  }

  /**
   * Ensure there's enough space for a new item
   * Requirements: 15.4 - Prioritize emergency resources and user documents
   */
  private async ensureSpace(requiredSize: number): Promise<void> {
    const stats = await this.getStats();

    if (stats.totalSize + requiredSize <= this.maxSize) {
      return;
    }

    // Need to evict items - start with lowest priority
    const allMeta = await this.getAllMetadata();

    // Sort by priority (ascending) then by last accessed (oldest first)
    allMeta.sort((a, b) => {
      if (a.priority !== b.priority) {
        return a.priority - b.priority;
      }
      return new Date(a.lastAccessed).getTime() - new Date(b.lastAccessed).getTime();
    });

    let freedSpace = 0;
    const targetFreeSpace = requiredSize + (this.maxSize * 0.1); // Free 10% extra

    for (const meta of allMeta) {
      // Don't evict critical items unless absolutely necessary
      if (meta.priority === CachePriority.CRITICAL && freedSpace >= requiredSize) {
        break;
      }

      await this.removeResource(meta.key);
      freedSpace += meta.size;

      if (stats.totalSize - freedSpace + requiredSize <= this.maxSize - targetFreeSpace) {
        break;
      }
    }
  }

  /**
   * Clear all cached resources
   */
  async clearAll(): Promise<void> {
    await this.ensureInitialized();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME, META_STORE_NAME], 'readwrite');
      transaction.objectStore(STORE_NAME).clear();
      transaction.objectStore(META_STORE_NAME).clear();

      transaction.oncomplete = () => {
        this.lastSyncTimestamp = null;
        resolve();
      };
      transaction.onerror = () => reject(new Error('Failed to clear cache'));
    });
  }

  /**
   * Clear expired items
   */
  async clearExpired(): Promise<number> {
    const allMeta = await this.getAllMetadata();
    const now = new Date();
    let cleared = 0;

    for (const meta of allMeta) {
      if (meta.expiresAt && new Date(meta.expiresAt) < now) {
        await this.removeResource(meta.key);
        cleared++;
      }
    }

    return cleared;
  }

  // Private helper methods

  private async saveEntry<T>(entry: CacheEntry<T>): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      store.put(entry);

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(new Error('Failed to save entry'));
    });
  }

  private async saveMetadata(meta: CachedItemMeta): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([META_STORE_NAME], 'readwrite');
      const store = transaction.objectStore(META_STORE_NAME);
      store.put({ ...meta, key: meta.key });

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(new Error('Failed to save metadata'));
    });
  }

  private async getMetadata(key: string): Promise<CachedItemMeta | null> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([META_STORE_NAME], 'readonly');
      const store = transaction.objectStore(META_STORE_NAME);
      const request = store.get(key);

      request.onerror = () => reject(new Error('Failed to get metadata'));
      request.onsuccess = () => resolve(request.result || null);
    });
  }

  private async getAllMetadata(): Promise<CachedItemMeta[]> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([META_STORE_NAME], 'readonly');
      const store = transaction.objectStore(META_STORE_NAME);
      const request = store.getAll();

      request.onerror = () => reject(new Error('Failed to get all metadata'));
      request.onsuccess = () => resolve(request.result || []);
    });
  }

  private async getAllEntries<T>(): Promise<CacheEntry<T>[]> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onerror = () => reject(new Error('Failed to get all entries'));
      request.onsuccess = () => resolve(request.result || []);
    });
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.isInitialized) {
      await this.initialize();
    }
  }

  /**
   * Clean up resources
   */
  destroy(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
    this.isInitialized = false;
  }
}

// Export singleton instance
export const offlineCacheService = new OfflineCacheService();
export default offlineCacheService;

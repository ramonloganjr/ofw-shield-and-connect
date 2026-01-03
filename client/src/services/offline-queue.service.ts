/**
 * Offline Queue Service for SOS Alerts
 * Requirements: 1.6 - Queue alerts when offline with local storage
 * 
 * This service manages a persistent queue of SOS alerts that are created
 * while the device is offline. Alerts are stored in IndexedDB and
 * transmitted when connectivity is restored.
 */

import { v4 as uuidv4 } from 'uuid';

/**
 * Location data for SOS
 */
export interface GeoLocation {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

/**
 * SOS activation options
 */
export interface SOSActivationOptions {
  enableRecording?: boolean;
  recordingType?: 'audio' | 'video';
  customMessage?: string;
}

/**
 * Queued SOS Alert structure
 */
export interface QueuedSOSAlert {
  id: string;
  userId: string;
  location: GeoLocation;
  options: SOSActivationOptions;
  queuedAt: Date;
  retryCount: number;
  lastRetryAt?: Date;
  status: 'pending' | 'transmitting' | 'transmitted' | 'failed';
  error?: string;
}

/**
 * Queue sync result
 */
export interface QueueSyncResult {
  success: boolean;
  transmitted: number;
  failed: number;
  remaining: number;
  errors: string[];
}

const DB_NAME = 'ofw-shield-offline';
const DB_VERSION = 1;
const STORE_NAME = 'sos-queue';

/**
 * Open IndexedDB connection
 */
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      reject(new Error('Failed to open IndexedDB'));
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      
      // Create SOS queue store if it doesn't exist
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('queuedAt', 'queuedAt', { unique: false });
        store.createIndex('userId', 'userId', { unique: false });
      }
    };
  });
}

/**
 * Offline Queue Service
 * Manages persistent storage of SOS alerts when offline
 */
export class OfflineQueueService {
  private db: IDBDatabase | null = null;
  private isInitialized = false;
  private syncInProgress = false;
  private onlineHandler: (() => void) | null = null;

  /**
   * Initialize the offline queue service
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    try {
      this.db = await openDatabase();
      this.isInitialized = true;
      this.setupConnectivityListeners();
    } catch (error) {
      console.error('Failed to initialize offline queue:', error);
      throw error;
    }
  }

  /**
   * Set up listeners for connectivity changes
   */
  private setupConnectivityListeners(): void {
    // Remove existing listener if any
    if (this.onlineHandler) {
      window.removeEventListener('online', this.onlineHandler);
    }

    // Add new listener for when device comes online
    this.onlineHandler = () => {
      this.syncQueue().catch(() => {
        // Sync failed on reconnection - will retry on next online event
      });
    };

    window.addEventListener('online', this.onlineHandler);
  }

  /**
   * Check if device is online
   */
  isOnline(): boolean {
    return navigator.onLine;
  }

  /**
   * Queue an SOS alert for later transmission
   * Requirements: 1.6 - Queue the alert locally when offline
   */
  async queueAlert(
    userId: string,
    location: GeoLocation,
    options: SOSActivationOptions = {}
  ): Promise<QueuedSOSAlert> {
    await this.ensureInitialized();

    const alert: QueuedSOSAlert = {
      id: uuidv4(),
      userId,
      location,
      options,
      queuedAt: new Date(),
      retryCount: 0,
      status: 'pending',
    };

    await this.saveAlert(alert);
    return alert;
  }

  /**
   * Save alert to IndexedDB
   */
  private async saveAlert(alert: QueuedSOSAlert): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      
      // Convert Date to ISO string for storage
      const alertToStore = {
        ...alert,
        queuedAt: alert.queuedAt.toISOString(),
        lastRetryAt: alert.lastRetryAt?.toISOString(),
      };

      const request = store.put(alertToStore);

      request.onerror = () => {
        reject(new Error('Failed to save alert to queue'));
      };

      request.onsuccess = () => {
        resolve();
      };
    });
  }

  /**
   * Get all pending alerts from the queue
   */
  async getPendingAlerts(): Promise<QueuedSOSAlert[]> {
    await this.ensureInitialized();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const index = store.index('status');
      const request = index.getAll('pending');

      request.onerror = () => {
        reject(new Error('Failed to get pending alerts'));
      };

      request.onsuccess = () => {
        const alerts = request.result.map(this.parseStoredAlert);
        // Sort by queuedAt to maintain order
        alerts.sort((a, b) => a.queuedAt.getTime() - b.queuedAt.getTime());
        resolve(alerts);
      };
    });
  }

  /**
   * Get all alerts in the queue (any status)
   */
  async getAllAlerts(): Promise<QueuedSOSAlert[]> {
    await this.ensureInitialized();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onerror = () => {
        reject(new Error('Failed to get alerts'));
      };

      request.onsuccess = () => {
        const alerts = request.result.map(this.parseStoredAlert);
        alerts.sort((a, b) => a.queuedAt.getTime() - b.queuedAt.getTime());
        resolve(alerts);
      };
    });
  }

  /**
   * Get a specific alert by ID
   */
  async getAlert(alertId: string): Promise<QueuedSOSAlert | null> {
    await this.ensureInitialized();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(alertId);

      request.onerror = () => {
        reject(new Error('Failed to get alert'));
      };

      request.onsuccess = () => {
        if (request.result) {
          resolve(this.parseStoredAlert(request.result));
        } else {
          resolve(null);
        }
      };
    });
  }

  /**
   * Update alert status
   */
  async updateAlertStatus(
    alertId: string,
    status: QueuedSOSAlert['status'],
    error?: string
  ): Promise<void> {
    const alert = await this.getAlert(alertId);
    if (!alert) {
      throw new Error('Alert not found');
    }

    alert.status = status;
    if (error) {
      alert.error = error;
    }
    if (status === 'transmitting') {
      alert.retryCount += 1;
      alert.lastRetryAt = new Date();
    }

    await this.saveAlert(alert);
  }

  /**
   * Remove an alert from the queue
   */
  async removeAlert(alertId: string): Promise<void> {
    await this.ensureInitialized();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(alertId);

      request.onerror = () => {
        reject(new Error('Failed to remove alert'));
      };

      request.onsuccess = () => {
        resolve();
      };
    });
  }

  /**
   * Clear all transmitted alerts from the queue
   */
  async clearTransmittedAlerts(): Promise<number> {
    await this.ensureInitialized();

    const allAlerts = await this.getAllAlerts();
    const transmittedAlerts = allAlerts.filter((a) => a.status === 'transmitted');

    for (const alert of transmittedAlerts) {
      await this.removeAlert(alert.id);
    }

    return transmittedAlerts.length;
  }

  /**
   * Get queue statistics
   */
  async getQueueStats(): Promise<{
    pending: number;
    transmitting: number;
    transmitted: number;
    failed: number;
    total: number;
  }> {
    const allAlerts = await this.getAllAlerts();

    return {
      pending: allAlerts.filter((a) => a.status === 'pending').length,
      transmitting: allAlerts.filter((a) => a.status === 'transmitting').length,
      transmitted: allAlerts.filter((a) => a.status === 'transmitted').length,
      failed: allAlerts.filter((a) => a.status === 'failed').length,
      total: allAlerts.length,
    };
  }

  /**
   * Sync queued alerts when connectivity is restored
   * Requirements: 1.6 - Transmit automatically when connectivity resumes
   * This method is called by the sync service
   */
  async syncQueue(
    transmitFn?: (alert: QueuedSOSAlert) => Promise<boolean>
  ): Promise<QueueSyncResult> {
    if (this.syncInProgress) {
      return {
        success: false,
        transmitted: 0,
        failed: 0,
        remaining: 0,
        errors: ['Sync already in progress'],
      };
    }

    if (!this.isOnline()) {
      const pending = await this.getPendingAlerts();
      return {
        success: false,
        transmitted: 0,
        failed: 0,
        remaining: pending.length,
        errors: ['Device is offline'],
      };
    }

    this.syncInProgress = true;
    const result: QueueSyncResult = {
      success: true,
      transmitted: 0,
      failed: 0,
      remaining: 0,
      errors: [],
    };

    try {
      const pendingAlerts = await this.getPendingAlerts();

      for (const alert of pendingAlerts) {
        try {
          // Mark as transmitting
          await this.updateAlertStatus(alert.id, 'transmitting');

          // Attempt transmission
          let transmitted = false;
          if (transmitFn) {
            transmitted = await transmitFn(alert);
          } else {
            // Default: simulate successful transmission
            // In production, this would call the actual API
            transmitted = true;
          }

          if (transmitted) {
            await this.updateAlertStatus(alert.id, 'transmitted');
            result.transmitted++;
          } else {
            await this.updateAlertStatus(alert.id, 'failed', 'Transmission failed');
            result.failed++;
            result.errors.push(`Alert ${alert.id} transmission failed`);
          }
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : 'Unknown error';
          await this.updateAlertStatus(alert.id, 'failed', errorMsg);
          result.failed++;
          result.errors.push(`Alert ${alert.id}: ${errorMsg}`);
        }
      }

      // Get remaining pending count
      const remaining = await this.getPendingAlerts();
      result.remaining = remaining.length;
      result.success = result.failed === 0;
    } finally {
      this.syncInProgress = false;
    }

    return result;
  }

  /**
   * Parse stored alert (convert date strings back to Date objects)
   */
  private parseStoredAlert(stored: Record<string, unknown>): QueuedSOSAlert {
    return {
      ...stored,
      queuedAt: new Date(stored.queuedAt as string),
      lastRetryAt: stored.lastRetryAt ? new Date(stored.lastRetryAt as string) : undefined,
    } as QueuedSOSAlert;
  }

  /**
   * Ensure the service is initialized
   */
  private async ensureInitialized(): Promise<void> {
    if (!this.isInitialized) {
      await this.initialize();
    }
  }

  /**
   * Clean up resources
   */
  destroy(): void {
    if (this.onlineHandler) {
      window.removeEventListener('online', this.onlineHandler);
      this.onlineHandler = null;
    }
    if (this.db) {
      this.db.close();
      this.db = null;
    }
    this.isInitialized = false;
  }
}

// Export singleton instance
export const offlineQueueService = new OfflineQueueService();
export default offlineQueueService;

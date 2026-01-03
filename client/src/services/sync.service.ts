/**
 * Sync Service for Offline Data
 * Requirements: 1.6 - Transmit queued alerts when connectivity resumes
 * 
 * This service monitors network connectivity and automatically syncs
 * queued SOS alerts when the device comes back online.
 */

import { offlineQueueService, QueuedSOSAlert, QueueSyncResult } from './offline-queue.service';
import { sosService } from './sos.service';

/**
 * Sync event types
 */
export type SyncEventType = 
  | 'sync-started'
  | 'sync-completed'
  | 'sync-failed'
  | 'connectivity-changed'
  | 'alert-transmitted'
  | 'alert-failed';

/**
 * Sync event data
 */
export interface SyncEvent {
  type: SyncEventType;
  timestamp: Date;
  data?: {
    isOnline?: boolean;
    result?: QueueSyncResult;
    alert?: QueuedSOSAlert;
    error?: string;
  };
}

/**
 * Sync event listener
 */
export type SyncEventListener = (event: SyncEvent) => void;

/**
 * Sync configuration
 */
export interface SyncConfig {
  /** Auto-sync when coming online */
  autoSyncOnReconnect: boolean;
  /** Retry interval in ms for failed syncs */
  retryInterval: number;
  /** Maximum retry attempts */
  maxRetries: number;
  /** Sync interval when online (for periodic sync) */
  periodicSyncInterval: number;
}

const DEFAULT_CONFIG: SyncConfig = {
  autoSyncOnReconnect: true,
  retryInterval: 30000, // 30 seconds
  maxRetries: 3,
  periodicSyncInterval: 60000, // 1 minute
};

/**
 * Sync Service
 * Manages synchronization of offline data when connectivity is restored
 */
export class SyncService {
  private config: SyncConfig;
  private listeners: Set<SyncEventListener> = new Set();
  private isInitialized = false;
  private isSyncing = false;
  private retryTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private periodicSyncIntervalId: ReturnType<typeof setInterval> | null = null;
  private onlineHandler: (() => void) | null = null;
  private offlineHandler: (() => void) | null = null;

  constructor(config: Partial<SyncConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Initialize the sync service
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    // Initialize the offline queue service
    await offlineQueueService.initialize();

    // Set up connectivity listeners
    this.setupConnectivityListeners();

    // Start periodic sync if online
    if (navigator.onLine) {
      this.startPeriodicSync();
    }

    this.isInitialized = true;
  }

  /**
   * Set up listeners for connectivity changes
   */
  private setupConnectivityListeners(): void {
    this.onlineHandler = () => {
      this.emitEvent({
        type: 'connectivity-changed',
        timestamp: new Date(),
        data: { isOnline: true },
      });

      if (this.config.autoSyncOnReconnect) {
        this.syncNow();
      }

      this.startPeriodicSync();
    };

    this.offlineHandler = () => {
      this.emitEvent({
        type: 'connectivity-changed',
        timestamp: new Date(),
        data: { isOnline: false },
      });

      this.stopPeriodicSync();
    };

    window.addEventListener('online', this.onlineHandler);
    window.addEventListener('offline', this.offlineHandler);
  }

  /**
   * Start periodic sync
   */
  private startPeriodicSync(): void {
    if (this.periodicSyncIntervalId) {
      return;
    }

    this.periodicSyncIntervalId = setInterval(() => {
      if (navigator.onLine && !this.isSyncing) {
        this.syncNow();
      }
    }, this.config.periodicSyncInterval);
  }

  /**
   * Stop periodic sync
   */
  private stopPeriodicSync(): void {
    if (this.periodicSyncIntervalId) {
      clearInterval(this.periodicSyncIntervalId);
      this.periodicSyncIntervalId = null;
    }
  }

  /**
   * Sync queued alerts now
   * Requirements: 1.6 - Transmit queued alerts when online
   */
  async syncNow(): Promise<QueueSyncResult> {
    if (this.isSyncing) {
      return {
        success: false,
        transmitted: 0,
        failed: 0,
        remaining: 0,
        errors: ['Sync already in progress'],
      };
    }

    if (!navigator.onLine) {
      return {
        success: false,
        transmitted: 0,
        failed: 0,
        remaining: 0,
        errors: ['Device is offline'],
      };
    }

    this.isSyncing = true;
    this.emitEvent({
      type: 'sync-started',
      timestamp: new Date(),
    });

    try {
      // Get pending alerts
      const pendingAlerts = await offlineQueueService.getPendingAlerts();

      if (pendingAlerts.length === 0) {
        const result: QueueSyncResult = {
          success: true,
          transmitted: 0,
          failed: 0,
          remaining: 0,
          errors: [],
        };

        this.emitEvent({
          type: 'sync-completed',
          timestamp: new Date(),
          data: { result },
        });

        return result;
      }

      // Sync using the SOS service's transmit function
      const result = await offlineQueueService.syncQueue(async (alert) => {
        const transmitted = await sosService.transmitQueuedAlert(alert);
        
        this.emitEvent({
          type: transmitted ? 'alert-transmitted' : 'alert-failed',
          timestamp: new Date(),
          data: { alert },
        });

        return transmitted;
      });

      this.emitEvent({
        type: result.success ? 'sync-completed' : 'sync-failed',
        timestamp: new Date(),
        data: { result },
      });

      // Schedule retry if there are failures
      if (result.failed > 0 && result.remaining > 0) {
        this.scheduleRetry();
      }

      return result;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      const result: QueueSyncResult = {
        success: false,
        transmitted: 0,
        failed: 0,
        remaining: 0,
        errors: [errorMsg],
      };

      this.emitEvent({
        type: 'sync-failed',
        timestamp: new Date(),
        data: { result, error: errorMsg },
      });

      this.scheduleRetry();
      return result;
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Schedule a retry sync
   */
  private scheduleRetry(): void {
    if (this.retryTimeoutId) {
      clearTimeout(this.retryTimeoutId);
    }

    this.retryTimeoutId = setTimeout(() => {
      this.retryTimeoutId = null;
      if (navigator.onLine) {
        this.syncNow();
      }
    }, this.config.retryInterval);
  }

  /**
   * Add event listener
   */
  addEventListener(listener: SyncEventListener): void {
    this.listeners.add(listener);
  }

  /**
   * Remove event listener
   */
  removeEventListener(listener: SyncEventListener): void {
    this.listeners.delete(listener);
  }

  /**
   * Emit event to all listeners
   */
  private emitEvent(event: SyncEvent): void {
    this.listeners.forEach((listener) => {
      try {
        listener(event);
      } catch (error) {
        console.error('Error in sync event listener:', error);
      }
    });
  }

  /**
   * Get current sync status
   */
  getStatus(): {
    isOnline: boolean;
    isSyncing: boolean;
    isInitialized: boolean;
  } {
    return {
      isOnline: navigator.onLine,
      isSyncing: this.isSyncing,
      isInitialized: this.isInitialized,
    };
  }

  /**
   * Get pending alerts count
   */
  async getPendingCount(): Promise<number> {
    const stats = await offlineQueueService.getQueueStats();
    return stats.pending;
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<SyncConfig>): void {
    this.config = { ...this.config, ...config };

    // Restart periodic sync with new interval if needed
    if (config.periodicSyncInterval && this.periodicSyncIntervalId) {
      this.stopPeriodicSync();
      if (navigator.onLine) {
        this.startPeriodicSync();
      }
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

    if (this.offlineHandler) {
      window.removeEventListener('offline', this.offlineHandler);
      this.offlineHandler = null;
    }

    if (this.retryTimeoutId) {
      clearTimeout(this.retryTimeoutId);
      this.retryTimeoutId = null;
    }

    this.stopPeriodicSync();
    this.listeners.clear();
    this.isInitialized = false;
  }
}

// Export singleton instance
export const syncService = new SyncService();
export default syncService;

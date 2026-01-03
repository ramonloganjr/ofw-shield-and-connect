/**
 * SOS Service for Client
 * Requirements: 1.1, 1.6 - Handle SOS activation with offline support
 * 
 * This service manages SOS alert activation, integrating with the offline
 * queue when network connectivity is unavailable.
 */

import { offlineQueueService, GeoLocation, SOSActivationOptions, QueuedSOSAlert } from './offline-queue.service';

/**
 * API response for SOS activation
 */
export interface SOSActivationResponse {
  success: boolean;
  alertId?: string;
  error?: string;
  notificationsSent?: number;
  notificationsFailed?: number;
  isQueued?: boolean;
  queuedAlert?: QueuedSOSAlert;
}

/**
 * SOS alert status from server
 */
export interface SOSAlertStatus {
  id: string;
  status: 'active' | 'cancelled' | 'resolved';
  activatedAt: Date;
  location: GeoLocation;
  notifiedContacts: number;
  recordingEnabled: boolean;
}

/**
 * API base URL - should be configured via environment
 */
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

/**
 * SOS Service
 * Handles SOS alert activation with offline support
 */
export class SOSService {
  private userId: string | null = null;

  /**
   * Set the current user ID
   */
  setUserId(userId: string): void {
    this.userId = userId;
  }

  /**
   * Get current user ID
   */
  getUserId(): string | null {
    return this.userId;
  }

  /**
   * Check if device is online
   */
  isOnline(): boolean {
    return navigator.onLine;
  }

  /**
   * Activate an SOS alert
   * Requirements: 1.1 - Capture GPS and transmit alert
   * Requirements: 1.6 - Queue locally if offline
   */
  async activateAlert(
    location: GeoLocation,
    options: SOSActivationOptions = {}
  ): Promise<SOSActivationResponse> {
    if (!this.userId) {
      return { success: false, error: 'User not authenticated' };
    }

    // If offline, queue the alert locally
    if (!this.isOnline()) {
      return this.queueAlertOffline(location, options);
    }

    // Try to send to server
    try {
      const response = await this.sendAlertToServer(location, options);
      return response;
    } catch (error) {
      // If network error, queue offline
      if (this.isNetworkError(error)) {
        return this.queueAlertOffline(location, options);
      }
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Queue alert for offline transmission
   * Requirements: 1.6 - Queue the alert locally
   */
  private async queueAlertOffline(
    location: GeoLocation,
    options: SOSActivationOptions
  ): Promise<SOSActivationResponse> {
    try {
      const queuedAlert = await offlineQueueService.queueAlert(
        this.userId!,
        location,
        options
      );

      return {
        success: true,
        isQueued: true,
        queuedAlert,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to queue alert',
      };
    }
  }

  /**
   * Send alert to server
   */
  private async sendAlertToServer(
    location: GeoLocation,
    options: SOSActivationOptions
  ): Promise<SOSActivationResponse> {
    const response = await fetch(`${API_BASE_URL}/sos/activate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Auth token would be added here
      },
      body: JSON.stringify({
        userId: this.userId,
        location,
        options,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP ${response.status}`);
    }

    const data = await response.json();
    return {
      success: true,
      alertId: data.alert?.id || data.alertId,
      notificationsSent: data.notificationsSent,
      notificationsFailed: data.notificationsFailed,
    };
  }

  /**
   * Transmit a queued alert to the server
   * Used by the sync service
   */
  async transmitQueuedAlert(alert: QueuedSOSAlert): Promise<boolean> {
    try {
      const response = await fetch(`${API_BASE_URL}/sos/activate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: alert.userId,
          location: alert.location,
          options: alert.options,
          queuedAt: alert.queuedAt.toISOString(),
          offlineAlertId: alert.id,
        }),
      });

      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Cancel an active SOS alert
   */
  async cancelAlert(alertId: string): Promise<{ success: boolean; error?: string }> {
    if (!this.isOnline()) {
      return { success: false, error: 'Cannot cancel alert while offline' };
    }

    try {
      const response = await fetch(`${API_BASE_URL}/sos/${alertId}/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        return { success: false, error: errorData.error || 'Failed to cancel alert' };
      }

      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Get active alert status
   */
  async getActiveAlert(): Promise<SOSAlertStatus | null> {
    if (!this.isOnline()) {
      return null;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/sos/active`, {
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        return null;
      }

      return response.json();
    } catch {
      return null;
    }
  }

  /**
   * Check if error is a network error
   */
  private isNetworkError(error: unknown): boolean {
    if (error instanceof TypeError && error.message.includes('fetch')) {
      return true;
    }
    if (error instanceof Error && error.name === 'NetworkError') {
      return true;
    }
    return !navigator.onLine;
  }

  /**
   * Get pending offline alerts count
   */
  async getPendingOfflineCount(): Promise<number> {
    const stats = await offlineQueueService.getQueueStats();
    return stats.pending;
  }

  /**
   * Sync offline alerts
   */
  async syncOfflineAlerts(): Promise<{
    transmitted: number;
    failed: number;
    remaining: number;
  }> {
    const result = await offlineQueueService.syncQueue(
      (alert) => this.transmitQueuedAlert(alert)
    );

    return {
      transmitted: result.transmitted,
      failed: result.failed,
      remaining: result.remaining,
    };
  }
}

// Export singleton instance
export const sosService = new SOSService();
export default sosService;

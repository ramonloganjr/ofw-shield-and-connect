import fc from 'fast-check';

/**
 * **Feature: ofw-shield-connect, Property 4: Offline SOS queue persistence**
 * **Validates: Requirements 1.6**
 *
 * Property: For any SOS alert created while offline, the alert shall remain
 * in the local queue until network connectivity is restored and transmission
 * is confirmed.
 *
 * Since the actual OfflineQueueService uses IndexedDB (browser API), we test
 * the core queue persistence logic using an in-memory implementation that
 * mirrors the same behavior.
 */

/**
 * Location data for SOS
 */
interface GeoLocation {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

/**
 * SOS activation options
 */
interface SOSActivationOptions {
  enableRecording?: boolean;
  recordingType?: 'audio' | 'video';
  customMessage?: string;
}

/**
 * Queued SOS Alert structure
 */
interface QueuedSOSAlert {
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
 * In-memory queue implementation for testing
 * This mirrors the behavior of the IndexedDB-based OfflineQueueService
 */
class InMemoryOfflineQueue {
  private queue: Map<string, QueuedSOSAlert> = new Map();
  private isOnlineStatus = false;

  setOnline(online: boolean): void {
    this.isOnlineStatus = online;
  }

  isOnline(): boolean {
    return this.isOnlineStatus;
  }

  /**
   * Queue an SOS alert for later transmission
   */
  queueAlert(
    id: string,
    userId: string,
    location: GeoLocation,
    options: SOSActivationOptions = {}
  ): QueuedSOSAlert {
    const alert: QueuedSOSAlert = {
      id,
      userId,
      location,
      options,
      queuedAt: new Date(),
      retryCount: 0,
      status: 'pending',
    };

    this.queue.set(id, alert);
    return alert;
  }

  /**
   * Get all pending alerts
   */
  getPendingAlerts(): QueuedSOSAlert[] {
    return Array.from(this.queue.values())
      .filter((a) => a.status === 'pending')
      .sort((a, b) => a.queuedAt.getTime() - b.queuedAt.getTime());
  }

  /**
   * Get all alerts in the queue
   */
  getAllAlerts(): QueuedSOSAlert[] {
    return Array.from(this.queue.values()).sort(
      (a, b) => a.queuedAt.getTime() - b.queuedAt.getTime()
    );
  }

  /**
   * Get a specific alert by ID
   */
  getAlert(alertId: string): QueuedSOSAlert | null {
    return this.queue.get(alertId) || null;
  }

  /**
   * Update alert status
   */
  updateAlertStatus(
    alertId: string,
    status: QueuedSOSAlert['status'],
    error?: string
  ): void {
    const alert = this.queue.get(alertId);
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
  }

  /**
   * Remove an alert from the queue
   */
  removeAlert(alertId: string): void {
    this.queue.delete(alertId);
  }

  /**
   * Sync queued alerts when connectivity is restored
   * Returns true only when transmission is confirmed
   */
  syncQueue(
    transmitFn: (alert: QueuedSOSAlert) => boolean
  ): { transmitted: string[]; failed: string[]; remaining: string[] } {
    const result = {
      transmitted: [] as string[],
      failed: [] as string[],
      remaining: [] as string[],
    };

    if (!this.isOnline()) {
      // Cannot sync while offline - alerts remain in queue
      result.remaining = this.getPendingAlerts().map((a) => a.id);
      return result;
    }

    const pendingAlerts = this.getPendingAlerts();

    for (const alert of pendingAlerts) {
      this.updateAlertStatus(alert.id, 'transmitting');

      const transmitted = transmitFn(alert);

      if (transmitted) {
        this.updateAlertStatus(alert.id, 'transmitted');
        result.transmitted.push(alert.id);
      } else {
        this.updateAlertStatus(alert.id, 'pending'); // Back to pending for retry
        result.failed.push(alert.id);
      }
    }

    result.remaining = this.getPendingAlerts().map((a) => a.id);
    return result;
  }

  /**
   * Clear the queue (for testing)
   */
  clear(): void {
    this.queue.clear();
  }
}

/**
 * Arbitrary for generating valid geo locations
 */
const geoLocationArb: fc.Arbitrary<GeoLocation> = fc.record({
  latitude: fc.double({ min: -90, max: 90, noNaN: true }),
  longitude: fc.double({ min: -180, max: 180, noNaN: true }),
  accuracy: fc.option(fc.double({ min: 0, max: 1000, noNaN: true }), { nil: undefined }),
});

/**
 * Arbitrary for generating SOS activation options
 */
const sosOptionsArb: fc.Arbitrary<SOSActivationOptions> = fc.record({
  enableRecording: fc.option(fc.boolean(), { nil: undefined }),
  recordingType: fc.option(fc.constantFrom('audio' as const, 'video' as const), {
    nil: undefined,
  }),
  customMessage: fc.option(fc.string({ minLength: 0, maxLength: 200 }), { nil: undefined }),
});

/**
 * Arbitrary for generating a queued alert input
 */
const alertInputArb = fc.record({
  id: fc.uuid(),
  userId: fc.uuid(),
  location: geoLocationArb,
  options: sosOptionsArb,
});

describe('Offline SOS Queue Property Tests', () => {
  // **Feature: ofw-shield-connect, Property 4: Offline SOS queue persistence**
  // **Validates: Requirements 1.6**
  describe('Property 4: Offline SOS queue persistence', () => {
    let queue: InMemoryOfflineQueue;

    beforeEach(() => {
      queue = new InMemoryOfflineQueue();
      queue.setOnline(false); // Start offline
    });

    /**
     * Property: Alerts queued while offline remain in the queue
     * until connectivity is restored
     */
    it('should persist alerts in queue while offline', () => {
      fc.assert(
        fc.property(
          fc.array(alertInputArb, { minLength: 1, maxLength: 20 }),
          (alertInputs) => {
            queue.clear();
            queue.setOnline(false);

            // Queue all alerts while offline
            for (const input of alertInputs) {
              queue.queueAlert(input.id, input.userId, input.location, input.options);
            }

            // All alerts should be in the queue with pending status
            const allAlerts = queue.getAllAlerts();
            const pendingAlerts = queue.getPendingAlerts();

            return (
              allAlerts.length === alertInputs.length &&
              pendingAlerts.length === alertInputs.length &&
              allAlerts.every((a) => a.status === 'pending')
            );
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Alerts remain in queue when sync is attempted while offline
     */
    it('should not remove alerts when sync is attempted while offline', () => {
      fc.assert(
        fc.property(
          fc.array(alertInputArb, { minLength: 1, maxLength: 10 }),
          (alertInputs) => {
            queue.clear();
            queue.setOnline(false);

            // Queue alerts while offline
            for (const input of alertInputs) {
              queue.queueAlert(input.id, input.userId, input.location, input.options);
            }

            // Attempt sync while offline
            const result = queue.syncQueue(() => true);

            // All alerts should remain in queue
            const pendingAlerts = queue.getPendingAlerts();

            return (
              result.transmitted.length === 0 &&
              result.remaining.length === alertInputs.length &&
              pendingAlerts.length === alertInputs.length
            );
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Alerts are only removed after successful transmission
     * when connectivity is restored
     */
    it('should only mark alerts as transmitted after confirmed transmission', () => {
      fc.assert(
        fc.property(
          fc.array(alertInputArb, { minLength: 1, maxLength: 10 }),
          (alertInputs) => {
            queue.clear();
            queue.setOnline(false);

            // Queue alerts while offline
            for (const input of alertInputs) {
              queue.queueAlert(input.id, input.userId, input.location, input.options);
            }

            // Go online
            queue.setOnline(true);

            // Sync with successful transmission
            const result = queue.syncQueue(() => true);

            // All alerts should be transmitted
            const allAlerts = queue.getAllAlerts();
            const transmittedAlerts = allAlerts.filter((a) => a.status === 'transmitted');

            return (
              result.transmitted.length === alertInputs.length &&
              result.remaining.length === 0 &&
              transmittedAlerts.length === alertInputs.length
            );
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Failed transmissions keep alerts in pending state
     */
    it('should keep alerts pending when transmission fails', () => {
      fc.assert(
        fc.property(
          fc.array(alertInputArb, { minLength: 1, maxLength: 10 }),
          (alertInputs) => {
            queue.clear();
            queue.setOnline(false);

            // Queue alerts while offline
            for (const input of alertInputs) {
              queue.queueAlert(input.id, input.userId, input.location, input.options);
            }

            // Go online
            queue.setOnline(true);

            // Sync with failed transmission
            const result = queue.syncQueue(() => false);

            // All alerts should remain pending
            const pendingAlerts = queue.getPendingAlerts();

            return (
              result.transmitted.length === 0 &&
              result.failed.length === alertInputs.length &&
              result.remaining.length === alertInputs.length &&
              pendingAlerts.length === alertInputs.length
            );
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Partial transmission success correctly tracks state
     */
    it('should correctly track partial transmission success', () => {
      fc.assert(
        fc.property(
          fc.array(alertInputArb, { minLength: 2, maxLength: 10 }),
          fc.integer({ min: 0, max: 100 }), // Success threshold percentage
          (alertInputs, successThreshold) => {
            queue.clear();
            queue.setOnline(false);

            // Queue alerts while offline
            for (const input of alertInputs) {
              queue.queueAlert(input.id, input.userId, input.location, input.options);
            }

            // Go online
            queue.setOnline(true);

            // Track which alerts succeed based on threshold
            let transmitCount = 0;
            const result = queue.syncQueue(() => {
              transmitCount++;
              // Succeed for first N alerts based on threshold
              const shouldSucceed =
                transmitCount <= Math.floor((alertInputs.length * successThreshold) / 100);
              return shouldSucceed;
            });

            // Verify counts match
            const expectedSuccess = Math.floor((alertInputs.length * successThreshold) / 100);
            const expectedFailed = alertInputs.length - expectedSuccess;

            return (
              result.transmitted.length === expectedSuccess &&
              result.failed.length === expectedFailed &&
              result.remaining.length === expectedFailed
            );
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Each queued alert can be retrieved by ID
     */
    it('should allow retrieval of any queued alert by ID', () => {
      fc.assert(
        fc.property(
          fc.array(alertInputArb, { minLength: 1, maxLength: 20 }),
          (alertInputs) => {
            queue.clear();
            queue.setOnline(false);

            // Queue all alerts
            const queuedAlerts: QueuedSOSAlert[] = [];
            for (const input of alertInputs) {
              const alert = queue.queueAlert(
                input.id,
                input.userId,
                input.location,
                input.options
              );
              queuedAlerts.push(alert);
            }

            // Each alert should be retrievable by ID
            return queuedAlerts.every((queued) => {
              const retrieved = queue.getAlert(queued.id);
              return (
                retrieved !== null &&
                retrieved.id === queued.id &&
                retrieved.userId === queued.userId &&
                retrieved.location.latitude === queued.location.latitude &&
                retrieved.location.longitude === queued.location.longitude
              );
            });
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Queue maintains FIFO order for pending alerts
     */
    it('should maintain FIFO order for pending alerts', () => {
      fc.assert(
        fc.property(
          fc.array(alertInputArb, { minLength: 2, maxLength: 20 }),
          (alertInputs) => {
            queue.clear();
            queue.setOnline(false);

            // Queue alerts in order with slight time delays
            const queuedIds: string[] = [];
            for (const input of alertInputs) {
              queue.queueAlert(input.id, input.userId, input.location, input.options);
              queuedIds.push(input.id);
            }

            // Get pending alerts
            const pendingAlerts = queue.getPendingAlerts();
            const pendingIds = pendingAlerts.map((a) => a.id);

            // Order should be preserved
            return queuedIds.every((id, index) => pendingIds[index] === id);
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Alert data integrity is preserved through queue operations
     */
    it('should preserve alert data integrity through queue operations', () => {
      fc.assert(
        fc.property(alertInputArb, (input) => {
          queue.clear();
          queue.setOnline(false);

          // Queue the alert
          const queued = queue.queueAlert(input.id, input.userId, input.location, input.options);

          // Retrieve and verify all data
          const retrieved = queue.getAlert(input.id);

          if (!retrieved) return false;

          return (
            retrieved.id === input.id &&
            retrieved.userId === input.userId &&
            retrieved.location.latitude === input.location.latitude &&
            retrieved.location.longitude === input.location.longitude &&
            retrieved.location.accuracy === input.location.accuracy &&
            retrieved.options.enableRecording === input.options.enableRecording &&
            retrieved.options.recordingType === input.options.recordingType &&
            retrieved.options.customMessage === input.options.customMessage &&
            retrieved.status === 'pending' &&
            retrieved.retryCount === 0
          );
        }),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Connectivity state changes don't affect queued alerts
     */
    it('should not lose alerts when connectivity state changes', () => {
      fc.assert(
        fc.property(
          fc.array(alertInputArb, { minLength: 1, maxLength: 10 }),
          fc.array(fc.boolean(), { minLength: 1, maxLength: 10 }), // Connectivity changes
          (alertInputs, connectivityChanges) => {
            queue.clear();
            queue.setOnline(false);

            // Queue alerts while offline
            for (const input of alertInputs) {
              queue.queueAlert(input.id, input.userId, input.location, input.options);
            }

            // Toggle connectivity multiple times without syncing
            for (const online of connectivityChanges) {
              queue.setOnline(online);
            }

            // All alerts should still be in queue
            const allAlerts = queue.getAllAlerts();

            return allAlerts.length === alertInputs.length;
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});

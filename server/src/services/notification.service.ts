/**
 * Notification Service
 * Requirements: 17.1 - Push notification delivery
 * Requirements: 17.2 - Notification categorization
 * Requirements: 17.3 - Quiet hours and preferences
 * Requirements: 17.4 - Retry with exponential backoff
 */

import { Types } from 'mongoose';
import {
  NotificationPreferences,
  NotificationLog,
  INotificationPreferences,
  INotificationLog,
} from '../models/notification.model';

/**
 * Push Notification Payload
 */
export interface PushNotification {
  title: string;
  body: string;
  priority: 'normal' | 'high';
  category: 'sos' | 'messages' | 'community' | 'finance' | 'wellness';
  data?: Record<string, unknown>;
}

/**
 * Notification Service Class
 */
class NotificationService {
  private readonly MAX_RETRIES = 3;
  private readonly BASE_DELAY_MS = 1000;

  /**
   * Get user notification preferences
   * Requirements: 17.3 - Quiet hours and category settings
   */
  async getPreferences(userId: string): Promise<INotificationPreferences | null> {
    return NotificationPreferences.findOne({
      userId: new Types.ObjectId(userId),
    }).lean().exec() as unknown as Promise<INotificationPreferences | null>;
  }

  /**
   * Update notification preferences
   * Requirements: 17.3 - Quiet hours and category settings
   */
  async updatePreferences(
    userId: string,
    updates: Partial<Omit<INotificationPreferences, 'userId' | 'createdAt' | 'updatedAt'>>
  ): Promise<INotificationPreferences> {
    return NotificationPreferences.findOneAndUpdate(
      { userId: new Types.ObjectId(userId) },
      updates,
      { upsert: true, new: true }
    ) as Promise<INotificationPreferences>;
  }


  /**
   * Register FCM token for push notifications
   */
  async registerFcmToken(userId: string, token: string): Promise<void> {
    await NotificationPreferences.findOneAndUpdate(
      { userId: new Types.ObjectId(userId) },
      { $addToSet: { fcmTokens: token } },
      { upsert: true }
    );
  }

  /**
   * Remove FCM token
   */
  async removeFcmToken(userId: string, token: string): Promise<void> {
    await NotificationPreferences.findOneAndUpdate(
      { userId: new Types.ObjectId(userId) },
      { $pull: { fcmTokens: token } }
    );
  }

  /**
   * Check if notification should be sent based on preferences
   * Requirements: 17.2, 17.3 - Respect preferences and quiet hours
   */
  async shouldSendNotification(
    userId: string,
    category: string,
    isSOS: boolean = false
  ): Promise<boolean> {
    // SOS notifications always bypass preferences
    if (isSOS || category === 'sos') {
      return true;
    }

    const prefs = await this.getPreferences(userId);
    if (!prefs) {
      return true; // Default to sending if no preferences set
    }

    // Check if category is enabled
    const categoryKey = category as keyof typeof prefs.categories;
    if (prefs.categories && prefs.categories[categoryKey] === false) {
      return false;
    }

    // Check quiet hours
    if (prefs.quietHoursStart && prefs.quietHoursEnd) {
      if (this.isInQuietHours(prefs.quietHoursStart, prefs.quietHoursEnd)) {
        return false;
      }
    }

    return true;
  }

  /**
   * Check if current time is within quiet hours
   */
  private isInQuietHours(start: string, end: string): boolean {
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    const [startHour, startMin] = start.split(':').map(Number);
    const [endHour, endMin] = end.split(':').map(Number);

    const startMinutes = startHour * 60 + startMin;
    const endMinutes = endHour * 60 + endMin;

    // Handle overnight quiet hours (e.g., 22:00 - 07:00)
    if (startMinutes > endMinutes) {
      return currentMinutes >= startMinutes || currentMinutes < endMinutes;
    }

    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }

  /**
   * Send push notification
   * Requirements: 17.1 - Push notification delivery
   */
  async sendPush(
    userId: string,
    notification: PushNotification
  ): Promise<INotificationLog> {
    const shouldSend = await this.shouldSendNotification(
      userId,
      notification.category,
      notification.category === 'sos'
    );

    // Create log entry
    const log = new NotificationLog({
      userId: new Types.ObjectId(userId),
      type: 'push',
      category: notification.category,
      title: notification.title,
      body: notification.body,
      status: shouldSend ? 'pending' : 'failed',
      error: shouldSend ? undefined : 'Blocked by user preferences',
    });

    await log.save();

    if (!shouldSend) {
      return log;
    }

    // Get FCM tokens
    const prefs = await this.getPreferences(userId);
    if (!prefs?.fcmTokens?.length) {
      log.status = 'failed';
      log.error = 'No FCM tokens registered';
      await log.save();
      return log;
    }

    // Attempt to send (simulated - in production would use Firebase Admin SDK)
    try {
      await this.deliverPushNotification(prefs.fcmTokens, notification);
      log.status = 'sent';
      log.sentAt = new Date();
      await log.save();
    } catch (error) {
      log.status = 'pending';
      log.error = error instanceof Error ? error.message : 'Unknown error';
      await log.save();
      // Queue for retry
      await this.scheduleRetry(log._id.toString());
    }

    return log;
  }

  /**
   * Deliver push notification to FCM tokens
   * In production, this would use Firebase Admin SDK
   */
  private async deliverPushNotification(
    tokens: string[],
    notification: PushNotification
  ): Promise<void> {
    // Simulated delivery - in production would call Firebase
    // Simulate potential failure for testing
    if (Math.random() < 0.1) {
      throw new Error('Simulated delivery failure');
    }
  }

  /**
   * Send SMS notification
   */
  async sendSMS(
    userId: string,
    phone: string,
    message: string,
    category: string = 'sos'
  ): Promise<INotificationLog> {
    const shouldSend = await this.shouldSendNotification(userId, category, category === 'sos');

    const log = new NotificationLog({
      userId: new Types.ObjectId(userId),
      type: 'sms',
      category,
      title: 'SMS',
      body: message,
      status: shouldSend ? 'pending' : 'failed',
      error: shouldSend ? undefined : 'Blocked by user preferences',
    });

    await log.save();

    if (!shouldSend) {
      return log;
    }

    try {
      await this.deliverSMS(phone, message);
      log.status = 'sent';
      log.sentAt = new Date();
      await log.save();
    } catch (error) {
      log.status = 'pending';
      log.error = error instanceof Error ? error.message : 'Unknown error';
      await log.save();
      await this.scheduleRetry(log._id.toString());
    }

    return log;
  }

  /**
   * Deliver SMS
   * In production, this would use an SMS gateway
   */
  private async deliverSMS(_phone: string, _message: string): Promise<void> {
    // In production, this would use an SMS gateway (e.g., Twilio)
  }

  /**
   * Schedule retry with exponential backoff
   * Requirements: 17.4 - Retry up to 3 times with exponential backoff
   */
  private async scheduleRetry(logId: string): Promise<void> {
    const log = await NotificationLog.findById(logId);
    if (!log || log.retryCount >= this.MAX_RETRIES) {
      if (log) {
        log.status = 'failed';
        await log.save();
      }
      return;
    }

    // Calculate delay with exponential backoff
    const delay = this.BASE_DELAY_MS * Math.pow(2, log.retryCount);

    // In production, this would use a job queue
    setTimeout(async () => {
      await this.retryNotification(logId);
    }, delay);
  }

  /**
   * Retry a failed notification
   * Requirements: 17.4 - Retry with exponential backoff
   */
  async retryNotification(logId: string): Promise<void> {
    const log = await NotificationLog.findById(logId);
    if (!log || log.status !== 'pending' || log.retryCount >= this.MAX_RETRIES) {
      return;
    }

    log.retryCount += 1;
    log.lastRetryAt = new Date();

    try {
      if (log.type === 'push') {
        const prefs = await this.getPreferences(log.userId.toString());
        if (prefs?.fcmTokens?.length) {
          await this.deliverPushNotification(prefs.fcmTokens, {
            title: log.title,
            body: log.body,
            priority: 'normal',
            category: log.category as PushNotification['category'],
          });
        }
      }
      log.status = 'sent';
      log.sentAt = new Date();
    } catch (error) {
      log.error = error instanceof Error ? error.message : 'Unknown error';
      if (log.retryCount >= this.MAX_RETRIES) {
        log.status = 'failed';
      }
    }

    await log.save();

    // Schedule another retry if needed
    if (log.status === 'pending' && log.retryCount < this.MAX_RETRIES) {
      await this.scheduleRetry(logId);
    }
  }

  /**
   * Get notification history for a user
   */
  async getNotificationHistory(
    userId: string,
    limit: number = 50
  ): Promise<INotificationLog[]> {
    const logs = await NotificationLog.find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .limit(limit)
      .exec();
    return logs;
  }

  /**
   * Process pending notifications (for batch processing)
   */
  async processPendingNotifications(): Promise<number> {
    const pending = await NotificationLog.find({
      status: 'pending',
      retryCount: { $lt: this.MAX_RETRIES },
    }).limit(100);

    let processed = 0;
    for (const log of pending) {
      await this.retryNotification(log._id.toString());
      processed++;
    }

    return processed;
  }

  /**
   * Send bulk push notifications
   */
  async sendBulkPush(
    userIds: string[],
    notification: PushNotification
  ): Promise<number> {
    let sent = 0;
    for (const userId of userIds) {
      const log = await this.sendPush(userId, notification);
      if (log.status === 'sent') {
        sent++;
      }
    }
    return sent;
  }
}

// Export singleton instance
export const notificationService = new NotificationService();
export default notificationService;

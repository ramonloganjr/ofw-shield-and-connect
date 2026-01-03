import { Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import SOSAlert, {
  ISOSAlert,
  ILocationEntry,
  IContactNotification,
  ICountryChannelNotification,
  SOSAlertStatus,
  IRecordingMetadata,
} from '../models/sos-alert.model';
import CountryChannel, { ICountryChannel } from '../models/country-channel.model';
import User, { IUser, ITrustedContact } from '../models/user.model';
import { smsService } from './sms.service';
import { notificationService, PushNotification } from './notification.service';
import { recordingService, RecordingSession, RecordingType } from './recording.service';
import { recordingUploadService } from './recording-upload.service';
import { logger } from '../utils/logger';

// Helper function to send push notification
async function sendPushNotification(userId: string, notification: PushNotification): Promise<void> {
  await notificationService.sendPush(userId, notification);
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
 * Location data for SOS
 */
export interface GeoLocation {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

/**
 * SOS activation result
 */
export interface SOSActivationResult {
  success: boolean;
  alert?: ISOSAlert;
  error?: string;
  notificationsSent: number;
  notificationsFailed: number;
}

/**
 * Grace period in milliseconds (10 seconds as per Requirements 1.5)
 */
const GRACE_PERIOD_MS = 10 * 1000;


/**
 * SOS Service
 * Handles emergency alert activation, notifications, and management
 * Requirements: 1.1, 1.2, 1.5
 */
class SOSService {
  /**
   * Activate an SOS alert
   * Requirements: 1.1 - Capture GPS coordinates and transmit alert to trusted contacts
   * Requirements: 1.5 - Display visible indicator and provide cancellation mechanism
   */
  async activateAlert(
    userId: string,
    location: GeoLocation,
    options: SOSActivationOptions = {}
  ): Promise<SOSActivationResult> {
    try {
      // Get user with trusted contacts
      const user = await User.findById(userId);
      if (!user) {
        return { success: false, error: 'User not found', notificationsSent: 0, notificationsFailed: 0 };
      }

      // Check for existing active alert
      const existingAlert = await SOSAlert.findOne({
        userId: new Types.ObjectId(userId),
        status: 'active',
      });

      if (existingAlert) {
        return {
          success: false,
          error: 'An active SOS alert already exists',
          alert: existingAlert,
          notificationsSent: 0,
          notificationsFailed: 0,
        };
      }

      // Create location entry
      const initialLocation: ILocationEntry = {
        coordinates: [location.longitude, location.latitude],
        accuracy: location.accuracy,
        timestamp: new Date(),
      };

      // Get country channels for user's current country
      const countryChannels = await this.getCountryChannels(user.profile.currentCountry);

      // Create the SOS alert
      const alert = new SOSAlert({
        userId: new Types.ObjectId(userId),
        status: 'active',
        activatedAt: new Date(),
        gracePeriodEndsAt: new Date(Date.now() + GRACE_PERIOD_MS),
        customMessage: options.customMessage,
        initialLocation,
        locationHistory: [initialLocation],
        currentCountry: user.profile.currentCountry,
        countryChannels: countryChannels.map((ch) => ({
          channelId: ch._id.toString(),
          channelName: ch.name,
          channelType: ch.channelType,
          countryCode: ch.countryCode,
          contactInfo: ch.phone || ch.email || '',
        })),
        recordingEnabled: options.enableRecording || false,
      });

      await alert.save();

      // Queue notifications to all trusted contacts
      const notificationResults = await this.notifyTrustedContacts(alert, user, location);

      // Update alert with notification records
      alert.notifiedContacts = notificationResults.notifications;
      await alert.save();

      logger.info(`SOS alert activated for user ${userId}, alert ID: ${alert._id}`);

      return {
        success: true,
        alert,
        notificationsSent: notificationResults.sent,
        notificationsFailed: notificationResults.failed,
      };
    } catch (error) {
      logger.error('Failed to activate SOS alert:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        notificationsSent: 0,
        notificationsFailed: 0,
      };
    }
  }


  /**
   * Get country channels for a specific country
   * Requirements: 1.2 - Send notifications to embassy channels and NGO partners
   */
  async getCountryChannels(countryCode: string): Promise<ICountryChannel[]> {
    if (!countryCode) {
      return [];
    }

    return CountryChannel.find({
      countryCode: countryCode.toUpperCase(),
      isActive: true,
    }).sort({ priority: -1 });
  }

  /**
   * Notify all trusted contacts about the SOS alert
   * Requirements: 1.1 - Transmit alert to all predefined trusted contacts within 5 seconds
   */
  async notifyTrustedContacts(
    alert: ISOSAlert,
    user: IUser,
    location: GeoLocation
  ): Promise<{ notifications: IContactNotification[]; sent: number; failed: number }> {
    const notifications: IContactNotification[] = [];
    let sent = 0;
    let failed = 0;

    const trustedContacts = user.trustedContacts.filter((c) => c.notifyOnSOS);

    // Sort by priority
    trustedContacts.sort((a, b) => a.priority - b.priority);

    for (const contact of trustedContacts) {
      const notification = await this.sendContactNotification(alert, user, contact, location);
      notifications.push(notification);

      if (notification.deliveredAt) {
        sent++;
      } else if (notification.failedAt) {
        failed++;
      }
    }

    return { notifications, sent, failed };
  }

  /**
   * Send notification to a single trusted contact
   */
  async sendContactNotification(
    alert: ISOSAlert,
    user: IUser,
    contact: ITrustedContact,
    location: GeoLocation
  ): Promise<IContactNotification> {
    const now = new Date();
    const notification: IContactNotification = {
      contactId: contact.id,
      contactName: contact.name,
      contactPhone: contact.phone,
      channel: 'sms',
      sentAt: now,
      retryCount: 0,
    };

    try {
      // Build SOS message
      const message = this.buildSOSMessage(user, location, alert.customMessage);

      // Send SMS notification
      const smsResult = await smsService.send(contact.phone, message);

      if (smsResult.success) {
        notification.deliveredAt = new Date();
        logger.info(`SOS notification sent to ${contact.name} (${contact.phone})`);
      } else {
        notification.failedAt = new Date();
        notification.error = smsResult.error;
        logger.error(`Failed to send SOS notification to ${contact.name}: ${smsResult.error}`);
      }

      // Also try push notification if user has FCM tokens
      if (user.fcmTokens && user.fcmTokens.length > 0) {
        const pushNotification: PushNotification = {
          title: '🚨 SOS ALERT',
          body: `${user.profile.displayName || user.phone} needs help!`,
          priority: 'high',
          category: 'sos',
          data: {
            alertId: alert._id.toString(),
            latitude: location.latitude.toString(),
            longitude: location.longitude.toString(),
          },
        };

        // Send to all user's devices (for self-notification)
        for (const token of user.fcmTokens) {
          await sendPushNotification(token, pushNotification);
        }
      }
    } catch (error) {
      notification.failedAt = new Date();
      notification.error = error instanceof Error ? error.message : 'Unknown error';
      logger.error(`Error sending SOS notification to ${contact.name}:`, error);
    }

    return notification;
  }


  /**
   * Build SOS message for SMS
   */
  buildSOSMessage(user: IUser, location: GeoLocation, customMessage?: string): string {
    const userName = user.profile.displayName || user.profile.firstName || user.phone;
    const mapsLink = `https://maps.google.com/?q=${location.latitude},${location.longitude}`;
    
    let message = `🚨 SOS ALERT from ${userName}!\n`;
    message += `Location: ${mapsLink}\n`;
    
    if (customMessage) {
      message += `Message: ${customMessage}\n`;
    }
    
    message += `Time: ${new Date().toISOString()}\n`;
    message += `This is an emergency alert from OFW Shield.`;
    
    return message;
  }

  /**
   * Cancel an active SOS alert within grace period
   * Requirements: 1.5 - Allow cancellation within 10-second window
   */
  async cancelAlert(alertId: string, userId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const alert = await SOSAlert.findOne({
        _id: new Types.ObjectId(alertId),
        userId: new Types.ObjectId(userId),
        status: 'active',
      });

      if (!alert) {
        return { success: false, error: 'Alert not found or already resolved' };
      }

      // Check if within grace period
      if (new Date() > alert.gracePeriodEndsAt) {
        return { success: false, error: 'Grace period has expired, alert cannot be cancelled' };
      }

      alert.status = 'cancelled';
      alert.cancelledAt = new Date();
      await alert.save();

      logger.info(`SOS alert ${alertId} cancelled by user ${userId}`);

      return { success: true };
    } catch (error) {
      logger.error('Failed to cancel SOS alert:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Resolve an active SOS alert
   */
  async resolveAlert(alertId: string, userId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const alert = await SOSAlert.findOne({
        _id: new Types.ObjectId(alertId),
        userId: new Types.ObjectId(userId),
        status: 'active',
      });

      if (!alert) {
        return { success: false, error: 'Alert not found or already resolved' };
      }

      alert.status = 'resolved';
      alert.resolvedAt = new Date();
      await alert.save();

      logger.info(`SOS alert ${alertId} resolved by user ${userId}`);

      return { success: true };
    } catch (error) {
      logger.error('Failed to resolve SOS alert:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Update location during active alert
   * Requirements: 1.1 - Track location during active alert
   */
  async updateLocation(
    alertId: string,
    userId: string,
    location: GeoLocation
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const alert = await SOSAlert.findOne({
        _id: new Types.ObjectId(alertId),
        userId: new Types.ObjectId(userId),
        status: 'active',
      });

      if (!alert) {
        return { success: false, error: 'Active alert not found' };
      }

      const locationEntry: ILocationEntry = {
        coordinates: [location.longitude, location.latitude],
        accuracy: location.accuracy,
        timestamp: new Date(),
      };

      alert.locationHistory.push(locationEntry);
      await alert.save();

      logger.debug(`Location updated for alert ${alertId}`);

      return { success: true };
    } catch (error) {
      logger.error('Failed to update location:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }


  /**
   * Get active alert for a user
   */
  async getActiveAlert(userId: string): Promise<ISOSAlert | null> {
    return SOSAlert.findOne({
      userId: new Types.ObjectId(userId),
      status: 'active',
    });
  }

  /**
   * Get alert by ID
   */
  async getAlertById(alertId: string, userId: string): Promise<ISOSAlert | null> {
    return SOSAlert.findOne({
      _id: new Types.ObjectId(alertId),
      userId: new Types.ObjectId(userId),
    });
  }

  /**
   * Get alert history for a user
   */
  async getAlertHistory(
    userId: string,
    limit: number = 10,
    skip: number = 0
  ): Promise<ISOSAlert[]> {
    return SOSAlert.find({
      userId: new Types.ObjectId(userId),
    })
      .sort({ activatedAt: -1 })
      .skip(skip)
      .limit(limit);
  }

  /**
   * Queue notifications for all trusted contacts
   * This is a pure function for testing - returns the notification queue
   * Requirements: 1.1 - Property 1: SOS alert reaches all trusted contacts
   */
  queueContactNotifications(
    trustedContacts: ITrustedContact[]
  ): IContactNotification[] {
    const now = new Date();
    
    // Filter contacts that should be notified on SOS
    const contactsToNotify = trustedContacts.filter((c) => c.notifyOnSOS);
    
    // Create notification queue - one for each contact
    return contactsToNotify.map((contact) => ({
      contactId: contact.id,
      contactName: contact.name,
      contactPhone: contact.phone,
      channel: 'sms' as const,
      sentAt: now,
      retryCount: 0,
    }));
  }

  /**
   * Get country channels for alert
   * This is a pure function for testing - returns channels for a country
   * Requirements: 1.2 - Property 2: SOS alerts include country-appropriate channels
   */
  buildCountryChannelNotifications(
    channels: ICountryChannel[],
    countryCode: string
  ): ICountryChannelNotification[] {
    // Filter channels for the specific country
    const countryChannels = channels.filter(
      (ch) => ch.countryCode.toUpperCase() === countryCode.toUpperCase() && ch.isActive
    );

    return countryChannels.map((ch) => ({
      channelId: ch._id?.toString() || ch.name,
      channelName: ch.name,
      channelType: ch.channelType,
      countryCode: ch.countryCode,
      contactInfo: ch.phone || ch.email || '',
    }));
  }

  /**
   * Start emergency recording for an active alert
   * Requirements: 1.3 - Capture audio for up to 5 minutes
   */
  async startRecording(
    alertId: string,
    userId: string,
    type: RecordingType = 'audio'
  ): Promise<{ success: boolean; session?: RecordingSession; error?: string }> {
    try {
      // Verify alert exists and is active
      const alert = await SOSAlert.findOne({
        _id: new Types.ObjectId(alertId),
        userId: new Types.ObjectId(userId),
        status: 'active',
      });

      if (!alert) {
        return { success: false, error: 'Active alert not found' };
      }

      if (!alert.recordingEnabled) {
        return { success: false, error: 'Recording is not enabled for this alert' };
      }

      // Start recording session
      const session = recordingService.startRecording(alertId, userId, type);

      logger.info(`Recording started for alert ${alertId}, session: ${session.id}`);
      return { success: true, session };
    } catch (error) {
      logger.error('Failed to start recording:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Stop emergency recording
   * Requirements: 1.3 - Stop recording session
   */
  async stopRecording(
    sessionId: string
  ): Promise<{ success: boolean; session?: RecordingSession; error?: string }> {
    try {
      const session = recordingService.stopRecording(sessionId);
      if (!session) {
        return { success: false, error: 'Recording session not found' };
      }

      logger.info(`Recording stopped for session ${sessionId}`);
      return { success: true, session };
    } catch (error) {
      logger.error('Failed to stop recording:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Finalize recording with media data, encrypt, store, and transmit
   * Requirements: 1.3, 1.4 - Encrypt and store recording, transmit to recipients
   */
  async finalizeRecording(
    sessionId: string,
    mediaData: Buffer
  ): Promise<{
    success: boolean;
    recordingId?: string;
    error?: string;
  }> {
    try {
      // Complete the full recording workflow
      const result = await recordingUploadService.completeRecordingWorkflow(
        sessionId,
        mediaData,
        'local'
      );

      if (!result.success) {
        return { success: false, error: result.error };
      }

      logger.info(`Recording finalized for session ${sessionId}`);
      return {
        success: true,
        recordingId: result.encryptedMedia?.id,
      };
    } catch (error) {
      logger.error('Failed to finalize recording:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Get recordings for an alert
   */
  async getAlertRecordings(alertId: string, userId: string): Promise<IRecordingMetadata[]> {
    const alert = await SOSAlert.findOne({
      _id: new Types.ObjectId(alertId),
      userId: new Types.ObjectId(userId),
    });

    return alert?.recordings || [];
  }

  /**
   * Enable recording for an existing alert
   */
  async enableRecording(
    alertId: string,
    userId: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const alert = await SOSAlert.findOne({
        _id: new Types.ObjectId(alertId),
        userId: new Types.ObjectId(userId),
        status: 'active',
      });

      if (!alert) {
        return { success: false, error: 'Active alert not found' };
      }

      alert.recordingEnabled = true;
      await alert.save();

      logger.info(`Recording enabled for alert ${alertId}`);
      return { success: true };
    } catch (error) {
      logger.error('Failed to enable recording:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
}

export const sosService = new SOSService();
export default sosService;

import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { recordingService, EncryptedMedia, RecordingSession } from './recording.service';
import { notificationService, PushNotification } from './notification.service';
import { smsService } from './sms.service';
import { logger } from '../utils/logger';
import User, { ITrustedContact } from '../models/user.model';
import SOSAlert from '../models/sos-alert.model';
import { Types } from 'mongoose';

// Helper function to send push notification
async function sendPushNotification(userId: string, notification: PushNotification): Promise<void> {
  await notificationService.sendPush(userId, notification);
}

/**
 * Upload destination types
 */
export type UploadDestination = 'local' | 's3' | 'firebase';

/**
 * Upload status
 */
export type UploadStatus = 'pending' | 'uploading' | 'completed' | 'failed';

/**
 * Upload record interface
 */
export interface UploadRecord {
  id: string;
  recordingId: string;
  alertId: string;
  userId: string;
  destination: UploadDestination;
  status: UploadStatus;
  storageKey: string;
  remotePath?: string;
  uploadedAt?: Date;
  error?: string;
  retryCount: number;
  maxRetries: number;
}

/**
 * Transmission record interface
 */
export interface TransmissionRecord {
  id: string;
  recordingId: string;
  recipientId: string;
  recipientType: 'trusted_contact' | 'embassy' | 'ngo';
  channel: 'push' | 'sms' | 'email';
  status: 'pending' | 'sent' | 'delivered' | 'failed';
  sentAt?: Date;
  deliveredAt?: Date;
  error?: string;
}

/**
 * Upload result interface
 */
export interface UploadResult {
  success: boolean;
  uploadRecord?: UploadRecord;
  error?: string;
}

/**
 * Transmission result interface
 */
export interface TransmissionResult {
  success: boolean;
  transmissions: TransmissionRecord[];
  sentCount: number;
  failedCount: number;
}

/**
 * Remote storage directory (simulated for local development)
 */
const REMOTE_STORAGE_DIR = process.env.REMOTE_STORAGE_DIR || './remote-storage';

/**
 * Upload records storage
 */
const uploadRecords: Map<string, UploadRecord> = new Map();

/**
 * Transmission records storage
 */
const transmissionRecords: Map<string, TransmissionRecord[]> = new Map();

/**
 * Maximum retry attempts for uploads
 */
const MAX_UPLOAD_RETRIES = 3;


/**
 * Recording Upload Service
 * Handles uploading encrypted media to secure storage and transmission to recipients
 * Requirements: 1.4
 */
class RecordingUploadService {
  constructor() {
    this.ensureRemoteStorageDirectory();
  }

  /**
   * Ensure remote storage directory exists (for local development)
   */
  private ensureRemoteStorageDirectory(): void {
    if (!fs.existsSync(REMOTE_STORAGE_DIR)) {
      fs.mkdirSync(REMOTE_STORAGE_DIR, { recursive: true });
      logger.info(`Created remote storage directory: ${REMOTE_STORAGE_DIR}`);
    }
  }

  /**
   * Upload encrypted media to secure storage
   * Requirements: 1.4 - Upload encrypted media to secure storage
   */
  async uploadToStorage(
    encryptedMedia: EncryptedMedia,
    alertId: string,
    userId: string,
    destination: UploadDestination = 'local'
  ): Promise<UploadResult> {
    const uploadId = uuidv4();
    const storageKey = this.generateStorageKey(alertId, encryptedMedia.id);

    const uploadRecord: UploadRecord = {
      id: uploadId,
      recordingId: encryptedMedia.id,
      alertId,
      userId,
      destination,
      status: 'pending',
      storageKey,
      retryCount: 0,
      maxRetries: MAX_UPLOAD_RETRIES,
    };

    uploadRecords.set(uploadId, uploadRecord);

    try {
      uploadRecord.status = 'uploading';

      let remotePath: string;
      switch (destination) {
        case 's3':
          remotePath = await this.uploadToS3(encryptedMedia, storageKey);
          break;
        case 'firebase':
          remotePath = await this.uploadToFirebase(encryptedMedia, storageKey);
          break;
        case 'local':
        default:
          remotePath = await this.uploadToLocalRemote(encryptedMedia, storageKey);
          break;
      }

      uploadRecord.status = 'completed';
      uploadRecord.remotePath = remotePath;
      uploadRecord.uploadedAt = new Date();
      uploadRecords.set(uploadId, uploadRecord);

      // Update SOS alert with recording metadata
      await this.updateAlertWithRecording(alertId, encryptedMedia, storageKey);

      logger.info(`Recording uploaded successfully: ${uploadId} to ${destination}`);
      return { success: true, uploadRecord };
    } catch (error) {
      uploadRecord.status = 'failed';
      uploadRecord.error = error instanceof Error ? error.message : 'Unknown error';
      uploadRecord.retryCount++;
      uploadRecords.set(uploadId, uploadRecord);

      logger.error(`Failed to upload recording ${uploadId}:`, error);
      return { success: false, error: uploadRecord.error };
    }
  }

  /**
   * Generate unique storage key for recording
   */
  private generateStorageKey(alertId: string, recordingId: string): string {
    const timestamp = Date.now();
    return `recordings/${alertId}/${recordingId}_${timestamp}.enc`;
  }

  /**
   * Upload to local remote storage (for development/testing)
   */
  private async uploadToLocalRemote(
    encryptedMedia: EncryptedMedia,
    storageKey: string
  ): Promise<string> {
    const filePath = path.join(REMOTE_STORAGE_DIR, storageKey);
    const dirPath = path.dirname(filePath);

    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }

    // Write encrypted data
    fs.writeFileSync(filePath, encryptedMedia.encryptedData);

    // Write metadata
    const metadataPath = filePath.replace('.enc', '.meta.json');
    const metadata = {
      id: encryptedMedia.id,
      type: encryptedMedia.type,
      encryptionMetadata: encryptedMedia.encryptionMetadata,
      encryptionKeyId: encryptedMedia.encryptionKeyId,
      duration: encryptedMedia.duration,
      size: encryptedMedia.size,
      originalSize: encryptedMedia.originalSize,
      checksum: encryptedMedia.checksum,
      uploadedAt: new Date().toISOString(),
    };
    fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));

    return filePath;
  }

  /**
   * Upload to S3 (placeholder for production implementation)
   */
  private async uploadToS3(
    encryptedMedia: EncryptedMedia,
    storageKey: string
  ): Promise<string> {
    // In production, implement actual S3 upload using AWS SDK
    // For now, simulate with local storage
    logger.info(`S3 upload simulated for: ${storageKey}`);
    return this.uploadToLocalRemote(encryptedMedia, storageKey);
  }

  /**
   * Upload to Firebase Storage (placeholder for production implementation)
   */
  private async uploadToFirebase(
    encryptedMedia: EncryptedMedia,
    storageKey: string
  ): Promise<string> {
    // In production, implement actual Firebase Storage upload
    // For now, simulate with local storage
    logger.info(`Firebase upload simulated for: ${storageKey}`);
    return this.uploadToLocalRemote(encryptedMedia, storageKey);
  }


  /**
   * Update SOS alert with recording metadata
   */
  private async updateAlertWithRecording(
    alertId: string,
    encryptedMedia: EncryptedMedia,
    storageKey: string
  ): Promise<void> {
    try {
      const alert = await SOSAlert.findById(alertId);
      if (!alert) {
        logger.warn(`Alert not found for recording update: ${alertId}`);
        return;
      }

      alert.recordings.push({
        id: encryptedMedia.id,
        type: encryptedMedia.type,
        storageKey,
        encryptionKeyId: encryptedMedia.encryptionKeyId,
        duration: encryptedMedia.duration,
        size: encryptedMedia.size,
        startedAt: new Date(),
        endedAt: new Date(),
      });

      await alert.save();
      logger.info(`Alert ${alertId} updated with recording ${encryptedMedia.id}`);
    } catch (error) {
      logger.error(`Failed to update alert with recording:`, error);
    }
  }

  /**
   * Transmit recording notification to designated recipients
   * Requirements: 1.4 - Transmit to designated recipients
   */
  async transmitToRecipients(
    recordingId: string,
    alertId: string,
    userId: string
  ): Promise<TransmissionResult> {
    const transmissions: TransmissionRecord[] = [];
    let sentCount = 0;
    let failedCount = 0;

    try {
      // Get user and their trusted contacts
      const user = await User.findById(userId);
      if (!user) {
        return { success: false, transmissions, sentCount, failedCount };
      }

      // Get the alert for additional context
      const alert = await SOSAlert.findById(alertId);
      if (!alert) {
        return { success: false, transmissions, sentCount, failedCount };
      }

      // Notify trusted contacts
      for (const contact of user.trustedContacts.filter((c) => c.notifyOnSOS)) {
        const transmission = await this.notifyTrustedContact(
          recordingId,
          alertId,
          contact,
          user
        );
        transmissions.push(transmission);

        if (transmission.status === 'sent' || transmission.status === 'delivered') {
          sentCount++;
        } else {
          failedCount++;
        }
      }

      // Notify country channels (embassy/NGO)
      for (const channel of alert.countryChannels) {
        const transmission = await this.notifyCountryChannel(
          recordingId,
          alertId,
          channel
        );
        transmissions.push(transmission);

        if (transmission.status === 'sent' || transmission.status === 'delivered') {
          sentCount++;
        } else {
          failedCount++;
        }
      }

      // Store transmission records
      transmissionRecords.set(recordingId, transmissions);

      logger.info(
        `Recording ${recordingId} transmitted: ${sentCount} sent, ${failedCount} failed`
      );
      return { success: true, transmissions, sentCount, failedCount };
    } catch (error) {
      logger.error(`Failed to transmit recording ${recordingId}:`, error);
      return { success: false, transmissions, sentCount, failedCount };
    }
  }

  /**
   * Notify a trusted contact about the recording
   */
  private async notifyTrustedContact(
    recordingId: string,
    alertId: string,
    contact: ITrustedContact,
    user: any
  ): Promise<TransmissionRecord> {
    const transmission: TransmissionRecord = {
      id: uuidv4(),
      recordingId,
      recipientId: contact.id,
      recipientType: 'trusted_contact',
      channel: 'sms',
      status: 'pending',
    };

    try {
      const userName = user.profile?.displayName || user.phone;
      const message = `🚨 Emergency recording from ${userName}. ` +
        `An emergency recording has been captured and securely stored. ` +
        `Alert ID: ${alertId}. Please contact authorities if needed.`;

      const result = await smsService.send(contact.phone, message);

      if (result.success) {
        transmission.status = 'sent';
        transmission.sentAt = new Date();
      } else {
        transmission.status = 'failed';
        transmission.error = result.error;
      }
    } catch (error) {
      transmission.status = 'failed';
      transmission.error = error instanceof Error ? error.message : 'Unknown error';
    }

    return transmission;
  }

  /**
   * Notify a country channel (embassy/NGO) about the recording
   */
  private async notifyCountryChannel(
    recordingId: string,
    alertId: string,
    channel: any
  ): Promise<TransmissionRecord> {
    const transmission: TransmissionRecord = {
      id: uuidv4(),
      recordingId,
      recipientId: channel.channelId,
      recipientType: channel.channelType,
      channel: 'sms',
      status: 'pending',
    };

    try {
      if (channel.contactInfo) {
        const message = `🚨 OFW Shield Alert: Emergency recording captured. ` +
          `Alert ID: ${alertId}. Recording ID: ${recordingId}. ` +
          `Please review and assist if needed.`;

        const result = await smsService.send(channel.contactInfo, message);

        if (result.success) {
          transmission.status = 'sent';
          transmission.sentAt = new Date();
        } else {
          transmission.status = 'failed';
          transmission.error = result.error;
        }
      } else {
        transmission.status = 'failed';
        transmission.error = 'No contact info available';
      }
    } catch (error) {
      transmission.status = 'failed';
      transmission.error = error instanceof Error ? error.message : 'Unknown error';
    }

    return transmission;
  }


  /**
   * Retry failed upload
   */
  async retryUpload(uploadId: string): Promise<UploadResult> {
    const uploadRecord = uploadRecords.get(uploadId);
    if (!uploadRecord) {
      return { success: false, error: 'Upload record not found' };
    }

    if (uploadRecord.status !== 'failed') {
      return { success: false, error: 'Upload is not in failed state' };
    }

    if (uploadRecord.retryCount >= uploadRecord.maxRetries) {
      return { success: false, error: 'Maximum retry attempts exceeded' };
    }

    // Retrieve the local recording
    const localResult = await recordingService.retrieveLocal(
      uploadRecord.recordingId,
      uploadRecord.alertId
    );

    if (!localResult.success || !localResult.data || !localResult.metadata) {
      return { success: false, error: 'Failed to retrieve local recording' };
    }

    // Reconstruct encrypted media
    const encryptedMedia: EncryptedMedia = {
      id: uploadRecord.recordingId,
      type: localResult.metadata.type,
      encryptedData: localResult.data,
      encryptionMetadata: localResult.metadata.encryptionMetadata,
      encryptionKeyId: localResult.metadata.encryptionKeyId,
      duration: localResult.metadata.duration,
      size: localResult.metadata.size,
      originalSize: localResult.metadata.originalSize,
      checksum: localResult.metadata.checksum,
    };

    // Retry upload
    return this.uploadToStorage(
      encryptedMedia,
      uploadRecord.alertId,
      uploadRecord.userId,
      uploadRecord.destination
    );
  }

  /**
   * Get upload record by ID
   */
  getUploadRecord(uploadId: string): UploadRecord | undefined {
    return uploadRecords.get(uploadId);
  }

  /**
   * Get all upload records for an alert
   */
  getAlertUploads(alertId: string): UploadRecord[] {
    const records: UploadRecord[] = [];
    uploadRecords.forEach((record) => {
      if (record.alertId === alertId) {
        records.push(record);
      }
    });
    return records;
  }

  /**
   * Get transmission records for a recording
   */
  getTransmissionRecords(recordingId: string): TransmissionRecord[] {
    return transmissionRecords.get(recordingId) || [];
  }

  /**
   * Download recording from remote storage
   */
  async downloadFromStorage(
    storageKey: string
  ): Promise<{ success: boolean; data?: Buffer; metadata?: any; error?: string }> {
    try {
      const filePath = path.join(REMOTE_STORAGE_DIR, storageKey);
      const metadataPath = filePath.replace('.enc', '.meta.json');

      if (!fs.existsSync(filePath)) {
        return { success: false, error: 'Recording not found in remote storage' };
      }

      const data = fs.readFileSync(filePath);
      let metadata = null;

      if (fs.existsSync(metadataPath)) {
        metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf-8'));
      }

      return { success: true, data, metadata };
    } catch (error) {
      logger.error('Failed to download from storage:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Delete recording from remote storage
   */
  async deleteFromStorage(storageKey: string): Promise<{ success: boolean; error?: string }> {
    try {
      const filePath = path.join(REMOTE_STORAGE_DIR, storageKey);
      const metadataPath = filePath.replace('.enc', '.meta.json');

      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      if (fs.existsSync(metadataPath)) {
        fs.unlinkSync(metadataPath);
      }

      logger.info(`Recording deleted from remote storage: ${storageKey}`);
      return { success: true };
    } catch (error) {
      logger.error('Failed to delete from storage:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Complete recording workflow: finalize, upload, and transmit
   * Requirements: 1.3, 1.4 - Full recording workflow
   */
  async completeRecordingWorkflow(
    sessionId: string,
    mediaData: Buffer,
    destination: UploadDestination = 'local'
  ): Promise<{
    success: boolean;
    encryptedMedia?: EncryptedMedia;
    uploadResult?: UploadResult;
    transmissionResult?: TransmissionResult;
    error?: string;
  }> {
    // Get session
    const session = recordingService.getSession(sessionId);
    if (!session) {
      return { success: false, error: 'Session not found' };
    }

    // Finalize recording (encrypt and store locally)
    const finalizeResult = await recordingService.finalizeRecording(sessionId, mediaData);
    if (!finalizeResult.success || !finalizeResult.encryptedMedia) {
      return { success: false, error: finalizeResult.error };
    }

    // Upload to remote storage
    const uploadResult = await this.uploadToStorage(
      finalizeResult.encryptedMedia,
      session.alertId,
      session.userId,
      destination
    );

    if (!uploadResult.success) {
      return {
        success: false,
        encryptedMedia: finalizeResult.encryptedMedia,
        uploadResult,
        error: uploadResult.error,
      };
    }

    // Transmit to recipients
    const transmissionResult = await this.transmitToRecipients(
      finalizeResult.encryptedMedia.id,
      session.alertId,
      session.userId
    );

    return {
      success: true,
      encryptedMedia: finalizeResult.encryptedMedia,
      uploadResult,
      transmissionResult,
    };
  }
}

export const recordingUploadService = new RecordingUploadService();
export default recordingUploadService;

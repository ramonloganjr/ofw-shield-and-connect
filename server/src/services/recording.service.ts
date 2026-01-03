import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { encryptBuffer, decryptBuffer, generateKey } from '../utils/encryption';
import { logger } from '../utils/logger';
import config from '../config';

/**
 * Recording types supported
 */
export type RecordingType = 'audio' | 'video';

/**
 * Recording session state
 */
export type RecordingSessionState = 'recording' | 'stopped' | 'finalized' | 'failed';

/**
 * Encryption metadata for recordings
 */
export interface RecordingEncryptionMetadata {
  iv: string;
  salt: string;
  tag: string;
}

/**
 * Recording session interface
 * Requirements: 1.3 - Capture audio for up to 5 minutes
 */
export interface RecordingSession {
  id: string;
  alertId: string;
  userId: string;
  type: RecordingType;
  state: RecordingSessionState;
  encryptionKey: string;
  startedAt: Date;
  endedAt?: Date;
  duration: number;
  maxDuration: number;
  localPath?: string;
  remotePath?: string;
  size: number;
  encryptionMetadata?: RecordingEncryptionMetadata;
}

/**
 * Encrypted media result
 * Requirements: 1.4 - Encrypt all audio/video using AES-256
 */
export interface EncryptedMedia {
  id: string;
  type: RecordingType;
  encryptedData: Buffer;
  encryptionMetadata: RecordingEncryptionMetadata;
  encryptionKeyId: string;
  duration: number;
  size: number;
  originalSize: number;
  checksum: string;
}

/**
 * Upload result interface
 */
export interface UploadResult {
  success: boolean;
  storageKey?: string;
  remotePath?: string;
  error?: string;
}

/**
 * Maximum recording duration in seconds (5 minutes as per Requirements 1.3)
 */
const MAX_RECORDING_DURATION_SECONDS = 5 * 60;

/**
 * Local storage directory for recordings
 */
const LOCAL_STORAGE_DIR = process.env.RECORDING_STORAGE_DIR || './recordings';

/**
 * Active recording sessions
 */
const activeSessions: Map<string, RecordingSession> = new Map();

/**
 * Encryption keys storage (in production, use secure key management)
 */
const encryptionKeys: Map<string, string> = new Map();


/**
 * Recording Service
 * Handles emergency audio/video capture with encryption
 * Requirements: 1.3, 1.4
 */
class RecordingService {
  constructor() {
    this.ensureStorageDirectory();
  }

  /**
   * Ensure local storage directory exists
   */
  private ensureStorageDirectory(): void {
    if (!fs.existsSync(LOCAL_STORAGE_DIR)) {
      fs.mkdirSync(LOCAL_STORAGE_DIR, { recursive: true });
      logger.info(`Created recording storage directory: ${LOCAL_STORAGE_DIR}`);
    }
  }

  /**
   * Start a new recording session
   * Requirements: 1.3 - Capture audio for up to 5 minutes
   */
  startRecording(
    alertId: string,
    userId: string,
    type: RecordingType
  ): RecordingSession {
    const sessionId = uuidv4();
    const encryptionKey = generateKey();
    const encryptionKeyId = uuidv4();

    // Store encryption key
    encryptionKeys.set(encryptionKeyId, encryptionKey);

    const session: RecordingSession = {
      id: sessionId,
      alertId,
      userId,
      type,
      state: 'recording',
      encryptionKey: encryptionKeyId,
      startedAt: new Date(),
      duration: 0,
      maxDuration: MAX_RECORDING_DURATION_SECONDS,
      size: 0,
    };

    activeSessions.set(sessionId, session);
    logger.info(`Recording session started: ${sessionId} for alert ${alertId}`);

    return session;
  }

  /**
   * Stop an active recording session
   */
  stopRecording(sessionId: string): RecordingSession | null {
    const session = activeSessions.get(sessionId);
    if (!session) {
      logger.warn(`Recording session not found: ${sessionId}`);
      return null;
    }

    if (session.state !== 'recording') {
      logger.warn(`Recording session ${sessionId} is not in recording state`);
      return session;
    }

    session.state = 'stopped';
    session.endedAt = new Date();
    session.duration = Math.floor(
      (session.endedAt.getTime() - session.startedAt.getTime()) / 1000
    );

    activeSessions.set(sessionId, session);
    logger.info(`Recording session stopped: ${sessionId}, duration: ${session.duration}s`);

    return session;
  }

  /**
   * Encrypt media data using AES-256-GCM
   * Requirements: 1.4 - Encrypt all audio/video using AES-256 before storage
   */
  encryptMedia(
    data: Buffer,
    sessionId: string
  ): EncryptedMedia | null {
    const session = activeSessions.get(sessionId);
    if (!session) {
      logger.error(`Session not found for encryption: ${sessionId}`);
      return null;
    }

    const encryptionKey = encryptionKeys.get(session.encryptionKey);
    if (!encryptionKey) {
      logger.error(`Encryption key not found for session: ${sessionId}`);
      return null;
    }

    try {
      const { encrypted, metadata } = encryptBuffer(data, encryptionKey);
      const checksum = crypto.createHash('sha256').update(data).digest('hex');

      const encryptedMedia: EncryptedMedia = {
        id: uuidv4(),
        type: session.type,
        encryptedData: encrypted,
        encryptionMetadata: metadata,
        encryptionKeyId: session.encryptionKey,
        duration: session.duration,
        size: encrypted.length,
        originalSize: data.length,
        checksum,
      };

      logger.info(`Media encrypted for session ${sessionId}, size: ${encrypted.length} bytes`);
      return encryptedMedia;
    } catch (error) {
      logger.error(`Failed to encrypt media for session ${sessionId}:`, error);
      return null;
    }
  }

  /**
   * Decrypt media data
   * Requirements: 1.4 - Decrypt for playback/transmission
   */
  decryptMedia(
    encryptedData: Buffer,
    encryptionMetadata: RecordingEncryptionMetadata,
    encryptionKeyId: string
  ): Buffer | null {
    const encryptionKey = encryptionKeys.get(encryptionKeyId);
    if (!encryptionKey) {
      logger.error(`Encryption key not found: ${encryptionKeyId}`);
      return null;
    }

    try {
      return decryptBuffer(encryptedData, encryptionMetadata, encryptionKey);
    } catch (error) {
      logger.error(`Failed to decrypt media:`, error);
      return null;
    }
  }


  /**
   * Store encrypted recording locally
   * Requirements: 1.3 - Store encrypted recording locally
   */
  async storeLocally(
    encryptedMedia: EncryptedMedia,
    alertId: string
  ): Promise<{ success: boolean; localPath?: string; error?: string }> {
    try {
      const alertDir = path.join(LOCAL_STORAGE_DIR, alertId);
      if (!fs.existsSync(alertDir)) {
        fs.mkdirSync(alertDir, { recursive: true });
      }

      const filename = `${encryptedMedia.id}.enc`;
      const filePath = path.join(alertDir, filename);

      // Write encrypted data
      fs.writeFileSync(filePath, encryptedMedia.encryptedData);

      // Write metadata separately
      const metadataPath = path.join(alertDir, `${encryptedMedia.id}.meta.json`);
      const metadata = {
        id: encryptedMedia.id,
        type: encryptedMedia.type,
        encryptionMetadata: encryptedMedia.encryptionMetadata,
        encryptionKeyId: encryptedMedia.encryptionKeyId,
        duration: encryptedMedia.duration,
        size: encryptedMedia.size,
        originalSize: encryptedMedia.originalSize,
        checksum: encryptedMedia.checksum,
        storedAt: new Date().toISOString(),
      };
      fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));

      logger.info(`Recording stored locally: ${filePath}`);
      return { success: true, localPath: filePath };
    } catch (error) {
      logger.error('Failed to store recording locally:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Retrieve locally stored recording
   */
  async retrieveLocal(
    recordingId: string,
    alertId: string
  ): Promise<{ success: boolean; data?: Buffer; metadata?: any; error?: string }> {
    try {
      const alertDir = path.join(LOCAL_STORAGE_DIR, alertId);
      const filePath = path.join(alertDir, `${recordingId}.enc`);
      const metadataPath = path.join(alertDir, `${recordingId}.meta.json`);

      if (!fs.existsSync(filePath) || !fs.existsSync(metadataPath)) {
        return { success: false, error: 'Recording not found' };
      }

      const data = fs.readFileSync(filePath);
      const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf-8'));

      return { success: true, data, metadata };
    } catch (error) {
      logger.error('Failed to retrieve local recording:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Finalize recording session with media data
   * Requirements: 1.3, 1.4 - Encrypt and store recording
   */
  async finalizeRecording(
    sessionId: string,
    mediaData: Buffer
  ): Promise<{
    success: boolean;
    encryptedMedia?: EncryptedMedia;
    localPath?: string;
    error?: string;
  }> {
    const session = activeSessions.get(sessionId);
    if (!session) {
      return { success: false, error: 'Session not found' };
    }

    // Stop recording if still active
    if (session.state === 'recording') {
      this.stopRecording(sessionId);
    }

    // Encrypt the media
    const encryptedMedia = this.encryptMedia(mediaData, sessionId);
    if (!encryptedMedia) {
      session.state = 'failed';
      activeSessions.set(sessionId, session);
      return { success: false, error: 'Failed to encrypt media' };
    }

    // Store locally
    const storeResult = await this.storeLocally(encryptedMedia, session.alertId);
    if (!storeResult.success) {
      session.state = 'failed';
      activeSessions.set(sessionId, session);
      return { success: false, error: storeResult.error };
    }

    // Update session
    session.state = 'finalized';
    session.localPath = storeResult.localPath;
    session.size = encryptedMedia.size;
    session.encryptionMetadata = encryptedMedia.encryptionMetadata;
    activeSessions.set(sessionId, session);

    logger.info(`Recording finalized: ${sessionId}`);
    return {
      success: true,
      encryptedMedia,
      localPath: storeResult.localPath,
    };
  }

  /**
   * Get recording session by ID
   */
  getSession(sessionId: string): RecordingSession | undefined {
    return activeSessions.get(sessionId);
  }

  /**
   * Get all sessions for an alert
   */
  getAlertSessions(alertId: string): RecordingSession[] {
    const sessions: RecordingSession[] = [];
    activeSessions.forEach((session) => {
      if (session.alertId === alertId) {
        sessions.push(session);
      }
    });
    return sessions;
  }

  /**
   * Check if recording duration exceeds maximum
   * Requirements: 1.3 - Capture audio for up to 5 minutes
   */
  isWithinDurationLimit(durationSeconds: number): boolean {
    return durationSeconds <= MAX_RECORDING_DURATION_SECONDS;
  }

  /**
   * Get maximum recording duration in seconds
   */
  getMaxDuration(): number {
    return MAX_RECORDING_DURATION_SECONDS;
  }

  /**
   * Clean up session data
   */
  cleanupSession(sessionId: string): void {
    const session = activeSessions.get(sessionId);
    if (session) {
      // Remove encryption key
      encryptionKeys.delete(session.encryptionKey);
      // Remove session
      activeSessions.delete(sessionId);
      logger.info(`Session cleaned up: ${sessionId}`);
    }
  }

  /**
   * Delete local recording files
   */
  async deleteLocalRecording(
    recordingId: string,
    alertId: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const alertDir = path.join(LOCAL_STORAGE_DIR, alertId);
      const filePath = path.join(alertDir, `${recordingId}.enc`);
      const metadataPath = path.join(alertDir, `${recordingId}.meta.json`);

      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      if (fs.existsSync(metadataPath)) {
        fs.unlinkSync(metadataPath);
      }

      logger.info(`Local recording deleted: ${recordingId}`);
      return { success: true };
    } catch (error) {
      logger.error('Failed to delete local recording:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Get recording metadata for SOS alert model
   */
  getRecordingMetadata(session: RecordingSession, storageKey: string): {
    id: string;
    type: RecordingType;
    storageKey: string;
    encryptionKeyId: string;
    duration: number;
    size: number;
    startedAt: Date;
    endedAt?: Date;
  } {
    return {
      id: session.id,
      type: session.type,
      storageKey,
      encryptionKeyId: session.encryptionKey,
      duration: session.duration,
      size: session.size,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
    };
  }
}

export const recordingService = new RecordingService();
export default recordingService;

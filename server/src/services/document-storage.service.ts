import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { encryptBuffer, decryptBuffer, generateKey } from '../utils/encryption';
import { logger } from '../utils/logger';
import DocumentModel, { 
  IDocument, 
  IDocumentSummary, 
  DocumentType,
  IDocumentEncryptionMetadata 
} from '../models/document.model';
import User from '../models/user.model';

/**
 * Storage destination types
 */
export type StorageDestination = 'local' | 's3';

/**
 * Upload options for documents
 */
export interface DocumentUploadOptions {
  type: DocumentType;
  name: string;
  description?: string;
  tags?: string[];
}

/**
 * Upload result interface
 */
export interface DocumentUploadResult {
  success: boolean;
  document?: IDocumentSummary;
  error?: string;
}

/**
 * Retrieval result interface
 */
export interface DocumentRetrievalResult {
  success: boolean;
  data?: Buffer;
  document?: IDocumentSummary;
  error?: string;
}

/**
 * Deletion result interface
 */
export interface DocumentDeletionResult {
  success: boolean;
  error?: string;
}

/**
 * Storage usage interface
 */
export interface StorageUsage {
  used: number;
  limit: number;
  available: number;
  documentCount: number;
}


/**
 * Document storage directory
 */
const DOCUMENT_STORAGE_DIR = process.env.DOCUMENT_STORAGE_DIR || './document-vault';

/**
 * Default storage quota per user (100MB)
 */
const DEFAULT_STORAGE_QUOTA = parseInt(process.env.DOCUMENT_STORAGE_QUOTA || '104857600', 10);

/**
 * Encryption keys storage (in production, use secure key management like AWS KMS)
 */
const encryptionKeys: Map<string, string> = new Map();

/**
 * Document Storage Service
 * Handles secure document storage with AES-256-GCM encryption
 * Requirements: 4.1, 4.2, 4.3, 4.4
 */
class DocumentStorageService {
  constructor() {
    this.ensureStorageDirectory();
  }

  /**
   * Ensure storage directory exists
   */
  private ensureStorageDirectory(): void {
    if (!fs.existsSync(DOCUMENT_STORAGE_DIR)) {
      fs.mkdirSync(DOCUMENT_STORAGE_DIR, { recursive: true });
      logger.info(`Created document storage directory: ${DOCUMENT_STORAGE_DIR}`);
    }
  }

  /**
   * Generate unique storage key for document
   */
  private generateStorageKey(userId: string, documentId: string): string {
    const timestamp = Date.now();
    return `documents/${userId}/${documentId}_${timestamp}.enc`;
  }

  /**
   * Get user's storage directory
   */
  private getUserStorageDir(userId: string): string {
    const userDir = path.join(DOCUMENT_STORAGE_DIR, 'documents', userId);
    if (!fs.existsSync(userDir)) {
      fs.mkdirSync(userDir, { recursive: true });
    }
    return userDir;
  }

  /**
   * Upload and encrypt a document
   * Requirements: 4.1 - Encrypt documents using AES-256 before storage
   */
  async uploadDocument(
    userId: string,
    fileData: Buffer,
    originalName: string,
    mimeType: string,
    options: DocumentUploadOptions
  ): Promise<DocumentUploadResult> {
    try {
      // Check storage quota first
      const usage = await this.getStorageUsage(userId);
      if (usage.used + fileData.length > usage.limit) {
        return { 
          success: false, 
          error: 'Storage quota exceeded. Please free up space before uploading.' 
        };
      }

      // Generate encryption key
      const encryptionKey = generateKey();
      const encryptionKeyId = uuidv4();
      encryptionKeys.set(encryptionKeyId, encryptionKey);

      // Encrypt the document
      const { encrypted, metadata } = encryptBuffer(fileData, encryptionKey);
      
      // Calculate checksum of original data
      const checksum = crypto.createHash('sha256').update(fileData).digest('hex');

      // Generate document ID and storage key
      const documentId = new mongoose.Types.ObjectId();
      const storageKey = this.generateStorageKey(userId, documentId.toString());

      // Store encrypted file
      const storeResult = await this.storeEncryptedFile(encrypted, storageKey, metadata);
      if (!storeResult.success) {
        encryptionKeys.delete(encryptionKeyId);
        return { success: false, error: storeResult.error };
      }

      // Create document record in database
      const document = new DocumentModel({
        _id: documentId,
        userId: new mongoose.Types.ObjectId(userId),
        type: options.type,
        name: options.name,
        originalName,
        mimeType,
        size: encrypted.length,
        storageKey,
        encryptionKeyId,
        encryptionMetadata: metadata,
        checksum,
        description: options.description,
        tags: options.tags || [],
        isCached: false,
      });

      await document.save();

      logger.info(`Document uploaded: ${documentId} for user ${userId}`);
      return { 
        success: true, 
        document: document.toSummary() 
      };
    } catch (error) {
      logger.error('Failed to upload document:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }


  /**
   * Store encrypted file to storage
   */
  private async storeEncryptedFile(
    encryptedData: Buffer,
    storageKey: string,
    metadata: IDocumentEncryptionMetadata
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const filePath = path.join(DOCUMENT_STORAGE_DIR, storageKey);
      const dirPath = path.dirname(filePath);

      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
      }

      // Write encrypted data
      fs.writeFileSync(filePath, encryptedData);

      // Write metadata separately for verification
      const metadataPath = filePath.replace('.enc', '.meta.json');
      fs.writeFileSync(metadataPath, JSON.stringify({
        ...metadata,
        storedAt: new Date().toISOString(),
      }, null, 2));

      return { success: true };
    } catch (error) {
      logger.error('Failed to store encrypted file:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Retrieve and decrypt a document
   * Requirements: 4.2 - Decrypt and display document after authentication
   */
  async retrieveDocument(
    userId: string,
    documentId: string
  ): Promise<DocumentRetrievalResult> {
    try {
      // Find document in database
      const document = await DocumentModel.findOne({
        _id: documentId,
        userId: new mongoose.Types.ObjectId(userId),
      });

      if (!document) {
        return { success: false, error: 'Document not found' };
      }

      // Get encryption key
      const encryptionKey = encryptionKeys.get(document.encryptionKeyId);
      if (!encryptionKey) {
        return { success: false, error: 'Encryption key not found. Document may be inaccessible.' };
      }

      // Read encrypted file
      const filePath = path.join(DOCUMENT_STORAGE_DIR, document.storageKey);
      if (!fs.existsSync(filePath)) {
        return { success: false, error: 'Document file not found in storage' };
      }

      const encryptedData = fs.readFileSync(filePath);

      // Decrypt the document
      const decryptedData = decryptBuffer(
        encryptedData,
        document.encryptionMetadata,
        encryptionKey
      );

      // Verify checksum
      const checksum = crypto.createHash('sha256').update(decryptedData).digest('hex');
      if (checksum !== document.checksum) {
        logger.error(`Checksum mismatch for document ${documentId}`);
        return { success: false, error: 'Document integrity check failed' };
      }

      // Update last accessed timestamp
      document.lastAccessedAt = new Date();
      await document.save();

      logger.info(`Document retrieved: ${documentId} for user ${userId}`);
      return { 
        success: true, 
        data: decryptedData,
        document: document.toSummary()
      };
    } catch (error) {
      logger.error('Failed to retrieve document:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Delete a document permanently
   * Requirements: 4.3 - Permanently remove encrypted file and metadata
   */
  async deleteDocument(
    userId: string,
    documentId: string
  ): Promise<DocumentDeletionResult> {
    try {
      // Find document in database
      const document = await DocumentModel.findOne({
        _id: documentId,
        userId: new mongoose.Types.ObjectId(userId),
      });

      if (!document) {
        return { success: false, error: 'Document not found' };
      }

      // Delete encrypted file from storage
      const filePath = path.join(DOCUMENT_STORAGE_DIR, document.storageKey);
      const metadataPath = filePath.replace('.enc', '.meta.json');

      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      if (fs.existsSync(metadataPath)) {
        fs.unlinkSync(metadataPath);
      }

      // Remove encryption key
      encryptionKeys.delete(document.encryptionKeyId);

      // Delete document record from database
      await DocumentModel.deleteOne({ _id: documentId });

      logger.info(`Document deleted: ${documentId} for user ${userId}`);
      return { success: true };
    } catch (error) {
      logger.error('Failed to delete document:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }


  /**
   * List all documents for a user
   */
  async listDocuments(
    userId: string,
    options?: {
      type?: DocumentType;
      tags?: string[];
      limit?: number;
      offset?: number;
    }
  ): Promise<IDocumentSummary[]> {
    try {
      const query: any = { userId: new mongoose.Types.ObjectId(userId) };
      
      if (options?.type) {
        query.type = options.type;
      }
      if (options?.tags && options.tags.length > 0) {
        query.tags = { $in: options.tags };
      }

      const documents = await DocumentModel.find(query)
        .sort({ createdAt: -1 })
        .skip(options?.offset || 0)
        .limit(options?.limit || 100);

      return documents.map(doc => doc.toSummary());
    } catch (error) {
      logger.error('Failed to list documents:', error);
      return [];
    }
  }

  /**
   * Get storage usage for a user
   * Requirements: 4.4 - Track usage and enforce limits
   */
  async getStorageUsage(userId: string): Promise<StorageUsage> {
    try {
      const result = await DocumentModel.aggregate([
        { $match: { userId: new mongoose.Types.ObjectId(userId) } },
        { 
          $group: { 
            _id: null, 
            totalSize: { $sum: '$size' },
            count: { $sum: 1 }
          } 
        }
      ]);

      const used = result.length > 0 ? result[0].totalSize : 0;
      const documentCount = result.length > 0 ? result[0].count : 0;

      return {
        used,
        limit: DEFAULT_STORAGE_QUOTA,
        available: Math.max(0, DEFAULT_STORAGE_QUOTA - used),
        documentCount,
      };
    } catch (error) {
      logger.error('Failed to get storage usage:', error);
      return {
        used: 0,
        limit: DEFAULT_STORAGE_QUOTA,
        available: DEFAULT_STORAGE_QUOTA,
        documentCount: 0,
      };
    }
  }

  /**
   * Check if user has sufficient storage quota
   * Requirements: 4.4 - Prevent uploads when quota exceeded
   */
  async hasAvailableQuota(userId: string, requiredBytes: number): Promise<boolean> {
    const usage = await this.getStorageUsage(userId);
    return usage.available >= requiredBytes;
  }

  /**
   * Get document by ID (without decryption)
   */
  async getDocumentInfo(
    userId: string,
    documentId: string
  ): Promise<IDocumentSummary | null> {
    try {
      const document = await DocumentModel.findOne({
        _id: documentId,
        userId: new mongoose.Types.ObjectId(userId),
      });

      return document ? document.toSummary() : null;
    } catch (error) {
      logger.error('Failed to get document info:', error);
      return null;
    }
  }

  /**
   * Update document metadata
   */
  async updateDocumentMetadata(
    userId: string,
    documentId: string,
    updates: {
      name?: string;
      description?: string;
      tags?: string[];
      type?: DocumentType;
    }
  ): Promise<IDocumentSummary | null> {
    try {
      const document = await DocumentModel.findOneAndUpdate(
        {
          _id: documentId,
          userId: new mongoose.Types.ObjectId(userId),
        },
        { $set: updates },
        { new: true }
      );

      return document ? document.toSummary() : null;
    } catch (error) {
      logger.error('Failed to update document metadata:', error);
      return null;
    }
  }

  /**
   * Mark document as cached for offline access
   * Requirements: 4.5 - Cache documents locally for offline access
   */
  async markAsCached(
    userId: string,
    documentId: string,
    isCached: boolean
  ): Promise<boolean> {
    try {
      const result = await DocumentModel.updateOne(
        {
          _id: documentId,
          userId: new mongoose.Types.ObjectId(userId),
        },
        { $set: { isCached } }
      );

      return result.modifiedCount > 0;
    } catch (error) {
      logger.error('Failed to update cache status:', error);
      return false;
    }
  }

  /**
   * Get cached documents for offline access
   * Requirements: 4.5 - Provide access to cached documents
   */
  async getCachedDocuments(userId: string): Promise<IDocumentSummary[]> {
    try {
      const documents = await DocumentModel.find({
        userId: new mongoose.Types.ObjectId(userId),
        isCached: true,
      }).sort({ lastAccessedAt: -1 });

      return documents.map(doc => doc.toSummary());
    } catch (error) {
      logger.error('Failed to get cached documents:', error);
      return [];
    }
  }

  /**
   * Search documents by name or tags
   */
  async searchDocuments(
    userId: string,
    query: string
  ): Promise<IDocumentSummary[]> {
    try {
      const documents = await DocumentModel.find({
        userId: new mongoose.Types.ObjectId(userId),
        $or: [
          { name: { $regex: query, $options: 'i' } },
          { originalName: { $regex: query, $options: 'i' } },
          { description: { $regex: query, $options: 'i' } },
          { tags: { $in: [new RegExp(query, 'i')] } },
        ],
      }).sort({ lastAccessedAt: -1 });

      return documents.map(doc => doc.toSummary());
    } catch (error) {
      logger.error('Failed to search documents:', error);
      return [];
    }
  }

  /**
   * Delete all documents for a user (for account deletion)
   */
  async deleteAllUserDocuments(userId: string): Promise<{ success: boolean; deletedCount: number }> {
    try {
      const documents = await DocumentModel.find({
        userId: new mongoose.Types.ObjectId(userId),
      });

      let deletedCount = 0;
      for (const doc of documents) {
        const result = await this.deleteDocument(userId, doc._id.toString());
        if (result.success) {
          deletedCount++;
        }
      }

      logger.info(`Deleted ${deletedCount} documents for user ${userId}`);
      return { success: true, deletedCount };
    } catch (error) {
      logger.error('Failed to delete all user documents:', error);
      return { success: false, deletedCount: 0 };
    }
  }

  /**
   * Store encryption key (for testing/development)
   * In production, use secure key management (AWS KMS, HashiCorp Vault, etc.)
   */
  storeEncryptionKey(keyId: string, key: string): void {
    encryptionKeys.set(keyId, key);
  }

  /**
   * Get encryption key (for testing/development)
   */
  getEncryptionKey(keyId: string): string | undefined {
    return encryptionKeys.get(keyId);
  }
}

export const documentStorageService = new DocumentStorageService();
export default documentStorageService;

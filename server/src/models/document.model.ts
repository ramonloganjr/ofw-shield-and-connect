import mongoose, { Schema, Document as MongoDocument } from 'mongoose';
import { baseSchemaOptions } from './base.schema';

/**
 * Document types supported in MyDocs vault
 */
export type DocumentType = 'passport' | 'contract' | 'id' | 'visa' | 'certificate' | 'other';

/**
 * Encryption metadata for documents
 */
export interface IDocumentEncryptionMetadata {
  iv: string;
  salt: string;
  tag: string;
}

/**
 * Document interface
 * Requirements: 4.1 - Encrypt documents using AES-256 before storage
 */
export interface IDocument extends MongoDocument {
  userId: mongoose.Types.ObjectId;
  type: DocumentType;
  name: string;
  originalName: string;
  mimeType: string;
  size: number;
  storageKey: string;
  encryptionKeyId: string;
  encryptionMetadata: IDocumentEncryptionMetadata;
  checksum: string;
  description?: string;
  tags: string[];
  isCached: boolean;
  lastAccessedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  toSummary(): IDocumentSummary;
}

/**
 * Document summary for listing (without sensitive data)
 */
export interface IDocumentSummary {
  id: string;
  type: DocumentType;
  name: string;
  originalName: string;
  mimeType: string;
  size: number;
  description?: string;
  tags: string[];
  isCached: boolean;
  lastAccessedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}


/**
 * Encryption metadata schema
 */
const encryptionMetadataSchema = new Schema<IDocumentEncryptionMetadata>(
  {
    iv: { type: String, required: true },
    salt: { type: String, required: true },
    tag: { type: String, required: true },
  },
  { _id: false }
);

/**
 * Document schema
 * Requirements: 4.1 - Store encrypted documents with metadata
 */
const documentSchema = new Schema<IDocument>(
  {
    userId: { 
      type: Schema.Types.ObjectId, 
      ref: 'User', 
      required: true, 
      index: true 
    },
    type: { 
      type: String, 
      enum: ['passport', 'contract', 'id', 'visa', 'certificate', 'other'],
      required: true,
      index: true
    },
    name: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    storageKey: { type: String, required: true, unique: true },
    encryptionKeyId: { type: String, required: true },
    encryptionMetadata: { type: encryptionMetadataSchema, required: true },
    checksum: { type: String, required: true },
    description: { type: String },
    tags: { type: [String], default: [] },
    isCached: { type: Boolean, default: false },
    lastAccessedAt: { type: Date },
  },
  baseSchemaOptions
);

// Compound indexes for efficient queries
documentSchema.index({ userId: 1, type: 1 });
documentSchema.index({ userId: 1, createdAt: -1 });
documentSchema.index({ userId: 1, tags: 1 });

/**
 * Convert document to summary (without sensitive encryption data)
 */
documentSchema.methods.toSummary = function(): IDocumentSummary {
  return {
    id: this._id.toString(),
    type: this.type,
    name: this.name,
    originalName: this.originalName,
    mimeType: this.mimeType,
    size: this.size,
    description: this.description,
    tags: this.tags,
    isCached: this.isCached,
    lastAccessedAt: this.lastAccessedAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

export const DocumentModel = mongoose.model<IDocument>('Document', documentSchema);
export default DocumentModel;

import mongoose, { Schema, Document, Types } from 'mongoose';
import { baseSchemaOptions, encryptedFieldSchema } from './base.schema';

/**
 * Chat Types
 * Requirements: 7.1 - End-to-end encrypted messaging sessions
 */
export type ChatSessionType = 'counselor' | 'peer' | 'group';
export type MessageStatus = 'sent' | 'delivered' | 'read';

/**
 * Chat Session Interface
 * Requirements: 7.1 - E2E encrypted message structure
 */
export interface IChatSession extends Document {
  type: ChatSessionType;
  participants: Types.ObjectId[];
  encryptionKeyId: string;
  isActive: boolean;
  lastMessageAt: Date;
  metadata?: {
    groupId?: Types.ObjectId;
    counselorId?: Types.ObjectId;
    topic?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Message Interface
 * Requirements: 7.1 - E2E encrypted messages
 */
export interface IMessage extends Document {
  sessionId: Types.ObjectId;
  senderId: Types.ObjectId;
  encryptedContent: {
    encrypted: string;
    iv: string;
    salt: string;
    tag: string;
  };
  status: MessageStatus;
  readBy: Types.ObjectId[];
  replyTo?: Types.ObjectId;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Content Report Interface
 * Requirements: 7.4 - Flag content for moderator review
 */
export interface IContentReport extends Document {
  messageId: Types.ObjectId;
  reporterId: Types.ObjectId;
  reason: string;
  description?: string;
  status: 'pending' | 'reviewed' | 'resolved' | 'dismissed';
  reviewedBy?: Types.ObjectId;
  reviewedAt?: Date;
  resolution?: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Chat Session Schema
 */
const chatSessionSchema = new Schema<IChatSession>(
  {
    type: {
      type: String,
      enum: ['counselor', 'peer', 'group'],
      required: true,
      index: true,
    },
    participants: [{ type: Schema.Types.ObjectId, ref: 'User', required: true }],
    encryptionKeyId: { type: String, required: true },
    isActive: { type: Boolean, default: true, index: true },
    lastMessageAt: { type: Date, default: Date.now },
    metadata: {
      groupId: { type: Schema.Types.ObjectId, ref: 'Group' },
      counselorId: { type: Schema.Types.ObjectId, ref: 'User' },
      topic: { type: String },
    },
  },
  baseSchemaOptions
);

// Indexes
chatSessionSchema.index({ participants: 1, isActive: 1 });
chatSessionSchema.index({ 'metadata.groupId': 1 });

/**
 * Message Schema
 */
const messageSchema = new Schema<IMessage>(
  {
    sessionId: { type: Schema.Types.ObjectId, ref: 'ChatSession', required: true, index: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    encryptedContent: { type: encryptedFieldSchema, required: true },
    status: {
      type: String,
      enum: ['sent', 'delivered', 'read'],
      default: 'sent',
    },
    readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    replyTo: { type: Schema.Types.ObjectId, ref: 'Message' },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
  },
  baseSchemaOptions
);

// Indexes
messageSchema.index({ sessionId: 1, createdAt: -1 });
messageSchema.index({ senderId: 1, createdAt: -1 });

/**
 * Content Report Schema
 */
const contentReportSchema = new Schema<IContentReport>(
  {
    messageId: { type: Schema.Types.ObjectId, ref: 'Message', required: true, index: true },
    reporterId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reason: { type: String, required: true },
    description: { type: String },
    status: {
      type: String,
      enum: ['pending', 'reviewed', 'resolved', 'dismissed'],
      default: 'pending',
      index: true,
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    resolution: { type: String },
  },
  baseSchemaOptions
);

// Indexes
contentReportSchema.index({ status: 1, createdAt: -1 });

/**
 * Models
 */
export const ChatSession = mongoose.model<IChatSession>('ChatSession', chatSessionSchema);
export const Message = mongoose.model<IMessage>('Message', messageSchema);
export const ContentReport = mongoose.model<IContentReport>('ContentReport', contentReportSchema);

export default { ChatSession, Message, ContentReport };

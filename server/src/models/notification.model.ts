import mongoose, { Schema, Document, Types } from 'mongoose';

/**
 * Notification Preferences Interface
 * Requirements: 17.3 - Quiet hours and category preferences
 */
export interface INotificationPreferences extends Document {
  userId: Types.ObjectId;
  pushEnabled: boolean;
  smsEnabled: boolean;
  quietHoursStart?: string; // HH:mm format
  quietHoursEnd?: string;
  categories: {
    sos: boolean;
    messages: boolean;
    community: boolean;
    finance: boolean;
    wellness: boolean;
  };
  fcmTokens: string[];
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Notification Log Interface
 * For tracking delivery and retries
 */
export interface INotificationLog extends Document {
  userId: Types.ObjectId;
  type: 'push' | 'sms';
  category: string;
  title: string;
  body: string;
  status: 'pending' | 'sent' | 'delivered' | 'failed';
  retryCount: number;
  lastRetryAt?: Date;
  error?: string;
  sentAt?: Date;
  deliveredAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

// Notification Preferences Schema
const notificationPreferencesSchema = new Schema<INotificationPreferences>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    pushEnabled: { type: Boolean, default: true },
    smsEnabled: { type: Boolean, default: true },
    quietHoursStart: { type: String },
    quietHoursEnd: { type: String },
    categories: {
      sos: { type: Boolean, default: true },
      messages: { type: Boolean, default: true },
      community: { type: Boolean, default: true },
      finance: { type: Boolean, default: true },
      wellness: { type: Boolean, default: true },
    },
    fcmTokens: { type: [String], default: [] },
  },
  { timestamps: true }
);

// Notification Log Schema
const notificationLogSchema = new Schema<INotificationLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['push', 'sms'], required: true },
    category: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'sent', 'delivered', 'failed'],
      default: 'pending',
      index: true,
    },
    retryCount: { type: Number, default: 0 },
    lastRetryAt: { type: Date },
    error: { type: String },
    sentAt: { type: Date },
    deliveredAt: { type: Date },
  },
  { timestamps: true }
);

notificationLogSchema.index({ userId: 1, createdAt: -1 });
notificationLogSchema.index({ status: 1, retryCount: 1 });

export const NotificationPreferences = mongoose.model<INotificationPreferences>(
  'NotificationPreferences',
  notificationPreferencesSchema
);

export const NotificationLog = mongoose.model<INotificationLog>(
  'NotificationLog',
  notificationLogSchema
);

export default { NotificationPreferences, NotificationLog };

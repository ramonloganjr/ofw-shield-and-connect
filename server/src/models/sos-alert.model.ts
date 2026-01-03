import mongoose, { Schema, Document, Types } from 'mongoose';
import { geoLocationSchema } from './base.schema';

/**
 * SOS Alert Status
 */
export type SOSAlertStatus = 'active' | 'cancelled' | 'resolved';

/**
 * Notification channel types
 */
export type NotificationChannel = 'sms' | 'push' | 'email';

/**
 * Recording types
 */
export type RecordingType = 'audio' | 'video';

/**
 * Location history entry
 */
export interface ILocationEntry {
  coordinates: [number, number]; // [longitude, latitude]
  accuracy?: number;
  timestamp: Date;
}

/**
 * Contact notification record
 */
export interface IContactNotification {
  contactId: string;
  contactName: string;
  contactPhone: string;
  channel: NotificationChannel;
  sentAt: Date;
  deliveredAt?: Date;
  failedAt?: Date;
  error?: string;
  retryCount: number;
}

/**
 * Country channel notification (embassy/NGO)
 */
export interface ICountryChannelNotification {
  channelId: string;
  channelName: string;
  channelType: 'embassy' | 'ngo' | 'hotline';
  countryCode: string;
  contactInfo: string;
  notifiedAt?: Date;
  acknowledged?: boolean;
}

/**
 * Emergency recording metadata
 */
export interface IRecordingMetadata {
  id: string;
  type: RecordingType;
  storageKey: string;
  encryptionKeyId: string;
  duration: number;
  size: number;
  startedAt: Date;
  endedAt?: Date;
}


/**
 * SOS Alert Document Interface
 * Requirements: 1.1, 1.2 - Emergency alert with location history and notifications
 */
export interface ISOSAlert extends Document {
  userId: Types.ObjectId;
  status: SOSAlertStatus;
  activatedAt: Date;
  resolvedAt?: Date;
  cancelledAt?: Date;
  gracePeriodEndsAt: Date;
  customMessage?: string;
  
  // Location tracking
  initialLocation: ILocationEntry;
  locationHistory: ILocationEntry[];
  
  // Contact notifications
  notifiedContacts: IContactNotification[];
  
  // Country-specific channels (embassy/NGO)
  countryChannels: ICountryChannelNotification[];
  currentCountry: string;
  
  // Emergency recordings
  recordings: IRecordingMetadata[];
  recordingEnabled: boolean;
  
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Location entry schema
 */
const locationEntrySchema = new Schema<ILocationEntry>(
  {
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (v: number[]) => v.length === 2,
        message: 'Coordinates must be [longitude, latitude]',
      },
    },
    accuracy: { type: Number },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

/**
 * Contact notification schema
 */
const contactNotificationSchema = new Schema<IContactNotification>(
  {
    contactId: { type: String, required: true },
    contactName: { type: String, required: true },
    contactPhone: { type: String, required: true },
    channel: { type: String, enum: ['sms', 'push', 'email'], required: true },
    sentAt: { type: Date, required: true },
    deliveredAt: { type: Date },
    failedAt: { type: Date },
    error: { type: String },
    retryCount: { type: Number, default: 0 },
  },
  { _id: false }
);

/**
 * Country channel notification schema
 */
const countryChannelNotificationSchema = new Schema<ICountryChannelNotification>(
  {
    channelId: { type: String, required: true },
    channelName: { type: String, required: true },
    channelType: { type: String, enum: ['embassy', 'ngo', 'hotline'], required: true },
    countryCode: { type: String, required: true },
    contactInfo: { type: String, required: true },
    notifiedAt: { type: Date },
    acknowledged: { type: Boolean, default: false },
  },
  { _id: false }
);

/**
 * Recording metadata schema
 */
const recordingMetadataSchema = new Schema<IRecordingMetadata>(
  {
    id: { type: String, required: true },
    type: { type: String, enum: ['audio', 'video'], required: true },
    storageKey: { type: String, required: true },
    encryptionKeyId: { type: String, required: true },
    duration: { type: Number, default: 0 },
    size: { type: Number, default: 0 },
    startedAt: { type: Date, required: true },
    endedAt: { type: Date },
  },
  { _id: false }
);


/**
 * SOS Alert Schema
 * Requirements: 1.1, 1.2 - Define alert document with location history and notifications
 */
const sosAlertSchema = new Schema<ISOSAlert>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: {
      type: String,
      enum: ['active', 'cancelled', 'resolved'],
      default: 'active',
      index: true,
    },
    activatedAt: { type: Date, required: true, default: Date.now },
    resolvedAt: { type: Date },
    cancelledAt: { type: Date },
    gracePeriodEndsAt: { type: Date, required: true },
    customMessage: { type: String, maxlength: 500 },
    
    // Location tracking
    initialLocation: { type: locationEntrySchema, required: true },
    locationHistory: { type: [locationEntrySchema], default: [] },
    
    // Contact notifications
    notifiedContacts: { type: [contactNotificationSchema], default: [] },
    
    // Country-specific channels
    countryChannels: { type: [countryChannelNotificationSchema], default: [] },
    currentCountry: { type: String, required: true, index: true },
    
    // Emergency recordings
    recordings: { type: [recordingMetadataSchema], default: [] },
    recordingEnabled: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Indexes for efficient queries
sosAlertSchema.index({ userId: 1, status: 1 });
sosAlertSchema.index({ activatedAt: -1 });
sosAlertSchema.index({ 'initialLocation.coordinates': '2dsphere' });

/**
 * Check if alert is within grace period (can be cancelled)
 */
sosAlertSchema.methods.isWithinGracePeriod = function (): boolean {
  return this.status === 'active' && new Date() < this.gracePeriodEndsAt;
};

/**
 * Check if alert can be cancelled
 */
sosAlertSchema.methods.canBeCancelled = function (): boolean {
  return this.status === 'active' && this.isWithinGracePeriod();
};

export const SOSAlert = mongoose.model<ISOSAlert>('SOSAlert', sosAlertSchema);
export default SOSAlert;

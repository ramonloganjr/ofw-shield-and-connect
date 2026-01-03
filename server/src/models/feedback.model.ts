import mongoose, { Schema, Document, Types } from 'mongoose';
import { baseSchemaOptions } from './base.schema';

/**
 * Feedback Category Types
 * Requirements: 19.1 - Categorize submissions
 */
export type FeedbackCategory = 'bug' | 'feature' | 'improvement' | 'complaint' | 'praise' | 'other';
export type FeedbackStatus = 'pending' | 'in_review' | 'resolved' | 'closed';

/**
 * Feedback Interface
 * Requirements: 19.1 - Categorize and acknowledge submissions
 * Requirements: 19.2 - Capture device and app context
 */
export interface IFeedback extends Document {
  userId: Types.ObjectId;
  category: FeedbackCategory;
  subject: string;
  description: string;
  status: FeedbackStatus;
  deviceInfo?: {
    platform: string;
    osVersion: string;
    appVersion: string;
    deviceModel: string;
  };
  attachments?: string[];
  adminResponse?: string;
  respondedBy?: Types.ObjectId;
  respondedAt?: Date;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Service Rating Interface
 * Requirements: 19.4 - Aggregate ratings for quality monitoring
 */
export interface IServiceRating extends Document {
  userId: Types.ObjectId;
  serviceType: 'counseling' | 'support' | 'resources' | 'app_overall';
  rating: number; // 1-5
  comment?: string;
  createdAt: Date;
  updatedAt: Date;
}

// Feedback Schema
const feedbackSchema = new Schema<IFeedback>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    category: {
      type: String,
      enum: ['bug', 'feature', 'improvement', 'complaint', 'praise', 'other'],
      required: true,
      index: true,
    },
    subject: { type: String, required: true },
    description: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'in_review', 'resolved', 'closed'],
      default: 'pending',
      index: true,
    },
    deviceInfo: {
      platform: { type: String },
      osVersion: { type: String },
      appVersion: { type: String },
      deviceModel: { type: String },
    },
    attachments: { type: [String] },
    adminResponse: { type: String },
    respondedBy: { type: Schema.Types.ObjectId, ref: 'AdminUser' },
    respondedAt: { type: Date },
    resolvedAt: { type: Date },
  },
  baseSchemaOptions
);

feedbackSchema.index({ status: 1, createdAt: -1 });

// Service Rating Schema
const serviceRatingSchema = new Schema<IServiceRating>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    serviceType: {
      type: String,
      enum: ['counseling', 'support', 'resources', 'app_overall'],
      required: true,
      index: true,
    },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String },
  },
  baseSchemaOptions
);

serviceRatingSchema.index({ serviceType: 1, createdAt: -1 });

export const Feedback = mongoose.model<IFeedback>('Feedback', feedbackSchema);
export const ServiceRating = mongoose.model<IServiceRating>('ServiceRating', serviceRatingSchema);

export default { Feedback, ServiceRating };

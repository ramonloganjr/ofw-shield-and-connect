import mongoose, { Schema, Document, Types } from 'mongoose';
import { baseSchemaOptions } from './base.schema';

/**
 * Wellness Content Types
 * Requirements: 6.1 - Culturally relevant materials categorized by type and duration
 */
export type WellnessContentType = 'meditation' | 'exercise' | 'article' | 'video' | 'audio';
export type WellnessCategory = 'stress_relief' | 'anxiety_management' | 'sleep' | 'mindfulness' | 'physical' | 'emotional' | 'social';
export type ContentLanguage = 'en' | 'tl' | 'ceb' | 'ilo' | 'hil' | 'zh' | 'id' | 'vi' | 'th';

/**
 * Wellness Content Interface
 * Requirements: 6.1 - Define content types, categories, languages
 */
export interface IWellnessContent extends Document {
  type: WellnessContentType;
  title: string;
  description: string;
  category: WellnessCategory;
  duration: number; // in minutes
  language: ContentLanguage;
  mediaUrl?: string;
  thumbnailUrl?: string;
  transcript?: string;
  tags: string[];
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  isFeatured: boolean;
  isActive: boolean;
  viewCount: number;
  completionCount: number;
  averageRating: number;
  ratingCount: number;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Activity Completion Log Interface
 * Requirements: 6.3 - Log completions with timestamps
 */
export interface IActivityCompletion extends Document {
  userId: Types.ObjectId;
  contentId: Types.ObjectId;
  completedAt: Date;
  duration: number; // actual time spent in minutes
  rating?: number;
  feedback?: string;
  createdAt: Date;
}

/**
 * Wellness Content Schema
 */
const wellnessContentSchema = new Schema<IWellnessContent>(
  {
    type: {
      type: String,
      enum: ['meditation', 'exercise', 'article', 'video', 'audio'],
      required: true,
      index: true,
    },
    title: { type: String, required: true },
    description: { type: String, required: true },
    category: {
      type: String,
      enum: ['stress_relief', 'anxiety_management', 'sleep', 'mindfulness', 'physical', 'emotional', 'social'],
      required: true,
      index: true,
    },
    duration: { type: Number, required: true }, // in minutes
    language: {
      type: String,
      enum: ['en', 'tl', 'ceb', 'ilo', 'hil', 'zh', 'id', 'vi', 'th'],
      default: 'en',
      index: true,
    },
    mediaUrl: { type: String },
    thumbnailUrl: { type: String },
    transcript: { type: String },
    tags: { type: [String], default: [], index: true },
    difficulty: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced'],
      default: 'beginner',
    },
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
    viewCount: { type: Number, default: 0 },
    completionCount: { type: Number, default: 0 },
    averageRating: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0 },
  },
  baseSchemaOptions
);

// Compound indexes for efficient queries
wellnessContentSchema.index({ category: 1, language: 1, isActive: 1 });
wellnessContentSchema.index({ type: 1, language: 1, isActive: 1 });
wellnessContentSchema.index({ isFeatured: 1, isActive: 1 });

// Text index for search
wellnessContentSchema.index(
  { title: 'text', description: 'text', tags: 'text' },
  { weights: { title: 10, tags: 5, description: 1 } }
);

/**
 * Activity Completion Schema
 */
const activityCompletionSchema = new Schema<IActivityCompletion>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    contentId: { type: Schema.Types.ObjectId, ref: 'WellnessContent', required: true, index: true },
    completedAt: { type: Date, default: Date.now },
    duration: { type: Number, required: true },
    rating: { type: Number, min: 1, max: 5 },
    feedback: { type: String },
  },
  baseSchemaOptions
);

// Compound indexes
activityCompletionSchema.index({ userId: 1, completedAt: -1 });
activityCompletionSchema.index({ userId: 1, contentId: 1 });

/**
 * Wellness Content Model
 */
export const WellnessContent = mongoose.model<IWellnessContent>(
  'WellnessContent',
  wellnessContentSchema
);

/**
 * Activity Completion Model
 */
export const ActivityCompletion = mongoose.model<IActivityCompletion>(
  'ActivityCompletion',
  activityCompletionSchema
);

export default {
  WellnessContent,
  ActivityCompletion,
};

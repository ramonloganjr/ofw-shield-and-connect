import mongoose, { Schema, Document, Types } from 'mongoose';
import { baseSchemaOptions, encryptedFieldSchema } from './base.schema';

/**
 * Assessment Types
 * Requirements: 5.1 - Self-assessment questionnaire for stress, anxiety, and burnout
 */
export type AssessmentType = 'stress' | 'anxiety' | 'burnout' | 'general';
export type RiskLevel = 'low' | 'moderate' | 'high';

/**
 * Question Type
 */
export type QuestionType = 'scale' | 'multiple_choice' | 'yes_no';

/**
 * Assessment Question Interface
 */
export interface IAssessmentQuestion {
  id: string;
  text: string;
  type: QuestionType;
  category: AssessmentType;
  options?: { value: number; label: string }[];
  minValue?: number;
  maxValue?: number;
  weight: number; // Weight for score calculation
}

/**
 * Assessment Response Interface
 */
export interface IAssessmentResponse {
  questionId: string;
  value: number;
}

/**
 * Assessment Scores Interface
 */
export interface IAssessmentScores {
  stress: number;
  anxiety: number;
  burnout: number;
  overall: number;
}

/**
 * Recommendation Interface
 */
export interface IRecommendation {
  type: 'resource' | 'activity' | 'helpline' | 'counselor';
  title: string;
  description: string;
  priority: number;
  resourceId?: string;
}

/**
 * Assessment Result Interface
 * Requirements: 5.1, 5.2 - Calculate scores and provide recommendations
 */
export interface IAssessmentResult extends Document {
  userId: Types.ObjectId;
  assessmentType: AssessmentType;
  responses: IAssessmentResponse[];
  scores: IAssessmentScores;
  riskLevel: RiskLevel;
  recommendations: IRecommendation[];
  encryptedData?: {
    encrypted: string;
    iv: string;
    salt: string;
    tag: string;
  };
  completedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}


/**
 * Questionnaire Template Interface
 */
export interface IQuestionnaireTemplate extends Document {
  name: string;
  description: string;
  type: AssessmentType;
  questions: IAssessmentQuestion[];
  version: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Assessment Question Schema
 */
const assessmentQuestionSchema = new Schema<IAssessmentQuestion>(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
    type: {
      type: String,
      enum: ['scale', 'multiple_choice', 'yes_no'],
      required: true,
    },
    category: {
      type: String,
      enum: ['stress', 'anxiety', 'burnout', 'general'],
      required: true,
    },
    options: [
      {
        value: { type: Number, required: true },
        label: { type: String, required: true },
      },
    ],
    minValue: { type: Number },
    maxValue: { type: Number },
    weight: { type: Number, default: 1 },
  },
  { _id: false }
);

/**
 * Assessment Response Schema
 */
const assessmentResponseSchema = new Schema<IAssessmentResponse>(
  {
    questionId: { type: String, required: true },
    value: { type: Number, required: true },
  },
  { _id: false }
);

/**
 * Assessment Scores Schema
 */
const assessmentScoresSchema = new Schema<IAssessmentScores>(
  {
    stress: { type: Number, required: true, min: 0, max: 100 },
    anxiety: { type: Number, required: true, min: 0, max: 100 },
    burnout: { type: Number, required: true, min: 0, max: 100 },
    overall: { type: Number, required: true, min: 0, max: 100 },
  },
  { _id: false }
);

/**
 * Recommendation Schema
 */
const recommendationSchema = new Schema<IRecommendation>(
  {
    type: {
      type: String,
      enum: ['resource', 'activity', 'helpline', 'counselor'],
      required: true,
    },
    title: { type: String, required: true },
    description: { type: String, required: true },
    priority: { type: Number, default: 0 },
    resourceId: { type: String },
  },
  { _id: false }
);

/**
 * Assessment Result Schema
 * Requirements: 5.5 - Encrypt all mental health information with user-specific keys
 */
const assessmentResultSchema = new Schema<IAssessmentResult>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    assessmentType: {
      type: String,
      enum: ['stress', 'anxiety', 'burnout', 'general'],
      required: true,
    },
    responses: { type: [assessmentResponseSchema], required: true },
    scores: { type: assessmentScoresSchema, required: true },
    riskLevel: {
      type: String,
      enum: ['low', 'moderate', 'high'],
      required: true,
    },
    recommendations: { type: [recommendationSchema], default: [] },
    encryptedData: { type: encryptedFieldSchema },
    completedAt: { type: Date, default: Date.now },
  },
  baseSchemaOptions
);

// Indexes for efficient queries
assessmentResultSchema.index({ userId: 1, completedAt: -1 });
assessmentResultSchema.index({ userId: 1, assessmentType: 1, completedAt: -1 });

/**
 * Questionnaire Template Schema
 */
const questionnaireTemplateSchema = new Schema<IQuestionnaireTemplate>(
  {
    name: { type: String, required: true },
    description: { type: String, required: true },
    type: {
      type: String,
      enum: ['stress', 'anxiety', 'burnout', 'general'],
      required: true,
    },
    questions: { type: [assessmentQuestionSchema], required: true },
    version: { type: Number, default: 1 },
    isActive: { type: Boolean, default: true },
  },
  baseSchemaOptions
);

// Index for active questionnaires
questionnaireTemplateSchema.index({ type: 1, isActive: 1 });

/**
 * Assessment Result Model
 */
export const AssessmentResult = mongoose.model<IAssessmentResult>(
  'AssessmentResult',
  assessmentResultSchema
);

/**
 * Questionnaire Template Model
 */
export const QuestionnaireTemplate = mongoose.model<IQuestionnaireTemplate>(
  'QuestionnaireTemplate',
  questionnaireTemplateSchema
);

export default {
  AssessmentResult,
  QuestionnaireTemplate,
};

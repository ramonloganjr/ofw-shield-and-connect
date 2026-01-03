import mongoose, { Schema, Document } from 'mongoose';
import { baseSchemaOptions } from './base.schema';

/**
 * Resource Types
 * Requirements: 3.1 - Country-specific labor rights, helplines, embassy info, and guides
 */
export type ResourceType = 'labor_right' | 'helpline' | 'embassy' | 'guide' | 'faq';
export type ContentLanguage = 'en' | 'tl' | 'ceb' | 'ilo' | 'hil' | 'zh' | 'id' | 'vi' | 'th';

/**
 * Base Resource Interface
 * Common fields for all resource types
 */
export interface IBaseResource extends Document {
  type: ResourceType;
  countryCode: string;
  title: string;
  description: string;
  content: string;
  language: ContentLanguage;
  tags: string[];
  isActive: boolean;
  priority: number;
  lastUpdated: Date;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Labor Right Interface
 * Requirements: 3.1 - Labor rights specific to each country
 */
export interface ILaborRight extends IBaseResource {
  type: 'labor_right';
  category: 'wages' | 'working_hours' | 'leave' | 'termination' | 'safety' | 'discrimination' | 'other';
  legalReference?: string;
  effectiveDate?: Date;
  expiryDate?: Date;
}

/**
 * Helpline Interface
 * Requirements: 3.1 - Verified helplines for each country
 */
export interface IHelpline extends IBaseResource {
  type: 'helpline';
  phone: string;
  email?: string;
  website?: string;
  operatingHours?: string;
  serviceType: 'emergency' | 'legal' | 'counseling' | 'general' | 'abuse';
  isTollFree: boolean;
  languages: ContentLanguage[];
}

/**
 * Embassy Interface
 * Requirements: 3.1 - Embassy and consulate information
 */
export interface IEmbassy extends IBaseResource {
  type: 'embassy';
  embassyType: 'embassy' | 'consulate' | 'representative_office';
  address: string;
  phone: string;
  emergencyPhone?: string;
  email?: string;
  website?: string;
  operatingHours?: string;
  services: string[];
  coordinates?: {
    latitude: number;
    longitude: number;
  };
}


/**
 * Guide Step Interface
 * Requirements: 3.5 - Sequential instructions for guides
 */
export interface IGuideStep {
  stepNumber: number;
  title: string;
  content: string;
  tips?: string[];
  warnings?: string[];
  resources?: string[]; // References to other resource IDs
}

/**
 * Guide Interface
 * Requirements: 3.5 - Step-by-step guides for reporting abuse, illegal recruitment, etc.
 */
export interface IGuide extends IBaseResource {
  type: 'guide';
  category: 'abuse_reporting' | 'illegal_recruitment' | 'contract_dispute' | 'document_issues' | 'emergency' | 'general';
  steps: IGuideStep[];
  estimatedTime?: number; // in minutes
  difficulty: 'easy' | 'medium' | 'complex';
  relatedResources?: string[]; // References to other resource IDs
}

/**
 * FAQ Interface
 * Requirements: 3.1 - Frequently asked questions
 */
export interface IFAQ extends IBaseResource {
  type: 'faq';
  question: string;
  category: string;
}

/**
 * Union type for all resources
 */
export type IResource = ILaborRight | IHelpline | IEmbassy | IGuide | IFAQ;

/**
 * Guide Step Schema
 */
const guideStepSchema = new Schema<IGuideStep>(
  {
    stepNumber: { type: Number, required: true },
    title: { type: String, required: true },
    content: { type: String, required: true },
    tips: { type: [String], default: [] },
    warnings: { type: [String], default: [] },
    resources: { type: [String], default: [] },
  },
  { _id: false }
);

/**
 * Base Resource Schema
 */
const baseResourceSchema = new Schema(
  {
    type: {
      type: String,
      enum: ['labor_right', 'helpline', 'embassy', 'guide', 'faq'],
      required: true,
      index: true,
    },
    countryCode: { type: String, required: true, index: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    content: { type: String, required: true },
    language: {
      type: String,
      enum: ['en', 'tl', 'ceb', 'ilo', 'hil', 'zh', 'id', 'vi', 'th'],
      default: 'en',
      index: true,
    },
    tags: { type: [String], default: [], index: true },
    isActive: { type: Boolean, default: true, index: true },
    priority: { type: Number, default: 0 },
    lastUpdated: { type: Date, default: Date.now },

    // Labor Right specific fields
    category: { type: String },
    legalReference: { type: String },
    effectiveDate: { type: Date },
    expiryDate: { type: Date },

    // Helpline specific fields
    phone: { type: String },
    email: { type: String },
    website: { type: String },
    operatingHours: { type: String },
    serviceType: { type: String },
    isTollFree: { type: Boolean },
    languages: { type: [String] },

    // Embassy specific fields
    embassyType: { type: String },
    address: { type: String },
    emergencyPhone: { type: String },
    services: { type: [String] },
    coordinates: {
      latitude: { type: Number },
      longitude: { type: Number },
    },

    // Guide specific fields
    steps: { type: [guideStepSchema] },
    estimatedTime: { type: Number },
    difficulty: { type: String },
    relatedResources: { type: [String] },

    // FAQ specific fields
    question: { type: String },
  },
  {
    ...baseSchemaOptions,
    discriminatorKey: 'type',
  }
);

// Compound indexes for efficient queries
baseResourceSchema.index({ countryCode: 1, type: 1, isActive: 1 });
baseResourceSchema.index({ countryCode: 1, language: 1, isActive: 1 });
baseResourceSchema.index({ tags: 1, isActive: 1 });

// Text index for full-text search
baseResourceSchema.index(
  { title: 'text', description: 'text', content: 'text', tags: 'text' },
  { weights: { title: 10, tags: 5, description: 3, content: 1 } }
);

/**
 * Resource Model
 */
export const Resource = mongoose.model<IBaseResource>('Resource', baseResourceSchema);

/**
 * Labor Right Model (discriminator)
 */
export const LaborRight = Resource.discriminator<ILaborRight>(
  'labor_right',
  new Schema({})
);

/**
 * Helpline Model (discriminator)
 */
export const Helpline = Resource.discriminator<IHelpline>(
  'helpline',
  new Schema({})
);

/**
 * Embassy Model (discriminator)
 */
export const Embassy = Resource.discriminator<IEmbassy>(
  'embassy',
  new Schema({})
);

/**
 * Guide Model (discriminator)
 */
export const Guide = Resource.discriminator<IGuide>(
  'guide',
  new Schema({})
);

/**
 * FAQ Model (discriminator)
 */
export const FAQ = Resource.discriminator<IFAQ>(
  'faq',
  new Schema({})
);

export default {
  Resource,
  LaborRight,
  Helpline,
  Embassy,
  Guide,
  FAQ,
};

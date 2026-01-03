import mongoose, { Schema, Document } from 'mongoose';

/**
 * Country Channel Type
 */
export type ChannelType = 'embassy' | 'ngo' | 'hotline';

/**
 * Country Channel Interface
 * Represents emergency contact channels (embassies, NGOs, hotlines) for each country
 * Requirements: 1.2 - Country-appropriate channels for SOS alerts
 */
export interface ICountryChannel extends Document {
  countryCode: string;
  channelType: ChannelType;
  name: string;
  description?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
  operatingHours?: string;
  languages: string[];
  isActive: boolean;
  priority: number;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Country Channel Schema
 */
const countryChannelSchema = new Schema<ICountryChannel>(
  {
    countryCode: { type: String, required: true, index: true },
    channelType: {
      type: String,
      enum: ['embassy', 'ngo', 'hotline'],
      required: true,
    },
    name: { type: String, required: true },
    description: { type: String },
    phone: { type: String },
    email: { type: String },
    website: { type: String },
    address: { type: String },
    operatingHours: { type: String },
    languages: { type: [String], default: ['en'] },
    isActive: { type: Boolean, default: true },
    priority: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Compound index for efficient country-based queries
countryChannelSchema.index({ countryCode: 1, isActive: 1, priority: -1 });

export const CountryChannel = mongoose.model<ICountryChannel>('CountryChannel', countryChannelSchema);
export default CountryChannel;

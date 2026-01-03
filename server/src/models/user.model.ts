import mongoose, { Schema, Document } from 'mongoose';
import { baseSchemaOptions, encryptedFieldSchema, geoLocationSchema } from './base.schema';

export interface ITrustedContact {
  id: string;
  name: string;
  phone: string;
  email?: string;
  relationship: string;
  priority: number;
  notifyOnSOS: boolean;
}

export interface INotificationPreferences {
  pushEnabled: boolean;
  smsEnabled: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  categories: {
    sos: boolean;
    messages: boolean;
    community: boolean;
    finance: boolean;
    wellness: boolean;
  };
}

export interface IPrivacySettings {
  discoveryEnabled: boolean;
  discoveryRadius: number;
  visibleFields: string[];
}

export interface IUserSettings {
  language: string;
  notifications: INotificationPreferences;
  privacy: IPrivacySettings;
}

export interface IUserProfile {
  firstName: string;
  lastName: string;
  displayName: string;
  avatar?: string;
  currentCountry: string;
  homeRegion: string;
  languages: string[];
}

export interface IBiometricCredential {
  credentialId: string;
  publicKey: string;
  counter: number;
  transports?: string[];
  createdAt: Date;
}

export interface IUser extends Document {
  phone: string;
  phoneVerified: boolean;
  pinHash: string;
  biometricEnabled: boolean;
  biometricPublicKey?: string;
  biometricCredentials?: IBiometricCredential[];
  failedLoginAttempts: number;
  lockedUntil?: Date;
  profile: IUserProfile;
  trustedContacts: ITrustedContact[];
  settings: IUserSettings;
  privacyConsent: {
    accepted: boolean;
    version: string;
    timestamp: Date;
  };
  fcmTokens: string[];
  lastLocation?: {
    type: string;
    coordinates: number[];
    accuracy?: number;
    timestamp: Date;
  };
  createdAt: Date;
  updatedAt: Date;
}

const trustedContactSchema = new Schema<ITrustedContact>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String },
    relationship: { type: String, required: true },
    priority: { type: Number, default: 0 },
    notifyOnSOS: { type: Boolean, default: true },
  },
  { _id: false }
);

const notificationPreferencesSchema = new Schema(
  {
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
  },
  { _id: false }
);

const privacySettingsSchema = new Schema(
  {
    discoveryEnabled: { type: Boolean, default: false },
    discoveryRadius: { type: Number, default: 50 },
    visibleFields: { type: [String], default: ['displayName', 'currentCountry'] },
  },
  { _id: false }
);


const userSettingsSchema = new Schema(
  {
    language: { type: String, default: 'en' },
    notifications: { type: notificationPreferencesSchema, default: () => ({}) },
    privacy: { type: privacySettingsSchema, default: () => ({}) },
  },
  { _id: false }
);

const userProfileSchema = new Schema(
  {
    firstName: { type: String, default: '' },
    lastName: { type: String, default: '' },
    displayName: { type: String, default: '' },
    avatar: { type: String },
    currentCountry: { type: String, default: '' },
    homeRegion: { type: String, default: '' },
    languages: { type: [String], default: ['en'] },
  },
  { _id: false }
);

const biometricCredentialSchema = new Schema(
  {
    credentialId: { type: String, required: true },
    publicKey: { type: String, required: true },
    counter: { type: Number, default: 0 },
    transports: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userSchema = new Schema(
  {
    phone: { type: String, required: true, unique: true, index: true },
    phoneVerified: { type: Boolean, default: false },
    pinHash: { type: String, required: true },
    biometricEnabled: { type: Boolean, default: false },
    biometricPublicKey: { type: String },
    biometricCredentials: { type: [biometricCredentialSchema], default: [] },
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date },
    profile: { type: userProfileSchema, default: () => ({}) },
    trustedContacts: { type: [trustedContactSchema], default: [] },
    settings: { type: userSettingsSchema, default: () => ({}) },
    privacyConsent: {
      accepted: { type: Boolean, default: false },
      version: { type: String, default: '1.0' },
      timestamp: { type: Date },
    },
    fcmTokens: { type: [String], default: [] },
    lastLocation: geoLocationSchema,
  },
  { timestamps: true }
);

// Indexes
userSchema.index({ 'lastLocation.coordinates': '2dsphere' });
userSchema.index({ 'profile.currentCountry': 1 });

export const User = mongoose.model<IUser>('User', userSchema);
export default User;

import mongoose, { Schema, Document, Types } from 'mongoose';
import { baseSchemaOptions } from './base.schema';

/**
 * Admin Role Types
 * Requirements: 18.1 - Admin authentication
 */
export type AdminRole = 'super_admin' | 'admin' | 'moderator' | 'support';

/**
 * Admin User Interface
 * Requirements: 18.1 - Multi-factor authentication
 */
export interface IAdminUser extends Document {
  email: string;
  passwordHash: string;
  role: AdminRole;
  name: string;
  mfaEnabled: boolean;
  mfaSecret?: string;
  mfaBackupCodes?: string[];
  isActive: boolean;
  lastLoginAt?: Date;
  failedLoginAttempts: number;
  lockedUntil?: Date;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Audit Log Interface
 * Requirements: 18.5 - Log all admin actions
 */
export interface IAuditLog extends Document {
  adminId: Types.ObjectId;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  timestamp: Date;
  createdAt: Date;
}

/**
 * Analytics Snapshot Interface
 * Requirements: 18.2 - User engagement metrics, SOS statistics
 */
export interface IAnalyticsSnapshot extends Document {
  date: Date;
  metrics: {
    totalUsers: number;
    activeUsers: number;
    newUsers: number;
    sosAlerts: number;
    documentsUploaded: number;
    messagesExchanged: number;
    assessmentsCompleted: number;
    resourceViews: number;
  };
  createdAt: Date;
}

// Admin User Schema
const adminUserSchema = new Schema<IAdminUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['super_admin', 'admin', 'moderator', 'support'],
      default: 'support',
    },
    name: { type: String, required: true },
    mfaEnabled: { type: Boolean, default: false },
    mfaSecret: { type: String },
    mfaBackupCodes: { type: [String] },
    isActive: { type: Boolean, default: true, index: true },
    lastLoginAt: { type: Date },
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date },
  },
  baseSchemaOptions
);

// Audit Log Schema
const auditLogSchema = new Schema<IAuditLog>(
  {
    adminId: { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true, index: true },
    action: { type: String, required: true, index: true },
    resourceType: { type: String, required: true },
    resourceId: { type: String },
    details: { type: Schema.Types.Mixed },
    ipAddress: { type: String },
    userAgent: { type: String },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  baseSchemaOptions
);

auditLogSchema.index({ adminId: 1, timestamp: -1 });
auditLogSchema.index({ action: 1, timestamp: -1 });

// Analytics Snapshot Schema
const analyticsSnapshotSchema = new Schema<IAnalyticsSnapshot>(
  {
    date: { type: Date, required: true, unique: true },
    metrics: {
      totalUsers: { type: Number, default: 0 },
      activeUsers: { type: Number, default: 0 },
      newUsers: { type: Number, default: 0 },
      sosAlerts: { type: Number, default: 0 },
      documentsUploaded: { type: Number, default: 0 },
      messagesExchanged: { type: Number, default: 0 },
      assessmentsCompleted: { type: Number, default: 0 },
      resourceViews: { type: Number, default: 0 },
    },
  },
  baseSchemaOptions
);

export const AdminUser = mongoose.model<IAdminUser>('AdminUser', adminUserSchema);
export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
export const AnalyticsSnapshot = mongoose.model<IAnalyticsSnapshot>('AnalyticsSnapshot', analyticsSnapshotSchema);

export default { AdminUser, AuditLog, AnalyticsSnapshot };

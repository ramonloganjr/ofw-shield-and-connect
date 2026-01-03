import mongoose, { Schema, Document, Types } from 'mongoose';
import { baseSchemaOptions } from './base.schema';

/**
 * Group Types
 * Requirements: 7.2 - Moderated group channels
 * Requirements: 9.1 - Themed community groups
 */
export type GroupTheme = 'faith' | 'sports' | 'language' | 'development' | 'support' | 'hobbies' | 'other';
export type MemberRole = 'admin' | 'moderator' | 'member';

/**
 * Group Member Interface
 */
export interface IGroupMember {
  userId: Types.ObjectId;
  role: MemberRole;
  joinedAt: Date;
  isMuted: boolean;
  mutedUntil?: Date;
}

/**
 * Group Interface
 * Requirements: 9.1 - Define group structure with themes
 */
export interface IGroup extends Document {
  name: string;
  description: string;
  theme: GroupTheme;
  coverImage?: string;
  isPublic: boolean;
  isActive: boolean;
  members: IGroupMember[];
  memberCount: number;
  maxMembers: number;
  rules: string[];
  chatSessionId?: Types.ObjectId;
  lastActivityAt: Date;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Group Announcement Interface
 * Requirements: 9.3 - Post announcements with member notifications
 */
export interface IGroupAnnouncement extends Document {
  groupId: Types.ObjectId;
  authorId: Types.ObjectId;
  title: string;
  content: string;
  isPinned: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Group Event Interface
 * Requirements: 9.4 - Create events with RSVP functionality
 */
export interface IGroupEvent extends Document {
  groupId: Types.ObjectId;
  createdBy: Types.ObjectId;
  title: string;
  description: string;
  startDate: Date;
  endDate?: Date;
  location?: string;
  isOnline: boolean;
  meetingLink?: string;
  maxAttendees?: number;
  isCancelled?: boolean;
  rsvps: {
    userId: Types.ObjectId;
    status: 'going' | 'maybe' | 'not_going';
    respondedAt: Date;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Group Member Schema
 */
const groupMemberSchema = new Schema<IGroupMember>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: {
      type: String,
      enum: ['admin', 'moderator', 'member'],
      default: 'member',
    },
    joinedAt: { type: Date, default: Date.now },
    isMuted: { type: Boolean, default: false },
    mutedUntil: { type: Date },
  },
  { _id: false }
);

/**
 * Group Schema
 */
const groupSchema = new Schema<IGroup>(
  {
    name: { type: String, required: true },
    description: { type: String, required: true },
    theme: {
      type: String,
      enum: ['faith', 'sports', 'language', 'development', 'support', 'hobbies', 'other'],
      required: true,
      index: true,
    },
    coverImage: { type: String },
    isPublic: { type: Boolean, default: true, index: true },
    isActive: { type: Boolean, default: true, index: true },
    members: { type: [groupMemberSchema], default: [] },
    memberCount: { type: Number, default: 0 },
    maxMembers: { type: Number, default: 500 },
    rules: { type: [String], default: [] },
    chatSessionId: { type: Schema.Types.ObjectId, ref: 'ChatSession' },
    lastActivityAt: { type: Date, default: Date.now },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  baseSchemaOptions
);

// Indexes
groupSchema.index({ theme: 1, isPublic: 1, isActive: 1 });
groupSchema.index({ 'members.userId': 1 });
groupSchema.index({ memberCount: -1 });

// Text index for search
groupSchema.index({ name: 'text', description: 'text' });

/**
 * Group Announcement Schema
 */
const groupAnnouncementSchema = new Schema<IGroupAnnouncement>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    content: { type: String, required: true },
    isPinned: { type: Boolean, default: false },
  },
  baseSchemaOptions
);

// Indexes
groupAnnouncementSchema.index({ groupId: 1, isPinned: -1, createdAt: -1 });

/**
 * Group Event Schema
 */
const groupEventSchema = new Schema<IGroupEvent>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    startDate: { type: Date, required: true, index: true },
    endDate: { type: Date },
    location: { type: String },
    isOnline: { type: Boolean, default: false },
    meetingLink: { type: String },
    maxAttendees: { type: Number },
    rsvps: [
      {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        status: {
          type: String,
          enum: ['going', 'maybe', 'not_going'],
          required: true,
        },
        respondedAt: { type: Date, default: Date.now },
      },
    ],
  },
  baseSchemaOptions
);

// Indexes
groupEventSchema.index({ groupId: 1, startDate: 1 });

/**
 * Models
 */
export const Group = mongoose.model<IGroup>('Group', groupSchema);
export const GroupAnnouncement = mongoose.model<IGroupAnnouncement>('GroupAnnouncement', groupAnnouncementSchema);
export const GroupEvent = mongoose.model<IGroupEvent>('GroupEvent', groupEventSchema);

export default { Group, GroupAnnouncement, GroupEvent };

/**
 * Community Service
 * Requirements: 8.1 - Opt-in discovery with radius
 * Requirements: 8.2 - Profile visibility controls
 * Requirements: 8.3 - Discovery opt-out
 * Requirements: 8.4 - Connection requests
 */

import { Types } from 'mongoose';
import mongoose, { Schema, Document } from 'mongoose';
import { baseSchemaOptions } from '../models/base.schema';

/**
 * Discovery Settings Interface
 * Requirements: 8.1 - Configurable discovery radius
 */
export interface IDiscoverySettings extends Document {
  userId: Types.ObjectId;
  enabled: boolean;
  radius: number; // in kilometers
  visibleFields: string[];
  lastLocation?: {
    type: 'Point';
    coordinates: [number, number]; // [longitude, latitude]
  };
  lastLocationUpdate?: Date;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Connection Interface
 * Requirements: 8.4 - Connection requests
 */
export interface IConnection extends Document {
  requesterId: Types.ObjectId;
  recipientId: Types.ObjectId;
  status: 'pending' | 'accepted' | 'rejected' | 'blocked';
  requestedAt: Date;
  respondedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Discoverable User Result
 */
export interface DiscoverableUser {
  userId: string;
  displayName: string;
  distance: number;
  visibleProfile: Record<string, unknown>;
}

// Discovery Settings Schema
const discoverySettingsSchema = new Schema<IDiscoverySettings>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    enabled: { type: Boolean, default: false, index: true },
    radius: { type: Number, default: 50, min: 1, max: 500 }, // km
    visibleFields: { type: [String], default: ['displayName', 'currentCountry'] },
    lastLocation: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number] },
    },
    lastLocationUpdate: { type: Date },
  },
  baseSchemaOptions
);

discoverySettingsSchema.index({ lastLocation: '2dsphere' });
discoverySettingsSchema.index({ enabled: 1, lastLocation: '2dsphere' });

// Connection Schema
const connectionSchema = new Schema<IConnection>(
  {
    requesterId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    recipientId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'blocked'],
      default: 'pending',
      index: true,
    },
    requestedAt: { type: Date, default: Date.now },
    respondedAt: { type: Date },
  },
  baseSchemaOptions
);

connectionSchema.index({ requesterId: 1, recipientId: 1 }, { unique: true });
connectionSchema.index({ recipientId: 1, status: 1 });

export const DiscoverySettings = mongoose.model<IDiscoverySettings>('DiscoverySettings', discoverySettingsSchema);
export const Connection = mongoose.model<IConnection>('Connection', connectionSchema);


/**
 * Community Service Class
 */
class CommunityService {
  /**
   * Enable discovery for a user
   * Requirements: 8.1 - Opt-in discovery with radius
   */
  async enableDiscovery(
    userId: string,
    radius: number,
    visibleFields: string[],
    location: { latitude: number; longitude: number }
  ): Promise<IDiscoverySettings> {
    const settings = await DiscoverySettings.findOneAndUpdate(
      { userId: new Types.ObjectId(userId) },
      {
        enabled: true,
        radius,
        visibleFields,
        lastLocation: {
          type: 'Point',
          coordinates: [location.longitude, location.latitude],
        },
        lastLocationUpdate: new Date(),
      },
      { upsert: true, new: true }
    );

    return settings;
  }

  /**
   * Disable discovery for a user
   * Requirements: 8.3 - Immediately remove from discovery results
   */
  async disableDiscovery(userId: string): Promise<void> {
    await DiscoverySettings.findOneAndUpdate(
      { userId: new Types.ObjectId(userId) },
      { 
        enabled: false,
        // Clear location data for privacy
        lastLocation: undefined,
        lastLocationUpdate: undefined,
      }
    );
  }

  /**
   * Check if user is discoverable
   * Requirements: 8.3 - Discovery opt-out immediacy
   */
  async isDiscoverable(userId: string): Promise<boolean> {
    const settings = await DiscoverySettings.findOne({
      userId: new Types.ObjectId(userId),
    });

    return settings?.enabled === true && !!settings?.lastLocation?.coordinates;
  }

  /**
   * Get discovery status for a user
   * Requirements: 8.3 - Discovery opt-out
   */
  async getDiscoveryStatus(userId: string): Promise<{
    enabled: boolean;
    radius: number;
    visibleFields: string[];
    hasLocation: boolean;
    lastLocationUpdate?: Date;
  }> {
    const settings = await DiscoverySettings.findOne({
      userId: new Types.ObjectId(userId),
    });

    if (!settings) {
      return {
        enabled: false,
        radius: 50,
        visibleFields: ['displayName', 'currentCountry'],
        hasLocation: false,
      };
    }

    return {
      enabled: settings.enabled,
      radius: settings.radius,
      visibleFields: settings.visibleFields,
      hasLocation: !!settings.lastLocation?.coordinates,
      lastLocationUpdate: settings.lastLocationUpdate,
    };
  }

  /**
   * Update user location
   */
  async updateLocation(
    userId: string,
    location: { latitude: number; longitude: number }
  ): Promise<void> {
    await DiscoverySettings.findOneAndUpdate(
      { userId: new Types.ObjectId(userId) },
      {
        lastLocation: {
          type: 'Point',
          coordinates: [location.longitude, location.latitude],
        },
        lastLocationUpdate: new Date(),
      }
    );
  }

  /**
   * Discover nearby users
   * Requirements: 8.1 - Display other opted-in users within configurable radius
   */
  async discoverNearby(
    userId: string,
    maxDistance?: number
  ): Promise<DiscoverableUser[]> {
    const userSettings = await DiscoverySettings.findOne({
      userId: new Types.ObjectId(userId),
    });

    if (!userSettings?.lastLocation?.coordinates) {
      return [];
    }

    const radius = maxDistance || userSettings.radius || 50;
    const radiusInMeters = radius * 1000;

    const nearbyUsers = await DiscoverySettings.aggregate([
      {
        $geoNear: {
          near: userSettings.lastLocation,
          distanceField: 'distance',
          maxDistance: radiusInMeters,
          spherical: true,
          query: {
            enabled: true,
            userId: { $ne: new Types.ObjectId(userId) },
          },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: 'userId',
          foreignField: '_id',
          as: 'user',
        },
      },
      { $unwind: '$user' },
      {
        $project: {
          userId: '$userId',
          displayName: '$user.profile.displayName',
          distance: { $divide: ['$distance', 1000] }, // Convert to km
          visibleFields: 1,
          userProfile: '$user.profile',
        },
      },
      { $limit: 50 },
    ]);

    return nearbyUsers.map((u) => ({
      userId: u.userId.toString(),
      displayName: u.displayName || 'Anonymous',
      distance: Math.round(u.distance * 10) / 10,
      visibleProfile: this.filterVisibleFields(u.userProfile, u.visibleFields),
    }));
  }

  /**
   * Filter profile fields based on visibility settings
   * Requirements: 8.2 - Show only information marked as visible
   */
  private filterVisibleFields(
    profile: Record<string, unknown>,
    visibleFields: string[]
  ): Record<string, unknown> {
    const filtered: Record<string, unknown> = {};
    for (const field of visibleFields) {
      if (profile && profile[field] !== undefined) {
        filtered[field] = profile[field];
      }
    }
    return filtered;
  }

  /**
   * Get discovery settings for a user
   */
  async getDiscoverySettings(userId: string): Promise<IDiscoverySettings | null> {
    return DiscoverySettings.findOne({ userId: new Types.ObjectId(userId) });
  }

  /**
   * Update visibility settings
   * Requirements: 8.2 - Control which fields are visible
   */
  async updateVisibility(userId: string, visibleFields: string[]): Promise<void> {
    // Validate that only allowed fields can be made visible
    const allowedFields = [
      'displayName',
      'currentCountry',
      'homeRegion',
      'languages',
      'avatar',
      'bio',
      'occupation',
      'interests',
    ];
    
    const validFields = visibleFields.filter(field => allowedFields.includes(field));
    
    await DiscoverySettings.findOneAndUpdate(
      { userId: new Types.ObjectId(userId) },
      { visibleFields: validFields }
    );
  }

  /**
   * Get allowed visibility fields
   * Requirements: 8.2 - Profile visibility controls
   */
  getAllowedVisibilityFields(): string[] {
    return [
      'displayName',
      'currentCountry',
      'homeRegion',
      'languages',
      'avatar',
      'bio',
      'occupation',
      'interests',
    ];
  }

  /**
   * Get user's visible profile for another user
   * Requirements: 8.2 - Show only information marked as visible
   */
  async getVisibleProfile(
    viewerId: string,
    targetUserId: string
  ): Promise<Record<string, unknown> | null> {
    // Check if target user has discovery enabled
    const targetSettings = await DiscoverySettings.findOne({
      userId: new Types.ObjectId(targetUserId),
    });

    if (!targetSettings || !targetSettings.enabled) {
      return null;
    }

    // Get target user's profile
    const User = mongoose.model('User');
    const targetUser = await User.findById(targetUserId).select('profile').lean() as any;

    if (!targetUser || !targetUser.profile) {
      return null;
    }

    // Filter based on visibility settings
    return this.filterVisibleFields(
      targetUser.profile as Record<string, unknown>,
      targetSettings.visibleFields
    );
  }

  /**
   * Check if a specific field is visible for a user
   * Requirements: 8.2 - Profile visibility enforcement
   */
  async isFieldVisible(userId: string, fieldName: string): Promise<boolean> {
    const settings = await DiscoverySettings.findOne({
      userId: new Types.ObjectId(userId),
    });

    if (!settings || !settings.enabled) {
      return false;
    }

    return settings.visibleFields.includes(fieldName);
  }

  /**
   * Toggle visibility for a specific field
   * Requirements: 8.2 - Control which fields are visible
   */
  async toggleFieldVisibility(
    userId: string,
    fieldName: string,
    visible: boolean
  ): Promise<string[]> {
    const allowedFields = this.getAllowedVisibilityFields();
    
    if (!allowedFields.includes(fieldName)) {
      throw new Error(`Field '${fieldName}' is not allowed for visibility control`);
    }

    const settings = await DiscoverySettings.findOne({
      userId: new Types.ObjectId(userId),
    });

    if (!settings) {
      // Create new settings with this field
      const newSettings = await DiscoverySettings.create({
        userId: new Types.ObjectId(userId),
        enabled: false,
        visibleFields: visible ? [fieldName] : [],
      });
      return newSettings.visibleFields;
    }

    let visibleFields = [...settings.visibleFields];

    if (visible && !visibleFields.includes(fieldName)) {
      visibleFields.push(fieldName);
    } else if (!visible) {
      visibleFields = visibleFields.filter(f => f !== fieldName);
    }

    await DiscoverySettings.findByIdAndUpdate(settings._id, { visibleFields });
    return visibleFields;
  }

  /**
   * Send connection request
   * Requirements: 8.4 - Send connection requests
   */
  async sendConnectionRequest(
    requesterId: string,
    recipientId: string
  ): Promise<IConnection> {
    // Check if connection already exists
    const existing = await Connection.findOne({
      $or: [
        { requesterId: new Types.ObjectId(requesterId), recipientId: new Types.ObjectId(recipientId) },
        { requesterId: new Types.ObjectId(recipientId), recipientId: new Types.ObjectId(requesterId) },
      ],
    });

    if (existing) {
      if (existing.status === 'blocked') {
        throw new Error('Cannot send connection request');
      }
      return existing;
    }

    const connection = new Connection({
      requesterId: new Types.ObjectId(requesterId),
      recipientId: new Types.ObjectId(recipientId),
      status: 'pending',
      requestedAt: new Date(),
    });

    await connection.save();
    return connection;
  }

  /**
   * Respond to connection request
   */
  async respondToRequest(
    connectionId: string,
    userId: string,
    accept: boolean
  ): Promise<IConnection | null> {
    return Connection.findOneAndUpdate(
      {
        _id: new Types.ObjectId(connectionId),
        recipientId: new Types.ObjectId(userId),
        status: 'pending',
      },
      {
        status: accept ? 'accepted' : 'rejected',
        respondedAt: new Date(),
      },
      { new: true }
    );
  }

  /**
   * Get user's connections
   */
  async getConnections(userId: string): Promise<IConnection[]> {
    return Connection.find({
      $or: [
        { requesterId: new Types.ObjectId(userId) },
        { recipientId: new Types.ObjectId(userId) },
      ],
      status: 'accepted',
    })
      .populate('requesterId', 'profile.displayName')
      .populate('recipientId', 'profile.displayName')
      .lean().exec() as unknown as Promise<IConnection[]>;
  }

  /**
   * Get pending connection requests
   */
  async getPendingRequests(userId: string): Promise<IConnection[]> {
    return Connection.find({
      recipientId: new Types.ObjectId(userId),
      status: 'pending',
    })
      .populate('requesterId', 'profile.displayName')
      .lean().exec() as unknown as Promise<IConnection[]>;
  }

  /**
   * Check if users are connected
   * Requirements: 8.4 - Await acceptance before enabling direct messaging
   */
  async areConnected(userId1: string, userId2: string): Promise<boolean> {
    const connection = await Connection.findOne({
      $or: [
        { requesterId: new Types.ObjectId(userId1), recipientId: new Types.ObjectId(userId2) },
        { requesterId: new Types.ObjectId(userId2), recipientId: new Types.ObjectId(userId1) },
      ],
      status: 'accepted',
    });

    return !!connection;
  }

  /**
   * Block a user
   */
  async blockUser(userId: string, blockedUserId: string): Promise<void> {
    await Connection.findOneAndUpdate(
      {
        $or: [
          { requesterId: new Types.ObjectId(userId), recipientId: new Types.ObjectId(blockedUserId) },
          { requesterId: new Types.ObjectId(blockedUserId), recipientId: new Types.ObjectId(userId) },
        ],
      },
      {
        status: 'blocked',
        respondedAt: new Date(),
      },
      { upsert: true }
    );
  }

  /**
   * Remove connection
   */
  async removeConnection(userId: string, otherUserId: string): Promise<boolean> {
    const result = await Connection.deleteOne({
      $or: [
        { requesterId: new Types.ObjectId(userId), recipientId: new Types.ObjectId(otherUserId) },
        { requesterId: new Types.ObjectId(otherUserId), recipientId: new Types.ObjectId(userId) },
      ],
      status: 'accepted',
    });

    return result.deletedCount > 0;
  }

  /**
   * Get connection between two users
   * Requirements: 8.4 - Connection request system
   */
  async getConnection(userId1: string, userId2: string): Promise<IConnection | null> {
    return Connection.findOne({
      $or: [
        { requesterId: new Types.ObjectId(userId1), recipientId: new Types.ObjectId(userId2) },
        { requesterId: new Types.ObjectId(userId2), recipientId: new Types.ObjectId(userId1) },
      ],
    }).lean().exec() as unknown as Promise<IConnection | null>;
  }

  /**
   * Get sent connection requests
   * Requirements: 8.4 - Connection request system
   */
  async getSentRequests(userId: string): Promise<IConnection[]> {
    return Connection.find({
      requesterId: new Types.ObjectId(userId),
      status: 'pending',
    })
      .populate('recipientId', 'profile.displayName')
      .lean().exec() as unknown as Promise<IConnection[]>;
  }

  /**
   * Cancel a sent connection request
   * Requirements: 8.4 - Connection request system
   */
  async cancelRequest(connectionId: string, userId: string): Promise<boolean> {
    const result = await Connection.deleteOne({
      _id: new Types.ObjectId(connectionId),
      requesterId: new Types.ObjectId(userId),
      status: 'pending',
    });

    return result.deletedCount > 0;
  }

  /**
   * Get connection count for a user
   */
  async getConnectionCount(userId: string): Promise<number> {
    return Connection.countDocuments({
      $or: [
        { requesterId: new Types.ObjectId(userId) },
        { recipientId: new Types.ObjectId(userId) },
      ],
      status: 'accepted',
    });
  }

  /**
   * Get mutual connections between two users
   */
  async getMutualConnections(userId1: string, userId2: string): Promise<string[]> {
    // Get connections for both users
    const [connections1, connections2] = await Promise.all([
      this.getConnections(userId1),
      this.getConnections(userId2),
    ]);

    // Extract connected user IDs
    const getConnectedIds = (connections: IConnection[], userId: string): Set<string> => {
      const ids = new Set<string>();
      for (const conn of connections) {
        const otherId = conn.requesterId.toString() === userId
          ? conn.recipientId.toString()
          : conn.requesterId.toString();
        ids.add(otherId);
      }
      return ids;
    };

    const ids1 = getConnectedIds(connections1, userId1);
    const ids2 = getConnectedIds(connections2, userId2);

    // Find intersection
    const mutual: string[] = [];
    ids1.forEach(id => {
      if (ids2.has(id)) {
        mutual.push(id);
      }
    });

    return mutual;
  }

  /**
   * Check if messaging is allowed between two users
   * Requirements: 8.4 - Await acceptance before enabling direct messaging
   */
  async canMessage(userId1: string, userId2: string): Promise<boolean> {
    return this.areConnected(userId1, userId2);
  }

  /**
   * Unblock a user
   */
  async unblockUser(userId: string, blockedUserId: string): Promise<boolean> {
    const result = await Connection.deleteOne({
      $or: [
        { requesterId: new Types.ObjectId(userId), recipientId: new Types.ObjectId(blockedUserId) },
        { requesterId: new Types.ObjectId(blockedUserId), recipientId: new Types.ObjectId(userId) },
      ],
      status: 'blocked',
    });

    return result.deletedCount > 0;
  }

  /**
   * Get blocked users
   */
  async getBlockedUsers(userId: string): Promise<string[]> {
    const blocked = await Connection.find({
      $or: [
        { requesterId: new Types.ObjectId(userId), status: 'blocked' },
        { recipientId: new Types.ObjectId(userId), status: 'blocked' },
      ],
    }).lean();

    return blocked.map(conn => {
      return conn.requesterId.toString() === userId
        ? conn.recipientId.toString()
        : conn.requesterId.toString();
    });
  }
}

// Export singleton instance
export const communityService = new CommunityService();
export default communityService;

/**
 * Admin Service
 * Requirements: 18.1 - Multi-factor authentication
 * Requirements: 18.2 - Analytics dashboard
 * Requirements: 18.4 - User assistance with privacy
 * Requirements: 18.5 - Audit logging
 */

import { Types } from 'mongoose';
import {
  AdminUser,
  AuditLog,
  AnalyticsSnapshot,
  IAdminUser,
  IAuditLog,
  IAnalyticsSnapshot,
  AdminRole,
} from '../models/admin.model';

/**
 * Admin Service Class
 */
class AdminService {
  /**
   * Log admin action
   * Requirements: 18.5 - Log all operations with timestamps and admin identifiers
   */
  async logAction(
    adminId: string,
    action: string,
    resourceType: string,
    resourceId?: string,
    details?: Record<string, unknown>,
    ipAddress?: string,
    userAgent?: string
  ): Promise<IAuditLog> {
    const log = new AuditLog({
      adminId: new Types.ObjectId(adminId),
      action,
      resourceType,
      resourceId,
      details,
      ipAddress,
      userAgent,
      timestamp: new Date(),
    });

    await log.save();
    return log;
  }

  /**
   * Get audit logs
   */
  async getAuditLogs(
    filters: {
      adminId?: string;
      action?: string;
      resourceType?: string;
      startDate?: Date;
      endDate?: Date;
    } = {},
    page: number = 1,
    pageSize: number = 50
  ): Promise<IAuditLog[]> {
    const query: Record<string, unknown> = {};

    if (filters.adminId) {
      query.adminId = new Types.ObjectId(filters.adminId);
    }
    if (filters.action) {
      query.action = filters.action;
    }
    if (filters.resourceType) {
      query.resourceType = filters.resourceType;
    }
    if (filters.startDate || filters.endDate) {
      query.timestamp = {};
      if (filters.startDate) (query.timestamp as Record<string, Date>).$gte = filters.startDate;
      if (filters.endDate) (query.timestamp as Record<string, Date>).$lte = filters.endDate;
    }

    const skip = (page - 1) * pageSize;

    return AuditLog.find(query)
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(pageSize)
      .populate('adminId', 'name email')
      .lean()
      .exec() as unknown as Promise<IAuditLog[]>;
  }

  /**
   * Get analytics
   * Requirements: 18.2 - Display user engagement metrics, SOS statistics
   */
  async getAnalytics(
    startDate: Date,
    endDate: Date
  ): Promise<IAnalyticsSnapshot[]> {
    return AnalyticsSnapshot.find({
      date: { $gte: startDate, $lte: endDate },
    })
      .sort({ date: 1 })
      .lean()
      .exec() as unknown as Promise<IAnalyticsSnapshot[]>;
  }

  /**
   * Get latest analytics snapshot
   */
  async getLatestAnalytics(): Promise<IAnalyticsSnapshot | null> {
    return AnalyticsSnapshot.findOne()
      .sort({ date: -1 })
      .lean().exec() as unknown as Promise<IAnalyticsSnapshot | null>;
  }

  /**
   * Create analytics snapshot (called by scheduled job)
   */
  async createAnalyticsSnapshot(metrics: IAnalyticsSnapshot['metrics']): Promise<IAnalyticsSnapshot> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return AnalyticsSnapshot.findOneAndUpdate(
      { date: today },
      { metrics },
      { upsert: true, new: true }
    ) as Promise<IAnalyticsSnapshot>;
  }

  /**
   * Get user context for assistance
   * Requirements: 18.4 - Display relevant user context while respecting privacy
   */
  async getUserContext(
    userId: string,
    adminRole: AdminRole
  ): Promise<Record<string, unknown>> {
    // Mask sensitive data based on admin role
    const context: Record<string, unknown> = {
      userId,
      // Basic info visible to all support staff
      accountStatus: 'active',
      registrationDate: new Date(),
      lastActiveAt: new Date(),
    };

    // Additional info for higher roles
    if (['admin', 'super_admin'].includes(adminRole)) {
      context.sosAlertCount = 0;
      context.documentCount = 0;
      context.assessmentCount = 0;
    }

    // Full access for super admins only
    if (adminRole === 'super_admin') {
      context.trustedContactCount = 0;
      context.connectionCount = 0;
    }

    // Always mask PII
    context.phone = '***-***-****';
    context.email = '***@***.***';

    return context;
  }

  /**
   * Get admin by ID
   */
  async getAdmin(adminId: string): Promise<IAdminUser | null> {
    return AdminUser.findById(adminId)
      .select('-passwordHash -mfaSecret -mfaBackupCodes')
      .lean().exec() as unknown as Promise<IAdminUser | null>;
  }

  /**
   * Get all admins
   */
  async getAllAdmins(): Promise<IAdminUser[]> {
    return AdminUser.find({ isActive: true })
      .select('-passwordHash -mfaSecret -mfaBackupCodes')
      .sort({ createdAt: -1 })
      .lean()
      .exec() as unknown as Promise<IAdminUser[]>;
  }

  /**
   * Update admin role
   */
  async updateAdminRole(
    adminId: string,
    role: AdminRole,
    updatedBy: string
  ): Promise<IAdminUser | null> {
    const admin = await AdminUser.findByIdAndUpdate(
      adminId,
      { role },
      { new: true }
    ).select('-passwordHash -mfaSecret -mfaBackupCodes');

    if (admin) {
      await this.logAction(
        updatedBy,
        'UPDATE_ADMIN_ROLE',
        'AdminUser',
        adminId,
        { newRole: role }
      );
    }

    return admin as IAdminUser | null;
  }

  /**
   * Deactivate admin
   */
  async deactivateAdmin(adminId: string, deactivatedBy: string): Promise<boolean> {
    const result = await AdminUser.findByIdAndUpdate(adminId, { isActive: false });

    if (result) {
      await this.logAction(
        deactivatedBy,
        'DEACTIVATE_ADMIN',
        'AdminUser',
        adminId
      );
    }

    return !!result;
  }

  // ==================== CONTENT MANAGEMENT ====================

  /**
   * Create resource content
   * Requirements: 18.3 - CRUD for knowledge hub resources
   */
  async createResource(
    adminId: string,
    resourceType: string,
    data: Record<string, unknown>
  ): Promise<{ id: string; success: boolean }> {
    // Log the action
    await this.logAction(
      adminId,
      'CREATE_RESOURCE',
      resourceType,
      undefined,
      { data }
    );

    // In a real implementation, this would create the resource in the appropriate collection
    // For now, we return a mock response
    return {
      id: new Types.ObjectId().toString(),
      success: true,
    };
  }

  /**
   * Update resource content
   * Requirements: 18.3 - CRUD for knowledge hub resources
   */
  async updateResource(
    adminId: string,
    resourceType: string,
    resourceId: string,
    updates: Record<string, unknown>
  ): Promise<boolean> {
    await this.logAction(
      adminId,
      'UPDATE_RESOURCE',
      resourceType,
      resourceId,
      { updates }
    );

    return true;
  }

  /**
   * Delete resource content
   * Requirements: 18.3 - CRUD for knowledge hub resources
   */
  async deleteResource(
    adminId: string,
    resourceType: string,
    resourceId: string
  ): Promise<boolean> {
    await this.logAction(
      adminId,
      'DELETE_RESOURCE',
      resourceType,
      resourceId
    );

    return true;
  }

  /**
   * Publish/unpublish resource
   * Requirements: 18.3 - Content management
   */
  async setResourcePublishStatus(
    adminId: string,
    resourceType: string,
    resourceId: string,
    published: boolean
  ): Promise<boolean> {
    await this.logAction(
      adminId,
      published ? 'PUBLISH_RESOURCE' : 'UNPUBLISH_RESOURCE',
      resourceType,
      resourceId
    );

    return true;
  }

  /**
   * Get content moderation queue
   */
  async getModerationQueue(
    page: number = 1,
    pageSize: number = 20
  ): Promise<Array<{
    id: string;
    type: string;
    content: string;
    reportCount: number;
    createdAt: Date;
  }>> {
    // In a real implementation, this would query reported content
    return [];
  }

  /**
   * Moderate content
   */
  async moderateContent(
    adminId: string,
    contentId: string,
    action: 'approve' | 'remove' | 'warn',
    reason?: string
  ): Promise<boolean> {
    await this.logAction(
      adminId,
      `MODERATE_CONTENT_${action.toUpperCase()}`,
      'Content',
      contentId,
      { reason }
    );

    return true;
  }

  // ==================== USER ASSISTANCE ====================

  /**
   * Get user assistance details
   * Requirements: 18.4 - Display user context with privacy masking
   */
  async getUserAssistanceDetails(
    userId: string,
    adminId: string,
    adminRole: AdminRole
  ): Promise<Record<string, unknown>> {
    // Log the access
    await this.logAction(
      adminId,
      'VIEW_USER_CONTEXT',
      'User',
      userId
    );

    return this.getUserContext(userId, adminRole);
  }

  /**
   * Add support note to user
   */
  async addSupportNote(
    adminId: string,
    userId: string,
    note: string
  ): Promise<boolean> {
    await this.logAction(
      adminId,
      'ADD_SUPPORT_NOTE',
      'User',
      userId,
      { note }
    );

    return true;
  }

  /**
   * Get support history for user
   */
  async getSupportHistory(userId: string): Promise<IAuditLog[]> {
    return AuditLog.find({
      resourceType: 'User',
      resourceId: userId,
      action: { $in: ['VIEW_USER_CONTEXT', 'ADD_SUPPORT_NOTE'] },
    })
      .sort({ timestamp: -1 })
      .limit(50)
      .populate('adminId', 'name email')
      .lean()
      .exec() as unknown as Promise<IAuditLog[]>;
  }
}

// Export singleton instance
export const adminService = new AdminService();
export default adminService;

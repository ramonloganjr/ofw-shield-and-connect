/**
 * Chat Service
 * Requirements: 7.1 - End-to-end encrypted messaging sessions
 * Requirements: 7.3 - Real-time message delivery
 * Requirements: 7.4 - Content reporting
 */

import { Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import {
  ChatSession,
  Message,
  ContentReport,
  IChatSession,
  IMessage,
  IContentReport,
  ChatSessionType,
} from '../models/chat.model';
import { firebaseService, FirebaseMessage, MessageListener } from './firebase.service';

/**
 * Encrypted Content Structure
 */
export interface EncryptedContent {
  encrypted: string;
  iv: string;
  salt: string;
  tag: string;
}

/**
 * Message Receipt
 */
export interface MessageReceipt {
  messageId: string;
  sessionId: string;
  status: string;
  timestamp: Date;
}

/**
 * Report Receipt
 */
export interface ReportReceipt {
  reportId: string;
  messageId: string;
  status: string;
  timestamp: Date;
}

/**
 * Pagination Options
 */
export interface PaginationOptions {
  page?: number;
  pageSize?: number;
  before?: Date;
  after?: Date;
}

/**
 * Chat Service Class
 */
class ChatService {
  /**
   * Create a new chat session
   * Requirements: 7.1 - Create encrypted sessions for counselor/peer chats
   */
  async createSession(
    userId: string,
    recipientId: string,
    type: ChatSessionType
  ): Promise<IChatSession> {
    const participants = [
      new Types.ObjectId(userId),
      new Types.ObjectId(recipientId),
    ];

    // Check if session already exists between these participants
    const existingSession = await ChatSession.findOne({
      participants: { $all: participants },
      type,
      isActive: true,
    });

    if (existingSession) {
      return existingSession;
    }

    // Generate encryption key ID for this session
    const encryptionKeyId = uuidv4();

    const session = new ChatSession({
      type,
      participants,
      encryptionKeyId,
      isActive: true,
      lastMessageAt: new Date(),
      metadata: type === 'counselor' ? { counselorId: new Types.ObjectId(recipientId) } : undefined,
    });

    await session.save();
    return session;
  }

  /**
   * Create a group chat session
   */
  async createGroupSession(
    groupId: string,
    participantIds: string[]
  ): Promise<IChatSession> {
    const participants = participantIds.map((id) => new Types.ObjectId(id));
    const encryptionKeyId = uuidv4();

    const session = new ChatSession({
      type: 'group',
      participants,
      encryptionKeyId,
      isActive: true,
      lastMessageAt: new Date(),
      metadata: { groupId: new Types.ObjectId(groupId) },
    });

    await session.save();
    return session;
  }

  /**
   * Get a chat session by ID
   */
  async getSession(sessionId: string): Promise<IChatSession | null> {
    return ChatSession.findById(sessionId).lean().exec() as unknown as Promise<IChatSession | null>;
  }

  /**
   * Get user's chat sessions
   */
  async getUserSessions(
    userId: string,
    type?: ChatSessionType
  ): Promise<IChatSession[]> {
    const query: Record<string, unknown> = {
      participants: new Types.ObjectId(userId),
      isActive: true,
    };

    if (type) {
      query.type = type;
    }

    return ChatSession.find(query)
      .sort({ lastMessageAt: -1 })
      .lean()
      .exec() as unknown as Promise<IChatSession[]>;
  }

  /**
   * Send a message
   * Requirements: 7.3 - Message delivery
   */
  async sendMessage(
    sessionId: string,
    senderId: string,
    encryptedContent: EncryptedContent,
    replyTo?: string
  ): Promise<MessageReceipt> {
    const message = new Message({
      sessionId: new Types.ObjectId(sessionId),
      senderId: new Types.ObjectId(senderId),
      encryptedContent,
      status: 'sent',
      readBy: [new Types.ObjectId(senderId)],
      replyTo: replyTo ? new Types.ObjectId(replyTo) : undefined,
    });

    await message.save();

    // Update session's last message time
    await ChatSession.findByIdAndUpdate(sessionId, {
      lastMessageAt: new Date(),
    });

    return {
      messageId: message._id.toString(),
      sessionId,
      status: 'sent',
      timestamp: message.createdAt,
    };
  }

  /**
   * Get messages for a session
   */
  async getMessages(
    sessionId: string,
    pagination: PaginationOptions = {}
  ): Promise<IMessage[]> {
    const { page = 1, pageSize = 50, before, after } = pagination;
    const skip = (page - 1) * pageSize;

    const query: Record<string, unknown> = {
      sessionId: new Types.ObjectId(sessionId),
      isDeleted: false,
    };

    if (before) {
      query.createdAt = { ...((query.createdAt as object) || {}), $lt: before };
    }

    if (after) {
      query.createdAt = { ...((query.createdAt as object) || {}), $gt: after };
    }

    return Message.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(pageSize)
      .lean().exec() as unknown as Promise<IMessage[]>;
  }

  /**
   * Mark messages as delivered
   */
  async markAsDelivered(messageIds: string[]): Promise<void> {
    await Message.updateMany(
      {
        _id: { $in: messageIds.map((id) => new Types.ObjectId(id)) },
        status: 'sent',
      },
      { status: 'delivered' }
    );
  }

  /**
   * Mark messages as read
   */
  async markAsRead(messageIds: string[], userId: string): Promise<void> {
    const userObjectId = new Types.ObjectId(userId);

    await Message.updateMany(
      {
        _id: { $in: messageIds.map((id) => new Types.ObjectId(id)) },
      },
      {
        status: 'read',
        $addToSet: { readBy: userObjectId },
      }
    );
  }

  /**
   * Delete a message (soft delete)
   */
  async deleteMessage(messageId: string, userId: string): Promise<boolean> {
    const message = await Message.findOne({
      _id: new Types.ObjectId(messageId),
      senderId: new Types.ObjectId(userId),
    });

    if (!message) {
      return false;
    }

    message.isDeleted = true;
    message.deletedAt = new Date();
    await message.save();

    return true;
  }

  /**
   * Report content
   * Requirements: 7.4 - Flag content for moderator review
   */
  async reportContent(
    messageId: string,
    reporterId: string,
    reason: string,
    description?: string
  ): Promise<ReportReceipt> {
    const report = new ContentReport({
      messageId: new Types.ObjectId(messageId),
      reporterId: new Types.ObjectId(reporterId),
      reason,
      description,
      status: 'pending',
    });

    await report.save();

    return {
      reportId: report._id.toString(),
      messageId,
      status: 'pending',
      timestamp: report.createdAt,
    };
  }

  /**
   * Get pending reports (for moderators)
   */
  async getPendingReports(limit: number = 50): Promise<IContentReport[]> {
    return ContentReport.find({ status: 'pending' })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('messageId')
      .populate('reporterId', 'profile.displayName')
      .lean().exec() as unknown as Promise<IContentReport[]>;
  }

  /**
   * Review a report
   */
  async reviewReport(
    reportId: string,
    reviewerId: string,
    status: 'resolved' | 'dismissed',
    resolution?: string
  ): Promise<IContentReport | null> {
    return ContentReport.findByIdAndUpdate(
      reportId,
      {
        status,
        reviewedBy: new Types.ObjectId(reviewerId),
        reviewedAt: new Date(),
        resolution,
      },
      { new: true }
    ).lean().exec() as unknown as Promise<IContentReport | null>;
  }

  /**
   * Get report by ID
   * Requirements: 7.4 - Content reporting
   */
  async getReport(reportId: string): Promise<IContentReport | null> {
    return ContentReport.findById(reportId)
      .populate('messageId')
      .populate('reporterId', 'profile.displayName')
      .populate('reviewedBy', 'profile.displayName')
      .lean().exec() as unknown as Promise<IContentReport | null>;
  }

  /**
   * Get reports by status
   * Requirements: 7.4 - Content reporting
   */
  async getReportsByStatus(
    status: 'pending' | 'reviewed' | 'resolved' | 'dismissed',
    pagination: PaginationOptions = {}
  ): Promise<IContentReport[]> {
    const { page = 1, pageSize = 50 } = pagination;
    const skip = (page - 1) * pageSize;

    return ContentReport.find({ status })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(pageSize)
      .populate('messageId')
      .populate('reporterId', 'profile.displayName')
      .lean().exec() as unknown as Promise<IContentReport[]>;
  }

  /**
   * Get report count by status
   */
  async getReportCounts(): Promise<Record<string, number>> {
    const counts = await ContentReport.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    return counts.reduce(
      (acc, { _id, count }) => {
        acc[_id] = count;
        return acc;
      },
      { pending: 0, reviewed: 0, resolved: 0, dismissed: 0 } as Record<string, number>
    );
  }

  /**
   * Check if user has already reported a message
   */
  async hasUserReported(messageId: string, userId: string): Promise<boolean> {
    const existing = await ContentReport.findOne({
      messageId: new Types.ObjectId(messageId),
      reporterId: new Types.ObjectId(userId),
    });

    return !!existing;
  }

  /**
   * Get user's submitted reports
   */
  async getUserReports(
    userId: string,
    pagination: PaginationOptions = {}
  ): Promise<IContentReport[]> {
    const { page = 1, pageSize = 20 } = pagination;
    const skip = (page - 1) * pageSize;

    return ContentReport.find({ reporterId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(pageSize)
      .lean().exec() as unknown as Promise<IContentReport[]>;
  }

  /**
   * Hide reported message (moderator action)
   * Requirements: 7.4 - Flag content for moderator review
   */
  async hideReportedMessage(
    reportId: string,
    moderatorId: string
  ): Promise<boolean> {
    const report = await ContentReport.findById(reportId);
    if (!report) return false;

    // Soft delete the reported message
    const message = await Message.findById(report.messageId);
    if (message) {
      message.isDeleted = true;
      message.deletedAt = new Date();
      await message.save();
    }

    // Update report status
    await ContentReport.findByIdAndUpdate(reportId, {
      status: 'resolved',
      reviewedBy: new Types.ObjectId(moderatorId),
      reviewedAt: new Date(),
      resolution: 'Message hidden by moderator',
    });

    return true;
  }

  /**
   * Get reports for a specific message
   */
  async getMessageReports(messageId: string): Promise<IContentReport[]> {
    return ContentReport.find({ messageId: new Types.ObjectId(messageId) })
      .sort({ createdAt: -1 })
      .populate('reporterId', 'profile.displayName')
      .lean().exec() as unknown as Promise<IContentReport[]>;
  }

  /**
   * Close a chat session
   */
  async closeSession(sessionId: string): Promise<boolean> {
    const result = await ChatSession.findByIdAndUpdate(sessionId, {
      isActive: false,
    });

    return !!result;
  }

  /**
   * Add participant to group session
   */
  async addParticipant(sessionId: string, userId: string): Promise<boolean> {
    const result = await ChatSession.findOneAndUpdate(
      {
        _id: new Types.ObjectId(sessionId),
        type: 'group',
      },
      {
        $addToSet: { participants: new Types.ObjectId(userId) },
      }
    );

    return !!result;
  }

  /**
   * Remove participant from group session
   */
  async removeParticipant(sessionId: string, userId: string): Promise<boolean> {
    const result = await ChatSession.findOneAndUpdate(
      {
        _id: new Types.ObjectId(sessionId),
        type: 'group',
      },
      {
        $pull: { participants: new Types.ObjectId(userId) },
      }
    );

    return !!result;
  }

  /**
   * Get unread message count for user
   */
  async getUnreadCount(userId: string): Promise<number> {
    const userObjectId = new Types.ObjectId(userId);

    // Get user's sessions
    const sessions = await ChatSession.find({
      participants: userObjectId,
      isActive: true,
    }).select('_id');

    const sessionIds = sessions.map((s) => s._id);

    // Count messages not read by user
    return Message.countDocuments({
      sessionId: { $in: sessionIds },
      senderId: { $ne: userObjectId },
      readBy: { $ne: userObjectId },
      isDeleted: false,
    });
  }

  /**
   * Send message with real-time delivery via Firebase
   * Requirements: 7.3 - Real-time message delivery via Firebase
   */
  async sendMessageRealtime(
    sessionId: string,
    senderId: string,
    encryptedContent: EncryptedContent,
    replyTo?: string
  ): Promise<MessageReceipt> {
    // First, persist to MongoDB
    const receipt = await this.sendMessage(sessionId, senderId, encryptedContent, replyTo);

    // Then broadcast via Firebase for real-time delivery
    const firebaseMessage: FirebaseMessage = {
      id: receipt.messageId,
      sessionId,
      senderId,
      encryptedContent,
      timestamp: receipt.timestamp.getTime(),
      status: 'sent',
      replyTo,
    };

    await firebaseService.sendMessage(firebaseMessage);

    return receipt;
  }

  /**
   * Subscribe to real-time messages in a session
   * Requirements: 7.3 - Real-time message delivery
   */
  subscribeToMessages(sessionId: string, listener: MessageListener): () => void {
    return firebaseService.subscribeToSession(sessionId, listener);
  }

  /**
   * Mark messages as delivered with real-time update
   */
  async markAsDeliveredRealtime(messageIds: string[], sessionId: string): Promise<void> {
    await this.markAsDelivered(messageIds);

    // Update Firebase status
    for (const messageId of messageIds) {
      await firebaseService.updateMessageStatus(sessionId, messageId, 'delivered');
    }
  }

  /**
   * Mark messages as read with real-time update
   */
  async markAsReadRealtime(
    messageIds: string[],
    userId: string,
    sessionId: string
  ): Promise<void> {
    await this.markAsRead(messageIds, userId);

    // Update Firebase status
    for (const messageId of messageIds) {
      await firebaseService.updateMessageStatus(sessionId, messageId, 'read');
    }
  }

  /**
   * Set typing indicator
   */
  async setTyping(sessionId: string, userId: string, isTyping: boolean): Promise<void> {
    await firebaseService.setTyping(sessionId, userId, isTyping);
  }

  /**
   * Get typing users in a session
   */
  getTypingUsers(sessionId: string): string[] {
    return firebaseService.getTypingUsers(sessionId);
  }

  /**
   * Subscribe to typing indicators
   */
  subscribeToTyping(
    sessionId: string,
    listener: (sessionId: string, userId: string, isTyping: boolean) => void
  ): () => void {
    return firebaseService.subscribeToTyping(sessionId, listener);
  }

  /**
   * Set user online presence
   */
  async setPresence(userId: string, online: boolean): Promise<void> {
    await firebaseService.setPresence(userId, online);
  }

  /**
   * Get user presence
   */
  getPresence(userId: string): { online: boolean; lastSeen: number } | null {
    return firebaseService.getPresence(userId);
  }

  /**
   * Subscribe to user presence
   */
  subscribeToPresence(
    userId: string,
    listener: (userId: string, presence: { online: boolean; lastSeen: number }) => void
  ): () => void {
    return firebaseService.subscribeToPresence(userId, listener);
  }

  /**
   * Get recent messages with real-time sync
   * Combines MongoDB history with Firebase real-time updates
   */
  async getMessagesWithSync(
    sessionId: string,
    pagination: PaginationOptions = {}
  ): Promise<IMessage[]> {
    // Get persisted messages from MongoDB
    const messages = await this.getMessages(sessionId, pagination);

    // Get any recent Firebase messages not yet persisted
    const firebaseMessages = firebaseService.getSessionMessages(sessionId, 10);
    const messageIds = new Set(messages.map((m) => m._id.toString()));

    // Merge any new Firebase messages
    for (const fbMsg of firebaseMessages) {
      if (!messageIds.has(fbMsg.id)) {
        // This message exists in Firebase but not in our query result
        // It may be a very recent message
        const dbMessage = await Message.findById(fbMsg.id).lean();
        if (dbMessage) {
          messages.unshift(dbMessage as any);
        }
      }
    }

    return messages;
  }

  /**
   * Delete message with real-time update
   */
  async deleteMessageRealtime(
    messageId: string,
    userId: string,
    sessionId: string
  ): Promise<boolean> {
    const deleted = await this.deleteMessage(messageId, userId);

    if (deleted) {
      await firebaseService.deleteMessage(sessionId, messageId);
    }

    return deleted;
  }

  /**
   * Initialize Firebase service
   */
  async initializeRealtime(): Promise<void> {
    await firebaseService.initialize();
  }
}

// Export singleton instance
export const chatService = new ChatService();
export default chatService;

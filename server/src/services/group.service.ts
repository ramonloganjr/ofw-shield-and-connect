/**
 * Group Service
 * Requirements: 9.1 - Themed community groups
 * Requirements: 9.2 - Group membership
 * Requirements: 9.3 - Group announcements
 * Requirements: 9.4 - Group events
 */

import { Types } from 'mongoose';
import {
  Group,
  GroupAnnouncement,
  GroupEvent,
  IGroup,
  IGroupAnnouncement,
  IGroupEvent,
  GroupTheme,
  MemberRole,
} from '../models/group.model';
import { chatService } from './chat.service';

/**
 * Group Filters
 */
export interface GroupFilters {
  theme?: GroupTheme;
  isPublic?: boolean;
  search?: string;
}

/**
 * Group Service Class
 */
class GroupService {
  /**
   * Create a new group
   * Requirements: 9.1 - Define group structure with themes
   */
  async createGroup(
    creatorId: string,
    name: string,
    description: string,
    theme: GroupTheme,
    isPublic: boolean = true,
    rules: string[] = []
  ): Promise<IGroup> {
    const group = new Group({
      name,
      description,
      theme,
      isPublic,
      rules,
      createdBy: new Types.ObjectId(creatorId),
      members: [
        {
          userId: new Types.ObjectId(creatorId),
          role: 'admin',
          joinedAt: new Date(),
        },
      ],
      memberCount: 1,
    });

    await group.save();

    // Create group chat session
    const chatSession = await chatService.createGroupSession(
      group._id.toString(),
      [creatorId]
    );
    group.chatSessionId = chatSession._id as Types.ObjectId;
    await group.save();

    return group;
  }

  /**
   * List groups with filters
   * Requirements: 9.1 - Display available groups with descriptions, member counts
   */
  async listGroups(
    filters: GroupFilters = {},
    page: number = 1,
    pageSize: number = 20
  ): Promise<IGroup[]> {
    const query: Record<string, unknown> = { isActive: true };

    if (filters.theme) {
      query.theme = filters.theme;
    }

    if (filters.isPublic !== undefined) {
      query.isPublic = filters.isPublic;
    }

    if (filters.search) {
      query.$text = { $search: filters.search };
    }

    const skip = (page - 1) * pageSize;

    return Group.find(query)
      .sort({ memberCount: -1, lastActivityAt: -1 })
      .skip(skip)
      .limit(pageSize)
      .lean().exec() as unknown as Promise<IGroup[]>;
  }

  /**
   * Get group by ID
   */
  async getGroup(groupId: string): Promise<IGroup | null> {
    return Group.findById(groupId).lean().exec() as unknown as Promise<IGroup | null>;
  }

  /**
   * Join a group
   * Requirements: 9.2 - Join groups with access control
   */
  async joinGroup(userId: string, groupId: string): Promise<boolean> {
    const group = await Group.findById(groupId);
    if (!group || !group.isActive) {
      return false;
    }

    // Check if already a member
    const isMember = group.members.some(
      (m) => m.userId.toString() === userId
    );
    if (isMember) {
      return true;
    }

    // Check max members
    if (group.memberCount >= group.maxMembers) {
      throw new Error('Group is full');
    }

    // Add member
    group.members.push({
      userId: new Types.ObjectId(userId),
      role: 'member',
      joinedAt: new Date(),
      isMuted: false,
    });
    group.memberCount = group.members.length;
    group.lastActivityAt = new Date();
    await group.save();

    // Add to chat session
    if (group.chatSessionId) {
      await chatService.addParticipant(group.chatSessionId.toString(), userId);
    }

    return true;
  }

  /**
   * Leave a group
   * Requirements: 9.5 - Revoke access and remove from member lists
   */
  async leaveGroup(userId: string, groupId: string): Promise<boolean> {
    const group = await Group.findById(groupId);
    if (!group) {
      return false;
    }

    const memberIndex = group.members.findIndex(
      (m) => m.userId.toString() === userId
    );
    if (memberIndex === -1) {
      return false;
    }

    // Remove member
    group.members.splice(memberIndex, 1);
    group.memberCount = group.members.length;
    await group.save();

    // Remove from chat session
    if (group.chatSessionId) {
      await chatService.removeParticipant(group.chatSessionId.toString(), userId);
    }

    return true;
  }

  /**
   * Check if user is a member
   * Requirements: 9.2 - Access control
   */
  async isMember(userId: string, groupId: string): Promise<boolean> {
    const group = await Group.findById(groupId);
    if (!group) {
      return false;
    }

    return group.members.some((m) => m.userId.toString() === userId);
  }

  /**
   * Get member role
   */
  async getMemberRole(userId: string, groupId: string): Promise<MemberRole | null> {
    const group = await Group.findById(groupId);
    if (!group) {
      return null;
    }

    const member = group.members.find((m) => m.userId.toString() === userId);
    return member?.role || null;
  }

  /**
   * Post an announcement
   * Requirements: 9.3 - Post announcements with member notifications
   */
  async postAnnouncement(
    groupId: string,
    authorId: string,
    title: string,
    content: string,
    isPinned: boolean = false
  ): Promise<IGroupAnnouncement> {
    // Verify author is admin or moderator
    const role = await this.getMemberRole(authorId, groupId);
    if (!role || role === 'member') {
      throw new Error('Only admins and moderators can post announcements');
    }

    const announcement = new GroupAnnouncement({
      groupId: new Types.ObjectId(groupId),
      authorId: new Types.ObjectId(authorId),
      title,
      content,
      isPinned,
    });

    await announcement.save();

    // Update group activity
    await Group.findByIdAndUpdate(groupId, { lastActivityAt: new Date() });

    return announcement;
  }

  /**
   * Get group announcements
   */
  async getAnnouncements(
    groupId: string,
    limit: number = 20
  ): Promise<IGroupAnnouncement[]> {
    return GroupAnnouncement.find({ groupId: new Types.ObjectId(groupId) })
      .sort({ isPinned: -1, createdAt: -1 })
      .limit(limit)
      .populate('authorId', 'profile.displayName')
      .lean().exec() as unknown as Promise<IGroupAnnouncement[]>;
  }

  /**
   * Create an event
   * Requirements: 9.4 - Create events with RSVP functionality
   */
  async createEvent(
    groupId: string,
    creatorId: string,
    title: string,
    description: string,
    startDate: Date,
    endDate?: Date,
    location?: string,
    isOnline: boolean = false,
    meetingLink?: string,
    maxAttendees?: number
  ): Promise<IGroupEvent> {
    // Verify creator is a member
    const isMember = await this.isMember(creatorId, groupId);
    if (!isMember) {
      throw new Error('Only members can create events');
    }

    const event = new GroupEvent({
      groupId: new Types.ObjectId(groupId),
      createdBy: new Types.ObjectId(creatorId),
      title,
      description,
      startDate,
      endDate,
      location,
      isOnline,
      meetingLink,
      maxAttendees,
      rsvps: [],
    });

    await event.save();

    // Update group activity
    await Group.findByIdAndUpdate(groupId, { lastActivityAt: new Date() });

    return event;
  }

  /**
   * RSVP to an event
   * Requirements: 9.4 - RSVP functionality
   */
  async rsvpEvent(
    eventId: string,
    userId: string,
    status: 'going' | 'maybe' | 'not_going'
  ): Promise<IGroupEvent | null> {
    const event = await GroupEvent.findById(eventId);
    if (!event) {
      return null;
    }

    // Check if user is a member of the group
    const isMember = await this.isMember(userId, event.groupId.toString());
    if (!isMember) {
      throw new Error('Only members can RSVP');
    }

    // Check max attendees
    if (
      status === 'going' &&
      event.maxAttendees &&
      event.rsvps.filter((r) => r.status === 'going').length >= event.maxAttendees
    ) {
      throw new Error('Event is full');
    }

    // Update or add RSVP
    const existingIndex = event.rsvps.findIndex(
      (r) => r.userId.toString() === userId
    );

    if (existingIndex >= 0) {
      event.rsvps[existingIndex].status = status;
      event.rsvps[existingIndex].respondedAt = new Date();
    } else {
      event.rsvps.push({
        userId: new Types.ObjectId(userId),
        status,
        respondedAt: new Date(),
      });
    }

    await event.save();
    return event;
  }

  /**
   * Get group events
   * Requirements: 9.4 - Event calendar
   */
  async getEvents(
    groupId: string,
    upcoming: boolean = true,
    limit: number = 20
  ): Promise<IGroupEvent[]> {
    const query: Record<string, unknown> = {
      groupId: new Types.ObjectId(groupId),
    };

    if (upcoming) {
      query.startDate = { $gte: new Date() };
    }

    return GroupEvent.find(query)
      .sort({ startDate: upcoming ? 1 : -1 })
      .limit(limit)
      .populate('createdBy', 'profile.displayName')
      .lean().exec() as unknown as Promise<IGroupEvent[]>;
  }

  /**
   * Get user's groups
   */
  async getUserGroups(userId: string): Promise<IGroup[]> {
    return Group.find({
      'members.userId': new Types.ObjectId(userId),
      isActive: true,
    })
      .sort({ lastActivityAt: -1 })
      .lean().exec() as unknown as Promise<IGroup[]>;
  }

  /**
   * Update group settings (admin only)
   */
  async updateGroup(
    groupId: string,
    adminId: string,
    updates: Partial<Pick<IGroup, 'name' | 'description' | 'rules' | 'isPublic'>>
  ): Promise<IGroup | null> {
    const role = await this.getMemberRole(adminId, groupId);
    if (role !== 'admin') {
      throw new Error('Only admins can update group settings');
    }

    return Group.findByIdAndUpdate(groupId, updates, { new: true }).lean().exec() as unknown as Promise<IGroup | null>;
  }

  /**
   * Delete group (admin only)
   */
  async deleteGroup(groupId: string, adminId: string): Promise<boolean> {
    const role = await this.getMemberRole(adminId, groupId);
    if (role !== 'admin') {
      throw new Error('Only admins can delete groups');
    }

    const result = await Group.findByIdAndUpdate(groupId, { isActive: false });
    return !!result;
  }

  /**
   * Get group members
   * Requirements: 9.2 - Group membership
   */
  async getMembers(
    groupId: string,
    page: number = 1,
    pageSize: number = 50
  ): Promise<Array<{
    userId: string;
    role: MemberRole;
    joinedAt: Date;
    isMuted: boolean;
  }>> {
    const group = await Group.findById(groupId)
      .populate('members.userId', 'profile.displayName profile.avatar')
      .lean();

    if (!group) {
      return [];
    }

    const skip = (page - 1) * pageSize;
    return group.members.slice(skip, skip + pageSize).map(m => ({
      userId: m.userId.toString(),
      role: m.role,
      joinedAt: m.joinedAt,
      isMuted: m.isMuted || false,
    }));
  }

  /**
   * Promote member to moderator
   * Requirements: 9.2 - Access control
   */
  async promoteMember(
    groupId: string,
    adminId: string,
    memberId: string,
    newRole: 'moderator' | 'admin'
  ): Promise<boolean> {
    const adminRole = await this.getMemberRole(adminId, groupId);
    if (adminRole !== 'admin') {
      throw new Error('Only admins can promote members');
    }

    const group = await Group.findById(groupId);
    if (!group) {
      return false;
    }

    const memberIndex = group.members.findIndex(
      m => m.userId.toString() === memberId
    );
    if (memberIndex === -1) {
      return false;
    }

    group.members[memberIndex].role = newRole;
    await group.save();
    return true;
  }

  /**
   * Demote member
   * Requirements: 9.2 - Access control
   */
  async demoteMember(
    groupId: string,
    adminId: string,
    memberId: string
  ): Promise<boolean> {
    const adminRole = await this.getMemberRole(adminId, groupId);
    if (adminRole !== 'admin') {
      throw new Error('Only admins can demote members');
    }

    const group = await Group.findById(groupId);
    if (!group) {
      return false;
    }

    const memberIndex = group.members.findIndex(
      m => m.userId.toString() === memberId
    );
    if (memberIndex === -1) {
      return false;
    }

    // Cannot demote the creator/original admin
    if (group.createdBy.toString() === memberId) {
      throw new Error('Cannot demote the group creator');
    }

    group.members[memberIndex].role = 'member';
    await group.save();
    return true;
  }

  /**
   * Kick member from group
   * Requirements: 9.5 - Revoke access
   */
  async kickMember(
    groupId: string,
    adminId: string,
    memberId: string
  ): Promise<boolean> {
    const adminRole = await this.getMemberRole(adminId, groupId);
    if (!adminRole || adminRole === 'member') {
      throw new Error('Only admins and moderators can kick members');
    }

    // Cannot kick the creator
    const group = await Group.findById(groupId);
    if (!group) {
      return false;
    }

    if (group.createdBy.toString() === memberId) {
      throw new Error('Cannot kick the group creator');
    }

    // Moderators cannot kick other moderators or admins
    const targetRole = await this.getMemberRole(memberId, groupId);
    if (adminRole === 'moderator' && targetRole !== 'member') {
      throw new Error('Moderators can only kick regular members');
    }

    return this.leaveGroup(memberId, groupId);
  }

  /**
   * Mute member in group
   * Requirements: 9.2 - Access control
   */
  async muteMember(
    groupId: string,
    adminId: string,
    memberId: string,
    muted: boolean
  ): Promise<boolean> {
    const adminRole = await this.getMemberRole(adminId, groupId);
    if (!adminRole || adminRole === 'member') {
      throw new Error('Only admins and moderators can mute members');
    }

    const group = await Group.findById(groupId);
    if (!group) {
      return false;
    }

    const memberIndex = group.members.findIndex(
      m => m.userId.toString() === memberId
    );
    if (memberIndex === -1) {
      return false;
    }

    group.members[memberIndex].isMuted = muted;
    await group.save();
    return true;
  }

  /**
   * Check if user can post in group
   * Requirements: 9.2, 9.5 - Access control
   */
  async canPost(userId: string, groupId: string): Promise<boolean> {
    const group = await Group.findById(groupId);
    if (!group || !group.isActive) {
      return false;
    }

    const member = group.members.find(m => m.userId.toString() === userId);
    if (!member) {
      return false;
    }

    return !member.isMuted;
  }

  /**
   * Get event by ID
   */
  async getEvent(eventId: string): Promise<IGroupEvent | null> {
    return GroupEvent.findById(eventId)
      .populate('createdBy', 'profile.displayName')
      .lean().exec() as unknown as Promise<IGroupEvent | null>;
  }

  /**
   * Cancel event
   */
  async cancelEvent(
    eventId: string,
    userId: string
  ): Promise<boolean> {
    const event = await GroupEvent.findById(eventId);
    if (!event) {
      return false;
    }

    // Check if user is the creator or a group admin
    const role = await this.getMemberRole(userId, event.groupId.toString());
    if (event.createdBy.toString() !== userId && role !== 'admin') {
      throw new Error('Only event creator or group admin can cancel events');
    }

    event.isCancelled = true;
    await event.save();
    return true;
  }

  /**
   * Get user's upcoming events across all groups
   */
  async getUserEvents(userId: string, limit: number = 20): Promise<IGroupEvent[]> {
    // Get user's groups
    const groups = await this.getUserGroups(userId);
    const groupIds = groups.map(g => g._id);

    return GroupEvent.find({
      groupId: { $in: groupIds },
      startDate: { $gte: new Date() },
      isCancelled: { $ne: true },
    })
      .sort({ startDate: 1 })
      .limit(limit)
      .populate('groupId', 'name')
      .lean().exec() as unknown as Promise<IGroupEvent[]>;
  }
}

// Export singleton instance
export const groupService = new GroupService();
export default groupService;

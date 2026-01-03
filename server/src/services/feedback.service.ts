/**
 * Feedback Service
 * Requirements: 19.1 - Categorize and acknowledge submissions
 * Requirements: 19.3 - Respond and track resolution
 * Requirements: 19.4 - Aggregate ratings for quality monitoring
 */

import { Types } from 'mongoose';
import {
  Feedback,
  ServiceRating,
  IFeedback,
  IServiceRating,
  FeedbackCategory,
  FeedbackStatus,
} from '../models/feedback.model';

/**
 * Feedback Receipt
 */
export interface FeedbackReceipt {
  feedbackId: string;
  category: FeedbackCategory;
  status: FeedbackStatus;
  submittedAt: Date;
  message: string;
}

/**
 * Rating Aggregation
 */
export interface RatingAggregation {
  serviceType: string;
  averageRating: number;
  totalRatings: number;
  distribution: Record<number, number>;
}

/**
 * Feedback Service Class
 */
class FeedbackService {
  /**
   * Submit feedback
   * Requirements: 19.1 - Categorize and acknowledge receipt
   */
  async submitFeedback(
    userId: string,
    category: FeedbackCategory,
    subject: string,
    description: string,
    deviceInfo?: IFeedback['deviceInfo']
  ): Promise<FeedbackReceipt> {
    const feedback = new Feedback({
      userId: new Types.ObjectId(userId),
      category,
      subject,
      description,
      status: 'pending',
      deviceInfo,
    });

    await feedback.save();

    return {
      feedbackId: feedback._id.toString(),
      category,
      status: 'pending',
      submittedAt: feedback.createdAt,
      message: 'Thank you for your feedback. We will review it shortly.',
    };
  }

  /**
   * Get user's feedback submissions
   */
  async getUserFeedback(userId: string): Promise<IFeedback[]> {
    return Feedback.find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .lean().exec() as unknown as Promise<IFeedback[]>;
  }

  /**
   * Get feedback by ID
   */
  async getFeedback(feedbackId: string): Promise<IFeedback | null> {
    return Feedback.findById(feedbackId).lean().exec() as unknown as Promise<IFeedback | null>;
  }

  /**
   * Get pending feedback (for admins)
   */
  async getPendingFeedback(
    category?: FeedbackCategory,
    page: number = 1,
    pageSize: number = 20
  ): Promise<IFeedback[]> {
    const query: Record<string, unknown> = {
      status: { $in: ['pending', 'in_review'] },
    };

    if (category) {
      query.category = category;
    }

    const skip = (page - 1) * pageSize;

    return Feedback.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(pageSize)
      .populate('userId', 'profile.displayName')
      .lean().exec() as unknown as Promise<IFeedback[]>;
  }

  /**
   * Respond to feedback
   * Requirements: 19.3 - Respond and track resolution
   */
  async respondToFeedback(
    feedbackId: string,
    adminId: string,
    response: string,
    newStatus: FeedbackStatus
  ): Promise<IFeedback | null> {
    const updates: Record<string, unknown> = {
      adminResponse: response,
      respondedBy: new Types.ObjectId(adminId),
      respondedAt: new Date(),
      status: newStatus,
    };

    if (newStatus === 'resolved') {
      updates.resolvedAt = new Date();
    }

    return Feedback.findByIdAndUpdate(feedbackId, updates, { new: true })
      .populate('respondedBy', 'name')
      .lean().exec() as unknown as Promise<IFeedback | null>;
  }

  /**
   * Update feedback status
   */
  async updateFeedbackStatus(
    feedbackId: string,
    status: FeedbackStatus
  ): Promise<IFeedback | null> {
    const updates: Record<string, unknown> = { status };

    if (status === 'resolved') {
      updates.resolvedAt = new Date();
    }

    return Feedback.findByIdAndUpdate(feedbackId, updates, { new: true }).lean().exec() as unknown as Promise<IFeedback | null>;
  }

  /**
   * Submit service rating
   * Requirements: 19.4 - Rate support services
   */
  async submitRating(
    userId: string,
    serviceType: IServiceRating['serviceType'],
    rating: number,
    comment?: string
  ): Promise<IServiceRating> {
    // Update or create rating
    return ServiceRating.findOneAndUpdate(
      { userId: new Types.ObjectId(userId), serviceType },
      { rating, comment },
      { upsert: true, new: true }
    ) as Promise<IServiceRating>;
  }

  /**
   * Get rating aggregation
   * Requirements: 19.4 - Aggregate ratings for quality monitoring
   */
  async getRatingAggregation(
    serviceType: IServiceRating['serviceType']
  ): Promise<RatingAggregation> {
    const ratings = await ServiceRating.find({ serviceType }).lean();

    if (ratings.length === 0) {
      return {
        serviceType,
        averageRating: 0,
        totalRatings: 0,
        distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      };
    }

    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let sum = 0;

    for (const rating of ratings) {
      sum += rating.rating;
      distribution[rating.rating] = (distribution[rating.rating] || 0) + 1;
    }

    return {
      serviceType,
      averageRating: Math.round((sum / ratings.length) * 100) / 100,
      totalRatings: ratings.length,
      distribution,
    };
  }

  /**
   * Get all rating aggregations
   */
  async getAllRatingAggregations(): Promise<RatingAggregation[]> {
    const serviceTypes: IServiceRating['serviceType'][] = [
      'counseling',
      'support',
      'resources',
      'app_overall',
    ];

    return Promise.all(serviceTypes.map((type) => this.getRatingAggregation(type)));
  }

  /**
   * Get feedback statistics
   */
  async getFeedbackStats(): Promise<{
    total: number;
    byStatus: Record<FeedbackStatus, number>;
    byCategory: Record<FeedbackCategory, number>;
  }> {
    const feedbacks = await Feedback.find().lean();

    const byStatus: Record<FeedbackStatus, number> = {
      pending: 0,
      in_review: 0,
      resolved: 0,
      closed: 0,
    };

    const byCategory: Record<FeedbackCategory, number> = {
      bug: 0,
      feature: 0,
      improvement: 0,
      complaint: 0,
      praise: 0,
      other: 0,
    };

    for (const feedback of feedbacks) {
      byStatus[feedback.status]++;
      byCategory[feedback.category]++;
    }

    return {
      total: feedbacks.length,
      byStatus,
      byCategory,
    };
  }
}

// Export singleton instance
export const feedbackService = new FeedbackService();
export default feedbackService;

/**
 * Wellness Service
 * Requirements: 6.1 - Display culturally relevant materials
 * Requirements: 6.3 - Log activity completions
 * Requirements: 6.4 - Serve content matching user's language preference
 */

import { Types } from 'mongoose';
import {
  WellnessContent,
  ActivityCompletion,
  IWellnessContent,
  IActivityCompletion,
  WellnessContentType,
  WellnessCategory,
  ContentLanguage,
} from '../models/wellness-content.model';

/**
 * Content Filters
 */
export interface ContentFilters {
  type?: WellnessContentType;
  category?: WellnessCategory;
  difficulty?: 'beginner' | 'intermediate' | 'advanced';
  tags?: string[];
  minDuration?: number;
  maxDuration?: number;
}

/**
 * Pagination Options
 */
export interface PaginationOptions {
  page?: number;
  pageSize?: number;
}

/**
 * Wellness Service Class
 */
class WellnessService {
  /**
   * Get wellness content with language matching
   * Requirements: 6.4 - Filter by language with English fallback
   *
   * @param language - Preferred language
   * @param filters - Optional content filters
   * @param pagination - Pagination options
   * @returns Array of wellness content
   */
  async getContent(
    language: ContentLanguage,
    filters: ContentFilters = {},
    pagination: PaginationOptions = {}
  ): Promise<IWellnessContent[]> {
    const { page = 1, pageSize = 20 } = pagination;
    const skip = (page - 1) * pageSize;

    // Build query
    const query: Record<string, unknown> = {
      isActive: true,
    };

    if (filters.type) {
      query.type = filters.type;
    }

    if (filters.category) {
      query.category = filters.category;
    }

    if (filters.difficulty) {
      query.difficulty = filters.difficulty;
    }

    if (filters.tags && filters.tags.length > 0) {
      query.tags = { $in: filters.tags };
    }

    if (filters.minDuration !== undefined || filters.maxDuration !== undefined) {
      query.duration = {};
      if (filters.minDuration !== undefined) {
        (query.duration as Record<string, number>).$gte = filters.minDuration;
      }
      if (filters.maxDuration !== undefined) {
        (query.duration as Record<string, number>).$lte = filters.maxDuration;
      }
    }

    // First try to get content in preferred language
    const preferredContent = await WellnessContent.find({
      ...query,
      language,
    })
      .sort({ isFeatured: -1, completionCount: -1 })
      .skip(skip)
      .limit(pageSize)
      .lean();

    // If we have enough content in preferred language, return it
    if (preferredContent.length >= pageSize) {
      return preferredContent as any;
    }

    // Otherwise, supplement with English fallback
    if (language !== 'en') {
      const existingIds = preferredContent.map((c) => c._id);
      const remaining = pageSize - preferredContent.length;

      const fallbackContent = await WellnessContent.find({
        ...query,
        language: 'en',
        _id: { $nin: existingIds },
      })
        .sort({ isFeatured: -1, completionCount: -1 })
        .limit(remaining)
        .lean();

      return [...preferredContent, ...fallbackContent] as any;
    }

    return preferredContent as any;
  }

  /**
   * Get content by category with language matching
   * Requirements: 6.1 - Categorized materials
   * Requirements: 6.4 - Language preference matching
   */
  async getContentByCategory(
    category: WellnessCategory,
    language: ContentLanguage,
    pagination: PaginationOptions = {}
  ): Promise<IWellnessContent[]> {
    return this.getContent(language, { category }, pagination);
  }

  /**
   * Get content by type with language matching
   */
  async getContentByType(
    type: WellnessContentType,
    language: ContentLanguage,
    pagination: PaginationOptions = {}
  ): Promise<IWellnessContent[]> {
    return this.getContent(language, { type }, pagination);
  }

  /**
   * Get featured content
   */
  async getFeaturedContent(
    language: ContentLanguage,
    limit: number = 10
  ): Promise<IWellnessContent[]> {
    // First try preferred language
    const preferredContent = await WellnessContent.find({
      language,
      isFeatured: true,
      isActive: true,
    })
      .sort({ completionCount: -1 })
      .limit(limit)
      .lean();

    if (preferredContent.length >= limit || language === 'en') {
      return preferredContent as any;
    }

    // Supplement with English
    const existingIds = preferredContent.map((c) => c._id);
    const remaining = limit - preferredContent.length;

    const fallbackContent = await WellnessContent.find({
      language: 'en',
      isFeatured: true,
      isActive: true,
      _id: { $nin: existingIds },
    })
      .sort({ completionCount: -1 })
      .limit(remaining)
      .lean();

    return [...preferredContent, ...fallbackContent] as any;
  }

  /**
   * Get a specific content item
   */
  async getContentById(contentId: string): Promise<IWellnessContent | null> {
    const content = await WellnessContent.findOne({
      _id: new Types.ObjectId(contentId),
      isActive: true,
    }).lean();

    return content as IWellnessContent | null;
  }

  /**
   * Track activity completion
   * Requirements: 6.3 - Log completions with timestamps
   */
  async trackCompletion(
    userId: string,
    contentId: string,
    duration: number,
    rating?: number,
    feedback?: string
  ): Promise<IActivityCompletion> {
    const completion = new ActivityCompletion({
      userId: new Types.ObjectId(userId),
      contentId: new Types.ObjectId(contentId),
      completedAt: new Date(),
      duration,
      rating,
      feedback,
    });

    await completion.save();

    // Update content statistics
    await this.updateContentStats(contentId, rating);

    return completion;
  }

  /**
   * Update content statistics after completion
   */
  private async updateContentStats(contentId: string, rating?: number): Promise<void> {
    const updateOps: Record<string, unknown> = {
      $inc: { completionCount: 1 },
    };

    if (rating !== undefined) {
      // Update average rating
      const content = await WellnessContent.findById(contentId);
      if (content) {
        const newRatingCount = content.ratingCount + 1;
        const newAverageRating =
          (content.averageRating * content.ratingCount + rating) / newRatingCount;

        updateOps.$set = {
          averageRating: Math.round(newAverageRating * 100) / 100,
          ratingCount: newRatingCount,
        };
      }
    }

    await WellnessContent.findByIdAndUpdate(contentId, updateOps);
  }

  /**
   * Get user's activity history
   * Requirements: 6.3 - Activity history
   */
  async getActivityHistory(
    userId: string,
    limit: number = 20
  ): Promise<IActivityCompletion[]> {
    const completions = await ActivityCompletion.find({
      userId: new Types.ObjectId(userId),
    })
      .sort({ completedAt: -1 })
      .limit(limit)
      .populate('contentId')
      .lean();

    return completions as any;
  }

  /**
   * Get user's activity statistics
   */
  async getActivityStats(userId: string): Promise<{
    totalCompletions: number;
    totalMinutes: number;
    byCategory: Record<string, number>;
    byType: Record<string, number>;
    streak: number;
  }> {
    const completions = await ActivityCompletion.find({
      userId: new Types.ObjectId(userId),
    })
      .populate('contentId')
      .lean();

    const stats = {
      totalCompletions: completions.length,
      totalMinutes: 0,
      byCategory: {} as Record<string, number>,
      byType: {} as Record<string, number>,
      streak: 0,
    };

    for (const completion of completions) {
      stats.totalMinutes += completion.duration;

      const content = completion.contentId as unknown as IWellnessContent;
      if (content) {
        stats.byCategory[content.category] = (stats.byCategory[content.category] || 0) + 1;
        stats.byType[content.type] = (stats.byType[content.type] || 0) + 1;
      }
    }

    // Calculate streak (consecutive days with activity)
    stats.streak = this.calculateStreak(completions as any);

    return stats;
  }

  /**
   * Calculate activity streak
   */
  private calculateStreak(completions: IActivityCompletion[]): number {
    if (completions.length === 0) return 0;

    // Sort by date descending
    const sorted = [...completions].sort(
      (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
    );

    let streak = 0;
    let currentDate = new Date();
    currentDate.setHours(0, 0, 0, 0);

    const completionDates = new Set(
      sorted.map((c) => {
        const date = new Date(c.completedAt);
        date.setHours(0, 0, 0, 0);
        return date.getTime();
      })
    );

    // Check if there's activity today or yesterday
    const today = currentDate.getTime();
    const yesterday = today - 24 * 60 * 60 * 1000;

    if (!completionDates.has(today) && !completionDates.has(yesterday)) {
      return 0;
    }

    // Count consecutive days
    let checkDate = completionDates.has(today) ? today : yesterday;
    while (completionDates.has(checkDate)) {
      streak++;
      checkDate -= 24 * 60 * 60 * 1000;
    }

    return streak;
  }

  /**
   * Increment view count
   */
  async incrementViewCount(contentId: string): Promise<void> {
    await WellnessContent.findByIdAndUpdate(contentId, {
      $inc: { viewCount: 1 },
    });
  }

  /**
   * Search wellness content
   */
  async searchContent(
    query: string,
    language: ContentLanguage,
    pagination: PaginationOptions = {}
  ): Promise<IWellnessContent[]> {
    const { page = 1, pageSize = 20 } = pagination;
    const skip = (page - 1) * pageSize;

    // Search in preferred language first
    const preferredResults = await WellnessContent.find(
      {
        $text: { $search: query },
        language,
        isActive: true,
      },
      { score: { $meta: 'textScore' } }
    )
      .sort({ score: { $meta: 'textScore' } })
      .skip(skip)
      .limit(pageSize)
      .lean();

    if (preferredResults.length >= pageSize || language === 'en') {
      return preferredResults as any;
    }

    // Supplement with English
    const existingIds = preferredResults.map((c) => c._id);
    const remaining = pageSize - preferredResults.length;

    const fallbackResults = await WellnessContent.find(
      {
        $text: { $search: query },
        language: 'en',
        isActive: true,
        _id: { $nin: existingIds },
      },
      { score: { $meta: 'textScore' } }
    )
      .sort({ score: { $meta: 'textScore' } })
      .limit(remaining)
      .lean();

    return [...preferredResults, ...fallbackResults] as any;
  }
}

// Export singleton instance
export const wellnessService = new WellnessService();
export default wellnessService;

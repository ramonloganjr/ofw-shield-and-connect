/**
 * Assessment Service
 * Requirements: 5.1 - Calculate scores for stress, anxiety, and burnout indicators
 * Requirements: 5.2 - Provide personalized recommendations based on score thresholds
 * Requirements: 5.3 - Display crisis helpline information for high-risk levels
 */

import { Types } from 'mongoose';
import {
  AssessmentResult,
  QuestionnaireTemplate,
  IAssessmentResult,
  IAssessmentResponse,
  IAssessmentScores,
  IRecommendation,
  IAssessmentQuestion,
  AssessmentType,
  RiskLevel,
} from '../models/assessment.model';

/**
 * Risk Level Thresholds
 * Requirements: 5.2 - Score thresholds for risk classification
 */
export const RISK_THRESHOLDS = {
  LOW_MAX: 33,
  MODERATE_MAX: 66,
  // HIGH is anything above MODERATE_MAX
};

/**
 * Assessment Submission Input
 */
export interface AssessmentSubmission {
  userId: string;
  assessmentType: AssessmentType;
  responses: IAssessmentResponse[];
}

/**
 * Assessment Service Class
 */
class AssessmentService {
  /**
   * Calculate scores from assessment responses
   * Requirements: 5.1 - Calculate scores for stress, anxiety, and burnout indicators
   *
   * @param responses - Array of question responses
   * @param questions - Array of questions from the template
   * @returns Calculated scores
   */
  calculateScores(
    responses: IAssessmentResponse[],
    questions: IAssessmentQuestion[]
  ): IAssessmentScores {
    // Group questions by category
    const categoryQuestions: Record<string, IAssessmentQuestion[]> = {
      stress: [],
      anxiety: [],
      burnout: [],
      general: [],
    };

    for (const question of questions) {
      categoryQuestions[question.category].push(question);
    }


    // Calculate score for each category
    const calculateCategoryScore = (category: string): number => {
      const catQuestions = categoryQuestions[category];
      if (catQuestions.length === 0) return 0;

      let totalWeightedScore = 0;
      let totalWeight = 0;

      for (const question of catQuestions) {
        const response = responses.find((r) => r.questionId === question.id);
        if (response) {
          const maxValue = question.maxValue || 10;
          const normalizedValue = (response.value / maxValue) * 100;
          totalWeightedScore += normalizedValue * question.weight;
          totalWeight += question.weight;
        }
      }

      if (totalWeight === 0) return 0;

      // Round to 2 decimal places
      return Math.round((totalWeightedScore / totalWeight) * 100) / 100;
    };

    const stress = calculateCategoryScore('stress');
    const anxiety = calculateCategoryScore('anxiety');
    const burnout = calculateCategoryScore('burnout');

    // Calculate overall score as weighted average
    const overall = Math.round(((stress + anxiety + burnout) / 3) * 100) / 100;

    return {
      stress,
      anxiety,
      burnout,
      overall,
    };
  }

  /**
   * Determine risk level from scores
   * Requirements: 5.2 - Risk level classification based on thresholds
   *
   * @param scores - Calculated assessment scores
   * @returns Risk level classification
   */
  determineRiskLevel(scores: IAssessmentScores): RiskLevel {
    const { overall } = scores;

    if (overall <= RISK_THRESHOLDS.LOW_MAX) {
      return 'low';
    } else if (overall <= RISK_THRESHOLDS.MODERATE_MAX) {
      return 'moderate';
    } else {
      return 'high';
    }
  }

  /**
   * Generate recommendations based on scores and risk level
   * Requirements: 5.2 - Provide personalized recommendations
   * Requirements: 5.3 - Display crisis helpline for high-risk levels
   *
   * @param scores - Calculated assessment scores
   * @param riskLevel - Determined risk level
   * @returns Array of recommendations
   */
  generateRecommendations(
    scores: IAssessmentScores,
    riskLevel: RiskLevel
  ): IRecommendation[] {
    const recommendations: IRecommendation[] = [];

    // High-risk: Always include crisis helpline first
    if (riskLevel === 'high') {
      recommendations.push({
        type: 'helpline',
        title: 'Crisis Support Hotline',
        description:
          'If you are in crisis or having thoughts of self-harm, please reach out to a crisis helpline immediately. Help is available 24/7.',
        priority: 100,
      });

      recommendations.push({
        type: 'counselor',
        title: 'Connect with a Counselor',
        description:
          'Based on your assessment, we strongly recommend speaking with a professional counselor who can provide personalized support.',
        priority: 90,
      });
    }

    // Stress-specific recommendations
    if (scores.stress > RISK_THRESHOLDS.LOW_MAX) {
      recommendations.push({
        type: 'activity',
        title: 'Stress Relief Exercises',
        description:
          'Try guided breathing exercises and progressive muscle relaxation to help manage stress levels.',
        priority: scores.stress > RISK_THRESHOLDS.MODERATE_MAX ? 80 : 50,
      });
    }

    // Anxiety-specific recommendations
    if (scores.anxiety > RISK_THRESHOLDS.LOW_MAX) {
      recommendations.push({
        type: 'activity',
        title: 'Mindfulness Meditation',
        description:
          'Practice mindfulness meditation to help calm anxious thoughts and improve emotional regulation.',
        priority: scores.anxiety > RISK_THRESHOLDS.MODERATE_MAX ? 80 : 50,
      });
    }

    // Burnout-specific recommendations
    if (scores.burnout > RISK_THRESHOLDS.LOW_MAX) {
      recommendations.push({
        type: 'resource',
        title: 'Work-Life Balance Guide',
        description:
          'Learn strategies for setting boundaries and preventing burnout while working abroad.',
        priority: scores.burnout > RISK_THRESHOLDS.MODERATE_MAX ? 80 : 50,
      });
    }

    // Moderate risk: Suggest peer support
    if (riskLevel === 'moderate') {
      recommendations.push({
        type: 'resource',
        title: 'Peer Support Community',
        description:
          'Connect with other OFWs who understand your experiences. Sharing can help reduce feelings of isolation.',
        priority: 60,
      });
    }

    // Low risk: Maintenance recommendations
    if (riskLevel === 'low') {
      recommendations.push({
        type: 'activity',
        title: 'Daily Wellness Check-in',
        description:
          'Continue monitoring your wellbeing with regular check-ins to maintain your mental health.',
        priority: 30,
      });
    }

    // Sort by priority (highest first)
    recommendations.sort((a, b) => b.priority - a.priority);

    return recommendations;
  }

  /**
   * Submit and process an assessment
   * Requirements: 5.1, 5.2 - Process assessment and generate results
   *
   * @param submission - Assessment submission data
   * @returns Saved assessment result
   */
  async submitAssessment(submission: AssessmentSubmission): Promise<IAssessmentResult> {
    const { userId, assessmentType, responses } = submission;

    // Get the questionnaire template
    const template = await QuestionnaireTemplate.findOne({
      type: assessmentType,
      isActive: true,
    }).sort({ version: -1 });

    if (!template) {
      throw new Error(`No active questionnaire found for type: ${assessmentType}`);
    }

    // Calculate scores
    const scores = this.calculateScores(responses, template.questions);

    // Determine risk level
    const riskLevel = this.determineRiskLevel(scores);

    // Generate recommendations
    const recommendations = this.generateRecommendations(scores, riskLevel);

    // Create and save the assessment result
    const result = new AssessmentResult({
      userId: new Types.ObjectId(userId),
      assessmentType,
      responses,
      scores,
      riskLevel,
      recommendations,
      completedAt: new Date(),
    });

    await result.save();

    return result;
  }

  /**
   * Get assessment history for a user
   * Requirements: 5.4 - Display trends over time
   *
   * @param userId - User ID
   * @param limit - Maximum number of results
   * @returns Array of assessment results
   */
  async getAssessmentHistory(
    userId: string,
    limit: number = 10
  ): Promise<IAssessmentResult[]> {
    const results = await AssessmentResult.find({
      userId: new Types.ObjectId(userId),
    })
      .sort({ completedAt: -1 })
      .limit(limit)
      .lean();

    return results as unknown as IAssessmentResult[];
  }

  /**
   * Get assessment history by type
   *
   * @param userId - User ID
   * @param assessmentType - Type of assessment
   * @param limit - Maximum number of results
   * @returns Array of assessment results
   */
  async getAssessmentHistoryByType(
    userId: string,
    assessmentType: AssessmentType,
    limit: number = 10
  ): Promise<IAssessmentResult[]> {
    const results = await AssessmentResult.find({
      userId: new Types.ObjectId(userId),
      assessmentType,
    })
      .sort({ completedAt: -1 })
      .limit(limit)
      .lean();

    return results as unknown as IAssessmentResult[];
  }

  /**
   * Get a specific assessment result
   *
   * @param assessmentId - Assessment result ID
   * @param userId - User ID (for authorization)
   * @returns Assessment result or null
   */
  async getAssessmentResult(
    assessmentId: string,
    userId: string
  ): Promise<IAssessmentResult | null> {
    const result = await AssessmentResult.findOne({
      _id: new Types.ObjectId(assessmentId),
      userId: new Types.ObjectId(userId),
    }).lean();

    return result as unknown as IAssessmentResult | null;
  }

  /**
   * Calculate trends from assessment history
   * Requirements: 5.4 - Calculate trends over time
   *
   * @param history - Array of assessment results
   * @returns Trend analysis
   */
  calculateTrends(history: IAssessmentResult[]): {
    stressTrend: 'improving' | 'stable' | 'worsening';
    anxietyTrend: 'improving' | 'stable' | 'worsening';
    burnoutTrend: 'improving' | 'stable' | 'worsening';
    overallTrend: 'improving' | 'stable' | 'worsening';
  } {
    if (history.length < 2) {
      return {
        stressTrend: 'stable',
        anxietyTrend: 'stable',
        burnoutTrend: 'stable',
        overallTrend: 'stable',
      };
    }

    // Sort by date (newest first)
    const sorted = [...history].sort(
      (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
    );

    const calculateTrend = (
      current: number,
      previous: number
    ): 'improving' | 'stable' | 'worsening' => {
      const diff = current - previous;
      const threshold = 5; // 5% change threshold

      if (diff < -threshold) return 'improving'; // Lower score is better
      if (diff > threshold) return 'worsening';
      return 'stable';
    };

    const latest = sorted[0];
    const previous = sorted[1];

    return {
      stressTrend: calculateTrend(latest.scores.stress, previous.scores.stress),
      anxietyTrend: calculateTrend(latest.scores.anxiety, previous.scores.anxiety),
      burnoutTrend: calculateTrend(latest.scores.burnout, previous.scores.burnout),
      overallTrend: calculateTrend(latest.scores.overall, previous.scores.overall),
    };
  }

  /**
   * Get active questionnaire template
   *
   * @param type - Assessment type
   * @returns Questionnaire template or null
   */
  async getQuestionnaireTemplate(type: AssessmentType) {
    return QuestionnaireTemplate.findOne({
      type,
      isActive: true,
    }).sort({ version: -1 });
  }
}

// Export singleton instance
export const assessmentService = new AssessmentService();
export default assessmentService;

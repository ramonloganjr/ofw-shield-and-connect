/**
 * Finance Service
 * Requirements: 10.1 - Remittance comparison
 * Requirements: 11.1-11.5 - Budgeting & expense tracking
 * Requirements: 12.1-12.5 - Savings goals & vouchers
 */

import { Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import {
  Expense,
  BudgetLimit,
  SavingsGoal,
  Voucher,
  RemittanceService,
  IExpense,
  IBudgetLimit,
  ISavingsGoal,
  IVoucher,
  IRemittanceService,
} from '../models/finance.model';

/**
 * Remittance Comparison Result
 */
export interface RemittanceComparison {
  serviceId: string;
  serviceName: string;
  fee: number;
  exchangeRate: number;
  totalCost: number;
  recipientReceives: number;
  deliveryTime: string;
  rating: number;
  rateUpdatedAt: Date;
}

/**
 * Spending Summary
 */
export interface SpendingSummary {
  total: number;
  byCategory: Record<string, number>;
  period: string;
  currency: string;
}

/**
 * Finance Service Class
 */
class FinanceService {
  // ==================== REMITTANCE ====================

  /**
   * Compare remittance services
   * Requirements: 10.1 - Display services sorted by total cost
   */
  async compareRemittanceServices(
    amount: number,
    fromCountry: string,
    toCountry: string
  ): Promise<RemittanceComparison[]> {
    const services = await RemittanceService.find({
      isActive: true,
      supportedCountries: { $all: [fromCountry, toCountry] },
    }).lean();

    const comparisons: RemittanceComparison[] = services.map((service) => {
      const fee = service.fees.fixed + (amount * service.fees.percentage) / 100;
      const totalCost = fee;
      const recipientReceives = (amount - fee) * service.exchangeRate;

      return {
        serviceId: service._id.toString(),
        serviceName: service.name,
        fee,
        exchangeRate: service.exchangeRate,
        totalCost,
        recipientReceives,
        deliveryTime: service.deliveryTime,
        rating: service.rating,
        rateUpdatedAt: service.rateUpdatedAt,
      };
    });

    // Sort by total cost (ascending)
    comparisons.sort((a, b) => a.totalCost - b.totalCost);

    return comparisons;
  }

  /**
   * Check if exchange rates are fresh (within 4 hours)
   * Requirements: 10.2 - Rates updated within last 4 hours
   */
  isRateFresh(rateUpdatedAt: Date): boolean {
    const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60 * 1000);
    return new Date(rateUpdatedAt) > fourHoursAgo;
  }

  // ==================== EXPENSES ====================

  /**
   * Add an expense
   * Requirements: 11.1 - Categorize and store transactions
   */
  async addExpense(
    userId: string,
    amount: number,
    category: string,
    description: string,
    currency: string = 'PHP',
    timestamp?: Date
  ): Promise<IExpense> {
    // Validate amount
    if (amount <= 0 || !Number.isFinite(amount)) {
      throw new Error('Expense amount must be a positive number');
    }

    const expense = new Expense({
      userId: new Types.ObjectId(userId),
      amount,
      currency,
      category: category.trim(),
      // Issue #5 fix: Trim and limit description length
      description: description.trim().slice(0, 500),
      timestamp: timestamp || new Date(),
    });

    await expense.save();
    return expense;
  }

  /**
   * Get expenses for a user
   */
  async getExpenses(
    userId: string,
    startDate?: Date,
    endDate?: Date,
    category?: string,
    limit: number = 50
  ): Promise<IExpense[]> {
    const query: Record<string, unknown> = {
      userId: new Types.ObjectId(userId),
    };

    if (startDate || endDate) {
      query.timestamp = {};
      if (startDate) (query.timestamp as Record<string, Date>).$gte = startDate;
      if (endDate) (query.timestamp as Record<string, Date>).$lte = endDate;
    }

    if (category) {
      query.category = category;
    }

    return Expense.find(query)
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean().exec() as unknown as Promise<IExpense[]>;
  }

  /**
   * Get spending summary
   * Requirements: 11.2 - Display spending summaries with visual charts
   */
  async getSpendingSummary(
    userId: string,
    period: 'week' | 'month' | 'year'
  ): Promise<SpendingSummary> {
    const now = new Date();
    let startDate: Date;

    switch (period) {
      case 'week':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'month':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      case 'year':
        startDate = new Date(now.getFullYear(), 0, 1);
        break;
    }

    const expenses = await Expense.find({
      userId: new Types.ObjectId(userId),
      timestamp: { $gte: startDate, $lte: now },
    }).lean();

    const byCategory: Record<string, number> = {};
    let total = 0;

    for (const expense of expenses) {
      total += expense.amount;
      byCategory[expense.category] = (byCategory[expense.category] || 0) + expense.amount;
    }

    return {
      total: Math.round(total * 100) / 100,
      byCategory,
      period,
      currency: 'PHP',
    };
  }

  /**
   * Set budget limit
   * Requirements: 11.3 - Track spending against limits
   */
  async setBudgetLimit(
    userId: string,
    category: string,
    limit: number,
    period: 'weekly' | 'monthly' | 'yearly' = 'monthly',
    notifyAt: number = 80
  ): Promise<IBudgetLimit> {
    return BudgetLimit.findOneAndUpdate(
      { userId: new Types.ObjectId(userId), category },
      { limit, period, notifyAt },
      { upsert: true, new: true }
    ) as Promise<IBudgetLimit>;
  }

  /**
   * Check budget status
   */
  async checkBudgetStatus(
    userId: string,
    category: string
  ): Promise<{ limit: number; spent: number; percentage: number; exceeded: boolean } | null> {
    const budgetLimit = await BudgetLimit.findOne({
      userId: new Types.ObjectId(userId),
      category,
    });

    if (!budgetLimit) return null;

    const now = new Date();
    let startDate: Date;

    switch (budgetLimit.period) {
      case 'weekly':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'monthly':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      case 'yearly':
        startDate = new Date(now.getFullYear(), 0, 1);
        break;
    }

    const expenses = await Expense.find({
      userId: new Types.ObjectId(userId),
      category,
      timestamp: { $gte: startDate },
    });

    const spent = expenses.reduce((sum, e) => sum + e.amount, 0);
    const percentage = Math.round((spent / budgetLimit.limit) * 100);

    return {
      limit: budgetLimit.limit,
      spent: Math.round(spent * 100) / 100,
      percentage,
      exceeded: spent >= budgetLimit.limit,
    };
  }

  // ==================== SAVINGS GOALS ====================

  /**
   * Create savings goal
   * Requirements: 12.1 - Track progress and display percentage
   */
  async createSavingsGoal(
    userId: string,
    name: string,
    targetAmount: number,
    currency: string = 'PHP',
    deadline?: Date
  ): Promise<ISavingsGoal> {
    const goal = new SavingsGoal({
      userId: new Types.ObjectId(userId),
      name,
      targetAmount,
      currentAmount: 0,
      currency,
      deadline,
      contributions: [],
    });

    await goal.save();
    return goal;
  }

  /**
   * Add contribution to goal
   * Requirements: 12.2 - Update balance and log contribution
   */
  async contributeToGoal(
    goalId: string,
    userId: string,
    amount: number
  ): Promise<ISavingsGoal | null> {
    // Issue #4 fix: Validate positive contribution amount
    if (amount <= 0) {
      throw new Error('Contribution amount must be positive');
    }
    if (!Number.isFinite(amount)) {
      throw new Error('Invalid contribution amount');
    }

    const goal = await SavingsGoal.findOne({
      _id: new Types.ObjectId(goalId),
      userId: new Types.ObjectId(userId),
    });

    if (!goal) return null;

    goal.currentAmount += amount;
    goal.contributions.push({
      amount,
      timestamp: new Date(),
    });

    await goal.save();
    return goal;
  }

  /**
   * Get savings goal progress
   * Requirements: 12.1 - Display percentage completion
   */
  getGoalProgress(goal: ISavingsGoal): number {
    if (goal.targetAmount === 0) return 100;
    return Math.round((goal.currentAmount / goal.targetAmount) * 10000) / 100;
  }

  /**
   * Get user's savings goals
   */
  async getSavingsGoals(userId: string): Promise<ISavingsGoal[]> {
    return SavingsGoal.find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .lean().exec() as unknown as Promise<ISavingsGoal[]>;
  }

  // ==================== VOUCHERS ====================

  /**
   * Generate unique voucher code
   */
  private generateVoucherCode(): string {
    return `OFW-${uuidv4().substring(0, 8).toUpperCase()}`;
  }

  /**
   * Send voucher
   * Requirements: 12.3 - Generate redeemable code
   */
  async sendVoucher(
    senderId: string,
    recipientPhone: string,
    amount: number,
    type: 'grocery' | 'tuition' | 'medical' | 'general',
    expiresInDays: number = 30,
    merchantId?: string
  ): Promise<IVoucher> {
    const code = this.generateVoucherCode();
    const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

    const voucher = new Voucher({
      senderId: new Types.ObjectId(senderId),
      recipientPhone,
      amount,
      type,
      merchantId,
      code,
      status: 'active',
      expiresAt,
    });

    await voucher.save();
    return voucher;
  }

  /**
   * Redeem voucher
   * Requirements: 12.4 - Process redemption with status update
   */
  async redeemVoucher(code: string): Promise<IVoucher | null> {
    const voucher = await Voucher.findOne({
      code,
      status: 'active',
      expiresAt: { $gt: new Date() },
    });

    if (!voucher) return null;

    voucher.status = 'redeemed';
    voucher.redeemedAt = new Date();
    await voucher.save();

    return voucher;
  }

  /**
   * Get voucher status
   */
  async getVoucherStatus(voucherId: string): Promise<IVoucher | null> {
    return Voucher.findById(voucherId).lean().exec() as unknown as Promise<IVoucher | null>;
  }

  /**
   * Get user's sent vouchers
   */
  async getSentVouchers(userId: string): Promise<IVoucher[]> {
    return Voucher.find({ senderId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .lean().exec() as unknown as Promise<IVoucher[]>;
  }

  /**
   * Handle expired vouchers
   * Requirements: 12.5 - Handle expired vouchers
   */
  async processExpiredVouchers(): Promise<number> {
    const result = await Voucher.updateMany(
      {
        status: 'active',
        expiresAt: { $lt: new Date() },
      },
      { status: 'expired' }
    );

    return result.modifiedCount;
  }

  /**
   * Export expenses to CSV format
   * Requirements: 11.4 - Generate downloadable report
   */
  async exportExpenses(
    userId: string,
    startDate?: Date,
    endDate?: Date,
    format: 'csv' | 'json' = 'csv'
  ): Promise<string> {
    const expenses = await this.getExpenses(userId, startDate, endDate, undefined, 1000);

    if (format === 'json') {
      return JSON.stringify(expenses, null, 2);
    }

    // CSV format
    const headers = ['Date', 'Category', 'Amount', 'Currency', 'Description'];
    const rows = expenses.map((e) => [
      new Date(e.timestamp).toISOString().split('T')[0],
      e.category,
      e.amount.toString(),
      e.currency,
      `"${e.description.replace(/"/g, '""')}"`,
    ]);

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  /**
   * Delete expense
   */
  async deleteExpense(expenseId: string, userId: string): Promise<boolean> {
    const result = await Expense.deleteOne({
      _id: new Types.ObjectId(expenseId),
      userId: new Types.ObjectId(userId),
    });

    return result.deletedCount > 0;
  }

  /**
   * Update expense
   */
  async updateExpense(
    expenseId: string,
    userId: string,
    updates: Partial<Pick<IExpense, 'amount' | 'category' | 'description'>>
  ): Promise<IExpense | null> {
    return Expense.findOneAndUpdate(
      {
        _id: new Types.ObjectId(expenseId),
        userId: new Types.ObjectId(userId),
      },
      updates,
      { new: true }
    ).lean().exec() as unknown as Promise<IExpense | null>;
  }

  // ==================== REMITTANCE SERVICE INTEGRATION ====================

  /**
   * Get remittance service details
   * Requirements: 10.1 - Remittance comparison
   */
  async getRemittanceService(serviceId: string): Promise<IRemittanceService | null> {
    return RemittanceService.findById(serviceId).lean().exec() as unknown as Promise<IRemittanceService | null>;
  }

  /**
   * Add or update remittance service (admin)
   * Requirements: 10.1, 10.2 - Remittance service integration
   */
  async upsertRemittanceService(
    serviceData: {
      name: string;
      supportedCountries: string[];
      fees: { fixed: number; percentage: number };
      exchangeRate: number;
      deliveryTime: string;
      rating?: number;
    }
  ): Promise<IRemittanceService> {
    return RemittanceService.findOneAndUpdate(
      { name: serviceData.name },
      {
        ...serviceData,
        rateUpdatedAt: new Date(),
        isActive: true,
      },
      { upsert: true, new: true }
    ) as Promise<IRemittanceService>;
  }

  /**
   * Update exchange rate for a service
   * Requirements: 10.2 - Rates updated within last 4 hours
   */
  async updateExchangeRate(
    serviceId: string,
    exchangeRate: number
  ): Promise<IRemittanceService | null> {
    return RemittanceService.findByIdAndUpdate(
      serviceId,
      {
        exchangeRate,
        rateUpdatedAt: new Date(),
      },
      { new: true }
    ).lean().exec() as unknown as Promise<IRemittanceService | null>;
  }

  /**
   * Get all remittance services
   */
  async getAllRemittanceServices(): Promise<IRemittanceService[]> {
    return RemittanceService.find({ isActive: true })
      .sort({ rating: -1 })
      .lean().exec() as unknown as Promise<IRemittanceService[]>;
  }

  /**
   * Add service review/rating
   * Requirements: 10.4 - Display aggregate ratings
   */
  async addServiceReview(
    serviceId: string,
    userId: string,
    rating: number,
    review?: string
  ): Promise<IRemittanceService | null> {
    const service = await RemittanceService.findById(serviceId);
    if (!service) return null;

    // Calculate new average rating
    const currentTotal = service.rating * (service as any).ratingCount;
    const newCount = (service as any).ratingCount + 1;
    const newRating = (currentTotal + rating) / newCount;

    return RemittanceService.findByIdAndUpdate(
      serviceId,
      {
        rating: Math.round(newRating * 10) / 10,
        ratingCount: newCount,
      },
      { new: true }
    ).lean().exec() as unknown as Promise<IRemittanceService | null>;
  }

  /**
   * Get services by country corridor
   * Requirements: 10.1 - Compare services for specific corridors
   */
  async getServicesByCountries(
    fromCountry: string,
    toCountry: string
  ): Promise<IRemittanceService[]> {
    return RemittanceService.find({
      isActive: true,
      supportedCountries: { $all: [fromCountry, toCountry] },
    })
      .sort({ rating: -1 })
      .lean().exec() as unknown as Promise<IRemittanceService[]>;
  }

  /**
   * Get stale rates (older than 4 hours)
   * Requirements: 10.2 - Rate freshness
   */
  async getStaleRates(): Promise<IRemittanceService[]> {
    const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60 * 1000);
    return RemittanceService.find({
      isActive: true,
      rateUpdatedAt: { $lt: fourHoursAgo },
    }).lean().exec() as unknown as Promise<IRemittanceService[]>;
  }

  // ==================== SAVINGS GOAL PROGRESS ====================

  /**
   * Get goal progress tracking
   * Requirements: 12.1 - Track progress and display percentage
   */
  async getGoalWithProgress(goalId: string, userId: string): Promise<{
    goal: ISavingsGoal;
    progress: number;
    remaining: number;
    daysUntilDeadline?: number;
  } | null> {
    const goal = await SavingsGoal.findOne({
      _id: new Types.ObjectId(goalId),
      userId: new Types.ObjectId(userId),
    }).lean() as any as ISavingsGoal | null;

    if (!goal) return null;

    const progress = this.getGoalProgress(goal);
    const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);

    let daysUntilDeadline: number | undefined;
    if (goal.deadline) {
      const msUntilDeadline = new Date(goal.deadline).getTime() - Date.now();
      daysUntilDeadline = Math.ceil(msUntilDeadline / (24 * 60 * 60 * 1000));
    }

    return {
      goal,
      progress,
      remaining,
      daysUntilDeadline,
    };
  }

  /**
   * Delete savings goal
   */
  async deleteSavingsGoal(goalId: string, userId: string): Promise<boolean> {
    const result = await SavingsGoal.deleteOne({
      _id: new Types.ObjectId(goalId),
      userId: new Types.ObjectId(userId),
    });

    return result.deletedCount > 0;
  }

  /**
   * Update savings goal
   */
  async updateSavingsGoal(
    goalId: string,
    userId: string,
    updates: Partial<Pick<ISavingsGoal, 'name' | 'targetAmount' | 'deadline'>>
  ): Promise<ISavingsGoal | null> {
    return SavingsGoal.findOneAndUpdate(
      {
        _id: new Types.ObjectId(goalId),
        userId: new Types.ObjectId(userId),
      },
      updates,
      { new: true }
    ).lean().exec() as unknown as Promise<ISavingsGoal | null>;
  }
}

// Export singleton instance
export const financeService = new FinanceService();
export default financeService;

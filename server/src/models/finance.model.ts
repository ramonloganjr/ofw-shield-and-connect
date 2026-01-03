import mongoose, { Schema, Document, Types } from 'mongoose';
import { baseSchemaOptions, encryptedFieldSchema } from './base.schema';

/**
 * Expense Interface
 * Requirements: 11.1 - Categorize and store transactions
 */
export interface IExpense extends Document {
  userId: Types.ObjectId;
  amount: number;
  currency: string;
  category: string;
  description: string;
  encryptedDetails?: {
    encrypted: string;
    iv: string;
    salt: string;
    tag: string;
  };
  timestamp: Date;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Budget Limit Interface
 * Requirements: 11.3 - Track spending against limits
 */
export interface IBudgetLimit extends Document {
  userId: Types.ObjectId;
  category: string;
  limit: number;
  currency: string;
  period: 'weekly' | 'monthly' | 'yearly';
  notifyAt: number; // percentage (e.g., 80)
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Savings Goal Interface
 * Requirements: 12.1 - Track progress and display percentage completion
 */
export interface ISavingsGoal extends Document {
  userId: Types.ObjectId;
  name: string;
  targetAmount: number;
  currentAmount: number;
  currency: string;
  deadline?: Date;
  contributions: {
    amount: number;
    timestamp: Date;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Voucher Interface
 * Requirements: 12.3 - Generate redeemable codes
 */
export interface IVoucher extends Document {
  senderId: Types.ObjectId;
  recipientPhone: string;
  amount: number;
  currency: string;
  type: 'grocery' | 'tuition' | 'medical' | 'general';
  merchantId?: string;
  code: string;
  status: 'active' | 'redeemed' | 'expired' | 'cancelled';
  expiresAt: Date;
  redeemedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Remittance Service Interface
 * Requirements: 10.1 - Display available services sorted by total cost
 */
export interface IRemittanceService extends Document {
  name: string;
  logo?: string;
  website: string;
  supportedCountries: string[];
  fees: {
    fixed: number;
    percentage: number;
    currency: string;
  };
  exchangeRate: number;
  rateUpdatedAt: Date;
  deliveryTime: string;
  rating: number;
  ratingCount: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// Expense Schema
const expenseSchema = new Schema<IExpense>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'PHP' },
    category: { type: String, required: true, index: true },
    description: { type: String, required: true },
    encryptedDetails: { type: encryptedFieldSchema },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  baseSchemaOptions
);

expenseSchema.index({ userId: 1, timestamp: -1 });
expenseSchema.index({ userId: 1, category: 1, timestamp: -1 });

// Budget Limit Schema
const budgetLimitSchema = new Schema<IBudgetLimit>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    category: { type: String, required: true },
    limit: { type: Number, required: true },
    currency: { type: String, default: 'PHP' },
    period: { type: String, enum: ['weekly', 'monthly', 'yearly'], default: 'monthly' },
    notifyAt: { type: Number, default: 80 },
  },
  baseSchemaOptions
);

budgetLimitSchema.index({ userId: 1, category: 1 }, { unique: true });

// Savings Goal Schema
const savingsGoalSchema = new Schema<ISavingsGoal>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    targetAmount: { type: Number, required: true },
    currentAmount: { type: Number, default: 0 },
    currency: { type: String, default: 'PHP' },
    deadline: { type: Date },
    contributions: [
      {
        amount: { type: Number, required: true },
        timestamp: { type: Date, default: Date.now },
      },
    ],
  },
  baseSchemaOptions
);

// Voucher Schema
const voucherSchema = new Schema<IVoucher>(
  {
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recipientPhone: { type: String, required: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'PHP' },
    type: {
      type: String,
      enum: ['grocery', 'tuition', 'medical', 'general'],
      required: true,
    },
    merchantId: { type: String },
    code: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ['active', 'redeemed', 'expired', 'cancelled'],
      default: 'active',
      index: true,
    },
    expiresAt: { type: Date, required: true, index: true },
    redeemedAt: { type: Date },
  },
  baseSchemaOptions
);

// Remittance Service Schema
const remittanceServiceSchema = new Schema<IRemittanceService>(
  {
    name: { type: String, required: true },
    logo: { type: String },
    website: { type: String, required: true },
    supportedCountries: { type: [String], default: [] },
    fees: {
      fixed: { type: Number, default: 0 },
      percentage: { type: Number, default: 0 },
      currency: { type: String, default: 'USD' },
    },
    exchangeRate: { type: Number, required: true },
    rateUpdatedAt: { type: Date, default: Date.now },
    deliveryTime: { type: String, required: true },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  baseSchemaOptions
);

// Models
export const Expense = mongoose.model<IExpense>('Expense', expenseSchema);
export const BudgetLimit = mongoose.model<IBudgetLimit>('BudgetLimit', budgetLimitSchema);
export const SavingsGoal = mongoose.model<ISavingsGoal>('SavingsGoal', savingsGoalSchema);
export const Voucher = mongoose.model<IVoucher>('Voucher', voucherSchema);
export const RemittanceService = mongoose.model<IRemittanceService>('RemittanceService', remittanceServiceSchema);

export default { Expense, BudgetLimit, SavingsGoal, Voucher, RemittanceService };

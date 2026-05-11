import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import financeService from '../services/finance.service';
import { authenticate } from '../middleware/auth.middleware';
import { validateBody, validateQuery, validateParams } from '../middleware/validate';
import { logger } from '../utils/logger';

const router = Router();
router.use(authenticate);

// ===== Schemas =====
const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const idParamSchema = z.object({ id: objectIdSchema });
const periodQuerySchema = z.object({
  period: z.enum(['week', 'month', 'year']).default('month'),
});
const listExpensesQuerySchema = z.object({
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  category: z.string().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
const addExpenseSchema = z.object({
  amount: z.number().positive().finite(),
  category: z.string().min(1).max(64),
  description: z.string().max(500).default(''),
  currency: z.string().length(3).default('PHP'),
  timestamp: z.coerce.date().optional(),
});
const setBudgetSchema = z.object({
  category: z.string().min(1).max(64),
  limit: z.number().positive().finite(),
  period: z.enum(['weekly', 'monthly', 'yearly']).default('monthly'),
  notifyAt: z.number().min(0).max(100).default(80),
});
const savingsGoalSchema = z.object({
  name: z.string().min(1).max(120),
  targetAmount: z.number().positive().finite(),
  currency: z.string().length(3).default('PHP'),
  deadline: z.coerce.date().optional(),
});
const contributionSchema = z.object({
  amount: z.number().positive().finite(),
});
const compareRemittanceSchema = z.object({
  fromCountry: z.string().length(2).regex(/^[A-Z]{2}$/, 'ISO 3166-1 alpha-2 country code'),
  toCountry: z.string().length(2).regex(/^[A-Z]{2}$/, 'ISO 3166-1 alpha-2 country code'),
  amount: z.coerce.number().positive().finite(),
});

// ===== Common helpers =====
function userIdOr401(req: Request, res: Response): string | null {
  const userId = req.user?.userId;
  if (!userId) {
    res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
    });
    return null;
  }
  return userId;
}

function handle(
  fn: (req: Request, res: Response) => Promise<void>
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    fn(req, res).catch(next);
  };
}

// ===== Expenses =====
router.get(
  '/expenses',
  validateQuery(listExpensesQuerySchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const { startDate, endDate, category, limit } = req.query as unknown as z.infer<
      typeof listExpensesQuerySchema
    >;
    const expenses = await financeService.getExpenses(userId, startDate, endDate, category, limit);
    res.json({ success: true, data: { expenses } });
  })
);

router.post(
  '/expenses',
  validateBody(addExpenseSchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const body = req.body as z.infer<typeof addExpenseSchema>;
    const expense = await financeService.addExpense(
      userId,
      body.amount,
      body.category,
      body.description,
      body.currency,
      body.timestamp
    );
    res.status(201).json({ success: true, data: { expense } });
  })
);

router.delete(
  '/expenses/:id',
  validateParams(idParamSchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const ok = await financeService.deleteExpense(req.params.id, userId);
    if (!ok) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Expense not found' },
      });
      return;
    }
    res.json({ success: true });
  })
);

router.get(
  '/summary',
  validateQuery(periodQuerySchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const { period } = req.query as unknown as z.infer<typeof periodQuerySchema>;
    const summary = await financeService.getSpendingSummary(userId, period);
    res.json({ success: true, data: summary });
  })
);

// ===== Budget =====
router.put(
  '/budget',
  validateBody(setBudgetSchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const body = req.body as z.infer<typeof setBudgetSchema>;
    const limit = await financeService.setBudgetLimit(
      userId,
      body.category,
      body.limit,
      body.period,
      body.notifyAt
    );
    res.json({ success: true, data: { limit } });
  })
);

router.get(
  '/budget/:category/status',
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const status = await financeService.checkBudgetStatus(userId, req.params.category);
    res.json({ success: true, data: status });
  })
);

// ===== Savings goals =====
router.get(
  '/goals',
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const goals = await financeService.getSavingsGoals(userId);
    res.json({ success: true, data: { goals } });
  })
);

router.post(
  '/goals',
  validateBody(savingsGoalSchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const body = req.body as z.infer<typeof savingsGoalSchema>;
    const goal = await financeService.createSavingsGoal(
      userId,
      body.name,
      body.targetAmount,
      body.currency,
      body.deadline
    );
    res.status(201).json({ success: true, data: { goal } });
  })
);

router.post(
  '/goals/:id/contributions',
  validateParams(idParamSchema),
  validateBody(contributionSchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const goal = await financeService.contributeToGoal(
      req.params.id,
      userId,
      (req.body as z.infer<typeof contributionSchema>).amount
    );
    if (!goal) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Savings goal not found' },
      });
      return;
    }
    res.json({ success: true, data: { goal } });
  })
);

// ===== Remittance compare =====
router.get(
  '/remittance/compare',
  validateQuery(compareRemittanceSchema),
  handle(async (req, res) => {
    const { fromCountry, toCountry, amount } = req.query as unknown as z.infer<
      typeof compareRemittanceSchema
    >;
    const results = await financeService.compareRemittanceServices(amount, fromCountry, toCountry);
    res.json({ success: true, data: { services: results } });
  })
);

// Centralized error handler for this router
router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  logger.error('Finance route error:', err);
  if (err instanceof Error && /must be|invalid/i.test(err.message)) {
    res.status(400).json({
      success: false,
      error: { code: 'BAD_REQUEST', message: err.message },
    });
    return;
  }
  res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'Failed to process finance request' },
  });
});

export default router;

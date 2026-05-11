import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import notificationService from '../services/notification.service';
import { authenticate } from '../middleware/auth.middleware';
import { validateBody, validateQuery } from '../middleware/validate';
import { logger } from '../utils/logger';

const router = Router();
router.use(authenticate);

const fcmTokenSchema = z.object({
  token: z.string().min(10).max(2048),
});

const timeRegex = /^([01]?\d|2[0-3]):[0-5]\d$/;
const categoriesSchema = z.object({
  sos: z.boolean(),
  messages: z.boolean(),
  community: z.boolean(),
  finance: z.boolean(),
  wellness: z.boolean(),
});

const updatePreferencesSchema = z.object({
  pushEnabled: z.boolean().optional(),
  smsEnabled: z.boolean().optional(),
  quietHoursStart: z.string().regex(timeRegex).optional(),
  quietHoursEnd: z.string().regex(timeRegex).optional(),
  categories: categoriesSchema.optional(),
});

const historyQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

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

function handle(fn: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

router.get(
  '/preferences',
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const preferences = await notificationService.getPreferences(userId);
    res.json({ success: true, data: { preferences } });
  })
);

router.put(
  '/preferences',
  validateBody(updatePreferencesSchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const updates = req.body as z.infer<typeof updatePreferencesSchema>;
    const preferences = await notificationService.updatePreferences(userId, updates);
    res.json({ success: true, data: { preferences } });
  })
);

router.post(
  '/fcm-tokens',
  validateBody(fcmTokenSchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    await notificationService.registerFcmToken(userId, req.body.token);
    res.status(201).json({ success: true });
  })
);

router.delete(
  '/fcm-tokens',
  validateBody(fcmTokenSchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    await notificationService.removeFcmToken(userId, req.body.token);
    res.json({ success: true });
  })
);

router.get(
  '/history',
  validateQuery(historyQuerySchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const { limit } = req.query as unknown as z.infer<typeof historyQuerySchema>;
    const history = await notificationService.getNotificationHistory(userId, limit);
    res.json({ success: true, data: { history } });
  })
);

router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  logger.error('Notifications route error:', err);
  res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'Failed to process notifications request' },
  });
});

export default router;

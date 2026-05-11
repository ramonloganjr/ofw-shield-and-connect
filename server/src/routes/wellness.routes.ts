import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import wellnessService from '../services/wellness.service';
import { authenticate } from '../middleware/auth.middleware';
import { validateBody, validateQuery, validateParams } from '../middleware/validate';
import { logger } from '../utils/logger';

const router = Router();
router.use(authenticate);

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const idParamSchema = z.object({ id: objectIdSchema });

const languageEnum = z.enum(['en', 'tl', 'ceb', 'ilo', 'hil', 'ar', 'zh']);

const contentQuerySchema = z.object({
  language: languageEnum.default('en'),
  type: z.string().optional(),
  category: z.string().optional(),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  tags: z.string().optional(), // comma-separated
  minDuration: z.coerce.number().min(0).optional(),
  maxDuration: z.coerce.number().min(0).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const searchQuerySchema = z.object({
  q: z.string().min(1).max(200),
  language: languageEnum.default('en'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const completionSchema = z.object({
  duration: z.number().int().min(0).max(60 * 60 * 24),
  rating: z.number().int().min(1).max(5).optional(),
  feedback: z.string().max(2000).optional(),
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

// ===== Content listing =====
router.get(
  '/content',
  validateQuery(contentQuerySchema),
  handle(async (req, res) => {
    const q = req.query as unknown as z.infer<typeof contentQuerySchema>;
    const tags = q.tags ? q.tags.split(',').map((t) => t.trim()).filter(Boolean) : undefined;
    const content = await wellnessService.getContent(
      q.language as never,
      {
        type: q.type as never,
        category: q.category as never,
        difficulty: q.difficulty,
        tags,
        minDuration: q.minDuration,
        maxDuration: q.maxDuration,
      },
      { page: q.page, pageSize: q.pageSize }
    );
    res.json({ success: true, data: { content } });
  })
);

router.get(
  '/content/search',
  validateQuery(searchQuerySchema),
  handle(async (req, res) => {
    const q = req.query as unknown as z.infer<typeof searchQuerySchema>;
    const results = await wellnessService.searchContent(q.q, q.language as never, {
      page: q.page,
      pageSize: q.pageSize,
    });
    res.json({ success: true, data: { results } });
  })
);

router.get(
  '/content/featured',
  handle(async (req, res) => {
    const language = (req.query.language as string) || 'en';
    const limit = Math.min(parseInt((req.query.limit as string) || '5', 10), 50);
    const featured = await wellnessService.getFeaturedContent(language as never, limit);
    res.json({ success: true, data: { featured } });
  })
);

// content/:id MUST come after /content/search and /content/featured
router.get(
  '/content/:id',
  validateParams(idParamSchema),
  handle(async (req, res) => {
    const content = await wellnessService.getContentById(req.params.id);
    if (!content) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Wellness content not found' },
      });
      return;
    }
    await wellnessService.incrementViewCount(req.params.id);
    res.json({ success: true, data: { content } });
  })
);

// ===== Completion tracking =====
router.post(
  '/content/:id/completions',
  validateParams(idParamSchema),
  validateBody(completionSchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const body = req.body as z.infer<typeof completionSchema>;
    const completion = await wellnessService.trackCompletion(
      userId,
      req.params.id,
      body.duration,
      body.rating,
      body.feedback
    );
    res.status(201).json({ success: true, data: { completion } });
  })
);

router.get(
  '/activity/history',
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const limit = Math.min(parseInt((req.query.limit as string) || '20', 10), 100);
    const history = await wellnessService.getActivityHistory(userId, limit);
    res.json({ success: true, data: { history } });
  })
);

router.get(
  '/activity/stats',
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const stats = await wellnessService.getActivityStats(userId);
    res.json({ success: true, data: stats });
  })
);

router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  logger.error('Wellness route error:', err);
  res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'Failed to process wellness request' },
  });
});

export default router;

import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import chatService, { EncryptedContent } from '../services/chat.service';
import { authenticate } from '../middleware/auth.middleware';
import { validateBody, validateQuery, validateParams } from '../middleware/validate';
import { logger } from '../utils/logger';

const router = Router();
router.use(authenticate);

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const sessionIdParamSchema = z.object({ sessionId: objectIdSchema });
const messageIdParamSchema = z.object({ messageId: objectIdSchema });

const sessionTypeEnum = z.enum(['counselor', 'peer', 'group']);

const createSessionSchema = z.object({
  recipientId: objectIdSchema,
  type: sessionTypeEnum,
});

const encryptedContentSchema = z.object({
  encrypted: z.string().min(1).max(64_000),
  iv: z.string().min(1).max(256),
  salt: z.string().min(1).max(256),
  tag: z.string().min(1).max(256),
});

const sendMessageSchema = z.object({
  encryptedContent: encryptedContentSchema,
  replyTo: objectIdSchema.optional(),
});

const listSessionsQuery = z.object({
  type: sessionTypeEnum.optional(),
});

const listMessagesQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
  before: z.coerce.date().optional(),
  after: z.coerce.date().optional(),
});

const markIdsSchema = z.object({
  messageIds: z.array(objectIdSchema).min(1).max(200),
});

const reportSchema = z.object({
  messageId: objectIdSchema,
  reason: z.string().min(1).max(60),
  description: z.string().max(2000).optional(),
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

async function userIsParticipant(sessionId: string, userId: string): Promise<boolean> {
  const session = await chatService.getSession(sessionId);
  if (!session) return false;
  return session.participants.some((p) => p.toString() === userId);
}

// ===== Sessions =====
router.get(
  '/sessions',
  validateQuery(listSessionsQuery),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const { type } = req.query as unknown as z.infer<typeof listSessionsQuery>;
    const sessions = await chatService.getUserSessions(userId, type);
    res.json({ success: true, data: { sessions } });
  })
);

router.post(
  '/sessions',
  validateBody(createSessionSchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const { recipientId, type } = req.body as z.infer<typeof createSessionSchema>;
    const session = await chatService.createSession(userId, recipientId, type);
    res.status(201).json({ success: true, data: { session } });
  })
);

router.get(
  '/unread/count',
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const count = await chatService.getUnreadCount(userId);
    res.json({ success: true, data: { count } });
  })
);

// ===== Messages =====
router.get(
  '/sessions/:sessionId/messages',
  validateParams(sessionIdParamSchema),
  validateQuery(listMessagesQuery),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    if (!(await userIsParticipant(req.params.sessionId, userId))) {
      res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Not a participant of this session' },
      });
      return;
    }
    const pagination = req.query as unknown as z.infer<typeof listMessagesQuery>;
    const messages = await chatService.getMessages(req.params.sessionId, pagination);
    res.json({ success: true, data: { messages } });
  })
);

router.post(
  '/sessions/:sessionId/messages',
  validateParams(sessionIdParamSchema),
  validateBody(sendMessageSchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    if (!(await userIsParticipant(req.params.sessionId, userId))) {
      res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Not a participant of this session' },
      });
      return;
    }
    const { encryptedContent, replyTo } = req.body as z.infer<typeof sendMessageSchema>;
    const receipt = await chatService.sendMessage(
      req.params.sessionId,
      userId,
      encryptedContent as EncryptedContent,
      replyTo
    );
    res.status(201).json({ success: true, data: receipt });
  })
);

router.post(
  '/messages/delivered',
  validateBody(markIdsSchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const { messageIds } = req.body as z.infer<typeof markIdsSchema>;
    await chatService.markAsDelivered(messageIds);
    res.json({ success: true });
  })
);

router.post(
  '/messages/read',
  validateBody(markIdsSchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const { messageIds } = req.body as z.infer<typeof markIdsSchema>;
    await chatService.markAsRead(messageIds, userId);
    res.json({ success: true });
  })
);

router.delete(
  '/messages/:messageId',
  validateParams(messageIdParamSchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const ok = await chatService.deleteMessage(req.params.messageId, userId);
    if (!ok) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Message not found or not yours' },
      });
      return;
    }
    res.json({ success: true });
  })
);

// ===== Content reporting =====
router.post(
  '/reports',
  validateBody(reportSchema),
  handle(async (req, res) => {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const body = req.body as z.infer<typeof reportSchema>;
    const receipt = await chatService.reportContent(body.messageId, userId, body.reason, body.description);
    res.status(201).json({ success: true, data: receipt });
  })
);

router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  logger.error('Chat route error:', err);
  res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'Failed to process chat request' },
  });
});

export default router;

import { Router, Request, Response } from 'express';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: process.env.npm_package_version || '1.0.0',
  });
});

router.get('/ready', (_req: Request, res: Response) => {
  // Check database connection and other dependencies
  res.json({
    status: 'ready',
    timestamp: new Date().toISOString(),
  });
});

export default router;

import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import { sosService, GeoLocation, SOSActivationOptions } from '../services/sos.service';
import { logger } from '../utils/logger';

const router = Router();

/**
 * POST /api/sos/activate
 * Activate an SOS alert
 * Requirements: 1.1, 1.5
 */
router.post('/activate', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const { latitude, longitude, accuracy, enableRecording, recordingType, customMessage } = req.body;

    // Validate location
    if (typeof latitude !== 'number' || typeof longitude !== 'number') {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_LOCATION', message: 'Valid latitude and longitude are required' },
      });
    }

    const location: GeoLocation = {
      latitude,
      longitude,
      accuracy: typeof accuracy === 'number' ? accuracy : undefined,
    };

    const options: SOSActivationOptions = {
      enableRecording: enableRecording === true,
      recordingType: recordingType === 'video' ? 'video' : 'audio',
      customMessage: typeof customMessage === 'string' ? customMessage.slice(0, 500) : undefined,
    };

    const result = await sosService.activateAlert(userId, location, options);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'SOS_ACTIVATION_FAILED', message: result.error },
      });
    }

    logger.info(`SOS alert activated for user ${userId}`);

    return res.status(201).json({
      success: true,
      data: {
        alertId: result.alert?._id,
        status: result.alert?.status,
        gracePeriodEndsAt: result.alert?.gracePeriodEndsAt,
        notificationsSent: result.notificationsSent,
        notificationsFailed: result.notificationsFailed,
      },
    });
  } catch (error) {
    logger.error('SOS activation error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to activate SOS alert' },
    });
  }
});


/**
 * POST /api/sos/:alertId/cancel
 * Cancel an active SOS alert within grace period
 * Requirements: 1.5
 */
router.post('/:alertId/cancel', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { alertId } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const result = await sosService.cancelAlert(alertId, userId);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'CANCEL_FAILED', message: result.error },
      });
    }

    return res.json({
      success: true,
      message: 'SOS alert cancelled successfully',
    });
  } catch (error) {
    logger.error('SOS cancellation error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to cancel SOS alert' },
    });
  }
});

/**
 * POST /api/sos/:alertId/resolve
 * Resolve an active SOS alert
 */
router.post('/:alertId/resolve', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { alertId } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const result = await sosService.resolveAlert(alertId, userId);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'RESOLVE_FAILED', message: result.error },
      });
    }

    return res.json({
      success: true,
      message: 'SOS alert resolved successfully',
    });
  } catch (error) {
    logger.error('SOS resolution error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to resolve SOS alert' },
    });
  }
});

/**
 * POST /api/sos/:alertId/location
 * Update location during active alert
 * Requirements: 1.1
 */
router.post('/:alertId/location', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { alertId } = req.params;
    const { latitude, longitude, accuracy } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    if (typeof latitude !== 'number' || typeof longitude !== 'number') {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_LOCATION', message: 'Valid latitude and longitude are required' },
      });
    }

    const location: GeoLocation = {
      latitude,
      longitude,
      accuracy: typeof accuracy === 'number' ? accuracy : undefined,
    };

    const result = await sosService.updateLocation(alertId, userId, location);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'UPDATE_FAILED', message: result.error },
      });
    }

    return res.json({
      success: true,
      message: 'Location updated successfully',
    });
  } catch (error) {
    logger.error('Location update error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to update location' },
    });
  }
});


/**
 * GET /api/sos/active
 * Get active SOS alert for current user
 */
router.get('/active', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const alert = await sosService.getActiveAlert(userId);

    return res.json({
      success: true,
      data: alert
        ? {
            alertId: alert._id,
            status: alert.status,
            activatedAt: alert.activatedAt,
            gracePeriodEndsAt: alert.gracePeriodEndsAt,
            currentLocation: alert.locationHistory[alert.locationHistory.length - 1],
            notifiedContacts: alert.notifiedContacts.length,
          }
        : null,
    });
  } catch (error) {
    logger.error('Get active alert error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to get active alert' },
    });
  }
});

/**
 * GET /api/sos/history
 * Get SOS alert history for current user
 *
 * Note: declared BEFORE /:alertId so Express's first-match router doesn't
 * route /history into the dynamic param.
 */
router.get('/history', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const limit = Math.min(parseInt(req.query.limit as string) || 10, 50);
    const skip = parseInt(req.query.skip as string) || 0;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const alerts = await sosService.getAlertHistory(userId, limit, skip);

    return res.json({
      success: true,
      data: alerts.map((alert) => ({
        alertId: alert._id,
        status: alert.status,
        activatedAt: alert.activatedAt,
        resolvedAt: alert.resolvedAt,
        cancelledAt: alert.cancelledAt,
        notifiedContacts: alert.notifiedContacts.length,
      })),
    });
  } catch (error) {
    logger.error('Get alert history error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to get alert history' },
    });
  }
});

/**
 * GET /api/sos/:alertId
 * Get SOS alert details
 */
router.get('/:alertId', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { alertId } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const alert = await sosService.getAlertById(alertId, userId);

    if (!alert) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Alert not found' },
      });
    }

    return res.json({
      success: true,
      data: alert,
    });
  } catch (error) {
    logger.error('Get alert error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to get alert' },
    });
  }
});

export default router;

import { Router, Request, Response } from 'express';
import contactsService from '../services/contacts.service';
import { authenticate } from '../middleware/auth.middleware';
import { logger } from '../utils/logger';

const router = Router();

// All routes require authentication
router.use(authenticate);

/**
 * GET /api/contacts
 * Get all trusted contacts for the authenticated user
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const result = await contactsService.getContacts(userId);

    if (!result.success) {
      return res.status(404).json({
        success: false,
        error: { code: result.error, message: result.message },
      });
    }

    // Check if user needs reminder about contacts
    const hasMinimum = await contactsService.hasMinimumContacts(userId);

    return res.status(200).json({
      success: true,
      data: {
        contacts: result.contacts,
        needsContactReminder: !hasMinimum,
      },
    });
  } catch (error) {
    logger.error('Get contacts endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    });
  }
});


/**
 * POST /api/contacts
 * Add a new trusted contact
 * Requirements: 2.1 - validate phone and store contact
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const { name, phone, email, relationship, notifyOnSOS } = req.body;

    // Validate required fields
    if (!name || !phone || !relationship) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_FIELDS', message: 'Name, phone, and relationship are required' },
      });
    }

    const result = await contactsService.addContact(userId, {
      name,
      phone,
      email,
      relationship,
      notifyOnSOS,
    });

    if (!result.success) {
      const statusCode = result.error === 'INVALID_PHONE_FORMAT' ? 400 : 
                         result.error === 'DUPLICATE_CONTACT' ? 409 : 400;
      return res.status(statusCode).json({
        success: false,
        error: { code: result.error, message: result.message },
      });
    }

    return res.status(201).json({
      success: true,
      message: result.message,
      data: { contact: result.contact },
    });
  } catch (error) {
    logger.error('Add contact endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    });
  }
});

/**
 * PUT /api/contacts/reorder
 * Reorder trusted contacts
 * Requirements: 2.4 - persist order for sequential alert delivery
 *
 * Declared BEFORE /:contactId so Express's first-match doesn't route
 * "reorder" into the dynamic param.
 */
router.put('/reorder', async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const { orderedIds } = req.body;

    if (!orderedIds || !Array.isArray(orderedIds)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'orderedIds must be an array of contact IDs' },
      });
    }

    const result = await contactsService.reorderContacts(userId, orderedIds);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: { code: result.error, message: result.message },
      });
    }

    return res.status(200).json({
      success: true,
      message: result.message,
      data: { contacts: result.contacts },
    });
  } catch (error) {
    logger.error('Reorder contacts endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    });
  }
});

/**
 * PUT /api/contacts/:contactId
 * Update a trusted contact
 */
router.put('/:contactId', async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { contactId } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const { name, phone, email, relationship, notifyOnSOS } = req.body;

    const result = await contactsService.updateContact(userId, contactId, {
      name,
      phone,
      email,
      relationship,
      notifyOnSOS,
    });

    if (!result.success) {
      const statusCode = result.error === 'CONTACT_NOT_FOUND' ? 404 :
                         result.error === 'INVALID_PHONE_FORMAT' ? 400 :
                         result.error === 'DUPLICATE_CONTACT' ? 409 : 400;
      return res.status(statusCode).json({
        success: false,
        error: { code: result.error, message: result.message },
      });
    }

    return res.status(200).json({
      success: true,
      message: result.message,
      data: { contact: result.contact },
    });
  } catch (error) {
    logger.error('Update contact endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    });
  }
});

/**
 * DELETE /api/contacts/:contactId
 * Remove a trusted contact
 * Requirements: 2.3 - require confirmation and update immediately
 */
router.delete('/:contactId', async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { contactId } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const result = await contactsService.removeContact(userId, contactId);

    if (!result.success) {
      const statusCode = result.error === 'CONTACT_NOT_FOUND' ? 404 : 400;
      return res.status(statusCode).json({
        success: false,
        error: { code: result.error, message: result.message },
      });
    }

    return res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    logger.error('Remove contact endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    });
  }
});

export default router;

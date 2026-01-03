import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import { documentStorageService, DocumentUploadOptions } from '../services/document-storage.service';
import { DocumentType } from '../models/document.model';
import { logger } from '../utils/logger';

const router = Router();

/**
 * POST /api/documents/upload
 * Upload a new document with encryption
 * Requirements: 4.1
 */
router.post('/upload', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    // In production, use multer or similar for file uploads
    // For now, expect base64 encoded file data
    const { 
      fileData, 
      originalName, 
      mimeType, 
      type, 
      name, 
      description, 
      tags,
      encryptionMetadata 
    } = req.body;

    if (!fileData || !originalName || !type || !name) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_REQUEST', message: 'Missing required fields' },
      });
    }

    // Validate document type
    const validTypes: DocumentType[] = ['passport', 'contract', 'id', 'visa', 'certificate', 'other'];
    if (!validTypes.includes(type)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_TYPE', message: 'Invalid document type' },
      });
    }

    // Decode base64 file data
    const fileBuffer = Buffer.from(fileData, 'base64');

    const options: DocumentUploadOptions = {
      type,
      name,
      description,
      tags: tags || [],
    };

    const result = await documentStorageService.uploadDocument(
      userId,
      fileBuffer,
      originalName,
      mimeType || 'application/octet-stream',
      options
    );

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'UPLOAD_FAILED', message: result.error },
      });
    }

    logger.info(`Document uploaded for user ${userId}: ${result.document?.id}`);

    return res.status(201).json({
      success: true,
      document: result.document,
    });
  } catch (error) {
    logger.error('Document upload error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to upload document' },
    });
  }
});


/**
 * GET /api/documents
 * List all documents for the authenticated user
 */
router.get('/', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const type = req.query.type as DocumentType | undefined;
    const tagsParam = req.query.tags as string | undefined;
    const tags = tagsParam ? tagsParam.split(',') : undefined;
    const limit = Math.min(parseInt(req.query.limit as string) || 100, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const documents = await documentStorageService.listDocuments(userId, {
      type,
      tags,
      limit,
      offset,
    });

    return res.json({
      success: true,
      documents,
      count: documents.length,
    });
  } catch (error) {
    logger.error('List documents error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to list documents' },
    });
  }
});

/**
 * GET /api/documents/usage
 * Get storage usage for the authenticated user
 * Requirements: 4.4
 */
router.get('/usage', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const usage = await documentStorageService.getStorageUsage(userId);

    return res.json({
      success: true,
      ...usage,
    });
  } catch (error) {
    logger.error('Get storage usage error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to get storage usage' },
    });
  }
});

/**
 * GET /api/documents/cached
 * Get cached documents for offline access
 * Requirements: 4.5
 */
router.get('/cached', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const documents = await documentStorageService.getCachedDocuments(userId);

    return res.json({
      success: true,
      documents,
    });
  } catch (error) {
    logger.error('Get cached documents error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to get cached documents' },
    });
  }
});

/**
 * GET /api/documents/search
 * Search documents by name or tags
 */
router.get('/search', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const query = req.query.q as string;
    if (!query || query.length < 2) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_QUERY', message: 'Search query must be at least 2 characters' },
      });
    }

    const documents = await documentStorageService.searchDocuments(userId, query);

    return res.json({
      success: true,
      documents,
    });
  } catch (error) {
    logger.error('Search documents error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to search documents' },
    });
  }
});


/**
 * GET /api/documents/:documentId
 * Retrieve and decrypt a document
 * Requirements: 4.2
 */
router.get('/:documentId', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { documentId } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const result = await documentStorageService.retrieveDocument(userId, documentId);

    if (!result.success) {
      const status = result.error === 'Document not found' ? 404 : 400;
      return res.status(status).json({
        success: false,
        error: { code: 'RETRIEVAL_FAILED', message: result.error },
      });
    }

    // Return document data as base64
    return res.json({
      success: true,
      document: result.document,
      data: result.data?.toString('base64'),
    });
  } catch (error) {
    logger.error('Document retrieval error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to retrieve document' },
    });
  }
});

/**
 * GET /api/documents/:documentId/info
 * Get document info without decryption
 */
router.get('/:documentId/info', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { documentId } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const document = await documentStorageService.getDocumentInfo(userId, documentId);

    if (!document) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Document not found' },
      });
    }

    return res.json({
      success: true,
      document,
    });
  } catch (error) {
    logger.error('Get document info error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to get document info' },
    });
  }
});

/**
 * PATCH /api/documents/:documentId
 * Update document metadata
 */
router.patch('/:documentId', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { documentId } = req.params;
    const { name, description, tags, type } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const updates: any = {};
    if (name !== undefined) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (tags !== undefined) updates.tags = tags;
    if (type !== undefined) {
      const validTypes: DocumentType[] = ['passport', 'contract', 'id', 'visa', 'certificate', 'other'];
      if (!validTypes.includes(type)) {
        return res.status(400).json({
          success: false,
          error: { code: 'INVALID_TYPE', message: 'Invalid document type' },
        });
      }
      updates.type = type;
    }

    const document = await documentStorageService.updateDocumentMetadata(userId, documentId, updates);

    if (!document) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Document not found' },
      });
    }

    return res.json({
      success: true,
      document,
    });
  } catch (error) {
    logger.error('Update document error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to update document' },
    });
  }
});

/**
 * DELETE /api/documents/:documentId
 * Delete a document permanently
 * Requirements: 4.3
 */
router.delete('/:documentId', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { documentId } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const result = await documentStorageService.deleteDocument(userId, documentId);

    if (!result.success) {
      const status = result.error === 'Document not found' ? 404 : 400;
      return res.status(status).json({
        success: false,
        error: { code: 'DELETE_FAILED', message: result.error },
      });
    }

    logger.info(`Document deleted for user ${userId}: ${documentId}`);

    return res.json({
      success: true,
      message: 'Document deleted successfully',
    });
  } catch (error) {
    logger.error('Document deletion error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to delete document' },
    });
  }
});

/**
 * POST /api/documents/:documentId/cache
 * Mark document as cached for offline access
 * Requirements: 4.5
 */
router.post('/:documentId/cache', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { documentId } = req.params;
    const { isCached } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'User not authenticated' },
      });
    }

    const success = await documentStorageService.markAsCached(
      userId, 
      documentId, 
      isCached !== false
    );

    if (!success) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Document not found' },
      });
    }

    return res.json({
      success: true,
      message: isCached !== false ? 'Document marked for offline access' : 'Document removed from offline cache',
    });
  } catch (error) {
    logger.error('Cache document error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to update cache status' },
    });
  }
});

export default router;

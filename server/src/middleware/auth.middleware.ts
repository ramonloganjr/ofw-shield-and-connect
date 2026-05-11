import { Request, Response, NextFunction } from 'express';
import jwtService, { TokenPayload } from '../services/jwt.service';
import { logger } from '../utils/logger';

// Extend Express Request to include user info
declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

/**
 * Extract Bearer token from Authorization header
 */
function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7);
}

/**
 * Authentication middleware - validates JWT access token
 * Requirements: 13.2 - validate credentials and establish secure session
 */
export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req.headers.authorization);

  if (!token) {
    res.status(401).json({
      success: false,
      error: {
        code: 'MISSING_TOKEN',
        message: 'Authentication token is required',
      },
    });
    return;
  }

  const result = jwtService.verifyAccessToken(token);

  if (!result.valid) {
    const expired = result.error === 'TOKEN_EXPIRED';
    res.status(401).json({
      success: false,
      error: {
        code: result.error,
        message: expired ? 'Access token has expired' : 'Invalid authentication token',
        // Hint to clients: refresh is worth attempting only when expired
        refreshable: expired,
      },
    });
    return;
  }

  // Attach user info to request
  req.user = result.payload;
  next();
}

/**
 * Optional authentication middleware - attaches user if token present, but doesn't require it
 */
export function optionalAuthenticate(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req.headers.authorization);

  if (token) {
    const result = jwtService.verifyAccessToken(token);
    if (result.valid && result.payload) {
      req.user = result.payload;
    }
  }

  next();
}

/**
 * Middleware to check if user owns the resource
 */
export function requireOwnership(userIdParam: string = 'userId') {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        },
      });
      return;
    }

    const resourceUserId = req.params[userIdParam];
    if (resourceUserId && resourceUserId !== req.user.userId) {
      res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to access this resource',
        },
      });
      return;
    }

    next();
  };
}

export default authenticate;

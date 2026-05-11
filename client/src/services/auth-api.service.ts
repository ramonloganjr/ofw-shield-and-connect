/**
 * Auth API service — thin typed wrapper around /api/auth/*.
 *
 * On successful login/register/refresh it pushes the new token pair into the
 * auth store. Logout clears it. Everything else is a passthrough.
 */

import { apiClient, ApiError } from './api-client';
import { useAuthStore } from '@/store/auth';

export type OtpPurpose = 'registration' | 'login' | 'pin_reset';

interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
}

interface UserShape {
  _id: string;
  phone: string;
  phoneVerified: boolean;
  biometricEnabled?: boolean;
  profile?: Record<string, unknown>;
  settings?: Record<string, unknown>;
  trustedContacts?: unknown[];
}

interface AuthSuccess {
  user: UserShape;
  tokens: TokenPair;
}

function persistTokens(tokens: TokenPair): void {
  useAuthStore.getState().setTokens(tokens.accessToken, tokens.refreshToken);
}

export const authApi = {
  async sendOtp(phone: string, purpose: OtpPurpose = 'registration'): Promise<{ expiresAt: string }> {
    return apiClient.post('/auth/otp/send', { phone, purpose });
  },

  async verifyOtp(phone: string, code: string, purpose: OtpPurpose = 'registration'): Promise<{ verified: boolean }> {
    return apiClient.post('/auth/otp/verify', { phone, code, purpose });
  },

  async resendOtp(phone: string, purpose: OtpPurpose = 'registration'): Promise<{ expiresAt: string }> {
    return apiClient.post('/auth/otp/resend', { phone, purpose });
  },

  async checkPhone(phone: string): Promise<{ registered: boolean }> {
    return apiClient.post('/auth/check-phone', { phone });
  },

  async register(phone: string, pin: string): Promise<AuthSuccess> {
    const result = await apiClient.post<AuthSuccess>('/auth/register', { phone, pin });
    persistTokens(result.tokens);
    return result;
  },

  async login(phone: string, pin: string): Promise<AuthSuccess> {
    const result = await apiClient.post<AuthSuccess>('/auth/login', { phone, pin });
    persistTokens(result.tokens);
    return result;
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout');
    } catch (err) {
      // Swallow — we clear tokens client-side regardless so the user can
      // re-authenticate. Server-side revocation is best-effort.
      if (!(err instanceof ApiError)) throw err;
    } finally {
      useAuthStore.getState().clearTokens();
    }
  },

  async getCurrentUser(): Promise<{ user: UserShape }> {
    return apiClient.get('/auth/me');
  },
};

export type { AuthSuccess, UserShape, TokenPair };

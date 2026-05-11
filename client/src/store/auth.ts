/**
 * Auth store — owns the bearer + refresh token pair.
 *
 * Tokens are persisted to localStorage so a page reload keeps the user signed
 * in. Refresh tokens being in localStorage is an XSS risk; the trade-off is
 * standard for PWAs and mitigated by the strict CSP set by helmet + nginx.
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  setTokens: (accessToken: string, refreshToken: string) => void;
  clearTokens: () => void;
  isAuthenticated: () => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      refreshToken: null,
      setTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),
      clearTokens: () => set({ accessToken: null, refreshToken: null }),
      isAuthenticated: () => !!get().accessToken,
    }),
    {
      name: 'ofw-shield-auth',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
      }),
    }
  )
);

// Convenience selector for components
export const selectIsAuthenticated = (state: AuthState) => !!state.accessToken;

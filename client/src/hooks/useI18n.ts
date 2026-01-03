/**
 * useI18n Hook
 * React hook for internationalization with real-time language switching
 * Requirements: 14.1 - Render all interface text in selected language
 * Requirements: 14.2 - Fall back to English when translation unavailable
 * Requirements: 14.4 - Persist language preference across sessions
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { i18nService, type SupportedLanguage } from '@/services/i18n.service';

// ===== Language Store (Persisted) =====
interface LanguageState {
  language: SupportedLanguage;
  isInitialized: boolean;
  setLanguage: (lang: SupportedLanguage) => void;
  setInitialized: (initialized: boolean) => void;
}

export const useLanguageStore = create<LanguageState>()(
  persist(
    (set) => ({
      language: 'en',
      isInitialized: false,
      setLanguage: (language) => set({ language }),
      setInitialized: (isInitialized) => set({ isInitialized }),
    }),
    {
      name: 'ofw-shield-language',
      partialize: (state) => ({ language: state.language }),
    }
  )
);

/**
 * Main i18n hook for components
 */
export function useI18n() {
  const { language, setLanguage: setStoreLanguage, isInitialized, setInitialized } = useLanguageStore();
  const [, forceUpdate] = useState({});

  // Initialize i18n service on mount
  useEffect(() => {
    const initI18n = async () => {
      if (!isInitialized) {
        await i18nService.initialize();
        // Sync store with persisted language from i18n service
        const persistedLang = i18nService.getCurrentLanguage();
        if (persistedLang !== language) {
          setStoreLanguage(persistedLang);
        }
        setInitialized(true);
      }
    };
    initI18n();
  }, [isInitialized, language, setStoreLanguage, setInitialized]);

  // Subscribe to language changes from i18n service
  useEffect(() => {
    const unsubscribe = i18nService.onLanguageChange((newLang) => {
      setStoreLanguage(newLang);
      forceUpdate({});
    });
    return unsubscribe;
  }, [setStoreLanguage]);

  // Change language handler
  const changeLanguage = useCallback(async (newLanguage: SupportedLanguage) => {
    await i18nService.setLanguage(newLanguage);
    setStoreLanguage(newLanguage);
  }, [setStoreLanguage]);

  // Translation function
  const t = useCallback((key: string, params?: Record<string, string>): string => {
    return i18nService.translate(key, params);
  }, []);

  // Get available languages
  const availableLanguages = useMemo(() => {
    return i18nService.getAvailableLanguages();
  }, []);

  // Get text direction
  const direction = useMemo(() => {
    return i18nService.getDirection();
  }, [language]);

  return {
    language,
    changeLanguage,
    t,
    availableLanguages,
    direction,
    isInitialized,
  };
}

/**
 * Simple translation hook (for components that only need translation)
 */
export function useTranslation() {
  const { t, language } = useI18n();
  return { t, language };
}

export default useI18n;

/**
 * useI18n Hook
 * React hook for internationalization with real-time language switching
 * Requirements: 14.1 - Render all interface text in selected language
 * Requirements: 14.2 - Fall back to English when translation unavailable
 * Requirements: 14.4 - Persist language preference across sessions
 */

import { useEffect, useCallback, useMemo } from 'react';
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

  // Initialize i18n service on mount
  useEffect(() => {
    const initI18n = async () => {
      if (!isInitialized) {
        await i18nService.initialize();
        const persistedLang = i18nService.getCurrentLanguage();
        if (persistedLang !== language) {
          setStoreLanguage(persistedLang);
        }
        setInitialized(true);
      }
    };
    initI18n();
  }, [isInitialized, language, setStoreLanguage, setInitialized]);

  // Subscribe to language changes from the i18n service. The store update
  // re-renders all subscribers — no manual forceUpdate needed.
  useEffect(() => {
    const unsubscribe = i18nService.onLanguageChange((newLang) => {
      setStoreLanguage(newLang);
    });
    return unsubscribe;
  }, [setStoreLanguage]);

  const changeLanguage = useCallback(async (newLanguage: SupportedLanguage) => {
    await i18nService.setLanguage(newLanguage);
    setStoreLanguage(newLanguage);
  }, [setStoreLanguage]);

  // `t` is rebuilt whenever `language` changes so consumers get a new function
  // reference and React knows to re-render. The translate() call itself reads
  // the latest language from the service.
  const t = useCallback(
    (key: string, params?: Record<string, string>): string =>
      i18nService.translate(key, params),
    [language]
  );

  const availableLanguages = useMemo(
    () => i18nService.getAvailableLanguages(),
    []
  );

  const direction = useMemo(
    () => i18nService.getDirection(),
    [language]
  );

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

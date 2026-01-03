/**
 * Theme Hook - Manages application theme with system preference detection
 */

import { useEffect, useCallback, useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Theme types
export type Theme = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

// Theme store with persistence
interface ThemeState {
    theme: Theme;
    setTheme: (theme: Theme) => void;
}

export const useThemeStore = create<ThemeState>()(
    persist(
        (set) => ({
            theme: 'system',
            setTheme: (theme) => set({ theme }),
        }),
        {
            name: 'ofw-theme-preference',
        }
    )
);

// Get system preference
function getSystemTheme(): ResolvedTheme {
    if (typeof window === 'undefined') return 'light';
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

// Subscribe to system theme changes
function subscribeToSystemTheme(callback: () => void): () => void {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaQuery.addEventListener('change', callback);
    return () => mediaQuery.removeEventListener('change', callback);
}

/**
 * Custom hook for theme management
 * Returns current theme, resolved theme, and setter
 */
export function useTheme() {
    const { theme, setTheme } = useThemeStore();

    // Use useSyncExternalStore for system theme to handle SSR and concurrent features
    const systemTheme = useSyncExternalStore(
        subscribeToSystemTheme,
        getSystemTheme,
        () => 'light' as ResolvedTheme // Server fallback
    );

    // Resolve theme based on preference
    const resolvedTheme: ResolvedTheme = theme === 'system' ? systemTheme : theme;

    // Apply theme to document
    useEffect(() => {
        const root = document.documentElement;

        // Remove existing theme classes
        root.classList.remove('light-theme', 'dark-theme');

        // Add new theme class
        root.classList.add(`${resolvedTheme}-theme`);

        // Set color-scheme for native elements
        root.style.colorScheme = resolvedTheme;

        // Update meta theme-color for mobile browsers
        const metaThemeColor = document.querySelector('meta[name="theme-color"]');
        if (metaThemeColor) {
            metaThemeColor.setAttribute(
                'content',
                resolvedTheme === 'dark' ? '#1c1c1e' : '#ffffff'
            );
        }
    }, [resolvedTheme]);

    // Toggle between light and dark (skipping system)
    const toggleTheme = useCallback(() => {
        setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
    }, [resolvedTheme, setTheme]);

    // Cycle through all themes: light -> dark -> system
    const cycleTheme = useCallback(() => {
        const cycle: Theme[] = ['light', 'dark', 'system'];
        const currentIndex = cycle.indexOf(theme);
        const nextIndex = (currentIndex + 1) % cycle.length;
        setTheme(cycle[nextIndex]);
    }, [theme, setTheme]);

    return {
        theme,           // User preference ('light' | 'dark' | 'system')
        resolvedTheme,   // Actual applied theme ('light' | 'dark')
        systemTheme,     // System preference ('light' | 'dark')
        setTheme,        // Set specific theme
        toggleTheme,     // Toggle between light/dark
        cycleTheme,      // Cycle through all options
        isDark: resolvedTheme === 'dark',
        isLight: resolvedTheme === 'light',
        isSystem: theme === 'system',
    };
}

// Logo paths based on theme
export const LOGOS = {
    dark: '/logo-dark-background.svg',   // Logo for dark backgrounds (light logo)
    light: '/logo-light-background.svg', // Logo for light backgrounds (dark logo)
} as const;

/**
 * Get the appropriate logo for the current theme
 */
export function useThemeLogo(): string {
    const { resolvedTheme } = useTheme();
    // Dark theme = dark background = use dark-background logo
    // Light theme = light background = use light-background logo
    return resolvedTheme === 'dark' ? LOGOS.dark : LOGOS.light;
}

export default useTheme;

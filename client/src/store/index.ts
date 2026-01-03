/**
 * Zustand Store Configuration
 * Centralized state management for OFW Shield & Connect
 */

import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';

// ===== Types =====
export type TabId = 'home' | 'sos' | 'contacts' | 'documents' | 'wellbeing' | 'chat' | 'finance' | 'settings';

export interface TrustedContact {
    id: string;
    name: string;
    phone: string;
    email?: string;
    relationship: string;
    priority: number;
    notifyOnSOS: boolean;
}

export interface UserProfile {
    id: string;
    phone: string;
    firstName: string;
    lastName: string;
    displayName: string;
    avatar?: string;
    currentCountry: string;
    homeRegion: string;
    languages: string[];
}

export interface NotificationSettings {
    pushEnabled: boolean;
    smsEnabled: boolean;
    quietHoursStart?: string;
    quietHoursEnd?: string;
}

// ===== App Store (UI State) =====
interface AppState {
    activeTab: TabId;
    isLoading: boolean;
    error: string | null;
    isOnline: boolean;
    setActiveTab: (tab: TabId) => void;
    setLoading: (loading: boolean) => void;
    setError: (error: string | null) => void;
    setOnline: (online: boolean) => void;
    clearError: () => void;
}

export const useAppStore = create<AppState>()(
    devtools(
        (set) => ({
            activeTab: 'home',
            isLoading: false,
            error: null,
            isOnline: navigator.onLine,
            setActiveTab: (tab) => set({ activeTab: tab }, false, 'setActiveTab'),
            setLoading: (isLoading) => set({ isLoading }, false, 'setLoading'),
            setError: (error) => set({ error }, false, 'setError'),
            setOnline: (isOnline) => set({ isOnline }, false, 'setOnline'),
            clearError: () => set({ error: null }, false, 'clearError'),
        }),
        { name: 'app-store' }
    )
);

// ===== User Store (Persisted) =====
interface UserState {
    user: UserProfile | null;
    isAuthenticated: boolean;
    trustedContacts: TrustedContact[];
    notifications: NotificationSettings;
    setUser: (user: UserProfile | null) => void;
    setAuthenticated: (auth: boolean) => void;
    setTrustedContacts: (contacts: TrustedContact[]) => void;
    addTrustedContact: (contact: TrustedContact) => void;
    updateTrustedContact: (id: string, updates: Partial<TrustedContact>) => void;
    removeTrustedContact: (id: string) => void;
    reorderContacts: (contactId: string, direction: 'up' | 'down') => void;
    updateNotifications: (settings: Partial<NotificationSettings>) => void;
    logout: () => void;
}

const initialUserState = {
    user: null,
    isAuthenticated: false,
    trustedContacts: [],
    notifications: {
        pushEnabled: true,
        smsEnabled: true,
    },
};

export const useUserStore = create<UserState>()(
    devtools(
        persist(
            (set, get) => ({
                ...initialUserState,
                setUser: (user) => set({ user, isAuthenticated: !!user }, false, 'setUser'),
                setAuthenticated: (isAuthenticated) => set({ isAuthenticated }, false, 'setAuthenticated'),
                setTrustedContacts: (trustedContacts) => set({ trustedContacts }, false, 'setTrustedContacts'),
                addTrustedContact: (contact) =>
                    set(
                        (state) => ({
                            trustedContacts: [...state.trustedContacts, contact],
                        }),
                        false,
                        'addTrustedContact'
                    ),
                updateTrustedContact: (id, updates) =>
                    set(
                        (state) => ({
                            trustedContacts: state.trustedContacts.map((c) =>
                                c.id === id ? { ...c, ...updates } : c
                            ),
                        }),
                        false,
                        'updateTrustedContact'
                    ),
                removeTrustedContact: (id) =>
                    set(
                        (state) => ({
                            trustedContacts: state.trustedContacts.filter((c) => c.id !== id),
                        }),
                        false,
                        'removeTrustedContact'
                    ),
                reorderContacts: (contactId, direction) => {
                    const { trustedContacts } = get();
                    const index = trustedContacts.findIndex((c) => c.id === contactId);
                    if (index === -1) return;

                    const newIndex = direction === 'up' ? index - 1 : index + 1;
                    if (newIndex < 0 || newIndex >= trustedContacts.length) return;

                    const newContacts = [...trustedContacts];
                    [newContacts[index], newContacts[newIndex]] = [newContacts[newIndex], newContacts[index]];

                    // Update priorities
                    const updated = newContacts.map((c, i) => ({ ...c, priority: i + 1 }));
                    set({ trustedContacts: updated }, false, 'reorderContacts');
                },
                updateNotifications: (settings) =>
                    set(
                        (state) => ({
                            notifications: { ...state.notifications, ...settings },
                        }),
                        false,
                        'updateNotifications'
                    ),
                logout: () => set(initialUserState, false, 'logout'),
            }),
            {
                name: 'ofw-user-storage',
                partialize: (state) => ({
                    user: state.user,
                    isAuthenticated: state.isAuthenticated,
                    trustedContacts: state.trustedContacts,
                    notifications: state.notifications,
                }),
            }
        ),
        { name: 'user-store' }
    )
);

// ===== SOS Store =====
export type SOSStatus = 'idle' | 'pending' | 'active' | 'resolved' | 'cancelled';

interface SOSState {
    status: SOSStatus;
    alertId: string | null;
    activatedAt: Date | null;
    location: { lat: number; lng: number; accuracy?: number } | null;
    graceTimeRemaining: number;
    activateAlert: (location: { lat: number; lng: number; accuracy?: number }) => void;
    cancelAlert: () => void;
    resolveAlert: () => void;
    updateGraceTime: (remaining: number) => void;
    reset: () => void;
}

export const useSOSStore = create<SOSState>()(
    devtools(
        (set) => ({
            status: 'idle',
            alertId: null,
            activatedAt: null,
            location: null,
            graceTimeRemaining: 10,
            activateAlert: (location) =>
                set(
                    {
                        status: 'pending',
                        alertId: crypto.randomUUID(),
                        activatedAt: new Date(),
                        location,
                        graceTimeRemaining: 10,
                    },
                    false,
                    'activateAlert'
                ),
            cancelAlert: () =>
                set(
                    {
                        status: 'cancelled',
                        graceTimeRemaining: 0,
                    },
                    false,
                    'cancelAlert'
                ),
            resolveAlert: () =>
                set(
                    {
                        status: 'resolved',
                    },
                    false,
                    'resolveAlert'
                ),
            updateGraceTime: (remaining) =>
                set({ graceTimeRemaining: remaining }, false, 'updateGraceTime'),
            reset: () =>
                set(
                    {
                        status: 'idle',
                        alertId: null,
                        activatedAt: null,
                        location: null,
                        graceTimeRemaining: 10,
                    },
                    false,
                    'reset'
                ),
        }),
        { name: 'sos-store' }
    )
);

// ===== Selectors (for optimized re-renders) =====
export const selectActiveTab = (state: AppState) => state.activeTab;
export const selectIsLoading = (state: AppState) => state.isLoading;
export const selectIsOnline = (state: AppState) => state.isOnline;
export const selectUser = (state: UserState) => state.user;
export const selectTrustedContacts = (state: UserState) => state.trustedContacts;
export const selectSOSStatus = (state: SOSState) => state.status;

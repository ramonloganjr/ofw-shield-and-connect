/**
 * Zustand Store Tests
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { useAppStore, useUserStore, useSOSStore } from '@/store';

describe('useAppStore', () => {
    beforeEach(() => {
        useAppStore.setState({
            activeTab: 'home',
            isLoading: false,
            error: null,
            isOnline: true,
        });
    });

    it('has correct initial state', () => {
        const state = useAppStore.getState();
        expect(state.activeTab).toBe('home');
        expect(state.isLoading).toBe(false);
        expect(state.error).toBeNull();
        expect(state.isOnline).toBe(true);
    });

    it('updates active tab', () => {
        useAppStore.getState().setActiveTab('sos');
        expect(useAppStore.getState().activeTab).toBe('sos');
    });

    it('sets loading state', () => {
        useAppStore.getState().setLoading(true);
        expect(useAppStore.getState().isLoading).toBe(true);
    });

    it('sets and clears error', () => {
        useAppStore.getState().setError('Test error');
        expect(useAppStore.getState().error).toBe('Test error');

        useAppStore.getState().clearError();
        expect(useAppStore.getState().error).toBeNull();
    });

    it('updates online status', () => {
        useAppStore.getState().setOnline(false);
        expect(useAppStore.getState().isOnline).toBe(false);
    });
});

describe('useUserStore', () => {
    beforeEach(() => {
        useUserStore.getState().logout();
    });

    it('has correct initial state', () => {
        const state = useUserStore.getState();
        expect(state.user).toBeNull();
        expect(state.isAuthenticated).toBe(false);
        expect(state.trustedContacts).toEqual([]);
    });

    it('sets user and authenticates', () => {
        const mockUser = {
            id: 'test-123',
            phone: '+639123456789',
            firstName: 'Juan',
            lastName: 'Dela Cruz',
            displayName: 'Juan',
            currentCountry: 'AE',
            homeRegion: 'Philippines',
            languages: ['en', 'tl'],
        };

        useUserStore.getState().setUser(mockUser);

        expect(useUserStore.getState().user).toEqual(mockUser);
        expect(useUserStore.getState().isAuthenticated).toBe(true);
    });

    it('adds trusted contact', () => {
        const contact = {
            id: 'contact-1',
            name: 'Maria Santos',
            phone: '+639987654321',
            relationship: 'spouse',
            priority: 1,
            notifyOnSOS: true,
        };

        useUserStore.getState().addTrustedContact(contact);

        expect(useUserStore.getState().trustedContacts).toHaveLength(1);
        expect(useUserStore.getState().trustedContacts[0].name).toBe('Maria Santos');
    });

    it('updates trusted contact', () => {
        const contact = {
            id: 'contact-1',
            name: 'Maria Santos',
            phone: '+639987654321',
            relationship: 'spouse',
            priority: 1,
            notifyOnSOS: true,
        };

        useUserStore.getState().addTrustedContact(contact);
        useUserStore.getState().updateTrustedContact('contact-1', { name: 'Maria Santos-Updated' });

        expect(useUserStore.getState().trustedContacts[0].name).toBe('Maria Santos-Updated');
    });

    it('removes trusted contact', () => {
        const contact = {
            id: 'contact-1',
            name: 'Maria Santos',
            phone: '+639987654321',
            relationship: 'spouse',
            priority: 1,
            notifyOnSOS: true,
        };

        useUserStore.getState().addTrustedContact(contact);
        expect(useUserStore.getState().trustedContacts).toHaveLength(1);

        useUserStore.getState().removeTrustedContact('contact-1');
        expect(useUserStore.getState().trustedContacts).toHaveLength(0);
    });

    it('reorders contacts', () => {
        useUserStore.getState().setTrustedContacts([
            { id: 'c1', name: 'First', phone: '+1', relationship: 'spouse', priority: 1, notifyOnSOS: true },
            { id: 'c2', name: 'Second', phone: '+2', relationship: 'parent', priority: 2, notifyOnSOS: true },
        ]);

        useUserStore.getState().reorderContacts('c2', 'up');

        const contacts = useUserStore.getState().trustedContacts;
        expect(contacts[0].id).toBe('c2');
        expect(contacts[1].id).toBe('c1');
    });

    it('logs out and resets state', () => {
        useUserStore.getState().setUser({ id: 'test', phone: '+1' } as any);
        useUserStore.getState().addTrustedContact({
            id: 'c1', name: 'Test', phone: '+1', relationship: 'spouse', priority: 1, notifyOnSOS: true,
        });

        useUserStore.getState().logout();

        expect(useUserStore.getState().user).toBeNull();
        expect(useUserStore.getState().isAuthenticated).toBe(false);
        expect(useUserStore.getState().trustedContacts).toEqual([]);
    });
});

describe('useSOSStore', () => {
    beforeEach(() => {
        useSOSStore.getState().reset();
    });

    it('has correct initial state', () => {
        const state = useSOSStore.getState();
        expect(state.status).toBe('idle');
        expect(state.alertId).toBeNull();
        expect(state.location).toBeNull();
        expect(state.graceTimeRemaining).toBe(10);
    });

    it('activates alert with location', () => {
        const location = { lat: 25.276987, lng: 55.296249, accuracy: 10 };

        useSOSStore.getState().activateAlert(location);

        const state = useSOSStore.getState();
        expect(state.status).toBe('pending');
        expect(state.alertId).toBeTruthy();
        expect(state.location).toEqual(location);
        expect(state.activatedAt).toBeInstanceOf(Date);
    });

    it('cancels alert', () => {
        useSOSStore.getState().activateAlert({ lat: 25, lng: 55 });
        useSOSStore.getState().cancelAlert();

        expect(useSOSStore.getState().status).toBe('cancelled');
        expect(useSOSStore.getState().graceTimeRemaining).toBe(0);
    });

    it('resolves alert', () => {
        useSOSStore.getState().activateAlert({ lat: 25, lng: 55 });
        useSOSStore.getState().resolveAlert();

        expect(useSOSStore.getState().status).toBe('resolved');
    });

    it('updates grace time', () => {
        useSOSStore.getState().activateAlert({ lat: 25, lng: 55 });
        useSOSStore.getState().updateGraceTime(5);

        expect(useSOSStore.getState().graceTimeRemaining).toBe(5);
    });

    it('resets to initial state', () => {
        useSOSStore.getState().activateAlert({ lat: 25, lng: 55 });
        useSOSStore.getState().reset();

        expect(useSOSStore.getState().status).toBe('idle');
        expect(useSOSStore.getState().alertId).toBeNull();
    });
});

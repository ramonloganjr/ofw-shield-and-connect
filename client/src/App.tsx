import { useCallback, memo, useEffect, useRef, useState, Suspense, lazy } from 'react';
import { NavLink, Route, Routes, useLocation, useNavigate, Navigate } from 'react-router-dom';
import {
  Footer,
  Icon,
  ErrorBoundary,
  SOSErrorBoundary,
  DocumentsErrorBoundary,
  ChatErrorBoundary,
  FinanceErrorBoundary,
} from '@/components';
import { useAppStore, useUserStore, type TabId } from '@/store';
import { useAuthStore } from '@/store/auth';
import { useTheme, useThemeLogo, useI18n } from '@/hooks';
import sosService from '@/services/sos.service';
import './App.css';

// Lazy-loaded components for code splitting (one chunk per route)
const TrustedContacts = lazy(() => import('@/components/TrustedContacts'));
const DocumentVault = lazy(() => import('@/components/DocumentVault'));
const Wellbeing = lazy(() => import('@/components/Wellbeing'));
const Chat = lazy(() => import('@/components/Chat'));
const Finance = lazy(() => import('@/components/Finance'));
const Settings = lazy(() => import('@/components/Settings'));
const AuthScreen = lazy(() => import('@/components/AuthScreen'));

interface Tab {
  id: TabId;
  path: string;
  labelKey: string;
  icon: string;
}

const tabs: Tab[] = [
  { id: 'home', path: '/', labelKey: 'nav.home', icon: 'home' },
  { id: 'sos', path: '/sos', labelKey: 'nav.sos', icon: 'emergency' },
  { id: 'contacts', path: '/contacts', labelKey: 'nav.contacts', icon: 'group' },
  { id: 'documents', path: '/documents', labelKey: 'nav.documents', icon: 'folder' },
  { id: 'wellbeing', path: '/wellbeing', labelKey: 'nav.wellbeing', icon: 'favorite' },
  { id: 'chat', path: '/chat', labelKey: 'nav.chat', icon: 'chat' },
  { id: 'finance', path: '/finance', labelKey: 'nav.finance', icon: 'account_balance_wallet' },
  { id: 'settings', path: '/settings', labelKey: 'nav.settings', icon: 'settings' },
];

const pathToTab: Record<string, TabId> = Object.fromEntries(
  tabs.map((tab) => [tab.path, tab.id])
);

function activeTabFromPath(pathname: string): TabId {
  if (!pathname || pathname === '/') return 'home';
  const first = pathname.split('/').filter(Boolean)[0];
  if (!first) return 'home';
  return pathToTab['/' + first] ?? 'home';
}

// Loading skeleton component
const LoadingSkeleton = () => (
  <div className="loading-skeleton">
    <div className="skeleton-header"></div>
    <div className="skeleton-content"></div>
    <div className="skeleton-content short"></div>
  </div>
);

// Banner shown on routes that don't have a real backend yet.
const PreviewBanner = memo(({ feature }: { feature: string }) => (
  <div className="preview-banner" role="status">
    <Icon name="info" size="sm" />
    <span>
      <strong>Preview:</strong> {feature} is shown for demo purposes. Live data will
      be available in a future release.
    </span>
  </div>
));
PreviewBanner.displayName = 'PreviewBanner';

// Memoized feature card
const FeatureCard = memo(({ icon, label, to }: { icon: string; label: string; to: string }) => {
  const navigate = useNavigate();
  return (
    <button type="button" className="feature-card" onClick={() => navigate(to)}>
      <Icon name={icon} size="xl" className="feature-icon" />
      <span className="feature-label">{label}</span>
    </button>
  );
});
FeatureCard.displayName = 'FeatureCard';

// Memoized nav tab — uses NavLink so the URL is the source of truth.
const NavTab = memo(({ tab, label }: { tab: Tab; label: string }) => (
  <NavLink
    to={tab.path}
    end={tab.path === '/'}
    className={({ isActive }) => `nav-tab ${isActive ? 'active' : ''}`}
    aria-label={label}
  >
    {({ isActive }) => (
      <>
        <Icon name={tab.icon} size="lg" className="nav-icon" />
        <span className="nav-label">{label}</span>
        {isActive ? <span className="sr-only"> (current)</span> : null}
      </>
    )}
  </NavLink>
));
NavTab.displayName = 'NavTab';

const OfflineIndicator = memo(() => {
  const isOnline = useAppStore((state) => state.isOnline);
  const { t } = useI18n();

  if (isOnline) return null;

  return (
    <div className="offline-indicator" role="alert">
      <Icon name="cloud_off" size="md" />
      <span>{t('offline.indicator')}</span>
    </div>
  );
});
OfflineIndicator.displayName = 'OfflineIndicator';

const ThemeToggle = memo(() => {
  const { toggleTheme, cycleTheme, isDark, isSystem } = useTheme();

  const getIconName = () => {
    if (isSystem) return 'brightness_auto';
    return isDark ? 'dark_mode' : 'light_mode';
  };

  const getLabel = () => {
    if (isSystem) return 'System theme';
    return isDark ? 'Dark mode' : 'Light mode';
  };

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={cycleTheme}
      onDoubleClick={toggleTheme}
      aria-label={`Current: ${getLabel()}. Click to change.`}
      title={`${getLabel()} (click to cycle, double-click to toggle)`}
    >
      <Icon name={getIconName()} size="lg" />
    </button>
  );
});
ThemeToggle.displayName = 'ThemeToggle';

// SOS panel — hold-to-activate, calls sos.service.
const HOLD_DURATION_MS = 1500;

function getCurrentPositionAsync(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Geolocation unavailable'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    });
  });
}

const SOSPanel = memo(({ userId }: { userId: string }) => {
  const { t } = useI18n();
  const [status, setStatus] = useState<'idle' | 'arming' | 'sending' | 'sent' | 'queued' | 'error'>('idle');
  const [message, setMessage] = useState<string>('');
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelHold = useCallback(() => {
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
    if (status === 'arming') setStatus('idle');
  }, [status]);

  const triggerSOS = useCallback(async () => {
    setStatus('sending');
    setMessage('');
    sosService.setUserId(userId);

    let position: GeolocationPosition | null = null;
    try {
      position = await getCurrentPositionAsync();
    } catch {
      // Location optional — fall through with zeros and a flag the server can recognize.
    }

    const location = position
      ? {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          timestamp: new Date(position.timestamp),
        }
      : { latitude: 0, longitude: 0, accuracy: 0, timestamp: new Date() };

    try {
      const result = await sosService.activateAlert(location);
      if (result.success && result.isQueued) {
        setStatus('queued');
        setMessage(t('sos.queued') || 'Alert saved — will send when back online.');
      } else if (result.success) {
        setStatus('sent');
        setMessage(t('sos.sent') || 'Alert sent. Help is on the way.');
      } else {
        setStatus('error');
        setMessage(result.error || 'Failed to send alert.');
      }
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : 'Failed to send alert.');
    }
  }, [t, userId]);

  const onPressStart = useCallback(() => {
    if (status === 'sending') return;
    setStatus('arming');
    holdTimer.current = setTimeout(() => {
      holdTimer.current = null;
      void triggerSOS();
    }, HOLD_DURATION_MS);
  }, [status, triggerSOS]);

  useEffect(() => () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
  }, []);

  const isBusy = status === 'sending';
  const isArming = status === 'arming';
  // Pre-typed literals satisfy strict jsx-a11y aria-proptypes lints
  const ariaPressed: 'true' | 'false' = isArming ? 'true' : 'false';
  const ariaBusy: 'true' | 'false' = isBusy ? 'true' : 'false';

  return (
    <section className="sos-panel">
      <div className="sos-header">
        <Icon name="emergency" size="xl" className="sos-icon-large" />
        <h2>{t('sos.title')}</h2>
      </div>
      <p className="sos-description">{t('sos.description')}</p>
      <button
        type="button"
        className="btn btn-sos-large"
        onPointerDown={onPressStart}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        onKeyDown={(e) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) onPressStart();
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' || e.key === 'Enter') cancelHold();
        }}
        disabled={isBusy}
        aria-pressed={ariaPressed}
        aria-busy={ariaBusy}
        aria-label={t('sos.holdButton')}
      >
        <Icon name="emergency_share" size="xl" />
        <span>{isBusy ? t('sos.sending') || 'Sending…' : t('sos.holdButton')}</span>
      </button>
      <div className="sos-info" role="status" aria-live="polite">
        <Icon name="info" size="md" />
        <p>{message || t('sos.info')}</p>
      </div>
    </section>
  );
});
SOSPanel.displayName = 'SOSPanel';

const Logo = memo(() => {
  const logo = useThemeLogo();
  return <img src={logo} alt="OFW Shield & Connect" className="header-logo-img" />;
});
Logo.displayName = 'Logo';

const HomeView = memo(() => {
  const { t } = useI18n();
  return (
    <section className="hero">
      <div className="hero-content">
        <h2>{t('home.title')}</h2>
        <p>{t('home.subtitle')}</p>
      </div>
      <div className="quick-actions">
        <NavLink to="/sos" className="btn btn-sos" aria-label={t('home.sosButton')}>
          <Icon name="emergency" size="lg" />
          <span>{t('home.sosButton')}</span>
        </NavLink>
      </div>
      <div className="feature-grid">
        <FeatureCard icon="group" label={t('home.trustedContacts')} to="/contacts" />
        <FeatureCard icon="folder" label={t('home.documentVault')} to="/documents" />
        <FeatureCard icon="favorite" label={t('nav.wellbeing')} to="/wellbeing" />
        <FeatureCard icon="account_balance_wallet" label={t('nav.finance')} to="/finance" />
      </div>
    </section>
  );
});
HomeView.displayName = 'HomeView';

// Header sign-in / sign-out chip. Unauthenticated users get a link to /auth/login;
// authenticated users get a link to /settings (which holds the logout button).
const AuthChip = memo(() => {
  const isAuthenticated = useAuthStore((state) => !!state.accessToken);
  return isAuthenticated ? (
    <NavLink to="/settings" className="auth-chip" aria-label="Account settings">
      <Icon name="person" size="md" />
    </NavLink>
  ) : (
    <NavLink to="/auth/login" className="auth-chip auth-chip-cta">
      <Icon name="login" size="md" />
      <span>Sign in</span>
    </NavLink>
  );
});
AuthChip.displayName = 'AuthChip';

function App() {
  const setOnline = useAppStore((state) => state.setOnline);
  const setActiveTab = useAppStore((state) => state.setActiveTab);
  const user = useUserStore((state) => state.user);
  const { t, direction } = useI18n();
  const location = useLocation();

  const userId = user?.id || 'demo-user-123';
  const activeTab = activeTabFromPath(location.pathname);
  const isAuthRoute = location.pathname.startsWith('/auth');

  // Keep Zustand activeTab in sync with URL for any legacy consumers.
  useEffect(() => {
    setActiveTab(activeTab);
  }, [activeTab, setActiveTab]);

  // Track online status
  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [setOnline]);

  // Set document direction
  useEffect(() => {
    document.documentElement.dir = direction;
  }, [direction]);

  // Focus management on route change
  const mainRef = useRef<HTMLElement | null>(null);
  const previousPathRef = useRef<string>(location.pathname);
  useEffect(() => {
    if (previousPathRef.current !== location.pathname && mainRef.current) {
      mainRef.current.focus();
    }
    previousPathRef.current = location.pathname;
  }, [location.pathname]);

  // Update document title per route for browser history & a11y
  useEffect(() => {
    const tab = tabs.find((t) => t.id === activeTab);
    const label = t(tab?.labelKey ?? 'nav.home');
    document.title = `${label} — OFW Shield & Connect`;
  }, [activeTab, t]);

  // Auth routes get a stripped layout — no top nav, no bottom tabs, no SOS banner.
  if (isAuthRoute) {
    return (
      <ErrorBoundary>
        <div className="app app-auth-layout">
          <Suspense fallback={<LoadingSkeleton />}>
            <Routes>
              <Route path="/auth/*" element={<AuthScreen />} />
              <Route path="*" element={<Navigate to="/auth/login" replace />} />
            </Routes>
          </Suspense>
        </div>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="app">
        <OfflineIndicator />

        <header className="app-header">
          <div className="header-content">
            <Logo />
            <div className="header-actions">
              <AuthChip />
              <ThemeToggle />
            </div>
          </div>
        </header>

        <nav className="app-nav" role="navigation" aria-label="Main navigation">
          <div className="nav-container">
            {tabs.map((tab) => (
              <NavTab key={tab.id} tab={tab} label={t(tab.labelKey)} />
            ))}
          </div>
        </nav>

        <main
          id="main-content"
          ref={mainRef}
          tabIndex={-1}
          className="app-main"
          role="main"
          aria-live="polite"
          aria-label={t(tabs.find((tab) => tab.id === activeTab)?.labelKey ?? 'nav.home')}
        >
          <div className="main-container">
            <Routes>
              <Route path="/" element={<HomeView />} />
              <Route
                path="/sos"
                element={
                  <SOSErrorBoundary>
                    <SOSPanel userId={userId} />
                  </SOSErrorBoundary>
                }
              />
              <Route
                path="/contacts"
                element={
                  <ErrorBoundary featureName={t('nav.contacts')}>
                    <Suspense fallback={<LoadingSkeleton />}>
                      <TrustedContacts userId={userId} />
                    </Suspense>
                  </ErrorBoundary>
                }
              />
              <Route
                path="/documents"
                element={
                  <DocumentsErrorBoundary>
                    <Suspense fallback={<LoadingSkeleton />}>
                      <DocumentVault userId={userId} />
                    </Suspense>
                  </DocumentsErrorBoundary>
                }
              />
              <Route
                path="/wellbeing"
                element={
                  <ErrorBoundary featureName={t('nav.wellbeing')}>
                    <Suspense fallback={<LoadingSkeleton />}>
                      <Wellbeing userId={userId} />
                    </Suspense>
                  </ErrorBoundary>
                }
              />
              <Route
                path="/chat"
                element={
                  <ChatErrorBoundary>
                    <Suspense fallback={<LoadingSkeleton />}>
                      <PreviewBanner feature="Chat sending (read-only until E2E encryption is wired)" />
                      <Chat userId={userId} />
                    </Suspense>
                  </ChatErrorBoundary>
                }
              />
              <Route
                path="/finance"
                element={
                  <FinanceErrorBoundary>
                    <Suspense fallback={<LoadingSkeleton />}>
                      <Finance userId={userId} />
                    </Suspense>
                  </FinanceErrorBoundary>
                }
              />
              <Route
                path="/settings"
                element={
                  <ErrorBoundary featureName={t('nav.settings')}>
                    <Suspense fallback={<LoadingSkeleton />}>
                      <Settings userId={userId} />
                    </Suspense>
                  </ErrorBoundary>
                }
              />
              {/* 404 → home, preserves the spirit of a SPA */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </main>

        <Footer />
      </div>
    </ErrorBoundary>
  );
}

export default App;

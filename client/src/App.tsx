import { useCallback, memo, useEffect, Suspense, lazy } from 'react';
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
import { useTheme, useThemeLogo, useI18n } from '@/hooks';
import './App.css';

// Lazy-loaded components for code splitting
const TrustedContacts = lazy(() => import('@/components/TrustedContacts'));
const DocumentVault = lazy(() => import('@/components/DocumentVault'));
const Wellbeing = lazy(() => import('@/components/Wellbeing'));
const Chat = lazy(() => import('@/components/Chat'));
const Finance = lazy(() => import('@/components/Finance'));
const Settings = lazy(() => import('@/components/Settings'));

interface Tab {
  id: TabId;
  labelKey: string;
  icon: string;
}

const tabs: Tab[] = [
  { id: 'home', labelKey: 'nav.home', icon: 'home' },
  { id: 'sos', labelKey: 'nav.sos', icon: 'emergency' },
  { id: 'contacts', labelKey: 'nav.contacts', icon: 'group' },
  { id: 'documents', labelKey: 'nav.documents', icon: 'folder' },
  { id: 'wellbeing', labelKey: 'nav.wellbeing', icon: 'favorite' },
  { id: 'chat', labelKey: 'nav.chat', icon: 'chat' },
  { id: 'finance', labelKey: 'nav.finance', icon: 'account_balance_wallet' },
  { id: 'settings', labelKey: 'nav.settings', icon: 'settings' },
];

// Loading skeleton component
const LoadingSkeleton = () => (
  <div className="loading-skeleton">
    <div className="skeleton-header"></div>
    <div className="skeleton-content"></div>
    <div className="skeleton-content short"></div>
  </div>
);

// Memoized feature card for performance
const FeatureCard = memo(({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) => (
  <button type="button" className="feature-card" onClick={onClick}>
    <Icon name={icon} size="xl" className="feature-icon" />
    <span className="feature-label">{label}</span>
  </button>
));
FeatureCard.displayName = 'FeatureCard';

// Memoized nav tab for performance
const NavTab = memo(({ tab, isActive, onClick, label }: { tab: Tab; isActive: boolean; onClick: () => void; label: string }) => (
  <button
    type="button"
    className={`nav-tab ${isActive ? 'active' : ''}`}
    onClick={onClick}
    aria-current={isActive ? 'page' : undefined}
  >
    <Icon name={tab.icon} size="lg" className="nav-icon" />
    <span className="nav-label">{label}</span>
  </button>
));
NavTab.displayName = 'NavTab';

// Offline indicator component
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

// Theme toggle button component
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

// Dynamic logo component based on theme
const Logo = memo(() => {
  const logo = useThemeLogo();

  return (
    <img
      src={logo}
      alt="OFW Shield & Connect"
      className="header-logo-img"
    />
  );
});
Logo.displayName = 'Logo';

function App() {
  // Global state from Zustand
  const activeTab = useAppStore((state) => state.activeTab);
  const setActiveTab = useAppStore((state) => state.setActiveTab);
  const setOnline = useAppStore((state) => state.setOnline);
  const user = useUserStore((state) => state.user);
  
  // i18n hook
  const { t, direction } = useI18n();

  // Get user ID or use demo
  const userId = user?.id || 'demo-user-123';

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

  // Set document direction based on language
  useEffect(() => {
    document.documentElement.dir = direction;
  }, [direction]);

  const handleTabChange = useCallback((tabId: TabId) => {
    setActiveTab(tabId);
  }, [setActiveTab]);

  const renderContent = () => {
    switch (activeTab) {
      case 'home':
        return (
          <section className="hero">
            <div className="hero-content">
              <h2>{t('home.title')}</h2>
              <p>{t('home.subtitle')}</p>
            </div>
            <div className="quick-actions">
              <button
                type="button"
                className="btn btn-sos"
                onClick={() => handleTabChange('sos')}
              >
                <Icon name="emergency" size="lg" />
                <span>{t('home.sosButton')}</span>
              </button>
            </div>
            <div className="feature-grid">
              <FeatureCard
                icon="group"
                label={t('home.trustedContacts')}
                onClick={() => handleTabChange('contacts')}
              />
              <FeatureCard
                icon="folder"
                label={t('home.documentVault')}
                onClick={() => handleTabChange('documents')}
              />
              <FeatureCard
                icon="favorite"
                label={t('nav.wellbeing')}
                onClick={() => handleTabChange('wellbeing')}
              />
              <FeatureCard
                icon="account_balance_wallet"
                label={t('nav.finance')}
                onClick={() => handleTabChange('finance')}
              />
            </div>
          </section>
        );
      case 'sos':
        return (
          <SOSErrorBoundary>
            <section className="sos-panel">
              <div className="sos-header">
                <Icon name="emergency" size="xl" className="sos-icon-large" />
                <h2>{t('sos.title')}</h2>
              </div>
              <p className="sos-description">{t('sos.description')}</p>
              <button type="button" className="btn btn-sos-large">
                <Icon name="emergency_share" size="xl" />
                <span>{t('sos.holdButton')}</span>
              </button>
              <div className="sos-info">
                <Icon name="info" size="md" />
                <p>{t('sos.info')}</p>
              </div>
            </section>
          </SOSErrorBoundary>
        );
      case 'contacts':
        return (
          <ErrorBoundary featureName={t('nav.contacts')}>
            <Suspense fallback={<LoadingSkeleton />}>
              <TrustedContacts userId={userId} />
            </Suspense>
          </ErrorBoundary>
        );
      case 'documents':
        return (
          <DocumentsErrorBoundary>
            <Suspense fallback={<LoadingSkeleton />}>
              <DocumentVault userId={userId} />
            </Suspense>
          </DocumentsErrorBoundary>
        );
      case 'wellbeing':
        return (
          <ErrorBoundary featureName={t('nav.wellbeing')}>
            <Suspense fallback={<LoadingSkeleton />}>
              <Wellbeing userId={userId} />
            </Suspense>
          </ErrorBoundary>
        );
      case 'chat':
        return (
          <ChatErrorBoundary>
            <Suspense fallback={<LoadingSkeleton />}>
              <Chat userId={userId} />
            </Suspense>
          </ChatErrorBoundary>
        );
      case 'finance':
        return (
          <FinanceErrorBoundary>
            <Suspense fallback={<LoadingSkeleton />}>
              <Finance userId={userId} />
            </Suspense>
          </FinanceErrorBoundary>
        );
      case 'settings':
        return (
          <ErrorBoundary featureName={t('nav.settings')}>
            <Suspense fallback={<LoadingSkeleton />}>
              <Settings userId={userId} />
            </Suspense>
          </ErrorBoundary>
        );
      default:
        return null;
    }
  };

  return (
    <ErrorBoundary>
      <div className="app">
        <OfflineIndicator />

        <header className="app-header">
          <div className="header-content">
            <Logo />
            <ThemeToggle />
          </div>
        </header>

        <nav className="app-nav" role="navigation" aria-label="Main navigation">
          <div className="nav-container">
            {tabs.map((tab) => (
              <NavTab
                key={tab.id}
                tab={tab}
                isActive={activeTab === tab.id}
                onClick={() => handleTabChange(tab.id)}
                label={t(tab.labelKey)}
              />
            ))}
          </div>
        </nav>

        <main className="app-main" role="main">
          <div className="main-container">
            {renderContent()}
          </div>
        </main>

        <Footer />
      </div>
    </ErrorBoundary>
  );
}

export default App;

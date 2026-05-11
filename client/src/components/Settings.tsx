/**
 * Settings Component
 * Requirements: 14.1, 17.3, 16.1 - Language, notifications, privacy settings
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, NavLink } from 'react-router-dom';
import { Icon } from './Icon';
import { useI18n } from '@/hooks';
import type { SupportedLanguage } from '@/services/i18n.service';
import { authApi } from '@/services/auth-api.service';
import { useAuthStore } from '@/store/auth';

interface UserSettings {
  language: string;
  notifications: {
    pushEnabled: boolean;
    smsEnabled: boolean;
    quietHoursStart: string;
    quietHoursEnd: string;
    categories: {
      sos: boolean;
      messages: boolean;
      community: boolean;
      finance: boolean;
      wellness: boolean;
    };
  };
  privacy: {
    discoveryEnabled: boolean;
    discoveryRadius: number;
    visibleFields: string[];
  };
}

interface SettingsProps {
  userId: string;
}

type SettingSection = 'language' | 'notifications' | 'privacy' | 'account';

const Settings: React.FC<SettingsProps> = ({ userId: _userId }) => {
  const { t, language, changeLanguage, availableLanguages } = useI18n();
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((state) => !!state.accessToken);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await authApi.logout();
      navigate('/auth/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  }, [loggingOut, navigate]);
  
  const [settings, setSettings] = useState<UserSettings>({
    language: language,
    notifications: {
      pushEnabled: true,
      smsEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
      categories: {
        sos: true,
        messages: true,
        community: true,
        finance: true,
        wellness: true,
      },
    },
    privacy: {
      discoveryEnabled: false,
      discoveryRadius: 50,
      visibleFields: ['displayName', 'currentCountry'],
    },
  });
  const [activeSection, setActiveSection] = useState<SettingSection>('language');
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // Sync settings.language with i18n language
  useEffect(() => {
    setSettings(prev => ({ ...prev, language }));
  }, [language]);

  const loadSettings = useCallback(async () => {
    // In production, this would call the API
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleLanguageChange = async (newLanguage: string) => {
    await changeLanguage(newLanguage as SupportedLanguage);
    setSettings({ ...settings, language: newLanguage });
  };

  const saveSettings = async () => {
    setIsSaving(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));
      setSaveMessage(t('settings.savedSuccess'));
      setTimeout(() => setSaveMessage(null), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const updateNotificationCategory = (category: keyof UserSettings['notifications']['categories'], value: boolean) => {
    setSettings({
      ...settings,
      notifications: {
        ...settings.notifications,
        categories: {
          ...settings.notifications.categories,
          [category]: value,
        },
      },
    });
  };

  const toggleVisibleField = (field: string) => {
    const visibleFields = settings.privacy.visibleFields.includes(field)
      ? settings.privacy.visibleFields.filter((f) => f !== field)
      : [...settings.privacy.visibleFields, field];

    setSettings({
      ...settings,
      privacy: {
        ...settings.privacy,
        visibleFields,
      },
    });
  };

  const handleExportData = async () => {
    alert(t('settings.exportDescription'));
  };

  const handleDeleteAccount = async () => {
    if (confirm(t('settings.deleteDescription'))) {
      alert(t('settings.deleteDescription'));
    }
  };

  const NAV_ITEMS: { id: SettingSection; icon: string; labelKey: string }[] = [
    { id: 'language', icon: 'language', labelKey: 'settings.language' },
    { id: 'notifications', icon: 'notifications', labelKey: 'settings.notifications' },
    { id: 'privacy', icon: 'lock', labelKey: 'settings.privacy' },
    { id: 'account', icon: 'person', labelKey: 'settings.account' },
  ];

  const PROFILE_FIELDS = [
    { key: 'displayName', labelKey: 'profile.displayName' },
    { key: 'currentCountry', labelKey: 'profile.currentCountry' },
    { key: 'homeRegion', labelKey: 'profile.homeRegion' },
    { key: 'languages', labelKey: 'profile.languages' },
    { key: 'occupation', labelKey: 'profile.occupation' },
  ];

  return (
    <div className="settings">
      <div className="section-header">
        <Icon name="settings" size="lg" className="section-icon" />
        <h2>{t('settings.title')}</h2>
      </div>

      {saveMessage && (
        <div className="success-message">
          <Icon name="check_circle" size="md" />
          {saveMessage}
        </div>
      )}

      <div className="settings-nav">
        {NAV_ITEMS.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`settings-nav-item ${activeSection === item.id ? 'active' : ''}`}
            onClick={() => setActiveSection(item.id)}
          >
            <Icon name={item.icon} size="md" />
            <span>{t(item.labelKey)}</span>
          </button>
        ))}
      </div>

      <div className="settings-content">
        {activeSection === 'language' && (
          <div className="settings-section">
            <div className="section-title">
              <Icon name="translate" size="lg" />
              <h3>{t('settings.languagePreferences')}</h3>
            </div>
            <div className="setting-card">
              <div className="setting-row">
                <div className="setting-label">
                  <label htmlFor="app-language">{t('settings.appLanguage')}</label>
                  <p className="hint">{t('settings.selectLanguage')}</p>
                </div>
                <select
                  id="app-language"
                  value={settings.language}
                  onChange={(e) => handleLanguageChange(e.target.value)}
                  className="setting-select"
                >
                  {availableLanguages.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeName} ({lang.name})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="section-hint">
              <Icon name="info" size="sm" />
              {t('settings.languageHint')}
            </p>
          </div>
        )}

        {activeSection === 'notifications' && (
          <div className="settings-section">
            <div className="section-title">
              <Icon name="notifications_active" size="lg" />
              <h3>{t('settings.notificationSettings')}</h3>
            </div>

            <div className="setting-card">
              <div className="setting-row toggle">
                <div className="setting-label">
                  <label htmlFor="push-notifications">{t('settings.pushNotifications')}</label>
                  <p className="hint">{t('settings.pushHint')}</p>
                </div>
                <label className="switch">
                  <input
                    id="push-notifications"
                    type="checkbox"
                    checked={settings.notifications.pushEnabled}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        notifications: { ...settings.notifications, pushEnabled: e.target.checked },
                      })
                    }
                  />
                  <span className="slider"></span>
                </label>
              </div>

              <div className="setting-row toggle">
                <div className="setting-label">
                  <label htmlFor="sms-notifications">{t('settings.smsNotifications')}</label>
                  <p className="hint">{t('settings.smsHint')}</p>
                </div>
                <label className="switch">
                  <input
                    id="sms-notifications"
                    type="checkbox"
                    checked={settings.notifications.smsEnabled}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        notifications: { ...settings.notifications, smsEnabled: e.target.checked },
                      })
                    }
                  />
                  <span className="slider"></span>
                </label>
              </div>
            </div>

            <div className="setting-card">
              <div className="card-header">
                <Icon name="schedule" size="md" />
                <h4>{t('settings.quietHours')}</h4>
              </div>
              <div className="quiet-hours-grid">
                <div className="time-input">
                  <label htmlFor="quiet-start">{t('settings.quietStart')}</label>
                  <input
                    id="quiet-start"
                    type="time"
                    value={settings.notifications.quietHoursStart}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        notifications: { ...settings.notifications, quietHoursStart: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="time-input">
                  <label htmlFor="quiet-end">{t('settings.quietEnd')}</label>
                  <input
                    id="quiet-end"
                    type="time"
                    value={settings.notifications.quietHoursEnd}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        notifications: { ...settings.notifications, quietHoursEnd: e.target.value },
                      })
                    }
                  />
                </div>
              </div>
              <p className="card-hint">
                <Icon name="emergency" size="sm" />
                {t('settings.quietHint')}
              </p>
            </div>

            <div className="setting-card">
              <div className="card-header">
                <Icon name="tune" size="md" />
                <h4>{t('settings.notificationCategories')}</h4>
              </div>
              {Object.entries(settings.notifications.categories).map(([key, value]) => (
                <div key={key} className="setting-row toggle compact">
                  <label htmlFor={`category-${key}`}>{key.charAt(0).toUpperCase() + key.slice(1)}</label>
                  <label className="switch">
                    <input
                      id={`category-${key}`}
                      type="checkbox"
                      checked={value}
                      onChange={(e) =>
                        updateNotificationCategory(
                          key as keyof UserSettings['notifications']['categories'],
                          e.target.checked
                        )
                      }
                      disabled={key === 'sos'}
                    />
                    <span className="slider"></span>
                  </label>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeSection === 'privacy' && (
          <div className="settings-section">
            <div className="section-title">
              <Icon name="security" size="lg" />
              <h3>{t('settings.privacySettings')}</h3>
            </div>

            <div className="setting-card">
              <div className="setting-row toggle">
                <div className="setting-label">
                  <label htmlFor="enable-discovery">{t('settings.enableDiscovery')}</label>
                  <p className="hint">{t('settings.discoveryHint')}</p>
                </div>
                <label className="switch">
                  <input
                    id="enable-discovery"
                    type="checkbox"
                    checked={settings.privacy.discoveryEnabled}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        privacy: { ...settings.privacy, discoveryEnabled: e.target.checked },
                      })
                    }
                  />
                  <span className="slider"></span>
                </label>
              </div>

              {settings.privacy.discoveryEnabled && (
                <>
                  <div className="setting-row">
                    <div className="setting-label">
                      <label htmlFor="discovery-radius">{t('settings.discoveryRadius')}</label>
                      <p className="hint">{settings.privacy.discoveryRadius} km</p>
                    </div>
                    <input
                      id="discovery-radius"
                      type="range"
                      min="10"
                      max="200"
                      value={settings.privacy.discoveryRadius}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          privacy: { ...settings.privacy, discoveryRadius: parseInt(e.target.value) },
                        })
                      }
                      className="range-slider"
                    />
                  </div>

                  <div className="card-header">
                    <Icon name="visibility" size="md" />
                    <h4>{t('settings.visibleFields')}</h4>
                  </div>
                  {PROFILE_FIELDS.map((field) => (
                    <div key={field.key} className="setting-row toggle compact">
                      <label htmlFor={`field-${field.key}`}>{t(field.labelKey)}</label>
                      <label className="switch">
                        <input
                          id={`field-${field.key}`}
                          type="checkbox"
                          checked={settings.privacy.visibleFields.includes(field.key)}
                          onChange={() => toggleVisibleField(field.key)}
                        />
                        <span className="slider"></span>
                      </label>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        )}

        {activeSection === 'account' && (
          <div className="settings-section">
            <div className="section-title">
              <Icon name="manage_accounts" size="lg" />
              <h3>{t('settings.accountManagement')}</h3>
            </div>

            {isAuthenticated ? (
              <div className="setting-card">
                <div className="card-header">
                  <Icon name="logout" size="md" />
                  <h4>Sign out</h4>
                </div>
                <p>Sign out of this device. Your data stays on the server.</p>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleLogout}
                  disabled={loggingOut}
                >
                  <Icon name={loggingOut ? 'sync' : 'logout'} size="md" spin={loggingOut} />
                  {loggingOut ? 'Signing out…' : 'Sign out'}
                </button>
              </div>
            ) : (
              <div className="setting-card">
                <div className="card-header">
                  <Icon name="login" size="md" />
                  <h4>Sign in</h4>
                </div>
                <p>Sign in to sync your data across devices.</p>
                <NavLink to="/auth/login" className="btn btn-primary">
                  <Icon name="login" size="md" />
                  Sign in
                </NavLink>
              </div>
            )}

            <div className="setting-card">
              <div className="card-header">
                <Icon name="file_download" size="md" />
                <h4>{t('settings.dataExport')}</h4>
              </div>
              <p>{t('settings.exportDescription')}</p>
              <button type="button" className="btn btn-secondary" onClick={handleExportData}>
                <Icon name="file_download" size="md" />
                {t('settings.exportButton')}
              </button>
            </div>

            <div className="setting-card danger">
              <div className="card-header">
                <Icon name="warning" size="md" />
                <h4>{t('settings.dangerZone')}</h4>
              </div>
              <p>{t('settings.deleteDescription')}</p>
              <button type="button" className="btn btn-danger" onClick={handleDeleteAccount}>
                <Icon name="delete_forever" size="md" />
                {t('settings.deleteButton')}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="settings-footer">
        <button type="button" className="btn btn-primary" onClick={saveSettings} disabled={isSaving}>
          <Icon name={isSaving ? 'sync' : 'save'} size="md" spin={isSaving} />
          {isSaving ? t('settings.saving') : t('settings.saveChanges')}
        </button>
      </div>
    </div>
  );
};

export default Settings;

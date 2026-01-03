// Core types for OFW Shield & Connect

export interface User {
  id: string;
  phone: string;
  profile: UserProfile;
  trustedContacts: TrustedContact[];
  settings: UserSettings;
  createdAt: Date;
}

export interface UserProfile {
  firstName: string;
  lastName: string;
  displayName: string;
  avatar?: string;
  currentCountry: string;
  homeRegion: string;
  languages: string[];
}

export interface TrustedContact {
  id: string;
  name: string;
  phone: string;
  email?: string;
  relationship: string;
  priority: number;
  notifyOnSOS: boolean;
}

export interface UserSettings {
  language: string;
  notifications: NotificationPreferences;
  privacy: PrivacySettings;
}

export interface NotificationPreferences {
  pushEnabled: boolean;
  smsEnabled: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  categories: {
    sos: boolean;
    messages: boolean;
    community: boolean;
    finance: boolean;
    wellness: boolean;
  };
}

export interface PrivacySettings {
  discoveryEnabled: boolean;
  discoveryRadius: number;
  visibleFields: string[];
}

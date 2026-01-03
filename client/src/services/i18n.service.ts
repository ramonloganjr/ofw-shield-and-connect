/**
 * Internationalization (i18n) Service
 * Requirements: 14.1 - Render all interface text in selected language
 * Requirements: 14.2 - Fall back to English when translation unavailable
 * Requirements: 14.4 - Persist language preference across sessions
 */

export type SupportedLanguage = 'en' | 'tl' | 'ceb' | 'ilo';

export type TranslationValue = string | { [key: string]: string | TranslationValue };
export type TranslationDictionary = Record<string, TranslationValue>;

export interface LanguagePack {
  code: SupportedLanguage;
  name: string;
  nativeName: string;
  direction: 'ltr' | 'rtl';
  translations: TranslationDictionary;
}

const STORAGE_KEY = 'ofw-shield-language';
const DEFAULT_LANGUAGE: SupportedLanguage = 'en';

// ===== Translation Packs =====
const englishTranslations: TranslationDictionary = {
  common: {
    save: 'Save',
    cancel: 'Cancel',
    delete: 'Delete',
    edit: 'Edit',
    loading: 'Loading...',
    error: 'Error',
    success: 'Success',
    close: 'Close',
    confirm: 'Confirm',
    back: 'Back',
    next: 'Next',
    search: 'Search',
    add: 'Add',
    remove: 'Remove',
    yes: 'Yes',
    no: 'No',
  },
  nav: {
    home: 'Home',
    sos: 'SOS',
    contacts: 'Contacts',
    documents: 'Documents',
    wellbeing: 'Wellbeing',
    chat: 'Chat',
    finance: 'Finance',
    settings: 'Settings',
  },
  home: {
    title: 'Your Safety, Our Priority',
    subtitle: 'Emergency SOS, Resources, Community & Financial Tools',
    sosButton: 'SOS Emergency',
    trustedContacts: 'Trusted Contacts',
    documentVault: 'Document Vault',
  },
  sos: {
    title: 'Emergency SOS',
    activate: 'Activate SOS',
    cancel: 'Cancel Alert',
    active: 'SOS Active',
    sending: 'Sending alert...',
    holdButton: 'HOLD FOR SOS',
    description: 'Press and hold to activate emergency alert',
    info: 'This will notify all your trusted contacts with your location.',
  },
  settings: {
    title: 'Settings',
    language: 'Language',
    languagePreferences: 'Language Preferences',
    appLanguage: 'App Language',
    selectLanguage: 'Select your preferred language',
    languageHint: 'Some content may not be available in all languages.',
    notifications: 'Notifications',
    notificationSettings: 'Notification Settings',
    pushNotifications: 'Push Notifications',
    pushHint: 'Receive notifications on your device',
    smsNotifications: 'SMS Notifications',
    smsHint: 'Receive alerts via text message',
    quietHours: 'Quiet Hours',
    quietStart: 'Start',
    quietEnd: 'End',
    quietHint: 'SOS notifications will always come through.',
    notificationCategories: 'Notification Categories',
    privacy: 'Privacy',
    privacySettings: 'Privacy Settings',
    enableDiscovery: 'Enable Discovery',
    discoveryHint: 'Allow other OFWs to find you nearby',
    discoveryRadius: 'Discovery Radius',
    visibleFields: 'Visible Profile Fields',
    account: 'Account',
    accountManagement: 'Account Management',
    dataExport: 'Data Export',
    exportDescription: 'Download a copy of all your data.',
    exportButton: 'Export My Data',
    dangerZone: 'Danger Zone',
    deleteDescription: 'Permanently delete your account and all associated data.',
    deleteButton: 'Delete Account',
    saveChanges: 'Save Changes',
    saving: 'Saving...',
    savedSuccess: 'Settings saved successfully!',
  },
  contacts: {
    title: 'Trusted Contacts',
    addContact: 'Add Contact',
    editContact: 'Edit Contact',
    deleteContact: 'Delete Contact',
    name: 'Name',
    phone: 'Phone',
    email: 'Email',
    relationship: 'Relationship',
    notifyOnSOS: 'Notify on SOS',
    moveUp: 'Move up',
    moveDown: 'Move down',
    noContacts: 'No trusted contacts yet',
    addFirst: 'Add your first trusted contact',
  },
  documents: {
    title: 'Document Vault',
    upload: 'Upload Document',
    view: 'View document',
    download: 'Download',
    delete: 'Delete document',
    closePreview: 'Close preview',
    noDocuments: 'No documents yet',
    uploadFirst: 'Upload your first document',
    storageUsed: 'Storage used',
  },
  chat: {
    title: 'Chat',
    loading: 'Loading chats...',
    noMessages: 'No messages yet',
    startConversation: 'Start the conversation!',
    typeMessage: 'Type a message...',
    send: 'Send',
  },
  finance: {
    title: 'Finance',
    balance: 'Balance',
    income: 'Income',
    expenses: 'Expenses',
    remittance: 'Remittance',
    categories: {
      food: 'Food',
      transport: 'Transport',
      housing: 'Housing',
      utilities: 'Utilities',
      remittance: 'Remittance',
      other: 'Other',
    },
  },
  wellbeing: {
    title: 'Wellbeing',
    moodTracker: 'Mood Tracker',
    resources: 'Resources',
    helplines: 'Helplines',
  },
  errors: {
    generic: 'Something went wrong',
    network: 'Network error. Please try again.',
    unauthorized: 'Please log in to continue',
    notFound: 'Not found',
  },
  offline: {
    indicator: "You're offline. Some features may be limited.",
  },
  profile: {
    displayName: 'Display Name',
    currentCountry: 'Current Country',
    homeRegion: 'Home Region',
    languages: 'Languages',
    occupation: 'Occupation',
  },
};

const tagalogTranslations: TranslationDictionary = {
  common: {
    save: 'I-save',
    cancel: 'Kanselahin',
    delete: 'Burahin',
    edit: 'I-edit',
    loading: 'Naglo-load...',
    error: 'Error',
    success: 'Tagumpay',
    close: 'Isara',
    confirm: 'Kumpirmahin',
    back: 'Bumalik',
    next: 'Susunod',
    search: 'Maghanap',
    add: 'Idagdag',
    remove: 'Alisin',
    yes: 'Oo',
    no: 'Hindi',
  },
  nav: {
    home: 'Home',
    sos: 'SOS',
    contacts: 'Mga Kontak',
    documents: 'Mga Dokumento',
    wellbeing: 'Kalusugan',
    chat: 'Chat',
    finance: 'Pananalapi',
    settings: 'Mga Setting',
  },
  home: {
    title: 'Ang Iyong Kaligtasan, Aming Prayoridad',
    subtitle: 'Emergency SOS, Resources, Komunidad at Financial Tools',
    sosButton: 'SOS Emergency',
    trustedContacts: 'Mga Pinagkakatiwalaang Kontak',
    documentVault: 'Document Vault',
  },
  sos: {
    title: 'Emergency SOS',
    activate: 'I-activate ang SOS',
    cancel: 'Kanselahin ang Alerto',
    active: 'Aktibo ang SOS',
    sending: 'Nagpapadala ng alerto...',
    holdButton: 'HAWAKAN PARA SA SOS',
    description: 'Pindutin at hawakan para i-activate ang emergency alert',
    info: 'Ito ay mag-aabiso sa lahat ng iyong pinagkakatiwalaang kontak kasama ang iyong lokasyon.',
  },
  settings: {
    title: 'Mga Setting',
    language: 'Wika',
    languagePreferences: 'Mga Kagustuhan sa Wika',
    appLanguage: 'Wika ng App',
    selectLanguage: 'Piliin ang iyong gustong wika',
    languageHint: 'Ang ilang nilalaman ay maaaring hindi available sa lahat ng wika.',
    notifications: 'Mga Notipikasyon',
    notificationSettings: 'Mga Setting ng Notipikasyon',
    pushNotifications: 'Push Notifications',
    pushHint: 'Makatanggap ng mga notipikasyon sa iyong device',
    smsNotifications: 'SMS Notifications',
    smsHint: 'Makatanggap ng mga alerto sa pamamagitan ng text message',
    quietHours: 'Tahimik na Oras',
    quietStart: 'Simula',
    quietEnd: 'Wakas',
    quietHint: 'Ang mga SOS notification ay palaging dadaan.',
    notificationCategories: 'Mga Kategorya ng Notipikasyon',
    privacy: 'Privacy',
    privacySettings: 'Mga Setting ng Privacy',
    enableDiscovery: 'I-enable ang Discovery',
    discoveryHint: 'Payagan ang ibang OFW na mahanap ka sa malapit',
    discoveryRadius: 'Radius ng Discovery',
    visibleFields: 'Mga Nakikitang Field ng Profile',
    account: 'Account',
    accountManagement: 'Pamamahala ng Account',
    dataExport: 'I-export ang Data',
    exportDescription: 'I-download ang kopya ng lahat ng iyong data.',
    exportButton: 'I-export ang Aking Data',
    dangerZone: 'Danger Zone',
    deleteDescription: 'Permanenteng burahin ang iyong account at lahat ng nauugnay na data.',
    deleteButton: 'Burahin ang Account',
    saveChanges: 'I-save ang mga Pagbabago',
    saving: 'Nagse-save...',
    savedSuccess: 'Matagumpay na na-save ang mga setting!',
  },
  contacts: {
    title: 'Mga Pinagkakatiwalaang Kontak',
    addContact: 'Magdagdag ng Kontak',
    editContact: 'I-edit ang Kontak',
    deleteContact: 'Burahin ang Kontak',
    name: 'Pangalan',
    phone: 'Telepono',
    email: 'Email',
    relationship: 'Relasyon',
    notifyOnSOS: 'Abisuhan sa SOS',
    moveUp: 'Ilipat pataas',
    moveDown: 'Ilipat pababa',
    noContacts: 'Wala pang pinagkakatiwalaang kontak',
    addFirst: 'Magdagdag ng iyong unang pinagkakatiwalaang kontak',
  },
  documents: {
    title: 'Document Vault',
    upload: 'Mag-upload ng Dokumento',
    view: 'Tingnan ang dokumento',
    download: 'I-download',
    delete: 'Burahin ang dokumento',
    closePreview: 'Isara ang preview',
    noDocuments: 'Wala pang mga dokumento',
    uploadFirst: 'Mag-upload ng iyong unang dokumento',
    storageUsed: 'Ginamit na storage',
  },
  chat: {
    title: 'Chat',
    loading: 'Naglo-load ng mga chat...',
    noMessages: 'Wala pang mga mensahe',
    startConversation: 'Simulan ang usapan!',
    typeMessage: 'Mag-type ng mensahe...',
    send: 'Ipadala',
  },
  finance: {
    title: 'Pananalapi',
    balance: 'Balanse',
    income: 'Kita',
    expenses: 'Gastos',
    remittance: 'Remittance',
    categories: {
      food: 'Pagkain',
      transport: 'Transportasyon',
      housing: 'Pabahay',
      utilities: 'Utilities',
      remittance: 'Remittance',
      other: 'Iba pa',
    },
  },
  wellbeing: {
    title: 'Kalusugan',
    moodTracker: 'Mood Tracker',
    resources: 'Mga Resources',
    helplines: 'Mga Helpline',
  },
  errors: {
    generic: 'May nangyaring mali',
    network: 'Network error. Pakisubukan muli.',
    unauthorized: 'Mangyaring mag-login upang magpatuloy',
    notFound: 'Hindi natagpuan',
  },
  offline: {
    indicator: 'Ikaw ay offline. Ang ilang features ay maaaring limitado.',
  },
  profile: {
    displayName: 'Display Name',
    currentCountry: 'Kasalukuyang Bansa',
    homeRegion: 'Home Region',
    languages: 'Mga Wika',
    occupation: 'Trabaho',
  },
};

const cebuanoTranslations: TranslationDictionary = {
  common: {
    save: 'I-save',
    cancel: 'Kanselahon',
    delete: 'Papason',
    edit: 'I-edit',
    loading: 'Nagkarga...',
    error: 'Sayop',
    success: 'Malampuson',
    close: 'Sirado',
    confirm: 'Kumpirmahi',
    back: 'Balik',
    next: 'Sunod',
    search: 'Pangita',
    add: 'Idugang',
    remove: 'Tangtangon',
    yes: 'Oo',
    no: 'Dili',
  },
  nav: {
    home: 'Home',
    sos: 'SOS',
    contacts: 'Mga Kontak',
    documents: 'Mga Dokumento',
    wellbeing: 'Kaayohan',
    chat: 'Chat',
    finance: 'Pinansyal',
    settings: 'Mga Setting',
  },
  home: {
    title: 'Ang Imong Kaluwasan, Among Prayoridad',
    subtitle: 'Emergency SOS, Resources, Komunidad ug Financial Tools',
    sosButton: 'SOS Emergency',
    trustedContacts: 'Mga Gisaligan nga Kontak',
    documentVault: 'Document Vault',
  },
  sos: {
    title: 'Emergency SOS',
    activate: 'I-activate ang SOS',
    cancel: 'Kanselahon ang Alerto',
    active: 'Aktibo ang SOS',
    sending: 'Nagpadala og alerto...',
    holdButton: 'KUPTI PARA SA SOS',
    description: 'Pindota ug kupti para i-activate ang emergency alert',
    info: 'Kini mag-abiso sa tanan nimong gisaligan nga kontak uban sa imong lokasyon.',
  },
  settings: {
    title: 'Mga Setting',
    language: 'Pinulongan',
    languagePreferences: 'Mga Gusto sa Pinulongan',
    appLanguage: 'Pinulongan sa App',
    selectLanguage: 'Pilia ang imong gusto nga pinulongan',
    languageHint: 'Ang ubang sulod dili available sa tanang pinulongan.',
    notifications: 'Mga Notipikasyon',
    notificationSettings: 'Mga Setting sa Notipikasyon',
    pushNotifications: 'Push Notifications',
    pushHint: 'Makadawat og mga notipikasyon sa imong device',
    smsNotifications: 'SMS Notifications',
    smsHint: 'Makadawat og mga alerto pinaagi sa text message',
    quietHours: 'Hilom nga Oras',
    quietStart: 'Sugod',
    quietEnd: 'Katapusan',
    quietHint: 'Ang mga SOS notification kanunay moagi.',
    notificationCategories: 'Mga Kategorya sa Notipikasyon',
    privacy: 'Privacy',
    privacySettings: 'Mga Setting sa Privacy',
    enableDiscovery: 'I-enable ang Discovery',
    discoveryHint: 'Tugoti ang ubang OFW nga makit-an ka sa duol',
    discoveryRadius: 'Radius sa Discovery',
    visibleFields: 'Mga Makita nga Field sa Profile',
    account: 'Account',
    accountManagement: 'Pagdumala sa Account',
    dataExport: 'I-export ang Data',
    exportDescription: 'I-download ang kopya sa tanan nimong data.',
    exportButton: 'I-export ang Akong Data',
    dangerZone: 'Danger Zone',
    deleteDescription: 'Permanente nga papason ang imong account ug tanang may kalabutan nga data.',
    deleteButton: 'Papason ang Account',
    saveChanges: 'I-save ang mga Pagbag-o',
    saving: 'Nag-save...',
    savedSuccess: 'Malampuson nga na-save ang mga setting!',
  },
  contacts: {
    title: 'Mga Gisaligan nga Kontak',
    addContact: 'Magdugang og Kontak',
    editContact: 'I-edit ang Kontak',
    deleteContact: 'Papason ang Kontak',
    name: 'Ngalan',
    phone: 'Telepono',
    email: 'Email',
    relationship: 'Relasyon',
    notifyOnSOS: 'Abisuhan sa SOS',
    moveUp: 'Ibalhin pataas',
    moveDown: 'Ibalhin paubos',
    noContacts: 'Wala pay gisaligan nga kontak',
    addFirst: 'Magdugang sa imong unang gisaligan nga kontak',
  },
  documents: {
    title: 'Document Vault',
    upload: 'Mag-upload og Dokumento',
    view: 'Tan-awa ang dokumento',
    download: 'I-download',
    delete: 'Papason ang dokumento',
    closePreview: 'Sirado ang preview',
    noDocuments: 'Wala pay mga dokumento',
    uploadFirst: 'Mag-upload sa imong unang dokumento',
    storageUsed: 'Gigamit nga storage',
  },
  chat: {
    title: 'Chat',
    loading: 'Nagkarga sa mga chat...',
    noMessages: 'Wala pay mga mensahe',
    startConversation: 'Sugdi ang panagsulti!',
    typeMessage: 'Mag-type og mensahe...',
    send: 'Ipadala',
  },
  finance: {
    title: 'Pinansyal',
    balance: 'Balanse',
    income: 'Kita',
    expenses: 'Gasto',
    remittance: 'Remittance',
    categories: {
      food: 'Pagkaon',
      transport: 'Transportasyon',
      housing: 'Puy-anan',
      utilities: 'Utilities',
      remittance: 'Remittance',
      other: 'Uban pa',
    },
  },
  wellbeing: {
    title: 'Kaayohan',
    moodTracker: 'Mood Tracker',
    resources: 'Mga Resources',
    helplines: 'Mga Helpline',
  },
  errors: {
    generic: 'Adunay sayop nga nahitabo',
    network: 'Network error. Palihug sulayi pag-usab.',
    unauthorized: 'Palihug pag-login aron magpadayon',
    notFound: 'Wala makit-i',
  },
  offline: {
    indicator: 'Ikaw offline. Ang ubang features mahimong limitado.',
  },
  profile: {
    displayName: 'Display Name',
    currentCountry: 'Kasamtangan nga Nasud',
    homeRegion: 'Home Region',
    languages: 'Mga Pinulongan',
    occupation: 'Trabaho',
  },
};

const ilocanoTranslations: TranslationDictionary = {
  common: {
    save: 'I-save',
    cancel: 'Kanselaen',
    delete: 'Ikkaten',
    edit: 'I-edit',
    loading: 'Agkarkarga...',
    error: 'Biddut',
    success: 'Balligi',
    close: 'Irikep',
    confirm: 'Pasingkedan',
    back: 'Agsubli',
    next: 'Sumaruno',
    search: 'Agsapul',
    add: 'Inayon',
    remove: 'Ikkaten',
    yes: 'Wen',
    no: 'Saan',
  },
  nav: {
    home: 'Home',
    sos: 'SOS',
    contacts: 'Dagiti Kontak',
    documents: 'Dagiti Dokumento',
    wellbeing: 'Salun-at',
    chat: 'Chat',
    finance: 'Pinansyal',
    settings: 'Dagiti Setting',
  },
  home: {
    title: 'Ti Kinatalgedmo, Prayoridadmi',
    subtitle: 'Emergency SOS, Resources, Komunidad ken Financial Tools',
    sosButton: 'SOS Emergency',
    trustedContacts: 'Dagiti Mapagtalkan a Kontak',
    documentVault: 'Document Vault',
  },
  sos: {
    title: 'Emergency SOS',
    activate: 'I-activate ti SOS',
    cancel: 'Kanselaen ti Alerto',
    active: 'Aktibo ti SOS',
    sending: 'Agipaipadala ti alerto...',
    holdButton: 'IGGEMEM PARA ITI SOS',
    description: 'Idisso ken iggemem tapno i-activate ti emergency alert',
    info: 'Daytoy ket mangipakaammo kadagiti amin a mapagtalkan a kontakmo agraman ti lokasyonmo.',
  },
  settings: {
    title: 'Dagiti Setting',
    language: 'Pagsasao',
    languagePreferences: 'Dagiti Gusto iti Pagsasao',
    appLanguage: 'Pagsasao ti App',
    selectLanguage: 'Pilien ti kayatmo a pagsasao',
    languageHint: 'Ti dadduma a linaon ket saan a magun-od kadagiti amin a pagsasao.',
    notifications: 'Dagiti Notipikasyon',
    notificationSettings: 'Dagiti Setting ti Notipikasyon',
    pushNotifications: 'Push Notifications',
    pushHint: 'Umawat kadagiti notipikasyon iti device-mo',
    smsNotifications: 'SMS Notifications',
    smsHint: 'Umawat kadagiti alerto babaen ti text message',
    quietHours: 'Naulimek nga Oras',
    quietStart: 'Rugi',
    quietEnd: 'Gibusanna',
    quietHint: 'Dagiti SOS notification ket kanayon a lumabas.',
    notificationCategories: 'Dagiti Kategorya ti Notipikasyon',
    privacy: 'Privacy',
    privacySettings: 'Dagiti Setting ti Privacy',
    enableDiscovery: 'I-enable ti Discovery',
    discoveryHint: 'Palubosan dagiti sabali nga OFW a masarakanka iti asideg',
    discoveryRadius: 'Radius ti Discovery',
    visibleFields: 'Dagiti Makita a Field ti Profile',
    account: 'Account',
    accountManagement: 'Panangimaton ti Account',
    dataExport: 'I-export ti Data',
    exportDescription: 'I-download ti kopia ti amin a data-mo.',
    exportButton: 'I-export ti Data-ko',
    dangerZone: 'Danger Zone',
    deleteDescription: 'Permanente nga ikkaten ti account-mo ken amin a mainaig a data.',
    deleteButton: 'Ikkaten ti Account',
    saveChanges: 'I-save dagiti Panagbalbaliw',
    saving: 'Ag-save...',
    savedSuccess: 'Naballigi a na-save dagiti setting!',
  },
  contacts: {
    title: 'Dagiti Mapagtalkan a Kontak',
    addContact: 'Manginayon ti Kontak',
    editContact: 'I-edit ti Kontak',
    deleteContact: 'Ikkaten ti Kontak',
    name: 'Nagan',
    phone: 'Telepono',
    email: 'Email',
    relationship: 'Relasyon',
    notifyOnSOS: 'Ipakaammo iti SOS',
    moveUp: 'Iyakar iti ngato',
    moveDown: 'Iyakar iti baba',
    noContacts: 'Awan pay mapagtalkan a kontak',
    addFirst: 'Manginayon ti umuna a mapagtalkan a kontak-mo',
  },
  documents: {
    title: 'Document Vault',
    upload: 'Mag-upload ti Dokumento',
    view: 'Kitaen ti dokumento',
    download: 'I-download',
    delete: 'Ikkaten ti dokumento',
    closePreview: 'Irikep ti preview',
    noDocuments: 'Awan pay dagiti dokumento',
    uploadFirst: 'Mag-upload ti umuna a dokumento-mo',
    storageUsed: 'Nausar a storage',
  },
  chat: {
    title: 'Chat',
    loading: 'Agkarkarga dagiti chat...',
    noMessages: 'Awan pay dagiti mensahe',
    startConversation: 'Rugian ti saritaan!',
    typeMessage: 'Mag-type ti mensahe...',
    send: 'Ipatulod',
  },
  finance: {
    title: 'Pinansyal',
    balance: 'Balanse',
    income: 'Sapul',
    expenses: 'Gastos',
    remittance: 'Remittance',
    categories: {
      food: 'Makan',
      transport: 'Transportasyon',
      housing: 'Pagtaengan',
      utilities: 'Utilities',
      remittance: 'Remittance',
      other: 'Sabali pay',
    },
  },
  wellbeing: {
    title: 'Salun-at',
    moodTracker: 'Mood Tracker',
    resources: 'Dagiti Resources',
    helplines: 'Dagiti Helpline',
  },
  errors: {
    generic: 'Adda napasamak a biddut',
    network: 'Network error. Pangngaasi a padasen manen.',
    unauthorized: 'Pangngaasi a ag-login tapno agtuloy',
    notFound: 'Saan a nasarakan',
  },
  offline: {
    indicator: 'Sika ket offline. Ti dadduma a features ket mabalin a limitado.',
  },
  profile: {
    displayName: 'Display Name',
    currentCountry: 'Agdama a Pagilian',
    homeRegion: 'Home Region',
    languages: 'Dagiti Pagsasao',
    occupation: 'Trabaho',
  },
};

// ===== Language Packs Map =====
const languagePacks: Record<SupportedLanguage, LanguagePack> = {
  en: {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    direction: 'ltr',
    translations: englishTranslations,
  },
  tl: {
    code: 'tl',
    name: 'Tagalog',
    nativeName: 'Tagalog',
    direction: 'ltr',
    translations: tagalogTranslations,
  },
  ceb: {
    code: 'ceb',
    name: 'Cebuano',
    nativeName: 'Cebuano',
    direction: 'ltr',
    translations: cebuanoTranslations,
  },
  ilo: {
    code: 'ilo',
    name: 'Ilocano',
    nativeName: 'Ilokano',
    direction: 'ltr',
    translations: ilocanoTranslations,
  },
};

// ===== i18n Service Class =====
class I18nService {
  private currentLanguage: SupportedLanguage = DEFAULT_LANGUAGE;
  private loadedPacks: Map<SupportedLanguage, LanguagePack> = new Map();
  private fallbackPack: LanguagePack | null = null;
  private listeners: Set<(lang: SupportedLanguage) => void> = new Set();
  private initialized = false;

  constructor() {
    this.loadPersistedLanguage();
  }

  private loadPersistedLanguage(): void {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored && this.isValidLanguage(stored)) {
        this.currentLanguage = stored as SupportedLanguage;
      }
    } catch {
      // localStorage not available
    }
  }

  private isValidLanguage(code: string): boolean {
    return ['en', 'tl', 'ceb', 'ilo'].includes(code);
  }

  getCurrentLanguage(): SupportedLanguage {
    return this.currentLanguage;
  }

  async setLanguage(language: SupportedLanguage): Promise<void> {
    if (!this.isValidLanguage(language)) {
      throw new Error(`Invalid language: ${language}`);
    }

    this.currentLanguage = language;

    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // localStorage not available
    }

    if (!this.loadedPacks.has(language)) {
      await this.loadLanguagePack(language);
    }

    this.listeners.forEach((listener) => listener(language));
  }

  async loadLanguagePack(language: SupportedLanguage): Promise<void> {
    const pack = languagePacks[language];
    if (pack) {
      this.loadedPacks.set(language, pack);
      if (language === 'en') {
        this.fallbackPack = pack;
      }
    }
  }

  translate(key: string, params?: Record<string, string>): string {
    const pack = this.loadedPacks.get(this.currentLanguage);
    let translation = this.getNestedValue(pack?.translations, key);

    if (!translation && this.currentLanguage !== 'en' && this.fallbackPack) {
      translation = this.getNestedValue(this.fallbackPack.translations, key);
    }

    if (!translation) {
      return key;
    }

    if (params) {
      Object.entries(params).forEach(([paramKey, value]) => {
        translation = translation!.replace(new RegExp(`{{${paramKey}}}`, 'g'), value);
      });
    }

    return translation;
  }

  private getNestedValue(obj: TranslationDictionary | undefined, key: string): string | undefined {
    if (!obj) return undefined;

    const parts = key.split('.');
    let current: unknown = obj;

    for (const part of parts) {
      if (current && typeof current === 'object' && part in current) {
        current = (current as Record<string, unknown>)[part];
      } else {
        return undefined;
      }
    }

    return typeof current === 'string' ? current : undefined;
  }

  getDirection(): 'ltr' | 'rtl' {
    const pack = this.loadedPacks.get(this.currentLanguage);
    return pack?.direction || 'ltr';
  }

  getAvailableLanguages(): { code: SupportedLanguage; name: string; nativeName: string }[] {
    return Object.values(languagePacks).map(({ code, name, nativeName }) => ({
      code,
      name,
      nativeName,
    }));
  }

  onLanguageChange(callback: (lang: SupportedLanguage) => void): () => void {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;
    
    await this.loadLanguagePack('en');
    if (this.currentLanguage !== 'en') {
      await this.loadLanguagePack(this.currentLanguage);
    }
    this.initialized = true;
  }

  isInitialized(): boolean {
    return this.initialized;
  }
}

export const i18nService = new I18nService();

export const t = (key: string, params?: Record<string, string>): string => {
  return i18nService.translate(key, params);
};

export default i18nService;

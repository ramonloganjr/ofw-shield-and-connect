/**
 * Services index
 * Export all client-side services
 */

export { offlineQueueService, OfflineQueueService } from './offline-queue.service';
export type { 
  GeoLocation, 
  SOSActivationOptions, 
  QueuedSOSAlert, 
  QueueSyncResult 
} from './offline-queue.service';

export { sosService, SOSService } from './sos.service';
export type { 
  SOSActivationResponse, 
  SOSAlertStatus 
} from './sos.service';

export { syncService, SyncService } from './sync.service';
export type {
  SyncEventType,
  SyncEvent,
  SyncEventListener,
  SyncConfig,
} from './sync.service';

export { documentVaultService, DocumentVaultService } from './document-vault.service';
export type {
  DocumentType,
  DocumentSummary,
  DocumentUploadOptions,
  StorageUsage,
} from './document-vault.service';

export { i18nService, t } from './i18n.service';
export type { SupportedLanguage, LanguagePack, TranslationDictionary } from './i18n.service';

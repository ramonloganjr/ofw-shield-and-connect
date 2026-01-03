/**
 * Document Vault Service for Client
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5 - Secure document storage with encryption
 * 
 * This service manages document upload, retrieval, and offline caching
 * with client-side encryption before transmission.
 */

/**
 * Document types supported
 */
export type DocumentType = 'passport' | 'contract' | 'id' | 'visa' | 'certificate' | 'other';

/**
 * Document summary (without encrypted content)
 */
export interface DocumentSummary {
  id: string;
  type: DocumentType;
  name: string;
  originalName: string;
  mimeType: string;
  size: number;
  description?: string;
  tags: string[];
  isCached: boolean;
  lastAccessedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Document upload options
 */
export interface DocumentUploadOptions {
  type: DocumentType;
  name: string;
  description?: string;
  tags?: string[];
}

/**
 * Storage usage information
 */
export interface StorageUsage {
  used: number;
  limit: number;
  available: number;
  documentCount: number;
}

/**
 * Encryption metadata
 */
interface EncryptionMetadata {
  iv: string;
  salt: string;
  tag: string;
}

/**
 * API base URL
 */
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

/**
 * IndexedDB database name for offline cache
 */
const DB_NAME = 'ofw-document-vault';
const DB_VERSION = 1;
const STORE_NAME = 'cached-documents';


/**
 * Document Vault Service
 * Handles secure document storage with client-side encryption
 */
export class DocumentVaultService {
  private db: IDBDatabase | null = null;
  private authToken: string | null = null;

  /**
   * Initialize the service
   */
  async initialize(): Promise<void> {
    await this.initializeIndexedDB();
  }

  /**
   * Set authentication token
   */
  setAuthToken(token: string): void {
    this.authToken = token;
  }

  /**
   * Initialize IndexedDB for offline caching
   * Requirements: 4.5 - Cache documents locally for offline access
   */
  private async initializeIndexedDB(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('userId', 'userId', { unique: false });
          store.createIndex('type', 'type', { unique: false });
        }
      };
    });
  }

  /**
   * Derive encryption key from user password/PIN
   * Requirements: 4.1 - Encrypt documents using AES-256
   */
  async deriveEncryptionKey(password: string, salt?: Uint8Array): Promise<{ key: CryptoKey; salt: Uint8Array }> {
    const useSalt = salt || crypto.getRandomValues(new Uint8Array(16));
    
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits', 'deriveKey']
    );

    const key = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: useSalt as BufferSource,
        iterations: 100000,
        hash: 'SHA-256',
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );

    return { key, salt: useSalt };
  }



  /**
   * Encrypt data using AES-256-GCM
   * Requirements: 4.1 - Encrypt documents client-side before upload
   */
  async encryptData(data: ArrayBuffer, key: CryptoKey): Promise<{ encrypted: ArrayBuffer; metadata: EncryptionMetadata }> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const salt = crypto.getRandomValues(new Uint8Array(16));

    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      data
    );

    // Extract auth tag (last 16 bytes of encrypted data in WebCrypto)
    const encryptedArray = new Uint8Array(encrypted);
    const tag = encryptedArray.slice(-16);

    return {
      encrypted,
      metadata: {
        iv: this.arrayBufferToHex(iv),
        salt: this.arrayBufferToHex(salt),
        tag: this.arrayBufferToHex(tag),
      },
    };
  }

  /**
   * Decrypt data using AES-256-GCM
   * Requirements: 4.2 - Decrypt documents after authentication
   */
  async decryptData(encrypted: ArrayBuffer, metadata: EncryptionMetadata, key: CryptoKey): Promise<ArrayBuffer> {
    const iv = this.hexToArrayBuffer(metadata.iv);

    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(iv) },
      key,
      encrypted
    );

    return decrypted;
  }

  /**
   * Convert ArrayBuffer to hex string
   */
  private arrayBufferToHex(buffer: ArrayBuffer | Uint8Array): string {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Convert hex string to ArrayBuffer
   */
  private hexToArrayBuffer(hex: string): ArrayBuffer {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < hex.length; i += 2) {
      bytes[i / 2] = parseInt(hex.substr(i, 2), 16);
    }
    return bytes.buffer;
  }


  /**
   * Upload a document with client-side encryption
   * Requirements: 4.1 - Encrypt documents client-side before upload
   */
  async uploadDocument(
    file: File,
    options: DocumentUploadOptions,
    encryptionPassword: string
  ): Promise<{ success: boolean; document?: DocumentSummary; error?: string }> {
    try {
      // Read file as ArrayBuffer
      const fileData = await file.arrayBuffer();

      // Derive encryption key
      const { key, salt } = await this.deriveEncryptionKey(encryptionPassword);

      // Encrypt the document
      const { encrypted, metadata } = await this.encryptData(fileData, key);
      metadata.salt = this.arrayBufferToHex(salt);

      // Create form data with encrypted content
      const formData = new FormData();
      formData.append('file', new Blob([encrypted]), file.name);
      formData.append('originalName', file.name);
      formData.append('mimeType', file.type || 'application/octet-stream');
      formData.append('type', options.type);
      formData.append('name', options.name);
      formData.append('encryptionMetadata', JSON.stringify(metadata));
      
      if (options.description) {
        formData.append('description', options.description);
      }
      if (options.tags && options.tags.length > 0) {
        formData.append('tags', JSON.stringify(options.tags));
      }

      // Upload to server
      const response = await fetch(`${API_BASE_URL}/documents/upload`, {
        method: 'POST',
        headers: this.authToken ? { Authorization: `Bearer ${this.authToken}` } : {},
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        return { success: false, error: errorData.error || `Upload failed: ${response.status}` };
      }

      const data = await response.json();
      return { success: true, document: data.document };
    } catch (error) {
      console.error('Document upload failed:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Upload failed' 
      };
    }
  }

  /**
   * Retrieve and decrypt a document
   * Requirements: 4.2 - Retrieve and decrypt documents after authentication
   */
  async retrieveDocument(
    documentId: string,
    encryptionPassword: string
  ): Promise<{ success: boolean; data?: Blob; document?: DocumentSummary; error?: string }> {
    try {
      // Check offline cache first
      if (!navigator.onLine) {
        return this.retrieveFromCache(documentId, encryptionPassword);
      }

      // Fetch from server
      const response = await fetch(`${API_BASE_URL}/documents/${documentId}`, {
        headers: this.authToken ? { Authorization: `Bearer ${this.authToken}` } : {},
      });

      if (!response.ok) {
        // Try cache if server fails
        if (response.status === 404) {
          return { success: false, error: 'Document not found' };
        }
        return this.retrieveFromCache(documentId, encryptionPassword);
      }

      const data = await response.json();
      const encryptedData = this.hexToArrayBuffer(data.encryptedData);
      const metadata: EncryptionMetadata = data.encryptionMetadata;

      // Derive key with stored salt
      const salt = this.hexToArrayBuffer(metadata.salt);
      const { key } = await this.deriveEncryptionKey(encryptionPassword, new Uint8Array(salt));

      // Decrypt the document
      const decrypted = await this.decryptData(encryptedData, metadata, key);

      return {
        success: true,
        data: new Blob([decrypted], { type: data.document.mimeType }),
        document: data.document,
      };
    } catch (error) {
      console.error('Document retrieval failed:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Retrieval failed' 
      };
    }
  }

  /**
   * Delete a document
   * Requirements: 4.3 - Permanently remove encrypted files and metadata
   */
  async deleteDocument(documentId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/documents/${documentId}`, {
        method: 'DELETE',
        headers: this.authToken ? { Authorization: `Bearer ${this.authToken}` } : {},
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        return { success: false, error: errorData.error || 'Delete failed' };
      }

      // Remove from cache as well
      await this.removeFromCache(documentId);

      return { success: true };
    } catch (error) {
      console.error('Document deletion failed:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Delete failed' 
      };
    }
  }

  /**
   * List all documents
   */
  async listDocuments(options?: {
    type?: DocumentType;
    tags?: string[];
  }): Promise<DocumentSummary[]> {
    try {
      const params = new URLSearchParams();
      if (options?.type) params.append('type', options.type);
      if (options?.tags) params.append('tags', options.tags.join(','));

      const response = await fetch(`${API_BASE_URL}/documents?${params}`, {
        headers: this.authToken ? { Authorization: `Bearer ${this.authToken}` } : {},
      });

      if (!response.ok) {
        return [];
      }

      const data = await response.json();
      return data.documents || [];
    } catch (error) {
      console.error('Failed to list documents:', error);
      return [];
    }
  }

  /**
   * Get storage usage
   * Requirements: 4.4 - Track usage and enforce limits
   */
  async getStorageUsage(): Promise<StorageUsage> {
    try {
      const response = await fetch(`${API_BASE_URL}/documents/usage`, {
        headers: this.authToken ? { Authorization: `Bearer ${this.authToken}` } : {},
      });

      if (!response.ok) {
        throw new Error('Failed to get storage usage');
      }

      return response.json();
    } catch (error) {
      console.error('Failed to get storage usage:', error);
      return { used: 0, limit: 0, available: 0, documentCount: 0 };
    }
  }


  /**
   * Cache a document for offline access
   * Requirements: 4.5 - Cache documents locally for offline access
   */
  async cacheDocument(
    documentId: string,
    encryptedData: ArrayBuffer,
    metadata: EncryptionMetadata,
    documentInfo: DocumentSummary
  ): Promise<boolean> {
    if (!this.db) {
      console.error('IndexedDB not initialized');
      return false;
    }

    return new Promise((resolve) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);

      const cacheEntry = {
        id: documentId,
        encryptedData: Array.from(new Uint8Array(encryptedData)),
        metadata,
        documentInfo,
        cachedAt: new Date().toISOString(),
      };

      const request = store.put(cacheEntry);
      request.onsuccess = () => resolve(true);
      request.onerror = () => {
        console.error('Failed to cache document:', request.error);
        resolve(false);
      };
    });
  }

  /**
   * Retrieve document from offline cache
   * Requirements: 4.5 - Provide access to cached documents after local authentication
   */
  private async retrieveFromCache(
    documentId: string,
    encryptionPassword: string
  ): Promise<{ success: boolean; data?: Blob; document?: DocumentSummary; error?: string }> {
    if (!this.db) {
      return { success: false, error: 'Offline cache not available' };
    }

    return new Promise((resolve) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(documentId);

      request.onsuccess = async () => {
        const cacheEntry = request.result;
        if (!cacheEntry) {
          resolve({ success: false, error: 'Document not found in cache' });
          return;
        }

        try {
          const encryptedData = new Uint8Array(cacheEntry.encryptedData).buffer;
          const metadata: EncryptionMetadata = cacheEntry.metadata;

          // Derive key with stored salt
          const salt = this.hexToArrayBuffer(metadata.salt);
          const { key } = await this.deriveEncryptionKey(encryptionPassword, new Uint8Array(salt));

          // Decrypt the document
          const decrypted = await this.decryptData(encryptedData, metadata, key);

          resolve({
            success: true,
            data: new Blob([decrypted], { type: cacheEntry.documentInfo.mimeType }),
            document: cacheEntry.documentInfo,
          });
        } catch (error) {
          resolve({ 
            success: false, 
            error: 'Failed to decrypt cached document' 
          });
        }
      };

      request.onerror = () => {
        resolve({ success: false, error: 'Failed to read from cache' });
      };
    });
  }

  /**
   * Remove document from cache
   */
  private async removeFromCache(documentId: string): Promise<boolean> {
    if (!this.db) {
      return false;
    }

    return new Promise((resolve) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(documentId);

      request.onsuccess = () => resolve(true);
      request.onerror = () => resolve(false);
    });
  }

  /**
   * Get list of cached documents
   * Requirements: 4.5 - Access cached documents offline
   */
  async getCachedDocuments(): Promise<DocumentSummary[]> {
    if (!this.db) {
      return [];
    }

    return new Promise((resolve) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        const entries = request.result || [];
        resolve(entries.map((entry: any) => entry.documentInfo));
      };

      request.onerror = () => resolve([]);
    });
  }

  /**
   * Mark document for offline caching
   */
  async markForOfflineAccess(
    documentId: string,
    _encryptionPassword: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      // Fetch the document
      const response = await fetch(`${API_BASE_URL}/documents/${documentId}/raw`, {
        headers: this.authToken ? { Authorization: `Bearer ${this.authToken}` } : {},
      });

      if (!response.ok) {
        return { success: false, error: 'Failed to fetch document for caching' };
      }

      const data = await response.json();
      const encryptedData = this.hexToArrayBuffer(data.encryptedData);

      // Cache the document
      const cached = await this.cacheDocument(
        documentId,
        encryptedData,
        data.encryptionMetadata,
        data.document
      );

      if (!cached) {
        return { success: false, error: 'Failed to cache document' };
      }

      // Update server to mark as cached
      await fetch(`${API_BASE_URL}/documents/${documentId}/cache`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.authToken ? { Authorization: `Bearer ${this.authToken}` } : {}),
        },
        body: JSON.stringify({ isCached: true }),
      });

      return { success: true };
    } catch (error) {
      console.error('Failed to mark document for offline access:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Caching failed' 
      };
    }
  }

  /**
   * Check if device is online
   */
  isOnline(): boolean {
    return navigator.onLine;
  }

  /**
   * Clean up resources
   */
  destroy(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
    this.authToken = null;
  }
}

// Export singleton instance
export const documentVaultService = new DocumentVaultService();
export default documentVaultService;

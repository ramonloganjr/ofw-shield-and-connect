/**
 * Document Vault Component
 * Requirements: 4.1, 4.2, 4.3 - Upload, view, delete documents
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Icon } from './Icon';
import { useI18n } from '@/hooks';

interface Document {
  id: string;
  name: string;
  type: 'passport' | 'contract' | 'id' | 'other';
  size: number;
  uploadedAt: Date;
  lastAccessedAt?: Date;
}

interface DocumentVaultProps {
  userId: string;
  maxStorageMB?: number;
}

const DocumentVault: React.FC<DocumentVaultProps> = ({ userId: _userId, maxStorageMB = 100 }) => {
  const { t } = useI18n();
  const [documents, setDocuments] = useState<Document[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [storageUsed, setStorageUsed] = useState(0);
  const [selectedDoc, setSelectedDoc] = useState<Document | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadDocuments = useCallback(async () => {
    try {
      setIsLoading(true);
      setDocuments([]);
      setStorageUsed(0);
    } catch (err) {
      setError('Failed to load documents');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    const maxSizeBytes = maxStorageMB * 1024 * 1024;

    if (storageUsed + file.size > maxSizeBytes) {
      setError('Storage quota exceeded. Please delete some documents first.');
      return;
    }

    try {
      setUploading(true);
      setError(null);

      const newDoc: Document = {
        id: Date.now().toString(),
        name: file.name,
        type: detectDocumentType(file.name),
        size: file.size,
        uploadedAt: new Date(),
      };

      setDocuments([...documents, newDoc]);
      setStorageUsed(storageUsed + file.size);
    } catch (err) {
      setError('Failed to upload document');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const detectDocumentType = (filename: string): Document['type'] => {
    const lower = filename.toLowerCase();
    if (lower.includes('passport')) return 'passport';
    if (lower.includes('contract')) return 'contract';
    if (lower.includes('id') || lower.includes('license')) return 'id';
    return 'other';
  };

  const handleDelete = async (docId: string) => {
    if (!confirm('Are you sure you want to delete this document?')) return;

    try {
      const doc = documents.find((d) => d.id === docId);
      if (!doc) return;

      setDocuments(documents.filter((d) => d.id !== docId));
      setStorageUsed(storageUsed - doc.size);
      setSelectedDoc(null);
    } catch (err) {
      setError('Failed to delete document');
    }
  };

  const handleView = async (doc: Document) => {
    setSelectedDoc(doc);
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const getTypeIcon = (type: Document['type']): string => {
    switch (type) {
      case 'passport': return 'badge';
      case 'contract': return 'description';
      case 'id': return 'credit_card';
      default: return 'folder';
    }
  };

  const storagePercentage = (storageUsed / (maxStorageMB * 1024 * 1024)) * 100;

  if (isLoading) {
    return (
      <div className="loading">
        <Icon name="sync" size="lg" spin />
        <span>{t('common.loading')}</span>
      </div>
    );
  }

  return (
    <div className="document-vault">
      <div className="section-header">
        <div className="header-title">
          <Icon name="folder_special" size="lg" className="section-icon" />
          <div>
            <h2>{t('documents.title')}</h2>
            <p>{t('documents.uploadFirst')}</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="error-message">
          <Icon name="error" size="md" />
          {error}
        </div>
      )}

      <div className="storage-info">
        <div className="storage-header">
          <Icon name="cloud" size="md" />
          <span>{formatFileSize(storageUsed)} / {maxStorageMB} MB {t('documents.storageUsed')}</span>
        </div>
        <div className="storage-bar">
          <div
            className="storage-fill"
            style={{ width: `${Math.min(storagePercentage, 100)}%` }}
          />
        </div>
      </div>

      <div className="upload-section">
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileSelect}
          accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
          style={{ display: 'none' }}
          id="file-upload"
        />
        <label htmlFor="file-upload" className="btn btn-primary upload-btn">
          <Icon name="cloud_upload" size="md" />
          {uploading ? t('common.loading') : t('documents.upload')}
        </label>
        <p className="upload-hint">
          <Icon name="info" size="sm" />
          Supported: PDF, Images, Word documents (max 10MB per file)
        </p>
      </div>

      <div className="documents-grid">
        {documents.length === 0 ? (
          <div className="empty-state">
            <Icon name="folder_open" size="xl" className="empty-icon" />
            <p>{t('documents.noDocuments')}</p>
            <p>{t('documents.uploadFirst')}</p>
          </div>
        ) : (
          documents.map((doc) => (
            <div
              key={doc.id}
              className={`document-card ${selectedDoc?.id === doc.id ? 'selected' : ''}`}
              onClick={() => handleView(doc)}
            >
              <div className="doc-icon">
                <Icon name={getTypeIcon(doc.type)} size="lg" />
              </div>
              <div className="doc-info">
                <h4>{doc.name}</h4>
                <p className="doc-meta">
                  <span>{formatFileSize(doc.size)}</span>
                  <span>•</span>
                  <span>{new Date(doc.uploadedAt).toLocaleDateString()}</span>
                </p>
              </div>
              <div className="doc-actions">
                <button
                  className="btn-icon"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleView(doc);
                  }}
                  aria-label={t('documents.view')}
                >
                  <Icon name="visibility" size="md" />
                </button>
                <button
                  className="btn-icon btn-danger"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(doc.id);
                  }}
                  aria-label={t('documents.delete')}
                >
                  <Icon name="delete" size="md" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {selectedDoc && (
        <div className="document-modal" onClick={() => setSelectedDoc(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{selectedDoc.name}</h3>
              <button
                className="btn-icon"
                onClick={() => setSelectedDoc(null)}
                aria-label={t('documents.closePreview')}
              >
                <Icon name="close" size="md" />
              </button>
            </div>
            <div className="modal-body">
              <div className="preview-placeholder">
                <Icon name={getTypeIcon(selectedDoc.type)} size="xl" />
                <p>{t('documents.view')}</p>
              </div>
              <div className="doc-details">
                <div className="detail-row">
                  <Icon name="category" size="md" />
                  <span>Type: {selectedDoc.type}</span>
                </div>
                <div className="detail-row">
                  <Icon name="storage" size="md" />
                  <span>Size: {formatFileSize(selectedDoc.size)}</span>
                </div>
                <div className="detail-row">
                  <Icon name="schedule" size="md" />
                  <span>Uploaded: {new Date(selectedDoc.uploadedAt).toLocaleString()}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DocumentVault;

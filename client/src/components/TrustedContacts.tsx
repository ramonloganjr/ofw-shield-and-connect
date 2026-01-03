/**
 * Trusted Contacts Management Component
 * Requirements: 2.1, 2.2, 2.3, 2.4 - Add, edit, remove, reorder contacts
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Icon } from './Icon';
import { useI18n } from '@/hooks';

// Phone validation regex (international format)
const PHONE_REGEX = /^\+?[1-9]\d{6,14}$/;

/**
 * Validate phone number format
 * Matches server-side validation in contacts.service.ts
 */
const isValidPhoneNumber = (phone: string): boolean => {
  if (!phone || typeof phone !== 'string') return false;
  const cleaned = phone.replace(/[\s-]/g, '');
  return PHONE_REGEX.test(cleaned);
};

interface TrustedContact {
  id: string;
  name: string;
  phone: string;
  email?: string;
  relationship: string;
  priority: number;
  notifyOnSOS: boolean;
}

interface TrustedContactsProps {
  userId: string;
  onContactsChange?: (contacts: TrustedContact[]) => void;
}

const TrustedContacts: React.FC<TrustedContactsProps> = ({ userId, onContactsChange }) => {
  const { t } = useI18n();
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingContact, setEditingContact] = useState<TrustedContact | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    relationship: '',
    notifyOnSOS: true,
  });

  const loadContacts = useCallback(async () => {
    try {
      setIsLoading(true);
      // In production, this would call the API
      // const response = await fetch(`/api/users/${userId}/contacts`);
      // const data = await response.json();
      // setContacts(data);
      setContacts([]);
    } catch (err) {
      setError('Failed to load contacts');
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);


  const handleAddContact = async () => {
    // Validate phone number before submission (Issue #1 fix)
    if (!isValidPhoneNumber(formData.phone)) {
      setError('Please enter a valid phone number (international format, e.g., +63 XXX XXX XXXX)');
      return;
    }

    try {
      setError(null);
      const newContact: TrustedContact = {
        id: Date.now().toString(),
        ...formData,
        priority: contacts.length + 1,
      };

      const updatedContacts = [...contacts, newContact];
      setContacts(updatedContacts);
      onContactsChange?.(updatedContacts);
      resetForm();
      setShowAddForm(false);
    } catch (err) {
      setError('Failed to add contact');
    }
  };

  const handleUpdateContact = async () => {
    if (!editingContact) return;

    // Validate phone number before update (Issue #1 fix)
    if (!isValidPhoneNumber(formData.phone)) {
      setError('Please enter a valid phone number (international format, e.g., +63 XXX XXX XXXX)');
      return;
    }

    try {
      setError(null);
      const updatedContacts = contacts.map((c) =>
        c.id === editingContact.id ? { ...editingContact, ...formData } : c
      );
      setContacts(updatedContacts);
      onContactsChange?.(updatedContacts);
      resetForm();
      setEditingContact(null);
    } catch (err) {
      setError('Failed to update contact');
    }
  };

  const handleRemoveContact = async (contactId: string) => {
    // Confirm before removal per Requirements 2.3 (Issue #2 fix)
    const contactToRemove = contacts.find((c) => c.id === contactId);
    if (!window.confirm(`Remove ${contactToRemove?.name || 'this contact'} from trusted contacts?`)) {
      return;
    }

    try {
      const updatedContacts = contacts
        .filter((c) => c.id !== contactId)
        .map((c, index) => ({ ...c, priority: index + 1 }));
      setContacts(updatedContacts);
      onContactsChange?.(updatedContacts);
    } catch (err) {
      setError('Failed to remove contact');
    }
  };

  const handleReorder = (contactId: string, direction: 'up' | 'down') => {
    const index = contacts.findIndex((c) => c.id === contactId);
    if (index === -1) return;

    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= contacts.length) return;

    const updatedContacts = [...contacts];
    [updatedContacts[index], updatedContacts[newIndex]] = [
      updatedContacts[newIndex],
      updatedContacts[index],
    ];

    // Update priorities
    updatedContacts.forEach((c, i) => {
      c.priority = i + 1;
    });

    setContacts(updatedContacts);
    onContactsChange?.(updatedContacts);
  };

  const resetForm = () => {
    setFormData({
      name: '',
      phone: '',
      email: '',
      relationship: '',
      notifyOnSOS: true,
    });
  };

  const startEdit = (contact: TrustedContact) => {
    setEditingContact(contact);
    setFormData({
      name: contact.name,
      phone: contact.phone,
      email: contact.email || '',
      relationship: contact.relationship,
      notifyOnSOS: contact.notifyOnSOS,
    });
    setShowAddForm(false);
  };

  if (isLoading) {
    return <div className="loading">{t('common.loading')}</div>;
  }

  return (
    <div className="trusted-contacts">
      <div className="contacts-header">
        <h2>{t('contacts.title')}</h2>
        <p>{t('sos.info')}</p>
        {!showAddForm && !editingContact && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowAddForm(true)}
            disabled={contacts.length >= 5}
          >
            {t('contacts.addContact')}
          </button>
        )}
      </div>

      {error && <div className="error-message">{error}</div>}

      {(showAddForm || editingContact) && (
        <div className="contact-form">
          <h3>{editingContact ? t('contacts.editContact') : t('contacts.addContact')}</h3>
          <div className="form-group">
            <label htmlFor="name">{t('contacts.name')} *</label>
            <input
              id="name"
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder={t('contacts.name')}
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="phone">{t('contacts.phone')} *</label>
            <input
              id="phone"
              type="tel"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              placeholder="+63 XXX XXX XXXX"
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="email">{t('contacts.email')}</label>
            <input
              id="email"
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              placeholder="email@example.com"
            />
          </div>
          <div className="form-group">
            <label htmlFor="relationship">{t('contacts.relationship')} *</label>
            <select
              id="relationship"
              value={formData.relationship}
              onChange={(e) => setFormData({ ...formData, relationship: e.target.value })}
              required
            >
              <option value="">{t('contacts.relationship')}</option>
              <option value="family">Family</option>
              <option value="friend">Friend</option>
              <option value="employer">Employer</option>
              <option value="agency">Agency</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="form-group checkbox">
            <input
              id="notifyOnSOS"
              type="checkbox"
              checked={formData.notifyOnSOS}
              onChange={(e) => setFormData({ ...formData, notifyOnSOS: e.target.checked })}
            />
            <label htmlFor="notifyOnSOS">{t('contacts.notifyOnSOS')}</label>
          </div>
          <div className="form-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                resetForm();
                setShowAddForm(false);
                setEditingContact(null);
              }}
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={editingContact ? handleUpdateContact : handleAddContact}
              disabled={!formData.name || !formData.phone || !formData.relationship}
            >
              {editingContact ? t('common.save') : t('contacts.addContact')}
            </button>
          </div>
        </div>
      )}

      <div className="contacts-list">
        {contacts.length === 0 ? (
          <div className="empty-state">
            <p>{t('contacts.noContacts')}</p>
            <p>{t('contacts.addFirst')}</p>
          </div>
        ) : (
          contacts.map((contact, index) => (
            <div key={contact.id} className="contact-card">
              <div className="contact-priority">#{contact.priority}</div>
              <div className="contact-info">
                <h4>{contact.name}</h4>
                <p className="phone">{contact.phone}</p>
                {contact.email && <p className="email">{contact.email}</p>}
                <span className="relationship">{contact.relationship}</span>
                {contact.notifyOnSOS && <span className="sos-badge">SOS</span>}
              </div>
              <div className="contact-actions">
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => handleReorder(contact.id, 'up')}
                  disabled={index === 0}
                  aria-label={t('contacts.moveUp')}
                >
                  <Icon name="arrow_upward" size="md" />
                </button>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => handleReorder(contact.id, 'down')}
                  disabled={index === contacts.length - 1}
                  aria-label={t('contacts.moveDown')}
                >
                  <Icon name="arrow_downward" size="md" />
                </button>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => startEdit(contact)}
                  aria-label={t('contacts.editContact')}
                >
                  <Icon name="edit" size="md" />
                </button>
                <button
                  type="button"
                  className="btn-icon btn-danger"
                  onClick={() => handleRemoveContact(contact.id)}
                  aria-label={t('contacts.deleteContact')}
                >
                  <Icon name="delete" size="md" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {contacts.length >= 5 && (
        <p className="limit-notice">Maximum of 5 trusted contacts allowed.</p>
      )}
    </div>
  );
};

export default TrustedContacts;

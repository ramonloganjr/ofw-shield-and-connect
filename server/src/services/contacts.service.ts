import { v4 as uuidv4 } from 'uuid';
import User, { IUser, ITrustedContact } from '../models/user.model';
import { logger } from '../utils/logger';

// Phone number validation regex (international format)
const PHONE_REGEX = /^\+?[1-9]\d{6,14}$/;

export interface ContactInput {
  name: string;
  phone: string;
  email?: string;
  relationship: string;
  notifyOnSOS?: boolean;
}

export interface ContactResult {
  success: boolean;
  message: string;
  contact?: ITrustedContact;
  contacts?: ITrustedContact[];
  error?: string;
}

/**
 * Validate phone number format
 * Requirements: 2.1 - validate phone number format
 */
export function isValidPhoneNumber(phone: string): boolean {
  if (!phone || typeof phone !== 'string') return false;
  // Remove spaces and dashes for validation
  const cleaned = phone.replace(/[\s-]/g, '');
  return PHONE_REGEX.test(cleaned);
}

/**
 * Normalize phone number to consistent format
 */
export function normalizePhoneNumber(phone: string): string {
  // Remove spaces and dashes
  let cleaned = phone.replace(/[\s-]/g, '');
  // Add + prefix if not present
  if (!cleaned.startsWith('+')) {
    cleaned = '+' + cleaned;
  }
  return cleaned;
}


/**
 * Contacts Service - manages trusted contacts for emergency alerts
 * Requirements: 2.1, 2.3, 2.4
 */
class ContactsService {
  /**
   * Add a trusted contact
   * Requirements: 2.1 - validate phone number format and store contact
   */
  async addContact(userId: string, input: ContactInput): Promise<ContactResult> {
    try {
      const user = await User.findById(userId);
      if (!user) {
        return {
          success: false,
          message: 'User not found',
          error: 'USER_NOT_FOUND',
        };
      }

      // Validate phone number
      if (!isValidPhoneNumber(input.phone)) {
        return {
          success: false,
          message: 'Invalid phone number format',
          error: 'INVALID_PHONE_FORMAT',
        };
      }

      // Normalize phone number
      const normalizedPhone = normalizePhoneNumber(input.phone);

      // Check for duplicate phone number
      const existingContact = user.trustedContacts.find(
        (c) => normalizePhoneNumber(c.phone) === normalizedPhone
      );
      if (existingContact) {
        return {
          success: false,
          message: 'A contact with this phone number already exists',
          error: 'DUPLICATE_CONTACT',
        };
      }

      // Create new contact
      const newContact: ITrustedContact = {
        id: uuidv4(),
        name: input.name.trim(),
        phone: normalizedPhone,
        email: input.email?.trim(),
        relationship: input.relationship.trim(),
        priority: user.trustedContacts.length, // Add at end
        notifyOnSOS: input.notifyOnSOS !== false, // Default true
      };

      user.trustedContacts.push(newContact);
      await user.save();

      logger.info(`Contact added for user: ${userId}`);

      return {
        success: true,
        message: 'Contact added successfully',
        contact: newContact,
      };
    } catch (error) {
      logger.error('Add contact error:', error);
      return {
        success: false,
        message: 'Failed to add contact',
        error: 'INTERNAL_ERROR',
      };
    }
  }

  /**
   * Update a trusted contact
   */
  async updateContact(
    userId: string,
    contactId: string,
    input: Partial<ContactInput>
  ): Promise<ContactResult> {
    try {
      const user = await User.findById(userId);
      if (!user) {
        return {
          success: false,
          message: 'User not found',
          error: 'USER_NOT_FOUND',
        };
      }

      const contactIndex = user.trustedContacts.findIndex((c) => c.id === contactId);
      if (contactIndex === -1) {
        return {
          success: false,
          message: 'Contact not found',
          error: 'CONTACT_NOT_FOUND',
        };
      }

      const contact = user.trustedContacts[contactIndex];

      // Validate phone if provided
      if (input.phone) {
        if (!isValidPhoneNumber(input.phone)) {
          return {
            success: false,
            message: 'Invalid phone number format',
            error: 'INVALID_PHONE_FORMAT',
          };
        }
        const normalizedPhone = normalizePhoneNumber(input.phone);

        // Check for duplicate (excluding current contact)
        const duplicate = user.trustedContacts.find(
          (c) => c.id !== contactId && normalizePhoneNumber(c.phone) === normalizedPhone
        );
        if (duplicate) {
          return {
            success: false,
            message: 'A contact with this phone number already exists',
            error: 'DUPLICATE_CONTACT',
          };
        }
        contact.phone = normalizedPhone;
      }

      // Update other fields
      if (input.name) contact.name = input.name.trim();
      if (input.email !== undefined) contact.email = input.email?.trim();
      if (input.relationship) contact.relationship = input.relationship.trim();
      if (input.notifyOnSOS !== undefined) contact.notifyOnSOS = input.notifyOnSOS;

      await user.save();

      logger.info(`Contact updated for user: ${userId}`);

      return {
        success: true,
        message: 'Contact updated successfully',
        contact,
      };
    } catch (error) {
      logger.error('Update contact error:', error);
      return {
        success: false,
        message: 'Failed to update contact',
        error: 'INTERNAL_ERROR',
      };
    }
  }


  /**
   * Remove a trusted contact
   * Requirements: 2.3 - require confirmation and update list immediately
   */
  async removeContact(userId: string, contactId: string): Promise<ContactResult> {
    try {
      const user = await User.findById(userId);
      if (!user) {
        return {
          success: false,
          message: 'User not found',
          error: 'USER_NOT_FOUND',
        };
      }

      const contactIndex = user.trustedContacts.findIndex((c) => c.id === contactId);
      if (contactIndex === -1) {
        return {
          success: false,
          message: 'Contact not found',
          error: 'CONTACT_NOT_FOUND',
        };
      }

      // Remove contact
      user.trustedContacts.splice(contactIndex, 1);

      // Re-index priorities
      user.trustedContacts.forEach((c, index) => {
        c.priority = index;
      });

      await user.save();

      logger.info(`Contact removed for user: ${userId}`);

      return {
        success: true,
        message: 'Contact removed successfully',
      };
    } catch (error) {
      logger.error('Remove contact error:', error);
      return {
        success: false,
        message: 'Failed to remove contact',
        error: 'INTERNAL_ERROR',
      };
    }
  }

  /**
   * Get all trusted contacts
   */
  async getContacts(userId: string): Promise<ContactResult> {
    try {
      const user = await User.findById(userId);
      if (!user) {
        return {
          success: false,
          message: 'User not found',
          error: 'USER_NOT_FOUND',
        };
      }

      // Return contacts sorted by priority
      const sortedContacts = [...user.trustedContacts].sort((a, b) => a.priority - b.priority);

      return {
        success: true,
        message: 'Contacts retrieved successfully',
        contacts: sortedContacts,
      };
    } catch (error) {
      logger.error('Get contacts error:', error);
      return {
        success: false,
        message: 'Failed to get contacts',
        error: 'INTERNAL_ERROR',
      };
    }
  }

  /**
   * Reorder contacts (update priorities)
   * Requirements: 2.4 - persist order for sequential alert delivery
   */
  async reorderContacts(userId: string, orderedIds: string[]): Promise<ContactResult> {
    try {
      const user = await User.findById(userId);
      if (!user) {
        return {
          success: false,
          message: 'User not found',
          error: 'USER_NOT_FOUND',
        };
      }

      // Validate all IDs exist
      const existingIds = new Set(user.trustedContacts.map((c) => c.id));
      for (const id of orderedIds) {
        if (!existingIds.has(id)) {
          return {
            success: false,
            message: `Contact with ID ${id} not found`,
            error: 'CONTACT_NOT_FOUND',
          };
        }
      }

      // Issue #3 fix: Validate all contacts are included (no partial reorder)
      if (orderedIds.length !== user.trustedContacts.length) {
        return {
          success: false,
          message: 'All contacts must be included in reorder list',
          error: 'INCOMPLETE_REORDER_LIST',
        };
      }

      // Update priorities based on new order
      orderedIds.forEach((id, index) => {
        const contact = user.trustedContacts.find((c) => c.id === id);
        if (contact) {
          contact.priority = index;
        }
      });

      await user.save();

      // Return sorted contacts
      const sortedContacts = [...user.trustedContacts].sort((a, b) => a.priority - b.priority);

      logger.info(`Contacts reordered for user: ${userId}`);

      return {
        success: true,
        message: 'Contacts reordered successfully',
        contacts: sortedContacts,
      };
    } catch (error) {
      logger.error('Reorder contacts error:', error);
      return {
        success: false,
        message: 'Failed to reorder contacts',
        error: 'INTERNAL_ERROR',
      };
    }
  }

  /**
   * Check if user has at least one trusted contact
   * Requirements: 2.2 - display reminder if fewer than one contact
   */
  async hasMinimumContacts(userId: string): Promise<boolean> {
    try {
      const user = await User.findById(userId);
      return (user?.trustedContacts?.length || 0) >= 1;
    } catch {
      return false;
    }
  }
}

export const contactsService = new ContactsService();
export default contactsService;

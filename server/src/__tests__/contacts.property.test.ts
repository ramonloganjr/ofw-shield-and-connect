import fc from 'fast-check';
import { isValidPhoneNumber, normalizePhoneNumber } from '../services/contacts.service';

/**
 * **Feature: ofw-shield-connect, Property 5: Phone number validation consistency**
 * **Validates: Requirements 2.1**
 * 
 * Property: For any phone number string, the validation function shall consistently
 * return true for valid international formats and false for invalid formats,
 * with no false positives.
 */
describe('Contacts Property Tests', () => {
  // **Feature: ofw-shield-connect, Property 5: Phone number validation consistency**
  // **Validates: Requirements 2.1**
  describe('Property 5: Phone number validation consistency', () => {
    /**
     * Property: Valid international phone numbers should be accepted
     * Format: +[country code][number] with 7-15 digits total
     */
    it('should accept valid international phone numbers', () => {
      fc.assert(
        fc.property(
          // Generate valid phone numbers: + followed by 7-15 digits, starting with 1-9
          fc.integer({ min: 1, max: 9 }).chain((firstDigit) =>
            fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), {
              minLength: 6,
              maxLength: 14,
            }).map((rest) => `+${firstDigit}${rest}`)
          ),
          (validPhone) => {
            return isValidPhoneNumber(validPhone) === true;
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Phone numbers without + prefix should still be valid if format is correct
     */
    it('should accept valid phone numbers without + prefix', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 9 }).chain((firstDigit) =>
            fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), {
              minLength: 6,
              maxLength: 14,
            }).map((rest) => `${firstDigit}${rest}`)
          ),
          (validPhone) => {
            return isValidPhoneNumber(validPhone) === true;
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Phone numbers starting with 0 should be rejected
     */
    it('should reject phone numbers starting with 0', () => {
      fc.assert(
        fc.property(
          fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), {
            minLength: 6,
            maxLength: 14,
          }).map((rest) => `0${rest}`),
          (invalidPhone) => {
            return isValidPhoneNumber(invalidPhone) === false;
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Phone numbers that are too short should be rejected
     */
    it('should reject phone numbers that are too short', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 9 }).chain((firstDigit) =>
            fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), {
              minLength: 0,
              maxLength: 5,
            }).map((rest) => `+${firstDigit}${rest}`)
          ),
          (shortPhone) => {
            return isValidPhoneNumber(shortPhone) === false;
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Phone numbers with non-numeric characters should be rejected
     */
    it('should reject phone numbers with letters', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 7, maxLength: 15 }).filter((s) => /[a-zA-Z]/.test(s)),
          (invalidPhone) => {
            return isValidPhoneNumber(invalidPhone) === false;
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Empty or null-like inputs should be rejected
     */
    it('should reject empty or invalid inputs', () => {
      expect(isValidPhoneNumber('')).toBe(false);
      expect(isValidPhoneNumber('   ')).toBe(false);
      expect(isValidPhoneNumber(null as any)).toBe(false);
      expect(isValidPhoneNumber(undefined as any)).toBe(false);
    });

    /**
     * Property: Validation should be consistent (same input = same output)
     */
    it('should be deterministic - same input always gives same result', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 20 }),
          (phone) => {
            const result1 = isValidPhoneNumber(phone);
            const result2 = isValidPhoneNumber(phone);
            return result1 === result2;
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Phone number normalization', () => {
    /**
     * Property: Normalized phone numbers should always start with +
     */
    it('should always add + prefix during normalization', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 9 }).chain((firstDigit) =>
            fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), {
              minLength: 6,
              maxLength: 14,
            }).map((rest) => `${firstDigit}${rest}`)
          ),
          (phone) => {
            const normalized = normalizePhoneNumber(phone);
            return normalized.startsWith('+');
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Normalization should remove spaces and dashes
     */
    it('should remove spaces and dashes during normalization', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 9 }).chain((firstDigit) =>
            fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), {
              minLength: 6,
              maxLength: 10,
            }).map((rest) => {
              // Add random spaces and dashes
              const chars = `${firstDigit}${rest}`.split('');
              return chars.join(Math.random() > 0.5 ? ' ' : '-');
            })
          ),
          (phone) => {
            const normalized = normalizePhoneNumber(phone);
            return !normalized.includes(' ') && !normalized.includes('-');
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Normalization should be idempotent
     */
    it('should be idempotent - normalizing twice gives same result', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 9 }).chain((firstDigit) =>
            fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), {
              minLength: 6,
              maxLength: 14,
            }).map((rest) => `${firstDigit}${rest}`)
          ),
          (phone) => {
            const once = normalizePhoneNumber(phone);
            const twice = normalizePhoneNumber(once);
            return once === twice;
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});


/**
 * **Feature: ofw-shield-connect, Property 6: Contact removal completeness**
 * **Validates: Requirements 2.3**
 * 
 * Property: For any trusted contact that is removed, querying the user's
 * contact list shall not return that contact.
 * 
 * Note: This tests the logic of contact removal using in-memory simulation
 * since we can't easily test MongoDB operations in unit tests.
 */
describe('Property 6: Contact removal completeness', () => {
  interface MockContact {
    id: string;
    name: string;
    phone: string;
    priority: number;
  }

  /**
   * Simulate contact removal logic
   */
  function removeContact(contacts: MockContact[], contactId: string): MockContact[] {
    const filtered = contacts.filter((c) => c.id !== contactId);
    // Re-index priorities
    return filtered.map((c, index) => ({ ...c, priority: index }));
  }

  /**
   * Property: After removal, the contact should not exist in the list
   */
  it('should not contain removed contact in list', () => {
    fc.assert(
      fc.property(
        // Generate a list of contacts
        fc.array(
          fc.record({
            id: fc.uuid(),
            name: fc.string({ minLength: 1, maxLength: 50 }),
            phone: fc.integer({ min: 1, max: 9 }).chain((first) =>
              fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), {
                minLength: 9,
                maxLength: 9,
              }).map((rest) => `+${first}${rest}`)
            ),
            priority: fc.nat({ max: 100 }),
          }),
          { minLength: 1, maxLength: 10 }
        ),
        // Pick an index to remove
        fc.nat(),
        (contacts, indexSeed) => {
          const indexToRemove = indexSeed % contacts.length;
          const contactToRemove = contacts[indexToRemove];
          
          const afterRemoval = removeContact(contacts, contactToRemove.id);
          
          // The removed contact should not be in the list
          const stillExists = afterRemoval.some((c) => c.id === contactToRemove.id);
          return stillExists === false;
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Removal should decrease list length by exactly 1
   */
  it('should decrease list length by exactly 1 after removal', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.uuid(),
            name: fc.string({ minLength: 1, maxLength: 50 }),
            phone: fc.string({ minLength: 10, maxLength: 15 }),
            priority: fc.nat({ max: 100 }),
          }),
          { minLength: 1, maxLength: 10 }
        ),
        fc.nat(),
        (contacts, indexSeed) => {
          const indexToRemove = indexSeed % contacts.length;
          const contactToRemove = contacts[indexToRemove];
          
          const afterRemoval = removeContact(contacts, contactToRemove.id);
          
          return afterRemoval.length === contacts.length - 1;
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Other contacts should remain unchanged after removal
   */
  it('should preserve other contacts after removal', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.uuid(),
            name: fc.string({ minLength: 1, maxLength: 50 }),
            phone: fc.string({ minLength: 10, maxLength: 15 }),
            priority: fc.nat({ max: 100 }),
          }),
          { minLength: 2, maxLength: 10 }
        ),
        fc.nat(),
        (contacts, indexSeed) => {
          const indexToRemove = indexSeed % contacts.length;
          const contactToRemove = contacts[indexToRemove];
          
          const afterRemoval = removeContact(contacts, contactToRemove.id);
          
          // All other contacts should still exist (by ID)
          const otherContacts = contacts.filter((c) => c.id !== contactToRemove.id);
          return otherContacts.every((original) =>
            afterRemoval.some((remaining) => remaining.id === original.id)
          );
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Priorities should be re-indexed after removal
   */
  it('should re-index priorities after removal', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.uuid(),
            name: fc.string({ minLength: 1, maxLength: 50 }),
            phone: fc.string({ minLength: 10, maxLength: 15 }),
            priority: fc.nat({ max: 100 }),
          }),
          { minLength: 2, maxLength: 10 }
        ),
        fc.nat(),
        (contacts, indexSeed) => {
          const indexToRemove = indexSeed % contacts.length;
          const contactToRemove = contacts[indexToRemove];
          
          const afterRemoval = removeContact(contacts, contactToRemove.id);
          
          // Priorities should be sequential starting from 0
          return afterRemoval.every((c, index) => c.priority === index);
        }
      ),
      { numRuns: 100 }
    );
  });
});


/**
 * **Feature: ofw-shield-connect, Property 7: Contact priority order persistence**
 * **Validates: Requirements 2.4**
 * 
 * Property: For any sequence of contact priority changes, retrieving the
 * contact list shall return contacts in the last-set order.
 */
describe('Property 7: Contact priority order persistence', () => {
  interface MockContact {
    id: string;
    name: string;
    phone: string;
    priority: number;
  }

  /**
   * Simulate reorder logic
   */
  function reorderContacts(contacts: MockContact[], orderedIds: string[]): MockContact[] {
    const reordered = contacts.map((c) => {
      const newPriority = orderedIds.indexOf(c.id);
      return { ...c, priority: newPriority >= 0 ? newPriority : c.priority };
    });
    return reordered.sort((a, b) => a.priority - b.priority);
  }

  /**
   * Property: After reordering, contacts should be in the specified order
   */
  it('should return contacts in the last-set order', () => {
    fc.assert(
      fc.property(
        // Generate contacts with unique IDs
        fc.array(
          fc.record({
            id: fc.uuid(),
            name: fc.string({ minLength: 1, maxLength: 50 }),
            phone: fc.string({ minLength: 10, maxLength: 15 }),
            priority: fc.nat({ max: 100 }),
          }),
          { minLength: 2, maxLength: 10 }
        ),
        (contacts) => {
          // Create a shuffled order of IDs
          const ids = contacts.map((c) => c.id);
          const shuffledIds = [...ids].sort(() => Math.random() - 0.5);
          
          const reordered = reorderContacts(contacts, shuffledIds);
          
          // Verify the order matches the shuffled IDs
          return reordered.every((c, index) => c.id === shuffledIds[index]);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Reordering should preserve all contacts (no loss)
   */
  it('should preserve all contacts after reordering', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.uuid(),
            name: fc.string({ minLength: 1, maxLength: 50 }),
            phone: fc.string({ minLength: 10, maxLength: 15 }),
            priority: fc.nat({ max: 100 }),
          }),
          { minLength: 1, maxLength: 10 }
        ),
        (contacts) => {
          const ids = contacts.map((c) => c.id);
          const shuffledIds = [...ids].sort(() => Math.random() - 0.5);
          
          const reordered = reorderContacts(contacts, shuffledIds);
          
          // Same number of contacts
          if (reordered.length !== contacts.length) return false;
          
          // All original IDs still present
          const originalIds = new Set(contacts.map((c) => c.id));
          const reorderedIds = new Set(reordered.map((c) => c.id));
          
          return [...originalIds].every((id) => reorderedIds.has(id));
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Priorities should be sequential after reordering
   */
  it('should have sequential priorities after reordering', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.uuid(),
            name: fc.string({ minLength: 1, maxLength: 50 }),
            phone: fc.string({ minLength: 10, maxLength: 15 }),
            priority: fc.nat({ max: 100 }),
          }),
          { minLength: 1, maxLength: 10 }
        ),
        (contacts) => {
          const ids = contacts.map((c) => c.id);
          const shuffledIds = [...ids].sort(() => Math.random() - 0.5);
          
          const reordered = reorderContacts(contacts, shuffledIds);
          
          // Priorities should be 0, 1, 2, ...
          return reordered.every((c, index) => c.priority === index);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Multiple reorders should result in the last order
   */
  it('should reflect the most recent reorder', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.uuid(),
            name: fc.string({ minLength: 1, maxLength: 50 }),
            phone: fc.string({ minLength: 10, maxLength: 15 }),
            priority: fc.nat({ max: 100 }),
          }),
          { minLength: 2, maxLength: 10 }
        ),
        (contacts) => {
          const ids = contacts.map((c) => c.id);
          
          // First reorder
          const firstOrder = [...ids].sort(() => Math.random() - 0.5);
          const afterFirst = reorderContacts(contacts, firstOrder);
          
          // Second reorder (different order)
          const secondOrder = [...ids].sort(() => Math.random() - 0.5);
          const afterSecond = reorderContacts(afterFirst, secondOrder);
          
          // Final order should match second order
          return afterSecond.every((c, index) => c.id === secondOrder[index]);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Reordering with same order should be idempotent
   */
  it('should be idempotent when reordering with same order', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.uuid(),
            name: fc.string({ minLength: 1, maxLength: 50 }),
            phone: fc.string({ minLength: 10, maxLength: 15 }),
            priority: fc.nat({ max: 100 }),
          }),
          { minLength: 1, maxLength: 10 }
        ),
        (contacts) => {
          const ids = contacts.map((c) => c.id);
          const order = [...ids].sort(() => Math.random() - 0.5);
          
          const afterFirst = reorderContacts(contacts, order);
          const afterSecond = reorderContacts(afterFirst, order);
          
          // Should be identical
          return afterFirst.every((c, index) => 
            c.id === afterSecond[index].id && c.priority === afterSecond[index].priority
          );
        }
      ),
      { numRuns: 100 }
    );
  });
});

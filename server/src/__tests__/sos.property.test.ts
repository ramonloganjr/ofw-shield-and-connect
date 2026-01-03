import fc from 'fast-check';
import { sosService } from '../services/sos.service';
import { ITrustedContact } from '../models/user.model';
import { ICountryChannel } from '../models/country-channel.model';

/**
 * Arbitrary for generating trusted contacts
 */
const trustedContactArb = fc.record({
  id: fc.uuid(),
  name: fc.string({ minLength: 1, maxLength: 50 }),
  phone: fc.integer({ min: 1, max: 9 }).chain((first) =>
    fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), {
      minLength: 9,
      maxLength: 9,
    }).map((rest) => `+${first}${rest}`)
  ),
  email: fc.option(fc.emailAddress(), { nil: undefined }),
  relationship: fc.constantFrom('family', 'friend', 'colleague', 'other'),
  priority: fc.nat({ max: 100 }),
  notifyOnSOS: fc.boolean(),
}) as fc.Arbitrary<ITrustedContact>;

/**
 * Arbitrary for generating country channels
 */
const countryChannelArb = (countryCode: string) => fc.record({
  _id: fc.uuid(),
  countryCode: fc.constant(countryCode),
  channelType: fc.constantFrom('embassy', 'ngo', 'hotline') as fc.Arbitrary<'embassy' | 'ngo' | 'hotline'>,
  name: fc.string({ minLength: 1, maxLength: 100 }),
  description: fc.option(fc.string({ minLength: 1, maxLength: 200 }), { nil: undefined }),
  phone: fc.option(
    fc.integer({ min: 1, max: 9 }).chain((first) =>
      fc.stringOf(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), {
        minLength: 9,
        maxLength: 9,
      }).map((rest) => `+${first}${rest}`)
    ),
    { nil: undefined }
  ),
  email: fc.option(fc.emailAddress(), { nil: undefined }),
  website: fc.option(fc.webUrl(), { nil: undefined }),
  address: fc.option(fc.string({ minLength: 1, maxLength: 200 }), { nil: undefined }),
  operatingHours: fc.option(fc.string({ minLength: 1, maxLength: 50 }), { nil: undefined }),
  languages: fc.array(fc.constantFrom('en', 'tl', 'ceb', 'ilo', 'hil', 'zh'), { minLength: 1, maxLength: 4 }),
  isActive: fc.boolean(),
  priority: fc.nat({ max: 100 }),
}) as fc.Arbitrary<ICountryChannel & { _id: string }>;


/**
 * **Feature: ofw-shield-connect, Property 1: SOS alert reaches all trusted contacts**
 * **Validates: Requirements 1.1**
 * 
 * Property: For any user with N trusted contacts (N ≥ 1) where notifyOnSOS is true,
 * when an SOS alert is activated, the system shall queue exactly N contact notifications,
 * one for each trusted contact.
 */
describe('SOS System Property Tests', () => {
  // **Feature: ofw-shield-connect, Property 1: SOS alert reaches all trusted contacts**
  // **Validates: Requirements 1.1**
  describe('Property 1: SOS alert reaches all trusted contacts', () => {
    /**
     * Property: The number of queued notifications should equal the number of
     * trusted contacts with notifyOnSOS enabled
     */
    it('should queue exactly one notification per trusted contact with notifyOnSOS enabled', () => {
      fc.assert(
        fc.property(
          // Generate array of trusted contacts (at least 1)
          fc.array(trustedContactArb, { minLength: 1, maxLength: 10 }),
          (contacts) => {
            // Count contacts that should be notified
            const contactsToNotify = contacts.filter((c) => c.notifyOnSOS);
            
            // Queue notifications using the service method
            const notifications = sosService.queueContactNotifications(contacts);
            
            // The number of notifications should equal contacts with notifyOnSOS=true
            return notifications.length === contactsToNotify.length;
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Each notification should correspond to a unique contact
     */
    it('should create unique notification for each contact', () => {
      fc.assert(
        fc.property(
          fc.array(trustedContactArb, { minLength: 1, maxLength: 10 }),
          (contacts) => {
            const notifications = sosService.queueContactNotifications(contacts);
            
            // All contact IDs in notifications should be unique
            const contactIds = notifications.map((n) => n.contactId);
            const uniqueIds = new Set(contactIds);
            
            return contactIds.length === uniqueIds.size;
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Each notification should contain correct contact information
     */
    it('should include correct contact information in each notification', () => {
      fc.assert(
        fc.property(
          fc.array(trustedContactArb, { minLength: 1, maxLength: 10 }),
          (contacts) => {
            const notifications = sosService.queueContactNotifications(contacts);
            const contactsToNotify = contacts.filter((c) => c.notifyOnSOS);
            
            // Each notification should match a contact
            return notifications.every((notification) => {
              const matchingContact = contactsToNotify.find(
                (c) => c.id === notification.contactId
              );
              
              if (!matchingContact) return false;
              
              return (
                notification.contactName === matchingContact.name &&
                notification.contactPhone === matchingContact.phone
              );
            });
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Contacts with notifyOnSOS=false should not receive notifications
     */
    it('should not queue notifications for contacts with notifyOnSOS disabled', () => {
      fc.assert(
        fc.property(
          // Generate contacts where at least one has notifyOnSOS=false
          fc.array(trustedContactArb, { minLength: 2, maxLength: 10 }).filter(
            (contacts) => contacts.some((c) => !c.notifyOnSOS)
          ),
          (contacts) => {
            const notifications = sosService.queueContactNotifications(contacts);
            const disabledContacts = contacts.filter((c) => !c.notifyOnSOS);
            
            // None of the disabled contacts should have notifications
            return disabledContacts.every(
              (disabled) => !notifications.some((n) => n.contactId === disabled.id)
            );
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: All contacts with notifyOnSOS=true should have notifications
     */
    it('should queue notifications for all contacts with notifyOnSOS enabled', () => {
      fc.assert(
        fc.property(
          fc.array(trustedContactArb, { minLength: 1, maxLength: 10 }),
          (contacts) => {
            const notifications = sosService.queueContactNotifications(contacts);
            const enabledContacts = contacts.filter((c) => c.notifyOnSOS);
            
            // All enabled contacts should have notifications
            return enabledContacts.every((enabled) =>
              notifications.some((n) => n.contactId === enabled.id)
            );
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Empty contact list should result in empty notification queue
     */
    it('should return empty queue for empty contact list', () => {
      const notifications = sosService.queueContactNotifications([]);
      expect(notifications).toHaveLength(0);
    });

    /**
     * Property: All contacts with notifyOnSOS=false should result in empty queue
     */
    it('should return empty queue when all contacts have notifyOnSOS disabled', () => {
      fc.assert(
        fc.property(
          fc.array(
            fc.record({
              id: fc.uuid(),
              name: fc.string({ minLength: 1, maxLength: 50 }),
              phone: fc.string({ minLength: 10, maxLength: 15 }),
              email: fc.option(fc.emailAddress(), { nil: undefined }),
              relationship: fc.constantFrom('family', 'friend', 'colleague', 'other'),
              priority: fc.nat({ max: 100 }),
              notifyOnSOS: fc.constant(false), // All disabled
            }) as fc.Arbitrary<ITrustedContact>,
            { minLength: 1, maxLength: 10 }
          ),
          (contacts) => {
            const notifications = sosService.queueContactNotifications(contacts);
            return notifications.length === 0;
          }
        ),
        { numRuns: 100 }
      );
    });
  });


  // **Feature: ofw-shield-connect, Property 2: SOS alerts include country-appropriate channels**
  // **Validates: Requirements 1.2**
  describe('Property 2: SOS alerts include country-appropriate channels', () => {
    /**
     * Property: All returned channels should match the requested country code
     */
    it('should only include channels for the specified country', () => {
      fc.assert(
        fc.property(
          // Generate a target country code
          fc.constantFrom('PH', 'AE', 'SA', 'SG', 'HK', 'KW', 'QA'),
          // Generate channels for multiple countries
          fc.array(
            fc.constantFrom('PH', 'AE', 'SA', 'SG', 'HK', 'KW', 'QA').chain((code) =>
              countryChannelArb(code)
            ),
            { minLength: 1, maxLength: 20 }
          ),
          (targetCountry, allChannels) => {
            const notifications = sosService.buildCountryChannelNotifications(
              allChannels as unknown as ICountryChannel[],
              targetCountry
            );
            
            // All notifications should be for the target country
            return notifications.every(
              (n) => n.countryCode.toUpperCase() === targetCountry.toUpperCase()
            );
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Only active channels should be included
     */
    it('should only include active channels', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('PH', 'AE', 'SA'),
          fc.array(
            fc.constantFrom('PH', 'AE', 'SA').chain((code) => countryChannelArb(code)),
            { minLength: 1, maxLength: 20 }
          ),
          (targetCountry, allChannels) => {
            const notifications = sosService.buildCountryChannelNotifications(
              allChannels as unknown as ICountryChannel[],
              targetCountry
            );
            
            // Count active channels for target country
            const activeChannelsForCountry = allChannels.filter(
              (ch) =>
                ch.countryCode.toUpperCase() === targetCountry.toUpperCase() &&
                ch.isActive === true
            );
            
            // Number of notifications should equal active channels for country
            return notifications.length === activeChannelsForCountry.length;
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Each channel notification should have required fields
     */
    it('should include all required fields in channel notifications', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('PH', 'AE', 'SA'),
          fc.array(
            fc.constantFrom('PH', 'AE', 'SA').chain((code) => countryChannelArb(code)),
            { minLength: 1, maxLength: 10 }
          ),
          (targetCountry, allChannels) => {
            const notifications = sosService.buildCountryChannelNotifications(
              allChannels as unknown as ICountryChannel[],
              targetCountry
            );
            
            // Each notification should have required fields
            return notifications.every(
              (n) =>
                typeof n.channelId === 'string' &&
                typeof n.channelName === 'string' &&
                typeof n.channelType === 'string' &&
                typeof n.countryCode === 'string' &&
                ['embassy', 'ngo', 'hotline'].includes(n.channelType)
            );
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Channel type should be preserved correctly
     */
    it('should preserve channel type in notifications', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('PH', 'AE', 'SA'),
          fc.array(
            fc.constantFrom('PH', 'AE', 'SA').chain((code) => countryChannelArb(code)),
            { minLength: 1, maxLength: 10 }
          ),
          (targetCountry, allChannels) => {
            const notifications = sosService.buildCountryChannelNotifications(
              allChannels as unknown as ICountryChannel[],
              targetCountry
            );
            
            // Each notification's channel type should match the original
            return notifications.every((n) => {
              const originalChannel = allChannels.find(
                (ch) =>
                  (ch._id === n.channelId || ch.name === n.channelId) &&
                  ch.countryCode.toUpperCase() === targetCountry.toUpperCase()
              );
              
              if (!originalChannel) return true; // Skip if not found (might be inactive)
              return n.channelType === originalChannel.channelType;
            });
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Empty channel list should result in empty notifications
     */
    it('should return empty notifications for empty channel list', () => {
      const notifications = sosService.buildCountryChannelNotifications([], 'PH');
      expect(notifications).toHaveLength(0);
    });

    /**
     * Property: Country with no channels should return empty notifications
     */
    it('should return empty notifications for country with no channels', () => {
      fc.assert(
        fc.property(
          // Generate channels for countries other than target
          fc.array(
            fc.constantFrom('AE', 'SA', 'SG').chain((code) => countryChannelArb(code)),
            { minLength: 1, maxLength: 10 }
          ),
          (channels) => {
            // Request channels for a country not in the list
            const notifications = sosService.buildCountryChannelNotifications(
              channels as unknown as ICountryChannel[],
              'XX' // Non-existent country
            );
            
            return notifications.length === 0;
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Case-insensitive country code matching
     */
    it('should match country codes case-insensitively', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('ph', 'PH', 'Ph', 'pH'),
          fc.array(countryChannelArb('PH'), { minLength: 1, maxLength: 5 }),
          (targetCountry, channels) => {
            const notifications = sosService.buildCountryChannelNotifications(
              channels as unknown as ICountryChannel[],
              targetCountry
            );
            
            const activeChannels = channels.filter((ch) => ch.isActive);
            return notifications.length === activeChannels.length;
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});

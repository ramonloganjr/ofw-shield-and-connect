import { logger } from '../utils/logger';

export interface SMSResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export interface SMSProvider {
  sendSMS(phone: string, message: string): Promise<SMSResult>;
}

/**
 * Mock SMS provider for development/testing
 * In production, replace with actual SMS gateway (Twilio, AWS SNS, etc.)
 */
class MockSMSProvider implements SMSProvider {
  async sendSMS(phone: string, message: string): Promise<SMSResult> {
    // In development, log the OTP instead of sending
    logger.info(`[MOCK SMS] To: ${phone}, Message: ${message}`);
    return {
      success: true,
      messageId: `mock-${Date.now()}`,
    };
  }
}

/**
 * Twilio SMS provider (placeholder for production)
 */
class TwilioSMSProvider implements SMSProvider {
  private accountSid: string;
  private authToken: string;
  private fromNumber: string;

  constructor() {
    this.accountSid = process.env.TWILIO_ACCOUNT_SID || '';
    this.authToken = process.env.TWILIO_AUTH_TOKEN || '';
    this.fromNumber = process.env.TWILIO_FROM_NUMBER || '';
  }

  async sendSMS(phone: string, message: string): Promise<SMSResult> {
    // Placeholder for Twilio integration
    // In production, use the Twilio SDK:
    // const client = require('twilio')(this.accountSid, this.authToken);
    // const result = await client.messages.create({ body: message, from: this.fromNumber, to: phone });
    
    logger.warn('Twilio SMS provider not fully configured, using mock');
    return new MockSMSProvider().sendSMS(phone, message);
  }
}

/**
 * SMS Service - handles sending SMS messages
 */
class SMSService {
  private provider: SMSProvider;

  constructor() {
    // Use mock provider in development, Twilio in production
    const useTwilio = process.env.SMS_PROVIDER === 'twilio' && 
                      process.env.TWILIO_ACCOUNT_SID && 
                      process.env.TWILIO_AUTH_TOKEN;
    
    this.provider = useTwilio ? new TwilioSMSProvider() : new MockSMSProvider();
  }

  /**
   * Send an OTP code via SMS
   */
  async sendOTP(phone: string, code: string): Promise<SMSResult> {
    const message = `Your OFW Shield verification code is: ${code}. Valid for 10 minutes. Do not share this code.`;
    return this.send(phone, message);
  }

  /**
   * Send a generic SMS message
   */
  async send(phone: string, message: string): Promise<SMSResult> {
    try {
      const result = await this.provider.sendSMS(phone, message);
      if (result.success) {
        logger.info(`SMS sent successfully to ${phone.slice(-4).padStart(phone.length, '*')}`);
      } else {
        logger.error(`Failed to send SMS to ${phone}: ${result.error}`);
      }
      return result;
    } catch (error) {
      logger.error('SMS service error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
}

export const smsService = new SMSService();
export default smsService;

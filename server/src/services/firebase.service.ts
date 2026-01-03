/**
 * Firebase Service
 * Requirements: 7.3 - Real-time message delivery via Firebase
 * Requirements: 17.1 - Push notification delivery
 */

import { EventEmitter } from 'events';

/**
 * Firebase Message Structure
 */
export interface FirebaseMessage {
  id: string;
  sessionId: string;
  senderId: string;
  encryptedContent: {
    encrypted: string;
    iv: string;
    salt: string;
    tag: string;
  };
  timestamp: number;
  status: 'sent' | 'delivered' | 'read';
  replyTo?: string;
}

/**
 * Firebase Presence Data
 */
export interface PresenceData {
  online: boolean;
  lastSeen: number;
  typing?: {
    sessionId: string;
    timestamp: number;
  };
}

/**
 * Message Listener Callback
 */
export type MessageListener = (message: FirebaseMessage) => void;
export type PresenceListener = (userId: string, presence: PresenceData) => void;
export type TypingListener = (sessionId: string, userId: string, isTyping: boolean) => void;

/**
 * Firebase Service Class
 * Handles real-time messaging via Firebase Realtime Database
 */
class FirebaseService extends EventEmitter {
  private messageListeners: Map<string, Set<MessageListener>> = new Map();
  private presenceListeners: Map<string, Set<PresenceListener>> = new Map();
  private typingListeners: Map<string, Set<TypingListener>> = new Map();
  private messageStore: Map<string, FirebaseMessage[]> = new Map();
  private presenceStore: Map<string, PresenceData> = new Map();
  private typingStore: Map<string, Map<string, number>> = new Map();
  private initialized: boolean = false;

  /**
   * Initialize Firebase connection
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;
    
    // In production, this would initialize Firebase Admin SDK
    // For now, we use an in-memory implementation for testing
    this.initialized = true;
  }

  /**
   * Send a message to a chat session
   * Requirements: 7.3 - Real-time message delivery
   */
  async sendMessage(message: FirebaseMessage): Promise<void> {
    const { sessionId } = message;
    
    // Store message
    if (!this.messageStore.has(sessionId)) {
      this.messageStore.set(sessionId, []);
    }
    this.messageStore.get(sessionId)!.push(message);
    
    // Notify listeners
    const listeners = this.messageListeners.get(sessionId);
    if (listeners) {
      listeners.forEach(listener => {
        try {
          listener(message);
        } catch (error) {
          console.error('Error in message listener:', error);
        }
      });
    }
    
    // Emit event for other services
    this.emit('message', message);
  }


  /**
   * Subscribe to messages in a session
   */
  subscribeToSession(sessionId: string, listener: MessageListener): () => void {
    if (!this.messageListeners.has(sessionId)) {
      this.messageListeners.set(sessionId, new Set());
    }
    this.messageListeners.get(sessionId)!.add(listener);
    
    // Return unsubscribe function
    return () => {
      const listeners = this.messageListeners.get(sessionId);
      if (listeners) {
        listeners.delete(listener);
        if (listeners.size === 0) {
          this.messageListeners.delete(sessionId);
        }
      }
    };
  }

  /**
   * Get messages for a session
   */
  getSessionMessages(sessionId: string, limit: number = 50): FirebaseMessage[] {
    const messages = this.messageStore.get(sessionId) || [];
    return messages.slice(-limit);
  }

  /**
   * Update message status
   */
  async updateMessageStatus(
    sessionId: string,
    messageId: string,
    status: 'delivered' | 'read'
  ): Promise<void> {
    const messages = this.messageStore.get(sessionId);
    if (messages) {
      const message = messages.find(m => m.id === messageId);
      if (message) {
        message.status = status;
        this.emit('messageStatusUpdate', { sessionId, messageId, status });
      }
    }
  }

  /**
   * Set user presence
   */
  async setPresence(userId: string, online: boolean): Promise<void> {
    const presence: PresenceData = {
      online,
      lastSeen: Date.now(),
    };
    this.presenceStore.set(userId, presence);
    
    // Notify presence listeners
    const listeners = this.presenceListeners.get(userId);
    if (listeners) {
      listeners.forEach(listener => {
        try {
          listener(userId, presence);
        } catch (error) {
          console.error('Error in presence listener:', error);
        }
      });
    }
    
    this.emit('presence', { userId, presence });
  }

  /**
   * Get user presence
   */
  getPresence(userId: string): PresenceData | null {
    return this.presenceStore.get(userId) || null;
  }

  /**
   * Subscribe to user presence
   */
  subscribeToPresence(userId: string, listener: PresenceListener): () => void {
    if (!this.presenceListeners.has(userId)) {
      this.presenceListeners.set(userId, new Set());
    }
    this.presenceListeners.get(userId)!.add(listener);
    
    return () => {
      const listeners = this.presenceListeners.get(userId);
      if (listeners) {
        listeners.delete(listener);
        if (listeners.size === 0) {
          this.presenceListeners.delete(userId);
        }
      }
    };
  }

  /**
   * Set typing indicator
   */
  async setTyping(sessionId: string, userId: string, isTyping: boolean): Promise<void> {
    if (!this.typingStore.has(sessionId)) {
      this.typingStore.set(sessionId, new Map());
    }
    
    const sessionTyping = this.typingStore.get(sessionId)!;
    
    if (isTyping) {
      sessionTyping.set(userId, Date.now());
    } else {
      sessionTyping.delete(userId);
    }
    
    // Notify typing listeners
    const listeners = this.typingListeners.get(sessionId);
    if (listeners) {
      listeners.forEach(listener => {
        try {
          listener(sessionId, userId, isTyping);
        } catch (error) {
          console.error('Error in typing listener:', error);
        }
      });
    }
    
    this.emit('typing', { sessionId, userId, isTyping });
  }

  /**
   * Get typing users in a session
   */
  getTypingUsers(sessionId: string): string[] {
    const sessionTyping = this.typingStore.get(sessionId);
    if (!sessionTyping) return [];
    
    const now = Date.now();
    const typingTimeout = 5000; // 5 seconds
    
    const typingUsers: string[] = [];
    sessionTyping.forEach((timestamp, odId) => {
      if (now - timestamp < typingTimeout) {
        typingUsers.push(odId);
      }
    });
    
    return typingUsers;
  }

  /**
   * Subscribe to typing indicators
   */
  subscribeToTyping(sessionId: string, listener: TypingListener): () => void {
    if (!this.typingListeners.has(sessionId)) {
      this.typingListeners.set(sessionId, new Set());
    }
    this.typingListeners.get(sessionId)!.add(listener);
    
    return () => {
      const listeners = this.typingListeners.get(sessionId);
      if (listeners) {
        listeners.delete(listener);
        if (listeners.size === 0) {
          this.typingListeners.delete(sessionId);
        }
      }
    };
  }

  /**
   * Delete message from Firebase
   */
  async deleteMessage(sessionId: string, messageId: string): Promise<boolean> {
    const messages = this.messageStore.get(sessionId);
    if (!messages) return false;
    
    const index = messages.findIndex(m => m.id === messageId);
    if (index === -1) return false;
    
    messages.splice(index, 1);
    this.emit('messageDeleted', { sessionId, messageId });
    return true;
  }

  /**
   * Clear session messages
   */
  async clearSession(sessionId: string): Promise<void> {
    this.messageStore.delete(sessionId);
    this.messageListeners.delete(sessionId);
    this.typingStore.delete(sessionId);
    this.typingListeners.delete(sessionId);
  }

  /**
   * Check if service is initialized
   */
  isInitialized(): boolean {
    return this.initialized;
  }
}

// Export singleton instance
export const firebaseService = new FirebaseService();
export default firebaseService;

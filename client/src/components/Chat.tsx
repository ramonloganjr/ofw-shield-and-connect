/**
 * Chat Component
 * Requirements: 7.1, 8.1, 9.1 - Chat interface, discovery, groups
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Icon } from './Icon';
import { useI18n } from '@/hooks';
import { apiClient, ApiError } from '@/services/api-client';
import { useAuthStore } from '@/store/auth';

interface Message {
  id: string;
  senderId: string;
  content: string;
  timestamp: Date;
  status: 'sent' | 'delivered' | 'read';
}

interface ChatSession {
  id: string;
  type: 'counselor' | 'peer' | 'group';
  name: string;
  lastMessage?: string;
  lastMessageAt?: Date;
  unreadCount: number;
}

interface ChatProps {
  userId: string;
}

interface ServerChatSession {
  _id: string;
  type: 'counselor' | 'peer' | 'group';
  participants: Array<string | { _id: string; name?: string }>;
  lastMessageAt?: string | Date;
  unreadCount?: number;
  metadata?: { name?: string };
}

interface ServerMessage {
  _id: string;
  senderId: string | { _id: string };
  encryptedContent?: { encrypted?: string };
  // For unencrypted dev/test data the server may also surface a plaintext field
  content?: string;
  status: 'sent' | 'delivered' | 'read';
  createdAt: string | Date;
}

const FALLBACK_SESSIONS: ChatSession[] = [
  { id: '1', type: 'counselor', name: 'Support Counselor', unreadCount: 0 },
  { id: '2', type: 'group', name: 'OFW Community', lastMessage: 'Welcome!', unreadCount: 2 },
];

const Chat: React.FC<ChatProps> = ({ userId }) => {
  const { t } = useI18n();
  const isAuthenticated = useAuthStore((state) => !!state.accessToken);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const normalizeSession = (s: ServerChatSession): ChatSession => {
    const otherParticipant = s.participants.find((p) =>
      typeof p === 'string' ? p !== userId : p._id !== userId
    );
    const fallbackName =
      typeof otherParticipant === 'object' && otherParticipant?.name
        ? otherParticipant.name
        : s.type === 'group'
          ? 'Group chat'
          : s.type === 'counselor'
            ? 'Support Counselor'
            : 'Peer';
    return {
      id: s._id,
      type: s.type,
      name: s.metadata?.name ?? fallbackName,
      lastMessageAt: s.lastMessageAt ? new Date(s.lastMessageAt) : undefined,
      unreadCount: s.unreadCount ?? 0,
    };
  };

  const loadSessions = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    try {
      if (!isAuthenticated) {
        setSessions(FALLBACK_SESSIONS);
        return;
      }
      const data = await apiClient.get<{ sessions: ServerChatSession[] }>(
        '/chat/sessions',
        undefined,
        signal
      );
      const normalized = (data.sessions ?? []).map(normalizeSession);
      setSessions(normalized.length > 0 ? normalized : FALLBACK_SESSIONS);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      // Silent fallback — chat is preview today
      setSessions(FALLBACK_SESSIONS);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, userId]);

  useEffect(() => {
    const controller = new AbortController();
    void loadSessions(controller.signal);
    return () => controller.abort();
  }, [loadSessions]);

  useEffect(() => {
    if (!activeSession) {
      setMessages([]);
      return;
    }
    // Local-only sessions (FALLBACK_SESSIONS) — nothing to fetch
    if (!isAuthenticated || activeSession.id.length < 12) {
      setMessages([]);
      return;
    }
    const controller = new AbortController();
    setMessagesError(null);
    apiClient
      .get<{ messages: ServerMessage[] }>(
        `/chat/sessions/${activeSession.id}/messages`,
        { pageSize: 50 },
        controller.signal
      )
      .then((data) => {
        const mapped = (data.messages ?? [])
          .map<Message>((m) => ({
            id: m._id,
            senderId: typeof m.senderId === 'string' ? m.senderId : m.senderId._id,
            content: m.content ?? '[Encrypted message]',
            timestamp: new Date(m.createdAt),
            status: m.status,
          }))
          // Server returns newest-first; flip for chat order
          .reverse();
        setMessages(mapped);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setMessagesError(err instanceof ApiError ? err.message : 'Could not load messages.');
        setMessages([]);
      });
    return () => controller.abort();
  }, [activeSession, isAuthenticated]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async () => {
    if (!newMessage.trim() || !activeSession) return;

    const message: Message = {
      id: Date.now().toString(),
      senderId: userId,
      content: newMessage,
      timestamp: new Date(),
      status: 'sent',
    };

    setMessages([...messages, message]);
    setNewMessage('');
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const getSessionIcon = (type: ChatSession['type']): string => {
    switch (type) {
      case 'counselor': return 'person';
      case 'peer': return 'person';
      case 'group': return 'group';
    }
  };

  if (isLoading) {
    return (
      <div className="loading">
        <Icon name="sync" size="lg" spin />
        <span>{t('chat.loading')}</span>
      </div>
    );
  }

  return (
    <div className="chat">
      <div className="chat-layout">
        <div className="chat-sidebar">
          <div className="sidebar-header">
            <Icon name="forum" size="lg" />
            <h3>Messages</h3>
          </div>
          <div className="session-list">
            {sessions.map((session) => (
              <div
                key={session.id}
                className={`session-item ${activeSession?.id === session.id ? 'active' : ''}`}
                onClick={() => setActiveSession(session)}
              >
                <div className="session-avatar">
                  <Icon name={getSessionIcon(session.type)} size="lg" />
                </div>
                <div className="session-info">
                  <h4>{session.name}</h4>
                  {session.lastMessage && (
                    <p className="last-message">{session.lastMessage}</p>
                  )}
                </div>
                {session.unreadCount > 0 && (
                  <span className="unread-badge">{session.unreadCount}</span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="chat-main">
          {activeSession ? (
            <>
              <div className="chat-header">
                <div className="chat-header-info">
                  <Icon name={getSessionIcon(activeSession.type)} size="lg" />
                  <h3>{activeSession.name}</h3>
                </div>
                <button className="btn-icon" aria-label="More options">
                  <Icon name="more_vert" size="md" />
                </button>
              </div>

              <div className="messages-container">
                {messagesError && (
                  <div className="error-banner" role="alert">
                    <Icon name="warning" size="sm" />
                    <span>{messagesError}</span>
                  </div>
                )}
                {messages.length === 0 ? (
                  <div className="empty-chat">
                    <Icon name="chat_bubble_outline" size="xl" />
                    <p>{t('chat.noMessages')}</p>
                    <p className="hint">{t('chat.startConversation')}</p>
                  </div>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`message ${msg.senderId === userId ? 'sent' : 'received'}`}
                    >
                      <div className="message-bubble">
                        <div className="message-content">{msg.content}</div>
                        <div className="message-meta">
                          <span className="time">
                            {new Date(msg.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {msg.senderId === userId && (
                            <Icon
                              name={msg.status === 'read' ? 'check_circle' : 'check'}
                              size="xs"
                              className="status"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>

              <div className="message-input">
                <button className="btn-icon" aria-label="Attach file">
                  <Icon name="upload" size="md" />
                </button>
                <textarea
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder={t('chat.typeMessage')}
                  rows={1}
                />
                <button
                  className="btn-icon send-btn"
                  onClick={sendMessage}
                  disabled={!newMessage.trim()}
                  aria-label={t('chat.send')}
                >
                  <Icon name="send" size="md" />
                </button>
              </div>
            </>
          ) : (
            <div className="no-session">
              <Icon name="chat" size="xl" />
              <p>{t('chat.title')}</p>
              <p className="hint">{t('chat.startConversation')}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Chat;

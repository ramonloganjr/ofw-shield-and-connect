/**
 * Chat Component
 * Requirements: 7.1, 8.1, 9.1 - Chat interface, discovery, groups
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Icon } from './Icon';
import { useI18n } from '@/hooks';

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

const Chat: React.FC<ChatProps> = ({ userId }) => {
  const { t } = useI18n();
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const loadSessions = useCallback(async () => {
    try {
      setIsLoading(true);
      setSessions([
        { id: '1', type: 'counselor', name: 'Support Counselor', unreadCount: 0 },
        { id: '2', type: 'group', name: 'OFW Community', lastMessage: 'Welcome!', unreadCount: 2 },
      ]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    if (activeSession) {
      setMessages([]);
    }
  }, [activeSession]);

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

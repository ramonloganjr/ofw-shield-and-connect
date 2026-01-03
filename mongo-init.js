// MongoDB Initialization Script
// Creates indexes for optimal performance

db = db.getSiblingDB('ofw-shield');

// Users collection indexes
db.users.createIndex({ phone: 1 }, { unique: true });
db.users.createIndex({ 'profile.currentCountry': 1 });
db.users.createIndex({ createdAt: -1 });

// SOS Alerts indexes
db.sosalerts.createIndex({ userId: 1, status: 1 });
db.sosalerts.createIndex({ status: 1, activatedAt: -1 });
db.sosalerts.createIndex({ 'locations.coordinates': '2dsphere' });

// Documents indexes
db.documents.createIndex({ userId: 1, type: 1 });
db.documents.createIndex({ userId: 1, createdAt: -1 });

// Chat sessions indexes
db.chatsessions.createIndex({ participants: 1, isActive: 1 });
db.chatsessions.createIndex({ 'metadata.groupId': 1 });

// Messages indexes
db.messages.createIndex({ sessionId: 1, createdAt: -1 });
db.messages.createIndex({ senderId: 1, createdAt: -1 });

// Discovery settings indexes
db.discoverysettings.createIndex({ lastLocation: '2dsphere' });
db.discoverysettings.createIndex({ enabled: 1, lastLocation: '2dsphere' });

// Connections indexes
db.connections.createIndex({ requesterId: 1, recipientId: 1 }, { unique: true });
db.connections.createIndex({ recipientId: 1, status: 1 });

// Groups indexes
db.groups.createIndex({ theme: 1, isActive: 1 });
db.groups.createIndex({ 'members.userId': 1 });

// Expenses indexes
db.expenses.createIndex({ userId: 1, timestamp: -1 });
db.expenses.createIndex({ userId: 1, category: 1 });

// Notifications indexes
db.notificationlogs.createIndex({ userId: 1, createdAt: -1 });
db.notificationlogs.createIndex({ status: 1, retryCount: 1 });

// Audit logs indexes
db.auditlogs.createIndex({ adminId: 1, timestamp: -1 });
db.auditlogs.createIndex({ resourceType: 1, resourceId: 1 });

print('MongoDB indexes created successfully');

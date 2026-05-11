# OFW Shield & Connect

A comprehensive safety and support platform designed for Overseas Filipino Workers (OFWs), providing emergency SOS features, secure communication, document management, financial tools, and community support.

**Author:** Ramon Logan Jr.  
**Email:** hello@ramonloganjr.com  
**Website:** [www.ramonloganjr.com](https://www.ramonloganjr.com)  
**LinkedIn:** [linkedin.com/in/ramon-logan-jr](https://www.linkedin.com/in/ramon-logan-jr/)

---

## Features

### Emergency SOS System
- One-tap SOS activation with GPS tracking
- Automatic notification to trusted contacts
- Audio/video recording during emergencies
- Offline support with automatic sync when connectivity resumes
- Real-time location sharing

### Trusted Contacts
- Manage up to 5 emergency contacts
- Automatic SMS and push notifications during SOS
- Contact verification system

### Secure Messaging
- End-to-end encrypted chat
- Real-time message delivery via Firebase
- Typing indicators and read receipts
- Offline message queuing

### Document Vault
- Secure encrypted document storage
- Support for passport, visa, contracts, and other important documents
- Cloud backup with AWS S3

### Financial Tools
- Remittance service comparison
- Budget tracker with expense categorization
- Savings goals with progress tracking

### Wellbeing
- Mood tracking and journaling
- Wellness resources and tips
- Mental health support features

### Security
- PIN-based authentication
- WebAuthn/Biometric support
- JWT token rotation with refresh tokens
- Rate limiting and brute-force protection

---

## Tech Stack

### Frontend
| Technology | Purpose |
|------------|---------|
| React 19 | UI Framework |
| TypeScript | Type Safety |
| Vite | Build Tool |
| Zustand | State Management |
| React Router 7 | Routing |
| Workbox/PWA | Offline Support |
| Vitest | Testing |

### Backend
| Technology | Purpose |
|------------|---------|
| Node.js | Runtime |
| Express | Web Framework |
| TypeScript | Type Safety |
| MongoDB | Database |
| Redis | Caching & Sessions |
| Firebase | Real-time Messaging |
| Jest | Testing |

### Infrastructure
| Technology | Purpose |
|------------|---------|
| Docker | Containerization |
| Nginx | Reverse Proxy |

> **Note on third-party gateways:** AWS S3 (document storage) and Twilio (SMS) are referenced in the service-level interfaces but are not currently wired (no SDK installed). Documents are stored on the server filesystem and SMS is stubbed in `sms.service.ts`. Install `@aws-sdk/client-s3` or `twilio` and implement the corresponding service methods before production deployment.

---

## Getting Started

### Prerequisites
- Node.js 18+
- MongoDB 6.0+
- Redis 7.0+
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/ramonloganjr/ofw-shield-connect.git
   cd ofw-shield-connect
   ```

2. **Install server dependencies**
   ```bash
   cd server
   npm install
   ```

3. **Install client dependencies**
   ```bash
   cd ../client
   npm install
   ```

4. **Configure environment variables**
   
   Server (`server/.env`):
   ```env
   NODE_ENV=development
   PORT=5000
   MONGODB_URI=mongodb://localhost:27017/ofw-shield
   JWT_SECRET=your-secure-jwt-secret-min-32-chars
   JWT_EXPIRES_IN=7d
   REDIS_URL=redis://localhost:6379
   ```
   
   Client (`client/.env`):
   ```env
   VITE_API_URL=http://localhost:5000/api
   ```

5. **Start development servers**
   
   Server:
   ```bash
   cd server
   npm run dev
   ```
   
   Client:
   ```bash
   cd client
   npm run dev
   ```

### Running Tests

```bash
# Server tests
cd server
npm test

# Client tests
cd client
npm test
```

### Building for Production

```bash
# Build server
cd server
npm run build

# Build client
cd client
npm run build
```

---

## Project Structure

```
ofw-shield-connect/
├── client/                 # React frontend
│   ├── src/
│   │   ├── components/     # React components
│   │   ├── hooks/          # Custom hooks
│   │   ├── services/       # API services
│   │   ├── store/          # Zustand stores
│   │   ├── styles/         # CSS styles
│   │   ├── types/          # TypeScript types
│   │   └── utils/          # Utility functions
│   └── public/             # Static assets
├── server/                 # Express backend
│   ├── src/
│   │   ├── controllers/    # Route controllers
│   │   ├── middleware/     # Express middleware
│   │   ├── models/         # Mongoose models
│   │   ├── routes/         # API routes
│   │   ├── services/       # Business logic
│   │   └── utils/          # Utility functions
├── docs/                   # Documentation
└── docker-compose.yml      # Docker configuration
```

---

## API Documentation

### Authentication (`/api/auth`)
- `POST /otp/send` - Send OTP code (rate-limited 3/hr per phone)
- `POST /otp/verify` - Verify OTP code
- `POST /otp/resend` - Resend OTP
- `POST /register` - Register new user with verified phone + PIN
- `POST /login` - Login with phone + PIN
- `POST /check-phone` - Check if phone is already registered
- `POST /refresh` - Refresh access token (Redis-backed token rotation in prod)
- `POST /logout` - Logout and revoke all tokens
- `GET /me` - Get current authenticated user
- `POST /pin/reset` - Reset PIN with re-verification
- `POST /biometric/*` - WebAuthn biometric setup and login

### SOS (`/api/sos`) — auth required
- `POST /activate` - Activate SOS alert with geolocation
- `POST /:alertId/cancel` - Cancel within grace period
- `POST /:alertId/resolve` - Mark as resolved
- `POST /:alertId/location` - Update location during active alert
- `GET /active` - Get current user's active alert
- `GET /history` - Get alert history (paginated)
- `GET /:alertId` - Get alert details

### Contacts (`/api/contacts`) — auth required
- `GET /` - List trusted contacts
- `POST /` - Add trusted contact
- `PUT /reorder` - Reorder contacts (must come before `/:contactId`)
- `PUT /:contactId` - Update contact
- `DELETE /:contactId` - Remove contact

### Documents (`/api/documents`) — auth required
- `GET /` - List documents
- `POST /` - Upload document
- `GET /:id` - Download document
- `DELETE /:id` - Delete document

### Chat (`/api/chat`) — auth required
- `GET /sessions` - List user's chat sessions (filter by type)
- `POST /sessions` - Create new session
- `GET /sessions/:sessionId/messages` - List messages (paginated)
- `POST /sessions/:sessionId/messages` - Send encrypted message
- `POST /messages/delivered` - Mark messages as delivered
- `POST /messages/read` - Mark messages as read
- `DELETE /messages/:messageId` - Soft-delete own message
- `GET /unread/count` - Unread count across all sessions
- `POST /reports` - Report a message for moderation

### Wellness (`/api/wellness`) — auth required
- `GET /content` - List content (filters: language, type, category, difficulty, tags, duration)
- `GET /content/search?q=…` - Full-text search
- `GET /content/featured` - Featured items
- `GET /content/:id` - Get content by id (auto-increments view count)
- `POST /content/:id/completions` - Track activity completion + rating
- `GET /activity/history` - User's recent completions
- `GET /activity/stats` - Aggregate stats + streak

### Finance (`/api/finance`) — auth required
- `GET /expenses` - List expenses (filter by date range, category)
- `POST /expenses` - Add expense
- `DELETE /expenses/:id` - Delete expense
- `GET /summary?period=week|month|year` - Spending summary by category
- `PUT /budget` - Set budget limit for a category
- `GET /budget/:category/status` - Budget status
- `GET /goals` - List savings goals
- `POST /goals` - Create savings goal
- `POST /goals/:id/contributions` - Add contribution
- `GET /remittance/compare?fromCountry=&toCountry=&amount=` - Compare remittance services

### Notifications (`/api/notifications`) — auth required
- `GET /preferences` - Notification preferences (quiet hours, categories)
- `PUT /preferences` - Update preferences
- `POST /fcm-tokens` - Register FCM token for push
- `DELETE /fcm-tokens` - Remove FCM token
- `GET /history` - Notification history

All endpoints are rate-limited (per-route or global) and validated with Zod. Auth-protected routes return `401` on missing/invalid tokens and include a `refreshable: true` hint when the access token is merely expired.

---

## Deployment

See [DEPLOYMENT.md](docs/DEPLOYMENT.md) for detailed deployment instructions.

### Quick Docker Deployment

```bash
docker-compose up -d
```

---

## Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## Security

For security concerns, please see [SECURITY.md](SECURITY.md).

## Code of Conduct

Please read our [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before contributing.

## License

This project is dual-licensed:
- Code: [MIT License](LICENSE)
- Documentation & Creative Assets: [CC BY 4.0](LICENSE)

---

## Support

- **Email:** hello@ramonloganjr.com
- **Website:** [www.ramonloganjr.com](https://www.ramonloganjr.com)
- **LinkedIn:** [linkedin.com/in/ramon-logan-jr](https://www.linkedin.com/in/ramon-logan-jr/)

---

Made for the OFW community by Ramon Logan Jr.

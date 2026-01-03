# OFW Shield & Connect

A comprehensive safety and support platform designed for Overseas Filipino Workers (OFWs), providing emergency SOS features, secure communication, document management, financial tools, and community support.

**Author:** Ramon Logan Jr.  
**Email:** iam@ramonloganjr.com  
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
| AWS S3 | Document Storage |
| Twilio | SMS Gateway |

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

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login with PIN
- `POST /api/auth/refresh` - Refresh access token
- `POST /api/auth/logout` - Logout and revoke tokens

### SOS
- `POST /api/sos/activate` - Activate SOS alert
- `POST /api/sos/:id/cancel` - Cancel active alert
- `GET /api/sos/active` - Get active alert status

### Contacts
- `GET /api/contacts` - List trusted contacts
- `POST /api/contacts` - Add trusted contact
- `PUT /api/contacts/:id` - Update contact
- `DELETE /api/contacts/:id` - Remove contact

### Documents
- `GET /api/documents` - List documents
- `POST /api/documents` - Upload document
- `GET /api/documents/:id` - Download document
- `DELETE /api/documents/:id` - Delete document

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

- **Email:** iam@ramonloganjr.com
- **Website:** [www.ramonloganjr.com](https://www.ramonloganjr.com)
- **LinkedIn:** [linkedin.com/in/ramon-logan-jr](https://www.linkedin.com/in/ramon-logan-jr/)

---

Made for the OFW community by Ramon Logan Jr.

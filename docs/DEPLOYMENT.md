# OFW Shield & Connect - Deployment Guide

**Author:** Ramon Logan Jr.

## Prerequisites

- Node.js 18+ 
- MongoDB 6.0+
- Redis 7.0+
- Firebase account (for real-time features)
- AWS account (for S3 storage) or compatible object storage

## Environment Variables

### Server (.env)

```env
# Server
NODE_ENV=production
PORT=5000

# Database
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/ofw-shield

# JWT
JWT_SECRET=your-secure-jwt-secret-min-32-chars
JWT_EXPIRES_IN=7d
JWT_REFRESH_EXPIRES_IN=30d

# Firebase
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_PRIVATE_KEY=your-private-key
FIREBASE_CLIENT_EMAIL=your-client-email

# AWS S3
AWS_ACCESS_KEY_ID=your-access-key
AWS_SECRET_ACCESS_KEY=your-secret-key
AWS_REGION=ap-southeast-1
AWS_S3_BUCKET=ofw-shield-documents

# SMS Gateway
SMS_PROVIDER=twilio
TWILIO_ACCOUNT_SID=your-account-sid
TWILIO_AUTH_TOKEN=your-auth-token
TWILIO_PHONE_NUMBER=+1234567890

# Redis
REDIS_URL=redis://localhost:6379

# WebAuthn
WEBAUTHN_RP_ID=ofwshield.com
WEBAUTHN_RP_NAME=OFW Shield & Connect
WEBAUTHN_ORIGIN=https://ofwshield.com
```

### Client (.env)

```env
VITE_API_URL=https://api.ofwshield.com
VITE_FIREBASE_API_KEY=your-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
```

## Deployment Steps

### 1. Database Setup

```bash
# Create MongoDB indexes
mongosh $MONGODB_URI --eval "
  db.users.createIndex({ phone: 1 }, { unique: true });
  db.sosalerts.createIndex({ userId: 1, status: 1 });
  db.sosalerts.createIndex({ 'locations.coordinates': '2dsphere' });
  db.discoverysettings.createIndex({ lastLocation: '2dsphere' });
"
```

### 2. Build Server

```bash
cd server
npm ci --production
npm run build
```

### 3. Build Client

```bash
cd client
npm ci
npm run build
```

### 4. Start Services

```bash
# Using PM2
pm2 start ecosystem.config.js

# Or using Docker
docker-compose up -d
```

## Docker Deployment

### docker-compose.yml

```yaml
version: '3.8'

services:
  api:
    build: ./server
    ports:
      - "5000:5000"
    environment:
      - NODE_ENV=production
    env_file:
      - ./server/.env
    depends_on:
      - mongodb
      - redis
    restart: unless-stopped

  client:
    build: ./client
    ports:
      - "80:80"
    depends_on:
      - api
    restart: unless-stopped

  mongodb:
    image: mongo:6.0
    volumes:
      - mongodb_data:/data/db
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    volumes:
      - redis_data:/data
    restart: unless-stopped

volumes:
  mongodb_data:
  redis_data:
```

## Health Checks

- API: `GET /api/health`
- Database: `GET /api/health/db`

## Monitoring

Configure monitoring for:
- API response times
- Error rates
- SOS alert delivery times
- Database connection pool
- Memory usage

## Security Checklist

- [ ] SSL/TLS certificates configured
- [ ] CORS origins restricted
- [ ] Rate limiting enabled
- [ ] Helmet security headers
- [ ] Database credentials rotated
- [ ] JWT secrets are strong (32+ chars)
- [ ] Firebase rules configured
- [ ] S3 bucket policies set

## Backup Strategy

- MongoDB: Daily automated backups
- S3: Cross-region replication enabled
- Redis: RDB snapshots every 15 minutes

## Scaling

For high availability:
1. Deploy API behind load balancer
2. Use MongoDB replica set
3. Configure Redis cluster
4. Enable CDN for static assets

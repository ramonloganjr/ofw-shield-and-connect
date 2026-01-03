# Security Policy

## Author & Security Contact

**Ramon Logan Jr.**
- Email: iam@ramonloganjr.com
- Website: [www.ramonloganjr.com](https://www.ramonloganjr.com)
- LinkedIn: [linkedin.com/in/ramon-logan-jr](https://www.linkedin.com/in/ramon-logan-jr/)

---

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 1.x.x   | ✅ Yes             |
| < 1.0   | ❌ No              |

---

## Reporting a Vulnerability

We take security seriously. If you discover a security vulnerability, please report it responsibly.

### How to Report

**DO NOT** create a public GitHub issue for security vulnerabilities.

Instead, please email: **iam@ramonloganjr.com**

Include the following in your report:

1. **Description** of the vulnerability
2. **Steps to reproduce** the issue
3. **Potential impact** assessment
4. **Suggested fix** (if you have one)
5. **Your contact information** for follow-up

### What to Expect

- **Acknowledgment:** Within 48 hours
- **Initial Assessment:** Within 7 days
- **Resolution Timeline:** Depends on severity
  - Critical: 24-72 hours
  - High: 1-2 weeks
  - Medium: 2-4 weeks
  - Low: Next release cycle

### After Reporting

1. We will acknowledge receipt of your report
2. We will investigate and validate the issue
3. We will work on a fix
4. We will notify you when the fix is released
5. We will credit you (if desired) in the release notes

---

## Security Measures

### Authentication & Authorization

- PIN-based authentication with secure hashing (bcrypt)
- WebAuthn/Biometric authentication support
- JWT tokens with short expiration
- Refresh token rotation
- Account lockout after failed attempts

### Data Protection

- End-to-end encryption for messages
- AES-256 encryption for stored documents
- TLS 1.3 for data in transit
- Secure key derivation (PBKDF2)

### API Security

- Rate limiting on all endpoints
- CORS configuration
- Helmet security headers
- Input validation with Zod
- SQL/NoSQL injection prevention

### Infrastructure

- Environment variable management
- Secrets never committed to repository
- Regular dependency updates
- Security scanning in CI/CD

---

## Security Best Practices for Users

### For End Users

1. **Use a strong PIN** - Avoid simple patterns like 123456
2. **Enable biometric authentication** when available
3. **Keep the app updated** to receive security patches
4. **Don't share your PIN** with anyone
5. **Log out** when using shared devices

### For Developers

1. **Never commit secrets** to the repository
2. **Use environment variables** for configuration
3. **Keep dependencies updated** regularly
4. **Follow secure coding practices**
5. **Review code** for security issues before merging

---

## Known Security Considerations

### Offline Mode

- SOS alerts queued offline are stored in IndexedDB
- Data is encrypted but accessible if device is compromised
- Alerts are transmitted when connectivity resumes

### Document Storage

- Documents are encrypted before upload
- Encryption keys are derived from user credentials
- Server cannot decrypt user documents

### Real-time Messaging

- Messages are end-to-end encrypted
- Firebase is used for delivery only
- Message content is not readable by the server

---

## Security Checklist for Deployment

- [ ] SSL/TLS certificates configured
- [ ] CORS origins properly restricted
- [ ] Rate limiting enabled
- [ ] Helmet security headers active
- [ ] Database credentials rotated
- [ ] JWT secrets are strong (32+ characters)
- [ ] Firebase security rules configured
- [ ] S3 bucket policies set correctly
- [ ] Logging and monitoring enabled
- [ ] Regular backup schedule configured

---

## Compliance

This project aims to follow:

- OWASP Top 10 security guidelines
- GDPR data protection principles
- Industry best practices for mobile security

---

## Security Updates

Security updates will be announced via:

- GitHub Security Advisories
- Release notes
- Direct notification to affected users (for critical issues)

---

## Bug Bounty

Currently, we do not have a formal bug bounty program. However, we greatly appreciate responsible disclosure and will acknowledge security researchers who help improve our security.

---

## Contact

For security-related inquiries:

**Ramon Logan Jr.**
- Email: iam@ramonloganjr.com
- Website: [www.ramonloganjr.com](https://www.ramonloganjr.com)
- LinkedIn: [linkedin.com/in/ramon-logan-jr](https://www.linkedin.com/in/ramon-logan-jr/)

---

Thank you for helping keep OFW Shield & Connect secure!

# Contributing to OFW Shield & Connect

Thank you for your interest in contributing to OFW Shield & Connect! This project aims to provide safety and support tools for Overseas Filipino Workers, and we welcome contributions from the community.

## Author & Maintainer

**Ramon Logan Jr.**
- Email: iam@ramonloganjr.com
- Website: [www.ramonloganjr.com](https://www.ramonloganjr.com)
- LinkedIn: [linkedin.com/in/ramon-logan-jr](https://www.linkedin.com/in/ramon-logan-jr/)

---

## How to Contribute

### Reporting Bugs

Before creating a bug report, please check existing issues to avoid duplicates.

When filing a bug report, include:

1. **Clear title** describing the issue
2. **Steps to reproduce** the behavior
3. **Expected behavior** vs actual behavior
4. **Screenshots** if applicable
5. **Environment details:**
   - OS and version
   - Browser and version
   - Node.js version
   - Any relevant configuration

### Suggesting Features

We love feature suggestions! Please include:

1. **Clear description** of the feature
2. **Use case** - why is this feature needed?
3. **Proposed solution** if you have one
4. **Alternatives considered**

### Pull Requests

1. **Fork the repository** and create your branch from `main`
2. **Follow the coding standards** outlined below
3. **Write tests** for new functionality
4. **Update documentation** as needed
5. **Ensure all tests pass** before submitting
6. **Write a clear PR description** explaining your changes

---

## Development Setup

### Prerequisites

- Node.js 18+
- MongoDB 6.0+
- Redis 7.0+
- Git

### Local Development

```bash
# Clone your fork
git clone https://github.com/YOUR_USERNAME/ofw-shield-connect.git
cd ofw-shield-connect

# Install dependencies
cd server && npm install
cd ../client && npm install

# Set up environment variables
cp server/.env.example server/.env
cp client/.env.example client/.env

# Start development servers
cd server && npm run dev
cd ../client && npm run dev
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

---

## Coding Standards

### TypeScript

- Use TypeScript for all new code
- Enable strict mode
- Define explicit types (avoid `any`)
- Use interfaces for object shapes

### Code Style

- Use Prettier for formatting
- Follow ESLint rules
- Use meaningful variable and function names
- Keep functions small and focused
- Add comments for complex logic

### File Organization

```
# Components
- One component per file
- Use PascalCase for component files
- Co-locate styles and tests

# Services
- Use camelCase for service files
- Export singleton instances when appropriate

# Types
- Define shared types in types/ directory
- Use descriptive type names
```

### Git Commit Messages

Follow conventional commits:

```
type(scope): description

[optional body]

[optional footer]
```

Types:
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes (formatting)
- `refactor`: Code refactoring
- `test`: Adding or updating tests
- `chore`: Maintenance tasks

Examples:
```
feat(sos): add offline queue for SOS alerts
fix(auth): resolve token refresh race condition
docs(readme): update installation instructions
```

---

## Code Review Process

1. All PRs require at least one review
2. Address all review comments
3. Keep PRs focused and reasonably sized
4. Squash commits before merging if needed

### Review Checklist

- [ ] Code follows project style guidelines
- [ ] Tests are included and passing
- [ ] Documentation is updated
- [ ] No security vulnerabilities introduced
- [ ] Performance impact considered
- [ ] Accessibility requirements met

---

## Testing Guidelines

### Server Tests

- Use Jest for testing
- Write unit tests for services
- Write integration tests for API endpoints
- Mock external dependencies

```typescript
describe('SOSService', () => {
  it('should activate alert with valid location', async () => {
    // Test implementation
  });
});
```

### Client Tests

- Use Vitest and React Testing Library
- Test component behavior, not implementation
- Write accessibility tests

```typescript
describe('SOSButton', () => {
  it('should trigger SOS on long press', async () => {
    // Test implementation
  });
});
```

---

## Security

- Never commit secrets or credentials
- Use environment variables for configuration
- Follow OWASP security guidelines
- Report security issues privately (see SECURITY.md)

---

## Documentation

- Update README.md for user-facing changes
- Update API documentation for endpoint changes
- Add JSDoc comments for public functions
- Include code examples where helpful

---

## Community

- Be respectful and inclusive
- Follow our [Code of Conduct](CODE_OF_CONDUCT.md)
- Help others in discussions
- Share knowledge and best practices

---

## Recognition

Contributors will be recognized in:
- README.md contributors section
- Release notes
- Project documentation

---

## Questions?

Feel free to reach out:

- **Email:** iam@ramonloganjr.com
- **LinkedIn:** [linkedin.com/in/ramon-logan-jr](https://www.linkedin.com/in/ramon-logan-jr/)

Thank you for contributing to OFW Shield & Connect!

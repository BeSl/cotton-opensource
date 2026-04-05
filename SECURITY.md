# Security Policy 🔒

## Supported Versions

We release security updates for the following versions:

| Version | Supported          |
| ------- | ------------------ |
| 1.x.x   | :white_check_mark: |
| < 1.0   | :x:                |

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

If you discover a security vulnerability in Cotton Messenger, please report it to us privately:

### Email

Send details to: **security@cotton.chat**

### What to Include

Please include the following information:

- **Type of vulnerability** (e.g., XSS, SQL injection, authentication bypass)
- **Full paths** of source file(s) related to the vulnerability
- **Location** of the affected source code (tag/branch/commit or direct URL)
- **Step-by-step instructions** to reproduce the issue
- **Proof-of-concept or exploit code** (if possible)
- **Impact** of the vulnerability
- **Suggested fix** (if you have one)

### Response Timeline

- **Initial Response**: Within 48 hours
- **Status Update**: Within 7 days
- **Fix Timeline**: Depends on severity
  - **Critical**: 1-7 days
  - **High**: 7-30 days
  - **Medium**: 30-90 days
  - **Low**: Next release cycle

### Disclosure Policy

- We will acknowledge your email within 48 hours
- We will provide a more detailed response within 7 days
- We will keep you informed of the progress
- We will notify you when the vulnerability is fixed
- We will publicly disclose the vulnerability after a fix is released

### Bug Bounty

We currently do not have a bug bounty program, but we deeply appreciate security researchers 
who responsibly disclose vulnerabilities. We will:

- Acknowledge your contribution in our security advisories
- Credit you in our release notes (if you wish)
- Send you Cotton swag as a thank you

## Security Best Practices

### For Users

1. **Keep Cotton Updated**: Always use the latest version
2. **Strong Passwords**: Use unique, strong passwords
3. **Enable 2FA**: Enable two-factor authentication if available
4. **Verify Devices**: Verify new device logins
5. **Review Sessions**: Regularly review active sessions
6. **Backup Keys**: Backup your encryption keys securely

### For Self-Hosters

1. **Use HTTPS**: Always use TLS/SSL certificates
2. **Firewall**: Configure firewall rules properly
3. **Updates**: Keep Cotton and dependencies updated
4. **Backups**: Regular encrypted backups
5. **Monitoring**: Monitor logs for suspicious activity
6. **Rate Limiting**: Enable rate limiting
7. **Strong Secrets**: Use strong, random secrets in configuration
8. **Least Privilege**: Run Cotton with minimal required permissions

### For Developers

1. **Code Review**: All code must be reviewed
2. **Security Testing**: Run security tests before merging
3. **Dependencies**: Keep dependencies updated
4. **Input Validation**: Validate and sanitize all inputs
5. **Output Encoding**: Encode outputs to prevent XSS
6. **Authentication**: Use secure authentication mechanisms
7. **Authorization**: Implement proper access controls
8. **Encryption**: Use strong encryption for sensitive data
9. **Secrets Management**: Never commit secrets to git
10. **Security Headers**: Implement security headers

## Security Features

### End-to-End Encryption

- All messages are encrypted end-to-end by default
- Uses modern cryptographic algorithms (AES-256, Curve25519)
- Perfect forward secrecy
- Cross-device encryption key backup

### Authentication

- Secure password hashing (Argon2id)
- Session management with secure tokens
- Optional two-factor authentication
- Device verification

### Network Security

- TLS 1.2+ for all connections
- Certificate pinning in mobile apps
- HSTS enabled by default
- CSP headers configured

### Data Protection

- Encrypted database storage
- Secure key storage
- Automatic key rotation
- Secure deletion of data

### Privacy

- Minimal data collection
- No tracking or analytics by default
- GDPR compliant
- User data export and deletion

## Known Security Considerations

### Federation (if enabled)

When federation is enabled, be aware that:

- Messages are encrypted end-to-end, but metadata may be visible to federated servers
- You trust other servers to handle data appropriately
- Server-to-server communication uses TLS

### Self-Hosting

When self-hosting:

- You are responsible for server security
- Keep the server and OS updated
- Use strong firewall rules
- Monitor logs regularly
- Backup encryption keys securely

## Security Audits

We are committed to regular security audits:

- **Internal Audits**: Quarterly
- **External Audits**: Annually
- **Penetration Testing**: As needed
- **Dependency Scanning**: Continuous (automated)

## Compliance

Cotton Messenger aims to comply with:

- **GDPR** (General Data Protection Regulation)
- **CCPA** (California Consumer Privacy Act)
- **SOC 2** (in progress)
- **ISO 27001** (planned)

## Security Updates

Security updates are released as soon as possible after a vulnerability is confirmed and fixed.

### Notification Channels

- **GitHub Security Advisories**: https://github.com/cotton-messenger/cotton/security/advisories
- **Email**: Subscribe to security@cotton.chat
- **RSS**: https://cotton.chat/security.rss
- **Twitter**: @cottonmessenger

## Hall of Fame

We thank the following security researchers for responsibly disclosing vulnerabilities:

<!-- This section will be updated as vulnerabilities are reported and fixed -->

*No vulnerabilities reported yet*

## Contact

- **Security Email**: security@cotton.chat
- **General Support**: support@cotton.chat
- **Website**: https://cotton.chat/security

---

**Thank you for helping keep Cotton Messenger secure!** 💜

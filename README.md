# Cotton Messenger 💜

![Cotton Banner](https://img.shields.io/badge/Cotton-Messenger-4A26BA?style=for-the-badge)
[![License](https://img.shields.io/badge/License-Apache%202.0-4A26BA?style=for-the-badge)](LICENSE)
[![GitHub Stars](https://img.shields.io/github/stars/cotton-messenger/cotton?style=for-the-badge&color=D6B6FF)](https://github.com/cotton-messenger/cotton)

**Modern, Secure, Beautiful Messaging for Everyone**

Cotton is a cross-platform messenger built with privacy, performance, and user experience at its core. 
Built entirely in Rust and modern web technologies, Cotton provides seamless communication across 
all your devices.

---

## ✨ Features

🔒 **End-to-End Encryption** - Your messages are private and secure  
⚡ **Real-Time Messaging** - Instant message delivery with WebSocket  
📞 **Voice & Video Calls** - High-quality calls powered by WebRTC  
🌐 **Cross-Platform** - Web, Desktop (Windows, macOS, Linux), iOS, Android  
🎨 **Beautiful UI** - Modern purple gradient theme with dark mode  
🚀 **High Performance** - Rust backend for speed and reliability  
💾 **Self-Hostable** - Run your own Cotton server  
🔓 **Open Source** - Community-driven development

---

## 🚀 Quick Start

### Try Cotton Now

Visit [app.cotton.chat](https://app.cotton.chat) to try Cotton in your browser.

### Download Apps

- **Desktop**: [Windows](https://cotton.chat/download/windows) | [macOS](https://cotton.chat/download/macos) | [Linux](https://cotton.chat/download/linux)
- **Mobile**: [iOS](https://apps.apple.com/app/cotton) | [Android](https://play.google.com/store/apps/details?id=chat.cotton)

### Self-Hosting

```bash
# Using Docker
docker pull cotton/cotton:latest
docker run -d -p 8008:8008 -v cotton-data:/data cotton/cotton:latest

# Using Docker Compose
curl -O https://raw.githubusercontent.com/cotton-messenger/cotton/main/docker-compose.yml
docker-compose up -d
```

See [Self-Hosting Guide](docs/self-hosting.md) for detailed instructions.

---

## 📦 Project Structure

This is a monorepo containing all Cotton components:

```
cotton/
├── backend/              # Rust server (messaging, auth, API)
├── authentication-service/  # OAuth2/OIDC authentication
├── web/                  # React web client
├── desktop/              # Electron desktop app
├── ios/                  # Swift iOS app
├── call/                 # WebRTC voice/video calling
└── docs/                 # Documentation
```

---

## 🛠️ Development

### Prerequisites

- **Rust** 1.94+ (for backend)
- **Node.js** 22+ (for web/desktop)
- **pnpm** 10+ (package manager)
- **Xcode** 15+ (for iOS)
- **Docker** (optional, for containerized development)

### Setup

```bash
# Clone the repository
git clone https://github.com/cotton-messenger/cotton.git
cd cotton

# Backend setup
cd backend
cargo build
cargo run

# Web setup
cd ../web
pnpm install
pnpm dev

# Desktop setup
cd ../desktop
pnpm install
pnpm start

# iOS setup
cd ../ios
open ElementX.xcodeproj
```

See component-specific READMEs for detailed setup instructions.

---

## 🎨 Design System

Cotton uses a beautiful purple gradient theme with comprehensive design tokens.

### Colors

- **Primary Gradient**: `#4A26BA` → `#D6B6FF`
- **Dark Theme**: Full dark mode support
- **Semantic Colors**: Success, Warning, Error, Info

See [COTTON_DESIGN.md](COTTON_DESIGN.md) for complete design system documentation.

---

## 🤝 Contributing

We welcome contributions! Please see our [Contributing Guide](CONTRIBUTING.md) for details.

### Development Workflow

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Code of Conduct

Please read our [Code of Conduct](CODE_OF_CONDUCT.md) before contributing.

---

## 📖 Documentation

- [User Guide](docs/user-guide.md)
- [Self-Hosting](docs/self-hosting.md)
- [API Documentation](docs/api.md)
- [Design System](COTTON_DESIGN.md)
- [Architecture](docs/architecture.md)

---

## 🔐 Security

Cotton takes security seriously. If you discover a security vulnerability, please email 
[security@cotton.chat](mailto:security@cotton.chat) instead of using the issue tracker.

See [SECURITY.md](SECURITY.md) for our security policy.

---

## 📄 License

Cotton is dual-licensed:

- **Apache License 2.0** - For open source use
- **Commercial License** - For proprietary/commercial use

See [LICENSE](LICENSE) for details.

---

## 🌟 Community

- 💬 [Community Chat](https://cotton.chat/community)
- 🐛 [Issue Tracker](https://github.com/cotton-messenger/cotton/issues)
- 📧 [Email Support](mailto:support@cotton.chat)
- 🐦 [Twitter](https://twitter.com/cottonmessenger)
- 📝 [Blog](https://cotton.chat/blog)

---

## 🙏 Acknowledgments

Cotton is built on the shoulders of giants. Special thanks to:

- The Rust community for amazing tools and libraries
- The Matrix protocol for inspiration
- All our contributors and supporters

---

## 📊 Stats

![GitHub commit activity](https://img.shields.io/github/commit-activity/m/cotton-messenger/cotton?style=flat-square&color=4A26BA)
![GitHub issues](https://img.shields.io/github/issues/cotton-messenger/cotton?style=flat-square&color=4A26BA)
![GitHub pull requests](https://img.shields.io/github/issues-pr/cotton-messenger/cotton?style=flat-square&color=4A26BA)

---

<p align="center">
  <strong>Made with 💜 by the Cotton team</strong>
  <br>
  <a href="https://cotton.chat">Website</a> •
  <a href="https://cotton.chat/download">Download</a> •
  <a href="https://cotton.chat/docs">Docs</a> •
  <a href="https://cotton.chat/community">Community</a>
</p>

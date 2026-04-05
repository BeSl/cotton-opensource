# Cotton Messenger Quick Start 💜

Get Cotton up and running in minutes!

---

## 🚀 For Users

### Try Online
Visit [app.cotton.chat](https://app.cotton.chat) - no installation needed!

### Download Apps

**Desktop:**
```bash
# Windows
winget install Cotton.Messenger

# macOS
brew install --cask cotton

# Linux (Snap)
sudo snap install cotton

# Linux (Flatpak)
flatpak install flathub chat.cotton.Cotton
```

**Mobile:**
- iOS: [App Store](https://apps.apple.com/app/cotton)
- Android: Coming soon!

---

## 🛠️ For Developers

### Prerequisites
```bash
# Install Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Install Node.js 22+
# Visit https://nodejs.org/

# Install pnpm
npm install -g pnpm

# Install Docker (optional)
# Visit https://docker.com/
```

### Quick Setup

```bash
# Clone repository
git clone https://github.com/cotton-messenger/cotton.git
cd cotton

# Start with Docker (easiest)
docker-compose up -d

# Or run components individually:

# Backend
cd backend
cargo run

# Web
cd web
pnpm install && pnpm dev

# Desktop
cd desktop
pnpm install && pnpm start
```

### Access
- Web: http://localhost:3000
- API: http://localhost:8008
- Docs: http://localhost:8008/docs

---

## 🏠 For Self-Hosters

### Docker (Recommended)

```bash
# Download config
curl -O https://raw.githubusercontent.com/cotton-messenger/cotton/main/docker-compose.yml

# Edit configuration
nano docker-compose.yml

# Start services
docker-compose up -d

# Check status
docker-compose ps

# View logs
docker-compose logs -f
```

### Manual Installation

```bash
# 1. Install Cotton server
cargo install cotton-server

# 2. Create config
cp cotton-example.toml cotton.toml
nano cotton.toml

# 3. Start server
cotton-server --config cotton.toml

# 4. Set up reverse proxy (Caddy)
sudo apt install caddy
sudo cp Caddyfile /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

---

## 🧪 For Contributors

### Development Setup

```bash
# Fork and clone
git clone https://github.com/YOUR_USERNAME/cotton.git
cd cotton

# Create branch
git checkout -b feature/amazing-feature

# Make changes
# ...

# Run tests
./scripts/test-all.sh

# Commit
git commit -m "feat: add amazing feature"

# Push
git push origin feature/amazing-feature

# Create Pull Request on GitHub
```

### Testing

```bash
# Backend tests
cd backend && cargo test

# Web tests
cd web && pnpm test

# Desktop tests
cd desktop && pnpm test

# E2E tests
cd web && pnpm test:e2e
```

---

## 📖 Documentation

- [Full Documentation](https://docs.cotton.chat)
- [User Guide](docs/user-guide.md)
- [Admin Guide](docs/admin-guide.md)
- [API Reference](docs/api.md)
- [Contributing](CONTRIBUTING.md)

---

## 🆘 Need Help?

- 💬 [Community Chat](https://cotton.chat/community)
- 📧 [Email Support](mailto:support@cotton.chat)
- 🐛 [Report Issues](https://github.com/cotton-messenger/cotton/issues)
- 📖 [FAQ](https://cotton.chat/faq)

---

## 🎯 Next Steps

1. ✅ Get Cotton running
2. 📖 Read the [User Guide](docs/user-guide.md)
3. 🎨 Customize your [Configuration](backend/cotton-example.toml)
4. 🤝 Join the [Community](https://cotton.chat/community)
5. 💻 Start [Contributing](CONTRIBUTING.md)

---

**Cotton Messenger** 💜 - Modern, Secure, Beautiful Messaging for Everyone

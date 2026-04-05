# Next Steps for Cotton Messenger 💜

This document outlines the immediate next steps to complete the Cotton Messenger transformation.

---

## ✅ Completed

- [x] Rebranding documentation
- [x] Design system (COTTON_DESIGN.md)
- [x] CSS theme files
- [x] Configuration templates
- [x] Docker deployment setup
- [x] README files updated
- [x] License files
- [x] Contributing guidelines
- [x] Security policy
- [x] Code of conduct
- [x] Roadmap

---

## 🎨 Phase 1: Visual Assets (Priority: HIGH)

### Logo & Branding
```bash
# Create these files:
assets/logo/
├── cotton-logo.svg          # Main logo (vector)
├── cotton-logo.png          # PNG versions (various sizes)
├── cotton-icon.svg          # Icon only
├── cotton-icon.png          # Icon PNG (16x16 to 512x512)
└── cotton-wordmark.svg      # Text only
```

**Tasks:**
1. Design Cotton logo with purple gradient
2. Create app icons for all platforms:
   - iOS: 1024x1024 PNG
   - Android: Adaptive icon (foreground + background)
   - Desktop: ICO (Windows), ICNS (macOS), PNG (Linux)
   - Web: Favicon (16x16, 32x32, 192x192, 512x512)
3. Create splash screens
4. Create promotional graphics

**Tools:**
- Figma/Sketch for design
- ImageMagick for batch conversion
- Icon generators for platform-specific formats

---

## 💻 Phase 2: Code Updates (Priority: HIGH)

### Backend (Rust)

```bash
cd backend

# 1. Update crate names
find src -type f -name "*.rs" -exec sed -i 's/tuwunel/cotton/g' {} +
find src -type f -name "*.rs" -exec sed -i 's/Tuwunel/Cotton/g' {} +

# 2. Update configuration
mv tuwunel-example.toml cotton-example.toml

# 3. Update binary name in Cargo.toml
# Change [[bin]] name = "tuwunel" to name = "cotton"

# 4. Rebuild
cargo clean
cargo build --release

# 5. Test
cargo test
```

### Web Client

```bash
cd web

# 1. Update imports and references
find . -type f \( -name "*.ts" -o -name "*.tsx" \) -exec sed -i 's/element/cotton/gi' {} +

# 2. Apply theme
# Import cotton-theme.css in main entry point
# Update component styles to use Cotton design tokens

# 3. Update configuration
# Edit config files to point to cotton.chat

# 4. Rebuild
pnpm install
pnpm build

# 5. Test
pnpm test
pnpm lint
```

### Desktop App

```bash
cd desktop

# 1. Update app name
# Edit package.json: "productName": "Cotton"

# 2. Replace icons
# Copy new icons to build/ directory

# 3. Update electron-builder config
# Update appId, copyright, etc.

# 4. Rebuild
pnpm install
pnpm build

# 5. Test
pnpm start
```

### iOS App

```bash
cd ios

# 1. Update bundle identifier
# Change to chat.cotton.ios

# 2. Replace app icons
# Update Assets.xcassets/AppIcon.appiconset

# 3. Update launch screen
# Update LaunchScreen.storyboard

# 4. Update Info.plist
# Change CFBundleName, CFBundleDisplayName

# 5. Rebuild
xcodebuild clean build
```

---

## 🗄️ Phase 3: Database & API (Priority: MEDIUM)

### Remove Matrix Dependencies

**Backend changes:**
```rust
// Remove these crates from Cargo.toml:
// - ruma (Matrix types)
// - matrix-sdk dependencies

// Update API endpoints:
// /_matrix/* → /api/*
// /_synapse/* → /admin/*

// Simplify user IDs:
// @user:server.com → user@server.com or just username
```

### Database Migration

```sql
-- Create migration script
-- Simplify user table
ALTER TABLE users DROP COLUMN matrix_user_id;
ALTER TABLE users ADD COLUMN cotton_id VARCHAR(255) UNIQUE;

-- Update other tables
-- Remove Matrix-specific columns
-- Add Cotton-specific columns
```

### API Updates

```typescript
// Update API client
// Old: https://matrix.org/_matrix/client/r0/
// New: https://cotton.chat/api/v1/

// Update endpoints:
// /sync → /messages/sync
// /rooms → /channels
// /login → /auth/login
```

---

## 🎨 Phase 4: UI Implementation (Priority: MEDIUM)

### Apply Cotton Theme

**Web/Desktop:**
```typescript
// 1. Import theme
import 'cotton-theme.css';
import 'cotton-components.css';

// 2. Update components
// Replace Element components with Cotton components
// Apply Cotton design tokens

// 3. Update colors
// Use CSS variables from cotton-theme.css
// --cotton-primary, --cotton-gradient, etc.

// 4. Update fonts
// Import Inter font
// Apply to body and components
```

**iOS:**
```swift
// 1. Create Cotton theme
struct CottonTheme {
    static let primaryColor = Color(hex: "4A26BA")
    static let primaryLight = Color(hex: "D6B6FF")
    static let gradient = LinearGradient(...)
}

// 2. Apply to views
// Use CottonTheme throughout app

// 3. Update fonts
// Use SF Pro or Inter
```

### Dark Theme

```css
/* Ensure dark theme works */
[data-theme="dark"] {
  /* All dark theme variables */
}

/* System preference */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme]) {
    /* Dark theme by default */
  }
}
```

---

## 🧪 Phase 5: Testing (Priority: HIGH)

### Automated Tests

```bash
# Backend
cd backend
cargo test --all-features

# Web
cd web
pnpm test
pnpm test:e2e

# Desktop
cd desktop
pnpm test

# iOS
cd ios
xcodebuild test
```

### Manual Testing Checklist

- [ ] Registration flow
- [ ] Login flow
- [ ] Send/receive messages
- [ ] Voice/video calls
- [ ] File uploads
- [ ] Dark theme toggle
- [ ] Notifications
- [ ] Settings
- [ ] Profile management
- [ ] Search functionality

### Platform Testing

- [ ] Web (Chrome, Firefox, Safari, Edge)
- [ ] Desktop (Windows, macOS, Linux)
- [ ] iOS (iPhone, iPad)
- [ ] Android (when ready)

---

## 📦 Phase 6: Deployment (Priority: MEDIUM)

### Docker Images

```bash
# Build images
docker build -t cotton/cotton:latest ./backend
docker build -t cotton/cotton-web:latest ./web

# Push to registry
docker push cotton/cotton:latest
docker push cotton/cotton-web:latest

# Test deployment
docker-compose up -d
```

### Server Setup

```bash
# 1. Set up domain
# cotton.chat → Server IP
# app.cotton.chat → Server IP
# call.cotton.chat → Server IP

# 2. Install Caddy
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update
sudo apt install caddy

# 3. Copy Caddyfile
sudo cp Caddyfile /etc/caddy/Caddyfile

# 4. Start services
docker-compose up -d
sudo systemctl reload caddy

# 5. Verify
curl https://cotton.chat/health
```

---

## 📱 Phase 7: App Store Submission (Priority: LOW)

### iOS App Store

1. **Prepare:**
   - App icons (1024x1024)
   - Screenshots (all device sizes)
   - App description
   - Keywords
   - Privacy policy URL
   - Support URL

2. **Submit:**
   - Create App Store Connect listing
   - Upload build via Xcode
   - Fill in metadata
   - Submit for review

3. **Wait:**
   - Review typically takes 1-3 days
   - Respond to any feedback

### Google Play Store (Future)

1. **Prepare:**
   - Feature graphic (1024x500)
   - Screenshots
   - App description
   - Privacy policy

2. **Submit:**
   - Create Play Console listing
   - Upload APK/AAB
   - Fill in metadata
   - Submit for review

---

## 📚 Phase 8: Documentation (Priority: MEDIUM)

### User Documentation

```bash
docs/
├── getting-started.md
├── user-guide/
│   ├── registration.md
│   ├── messaging.md
│   ├── calls.md
│   ├── settings.md
│   └── troubleshooting.md
├── admin-guide/
│   ├── installation.md
│   ├── configuration.md
│   ├── maintenance.md
│   └── security.md
└── developer-guide/
    ├── api.md
    ├── contributing.md
    └── architecture.md
```

### API Documentation

```bash
# Generate API docs
cd backend
cargo doc --no-deps --open

# Create OpenAPI spec
# Document all endpoints
# Include examples
```

---

## 🌐 Phase 9: Website (Priority: MEDIUM)

### cotton.chat Website

**Pages needed:**
- Home page
- Features
- Download
- Pricing (if applicable)
- Documentation
- Blog
- Community
- About
- Contact
- Privacy Policy
- Terms of Service

**Tech stack:**
- Next.js or Astro
- Tailwind CSS with Cotton theme
- MDX for blog posts
- Vercel/Netlify for hosting

---

## 📢 Phase 10: Marketing (Priority: LOW)

### Pre-Launch

- [ ] Create social media accounts
  - Twitter: @cottonmessenger
  - Mastodon: @cotton@mastodon.social
  - Reddit: r/cottonmessenger
- [ ] Set up email newsletter
- [ ] Create press kit
- [ ] Reach out to tech bloggers
- [ ] Create demo videos
- [ ] Write launch blog post

### Launch

- [ ] Announce on social media
- [ ] Post on Hacker News
- [ ] Post on Reddit
- [ ] Email newsletter
- [ ] Press release
- [ ] Product Hunt launch

### Post-Launch

- [ ] Gather feedback
- [ ] Respond to comments
- [ ] Fix critical bugs
- [ ] Plan next features
- [ ] Regular blog posts

---

## 🔧 Quick Commands

### Development

```bash
# Start all services
docker-compose up -d

# Backend development
cd backend && cargo run

# Web development
cd web && pnpm dev

# Desktop development
cd desktop && pnpm start

# iOS development
cd ios && open ElementX.xcodeproj
```

### Testing

```bash
# Run all tests
./scripts/test-all.sh

# Or individually:
cd backend && cargo test
cd web && pnpm test
cd desktop && pnpm test
```

### Building

```bash
# Build all
./scripts/build-all.sh

# Or individually:
cd backend && cargo build --release
cd web && pnpm build
cd desktop && pnpm build
```

---

## 📋 Checklist

Use this checklist to track progress:

### Phase 1: Visual Assets
- [ ] Logo designed
- [ ] Icons created (all platforms)
- [ ] Splash screens created
- [ ] Promotional graphics created

### Phase 2: Code Updates
- [ ] Backend updated
- [ ] Web client updated
- [ ] Desktop app updated
- [ ] iOS app updated

### Phase 3: Database & API
- [ ] Matrix dependencies removed
- [ ] Database migrated
- [ ] API endpoints updated

### Phase 4: UI Implementation
- [ ] Theme applied
- [ ] Components updated
- [ ] Dark theme working
- [ ] Fonts updated

### Phase 5: Testing
- [ ] All automated tests passing
- [ ] Manual testing complete
- [ ] Platform testing complete

### Phase 6: Deployment
- [ ] Docker images built
- [ ] Server configured
- [ ] Domain configured
- [ ] SSL certificates working

### Phase 7: App Store
- [ ] iOS app submitted
- [ ] Android app submitted (future)

### Phase 8: Documentation
- [ ] User docs complete
- [ ] Admin docs complete
- [ ] API docs complete

### Phase 9: Website
- [ ] Website designed
- [ ] Website deployed
- [ ] Content written

### Phase 10: Marketing
- [ ] Social media set up
- [ ] Launch plan ready
- [ ] Press kit created

---

## 🆘 Need Help?

- 💬 [Community Chat](https://cotton.chat/community)
- 📧 [Email](mailto:dev@cotton.chat)
- 🐛 [GitHub Issues](https://github.com/cotton-messenger/cotton/issues)
- 📖 [Documentation](https://docs.cotton.chat)

---

**Let's build Cotton together!** 💜

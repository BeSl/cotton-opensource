# Contributing to Cotton Messenger 💜

Thank you for your interest in contributing to Cotton! We welcome contributions from everyone.

## Code of Conduct

By participating in this project, you agree to abide by our Code of Conduct. Please read 
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before contributing.

## How Can I Contribute?

### Reporting Bugs

Before creating bug reports, please check existing issues to avoid duplicates. When creating a bug report, include:

- **Clear title and description**
- **Steps to reproduce** the issue
- **Expected behavior** vs actual behavior
- **Screenshots** if applicable
- **Environment details** (OS, browser, app version)

### Suggesting Features

Feature suggestions are welcome! Please:

- **Check existing feature requests** first
- **Describe the feature** clearly
- **Explain the use case** and benefits
- **Consider implementation** complexity

### Pull Requests

1. **Fork the repository** and create your branch from `main`
2. **Follow the coding style** of the project
3. **Write clear commit messages**
4. **Add tests** for new features
5. **Update documentation** as needed
6. **Ensure all tests pass**
7. **Submit your pull request**

## Development Setup

### Backend (Rust)

```bash
cd backend
cargo build
cargo test
cargo run
```

### Web (React/TypeScript)

```bash
cd web
pnpm install
pnpm lint
pnpm test
pnpm dev
```

### Desktop (Electron)

```bash
cd desktop
pnpm install
pnpm start
```

### iOS (Swift)

```bash
cd ios
open ElementX.xcodeproj
# Build and run in Xcode
```

## Coding Standards

### Rust

- Follow [Rust API Guidelines](https://rust-lang.github.io/api-guidelines/)
- Run `cargo fmt` before committing
- Run `cargo clippy` and fix warnings
- Write tests for new functionality

### TypeScript/React

- Use TypeScript strict mode
- Follow React best practices
- Use functional components and hooks
- Write unit tests with Vitest
- Run `pnpm lint` before committing

### Swift

- Follow Swift API Design Guidelines
- Use SwiftUI for UI components
- Write unit tests
- Use SwiftLint for code style

## Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: add voice message support
fix: resolve connection timeout issue
docs: update API documentation
style: format code with prettier
refactor: simplify authentication flow
test: add tests for message encryption
chore: update dependencies
```

## Testing

- Write tests for all new features
- Ensure existing tests pass
- Aim for high code coverage
- Test on multiple platforms

### Running Tests

```bash
# Backend
cd backend && cargo test

# Web
cd web && pnpm test

# Desktop
cd desktop && pnpm test

# iOS
cd ios && xcodebuild test
```

## Documentation

- Update README.md for user-facing changes
- Add inline code comments for complex logic
- Update API documentation
- Create/update guides in `docs/`

## Design System

Follow the Cotton Design System guidelines in [COTTON_DESIGN.md](COTTON_DESIGN.md):

- Use design tokens (CSS variables)
- Follow color palette (purple gradient)
- Maintain consistent spacing
- Support dark theme
- Ensure accessibility

## Review Process

1. **Automated checks** must pass (CI/CD)
2. **Code review** by maintainers
3. **Testing** on multiple platforms
4. **Documentation** review
5. **Merge** when approved

## Community

- 💬 [Community Chat](https://cotton.chat/community)
- 🐛 [Issue Tracker](https://github.com/cotton-messenger/cotton/issues)
- 📧 [Email](mailto:dev@cotton.chat)

## License

By contributing, you agree that your contributions will be licensed under the Apache License 2.0.

---

Thank you for contributing to Cotton! 💜

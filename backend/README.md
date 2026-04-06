# Cotton Messenger 💜

![GitHub License](https://img.shields.io/github/license/cotton-messenger/cotton?style=flat%2Dsquare&color=%234A26BA)
![GitHub Created At](https://img.shields.io/github/created-at/cotton-messenger/cotton?style=flat%2Dsquare&color=%234A26BA)
![GitHub Commit Activity](https://img.shields.io/github/commit-activity/m/cotton-messenger/cotton?style=flat%2Dsquare&link=https%3A%2F%2Fgithub.com%2Fcotton-messenger%2Fcotton%2Fpulse%2Fmonthly&color=%234A26BA)
![Docker Pulls](https://img.shields.io/docker/pulls/cotton/cotton?style=flat%2Dsquare&color=4A26BA)
![GitHub Repo Stars](https://img.shields.io/github/stars/cotton-messenger/cotton?style=flat%2Dsquare&link=https%3A%2F%2Fgithub.com%2Fcotton-messenger%2Fcotton&color=%234A26BA)
[![CI/CD](https://github.com/cotton-messenger/cotton/actions/workflows/main.yml/badge.svg?branch=main&style=flat%2Dsquare)](https://github.com/cotton-messenger/cotton/actions/workflows/main.yml)

<!-- ANCHOR: catchphrase -->

## Modern Cross-Platform Messenger Built in Rust!

<!-- ANCHOR_END: catchphrase -->

<!-- ANCHOR: body -->

[![Documentation](https://img.shields.io/badge/documentation%2D_?color=%234A26BA&style=for-the-badge&logo=mdBook&logoColor=FFFFFF)](https://cotton-messenger.github.io/cotton/)
[![Demo Server](https://img.shields.io/badge/demo%20server%2D_?color=%234A26BA&style=for-the-badge&logo=Cotton&logoColor=FFFFFF)](https://try.cotton.chat)
[![Support Chat](https://img.shields.io/badge/support%20chat%2D_?color=%234A26BA&style=for-the-badge&logo=Cotton&logoColor=FFFFFF)](https://cotton.chat/support)

Cotton is a modern, secure, and fast messenger built entirely in Rust. It provides seamless 
communication across all platforms - web, desktop, iOS, and Android. Cotton focuses on 
privacy, performance, and user experience with end-to-end encryption, real-time messaging, 
voice and video calls, and a beautiful interface.

Cotton is designed to be scalable, low-cost, and enterprise-ready while remaining 
community-driven and open-source.

### Getting Started

- [GitHub Releases](https://github.com/cotton-messenger/cotton/releases)
- [Sourcecode](https://github.com/cotton-messenger/cotton/) `git clone https://github.com/cotton-messenger/cotton.git`
- [DockerHub](https://hub.docker.com/r/cotton/cotton) or `docker pull cotton/cotton:latest`
- [GHCR](https://github.com/cotton-messenger/cotton/pkgs/container/cotton) or `docker pull ghcr.io/cotton-messenger/cotton:latest`
- Static binaries available as [releases](https://github.com/cotton-messenger/cotton/releases) or [build artifacts](https://github.com/cotton-messenger/cotton/actions?query=branch%3Amain).
- Deb and RPM packages available as [releases](https://github.com/cotton-messenger/cotton/releases) or [build artifacts](https://github.com/cotton-messenger/cotton/actions?query=branch%3Amain).
- Arch package available as [cotton](https://aur.archlinux.org/packages/cotton) or [cotton-git](https://aur.archlinux.org/packages/cotton-git).

**1.** [Configure](https://cotton-messenger.github.io/cotton/configuration.html) by
copying and editing the `cotton-example.toml`. The `server_name` and `database_path` must be
configured. **Most users deploy via docker or a distribution package and should follow the
[appropriate guide](https://cotton-messenger.github.io/cotton/deploying.html) instead.**
This is just a summary for the impatient. See the full
[documentation](https://cotton-messenger.github.io/cotton/).

> [!TIP]
> Avoid using a sub-domain for your `server_name`. You can always delegate later with a [`.well-known`](https://matrix-construct.github.io/tuwunel/deploying/root-domain-delegation.html)
> file, but you can never change your `server_name`.

**2.** Setup TLS certificates. Most users enjoy the [Caddy](https://caddyserver.com/) reverse-proxy
which automates their certificate renewal. Advanced users can load their own TLS certificates
using the configuration and Cotton can be deployed without a reverse proxy. Example
`/etc/caddy/Caddyfile` configuration with Cotton Web unzipped to `/var/www/cotton`:
```
cotton.chat, cotton.chat:8448 {
    reverse_proxy localhost:8008
}
app.cotton.chat {
    root * /var/www/cotton/
    file_server
}
```
`caddy reload --config /etc/caddy/Caddyfile`

**3.** Start the server, connect your client and register your username. The first registration is
granted server admin.

> [!TIP]
> Configure a secret `registration_token` and set `allow_registration = true`

 🤗 Did you find this and other documentation helpful? We would love to hear feedback about setting
 up Tuwunel.


### Features

✨ **Cross-Platform** - Web, Desktop (Windows, macOS, Linux), iOS, Android  
🔒 **End-to-End Encryption** - Your messages are private and secure  
⚡ **Real-Time Messaging** - Instant message delivery with WebSocket support  
📞 **Voice & Video Calls** - High-quality calls with WebRTC  
🎨 **Beautiful UI** - Modern interface with purple gradient theme and dark mode  
🚀 **High Performance** - Built in Rust for speed and reliability  
💾 **Self-Hostable** - Run your own Cotton server  
🌐 **Federation Support** - Connect with other Cotton servers (optional)


### Upgrading & Downgrading Cotton

We strive to make moving between versions of Cotton safe and easy. Downgrading Cotton is always
safe but often prevented by a guard. An error will indicate the downgrade is not possible and a
newer version which does not error must be sought.

#### Branches

The main branch is always _reasonably safe_ to run. We understand the propensity for users to simply clone
the main branch to get up and running, and we're obliged to ensure it's always viable. Nevertheless, only
tagged releases are true releases.

#### Container Tracking

> [!IMPORTANT]
> **We strongly advise tracking the `:latest` tag when automatically updating.**

Tracking `:latest` gives us the necessary discretion to keep you on the appropriate stable version.
We discourage tracking the main branch unless frequent restarts are acceptable. Alternatively,
tracking the `:preview` tag provides the latest release-candidate becoming equivalent to `:latest`
after a release. Tracking the `:preview` tag is a worthy alternative to the main branch, with
turbulence limited to release-time.

### Getting Help & Support

- 📖 [Documentation](https://cotton-messenger.github.io/cotton/)
- 💬 [Community Chat](https://cotton.chat/community)
- 🐛 [Issue Tracker](https://github.com/cotton-messenger/cotton/issues)
- 📧 [Email Support](mailto:support@cotton.chat)

## Cotton Messenger 💜

Cotton's mission is to provide **secure, private, and delightful communication** for everyone.
We believe messaging should be fast, beautiful, and respect your privacy.

<!-- ANCHOR_END: body -->

<!-- ANCHOR: footer -->

<!-- ANCHOR_END: footer -->

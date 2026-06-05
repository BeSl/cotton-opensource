<div align="center">

# 🧵 Cotton

**A self-hostable, real-time chat platform — direct messages, group chats, Discord-style servers, threads, reactions, read receipts, presence, file & voice attachments, and voice/video calls.**

[![CI](https://github.com/BeSl/cotton-opensource/actions/workflows/ci.yml/badge.svg)](https://github.com/BeSl/cotton-opensource/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![Backend: Rust](https://img.shields.io/badge/backend-Rust-orange.svg)](https://www.rust-lang.org/)
[![Frontend: React 19](https://img.shields.io/badge/frontend-React_19-61dafb.svg)](https://react.dev/)
[![Desktop: Tauri 2](https://img.shields.io/badge/desktop-Tauri_2-ffc131.svg)](https://tauri.app/)

**[English](#english) · [Русский](#русский)**

</div>

---

## 📸 Screenshots

| Landing | Sign in |
|:---:|:---:|
| ![Cotton landing page](docs/screenshots/01-landing.png) | ![Cotton sign-in screen](docs/screenshots/02-login.png) |
| **Group channel** | **Direct message** |
| ![Group channel with messages and reactions](docs/screenshots/03-app-overview.png) | ![Direct message with read receipts](docs/screenshots/04-direct-message.png) |
| **Profile & appearance settings** | |
| ![Profile and theme settings](docs/screenshots/05-settings.png) | |

> Captured from the running stack (Rust backend + PostgreSQL + Redis + web client) with seeded demo data.

---

## English

### Overview

Cotton is a modern messenger built as a monorepo with a **Rust backend**, a **React web client**, and a **Tauri desktop application**, sharing a common TypeScript domain package. It is designed to be **self-hosted**: you own the data, the server, and the keys.

The backend is an asynchronous [Axum](https://github.com/tokio-rs/axum) service backed by **PostgreSQL** and **Redis**, with a **transactional outbox** that guarantees real-time events are never lost, JWT-based multi-device sessions, Redis-backed rate limiting, and optional [LiveKit](https://livekit.io/) integration for SFU voice/video calls.

### Features

- 💬 **Direct messages, group chats and Discord-style servers** with text & voice channels
- 🧵 **Threads & replies**, ✅ **delivery/read receipts**, 😀 **reactions**, ✍️ **typing indicators**, 🟢 **presence**
- 📎 **Attachments** — images, video, audio, voice notes and files, with **magic-byte content validation**
- 📞 **Voice & video calls** via WebRTC signalling and LiveKit (optional)
- 🔐 **Secure auth** — Argon2 password hashing, JWT access tokens (issuer/audience/nbf validated), hashed refresh tokens, per-device sessions with revocation, audit logging
- ⚡ **Real-time** — WebSocket fanout driven by a transactional outbox over a Redis stream
- 🚦 **Rate limiting** — per-route Redis limiter with an in-memory fallback
- 🩺 **Operable** — `/live`, `/health`, `/ready` probes, OpenTelemetry tracing, structured logs
- 🖥️ **Cross-platform clients** — web (Vite/React) and desktop (Tauri) with i18n (English/Russian)

### Architecture

```
                         ┌──────────────────────────────────────────────┐
   Web client (React) ───┤                                              │
                         │            Rust backend (Axum)               │
 Desktop app (Tauri) ────┤  REST  /api/v1/*      WebSocket  /ws         │
                         │  Auth · Rooms · Messages · Users · Presence  │
                         │  Uploads · LiveKit tokens & webhooks         │
                         └───────┬───────────────┬───────────────┬──────┘
                                 │               │               │
                         ┌───────▼──────┐ ┌──────▼─────┐ ┌───────▼───────┐
                         │ PostgreSQL   │ │   Redis    │ │   LiveKit     │
                         │ (data +      │ │ (rate      │ │  (SFU voice/  │
                         │  outbox)     │ │  limit +   │ │   video,      │
                         │              │ │  events +  │ │   optional)   │
                         │              │ │  presence) │ │               │
                         └──────────────┘ └────────────┘ └───────────────┘
```

**Real-time delivery (transactional outbox).** When a message is created, the row **and** its `MessageCreated` event are written inside the *same* database transaction (`server/src/outbox.rs`). A background dispatcher publishes committed events to a Redis stream (`EVENT_STREAM_NAME`); the subscriber fans them out to the relevant connected WebSocket sessions (`server/src/realtime.rs`, `server/src/ws/mod.rs`). This means an event is delivered **iff** the mutation committed — no lost or phantom notifications.

### Tech stack

| Area | Technologies |
|------|--------------|
| **Backend** | Rust (2021), Axum 0.8, Tokio, SQLx 0.8 (PostgreSQL), Redis, Argon2, jsonwebtoken, livekit-api, tracing + OpenTelemetry, reqwest (rustls) |
| **Web client** | React 19, TypeScript, Vite, Zustand, React Router, framer-motion, livekit-client, Vitest |
| **Desktop** | Tauri 2 (Rust), React 19, Vite, Tailwind CSS 4, emoji-mart, lucide-react |
| **Shared** | `@cotton/chat-core` — TypeScript domain models, API client, realtime & presenters |
| **Infra** | PostgreSQL 16, Redis 7, Docker / Docker Compose, Caddy, LiveKit |

### Repository layout

```
cotton-opensource/
├── server/                # Rust backend (binary: cotton-backend)
│   ├── src/               #   api/ · auth · ws · realtime · outbox · rate_limit · ...
│   ├── migrations/        #   SQL schema (auto-applied on startup)
│   ├── tests/             #   integration tests (self-skip without a DB)
│   └── Dockerfile
├── web-client/            # React + Vite SPA
├── desktop-app/           # Tauri 2 + React desktop app (src-tauri/ = Rust shell)
├── packages/chat-core/    # Shared TypeScript package (@cotton/chat-core)
├── openspec/              # Spec-driven-dev workflow & project context (OpenSpec)
├── docs/screenshots/      # Screenshots used in this README
├── docker-compose.yml     # Production-style stack (Postgres + Redis + backend)
├── docker-compose.dev.yml # One-command local dev stack
├── Caddyfile              # Reverse-proxy + TLS + security headers example
├── api-endpoints.txt      # Full REST/WebSocket reference
└── .github/workflows/     # ci.yml (quality gates) · deploy-simple.yml (VPS deploy)
```

### Prerequisites

- **Rust** (stable toolchain, edition 2021) + Cargo
- **Node.js 22+** and **pnpm 10.33** (`corepack enable` or `npm i -g pnpm@10.33.0`)
- **PostgreSQL 16** and **Redis 7** — or **Docker** + **Docker Compose** to run them for you
- *(Desktop only)* the [Tauri 2 prerequisites](https://tauri.app/start/prerequisites/) for your OS (e.g. WebKitGTK & build tooling on Linux)
- *(Optional)* a **LiveKit** server for voice/video calls

### Quick start (development)

The fastest path uses Docker for the backend dependencies and the backend itself:

```bash
# 1. Start PostgreSQL + Redis + backend (migrations run automatically)
docker compose -f docker-compose.dev.yml up -d --build
#    Backend is now on http://localhost:8008  (GET /health -> {"status":"ok"})

# 2. Run the web client (proxies /api and /ws to the backend)
cd web-client
cp .env.example .env
pnpm install
pnpm dev
#    Open http://localhost:4173

# 3. (optional) Run the desktop app against the same backend
cd ../desktop-app
pnpm install
pnpm tauri:dev
```

**Running the backend without Docker:**

```bash
# Provide a local PostgreSQL and Redis, then:
cd server
cp .env.example .env          # adjust DATABASE_URL / REDIS_URL if needed
cargo run                     # schema migrations are applied on boot
```

### Configuration

The backend is configured entirely through environment variables (see `server/.env.example`). The most important ones:

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `postgres://cotton:cotton@localhost/cotton` | PostgreSQL connection string |
| `REDIS_URL` | `redis://127.0.0.1/` | Redis connection string |
| `PORT` | `8008` | HTTP listen port |
| `APP_ENV` | `development` | `development` relaxes some checks; **anything else requires a real `JWT_SECRET`** |
| `JWT_SECRET` | `change-me-in-production` | **Set a long random secret in production** (boot fails otherwise when `APP_ENV != development`) |
| `JWT_TTL_HOURS` | `168` | Access-token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | `30` | Refresh-token lifetime |
| `AUTH_MIN_PASSWORD_LENGTH` | `10` | Minimum password length on registration |
| `MAX_UPLOAD_SIZE` | `10485760` | Max upload size in bytes (10 MB) |
| `UPLOAD_DIR` | `./uploads` | Where attachments are stored |
| `WS_ALLOWED_ORIGINS` | *(desktop origins)* | Comma-separated CORS/WS origin allowlist; add your web origin in production |
| `*_RATE_LIMIT_*` | see `.env.example` | Per-bucket rate limits (auth, messages, rooms, users, avatar, ws) |
| `LIVEKIT_URL` / `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` | *(empty)* | Enable voice/video; all three required |
| `RUST_LOG` | `info` | Log level |

Clients pick their backend via build-time env (`web-client/.env.example`, `desktop-app/.env.example`): `VITE_API_BASE_URL` for the web client; `VITE_*`/`COTTON_*` profile variables for the desktop app. **Defaults point at `http://127.0.0.1:8008`** — set your real host for production builds.

### Production deployment

**1. Backend (Docker Compose).** Create a git-ignored `.env` next to `docker-compose.yml`:

```env
POSTGRES_PASSWORD=<a strong password>
JWT_SECRET=<openssl rand -hex 32>
WS_ALLOWED_ORIGINS=https://app.your-domain.example
APP_ENV=production
# Optional voice/video:
# LIVEKIT_URL=wss://livekit.your-domain.example
# LIVEKIT_API_KEY=...
# LIVEKIT_API_SECRET=...
```

```bash
docker compose up -d --build      # Postgres + Redis + backend, migrations auto-applied
```

**2. Web client (static SPA).** Build with your API host and serve `dist/` from any static host or reverse proxy:

```bash
cd web-client
VITE_API_BASE_URL=https://api.your-domain.example pnpm build   # outputs to web-client/dist
```

**3. Reverse proxy & TLS.** Put **Caddy** (see `Caddyfile`) or nginx in front of the backend and the SPA to terminate TLS and add security headers (the included Caddyfile sets HSTS, `X-Frame-Options`, `X-Content-Type-Options`, a CSP for the web app, and forwards `X-Forwarded-For`).

> **Note on rate limiting & proxies.** The backend derives the client identity for rate limiting from `X-Forwarded-For`/`X-Real-IP`. Always run it **behind a trusted proxy that overwrites these headers** (the example Caddyfile does, via `header_up X-Forwarded-For {remote_host}`). If the backend is exposed directly, a client can spoof these headers to evade IP-based limits.

**4. Desktop app.** Build installers with your endpoints baked in:

```bash
cd desktop-app
VITE_COTTON_ENV_PROFILE=production \
VITE_API_BASE_URL=https://api.your-domain.example \
pnpm tauri:build
```

**5. Automated VPS deploy (optional).** `.github/workflows/deploy-simple.yml` builds and ships the backend + web client to a server over SSH. It requires repository **secrets**: `COTTON_SERVER_HOST`, `COTTON_SERVER_PORT`, `COTTON_SERVER_USER`, `COTTON_SERVER_PASSWORD`. The PowerShell helpers in `scripts/` read the same values from parameters or `COTTON_SERVER_*` environment variables — **never hardcode credentials**.

### Continuous integration

`.github/workflows/ci.yml` runs on every push to `main` and on pull requests:

- **Backend** — `cargo build` + `cargo test` (with ephemeral PostgreSQL & Redis service containers) as hard gates; `cargo fmt` and `clippy` as informational checks.
- **Dependency audit** — `cargo audit` (informational) to surface known advisories.
- **Web client** — install, type-check + bundle (`pnpm build`), and `vitest` tests.
- **Desktop (frontend)** — install, lint (informational) and type-check + bundle.

### API reference

Base URL `http://<host>:8008`, API prefix `/api/v1`. Authenticated requests use `Authorization: Bearer <jwt>`. A complete list lives in [`api-endpoints.txt`](./api-endpoints.txt); highlights:

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/api/v1/auth/register` · `/login` · `/refresh` · `/logout` | Authentication & sessions |
| `GET/PATCH` | `/api/v1/users/me` | Current-user profile |
| `GET/POST` | `/api/v1/rooms` · `/rooms/direct` | List/create rooms & DMs |
| `GET/POST` | `/api/v1/messages/{room_id}` | Read & send messages (cursor-paginated) |
| `POST` | `/api/v1/messages/{room_id}/attachments` | Upload an attachment (multipart) |
| `POST` | `/api/v1/messages/{room_id}/receipts/{delivered,read}` | Delivery/read receipts |
| `POST` | `/api/v1/livekit/rooms/{room_id}/token` | Issue a scoped LiveKit token |
| `WS` | `/ws?token=<jwt>` | Real-time events (messages, typing, presence, calls, voice) |

State-changing `POST`/`PATCH` endpoints honour an optional `X-Idempotency-Key` header.

### Security

This project has undergone a security review; password hashing (Argon2), JWT validation, parameterized SQL, membership checks on every room operation, signature-verified LiveKit webhooks, upload magic-byte validation, and hardening response headers are all in place. When self-hosting, also keep in mind:

- **Set a strong `JWT_SECRET`** and a strong `POSTGRES_PASSWORD`; never run production with the defaults.
- **Run behind a TLS-terminating, header-sanitising reverse proxy** (see the proxy note above).
- The **desktop app** ships with a Content-Security-Policy (`script-src 'self'`) and an HTTP capability scoped to `http(s)`/`ws(s)` (`src-tauri/tauri.conf.json`, `capabilities/default.json`). Because the backend host is user-configurable, those schemes still allow any host — for a single-tenant hardened build, pin the capability `url`s and CSP `connect-src`/`img-src` to your own domain. (Verify in a real `tauri dev`/`tauri build` run: CSP behaviour cannot be exercised by the headless web build.)
- Tokens are persisted client-side (web `localStorage`, desktop snapshot file). This is convenient but readable by local code — consider OS secure storage for high-threat environments.
- **Rotate any credential that ever lived in git history.** Earlier revisions of the deploy scripts contained a server password; rotate it and any related secrets.

To report a vulnerability, please open a private security advisory rather than a public issue.

### Contributing

1. Fork & branch from `main`.
2. Keep changes focused; match the surrounding style.
3. Ensure `cargo test` (backend) and `pnpm build`/`pnpm test` (clients) pass — CI enforces the build & test gates.
4. Open a pull request describing the change.

**Spec-driven development (OpenSpec).** Non-trivial features are designed spec-first with [OpenSpec](https://github.com/Fission-AI/OpenSpec). The workflow lives in `openspec/` (project context & rules in `openspec/config.yaml`) and is wired into Claude Code via `.claude/commands/opsx/*` and `.claude/skills/`. Start a proposal with the `/opsx:propose` command (or `npx @fission-ai/openspec propose`), get it reviewed, then implement against the agreed spec.

### License

Licensed under the **Apache License 2.0** — see [`LICENSE`](./LICENSE).

---

## Русский

### Обзор

Cotton — это современный мессенджер, построенный как монорепозиторий: **бэкенд на Rust**, **веб-клиент на React** и **десктопное приложение на Tauri** с общим доменным пакетом на TypeScript. Проект рассчитан на **самостоятельный хостинг**: данные, сервер и ключи остаются у вас.

Бэкенд — это асинхронный сервис на [Axum](https://github.com/tokio-rs/axum) поверх **PostgreSQL** и **Redis**, с **транзакционным outbox**, который гарантирует, что события реального времени не теряются, JWT-сессиями для нескольких устройств, ограничением частоты запросов через Redis и опциональной интеграцией с [LiveKit](https://livekit.io/) для голосовых и видеозвонков (SFU).

### Возможности

- 💬 **Личные сообщения, групповые чаты и серверы в стиле Discord** с текстовыми и голосовыми каналами
- 🧵 **Треды и ответы**, ✅ **статусы доставки/прочтения**, 😀 **реакции**, ✍️ **индикаторы набора текста**, 🟢 **статусы присутствия**
- 📎 **Вложения** — изображения, видео, аудио, голосовые заметки и файлы с **проверкой содержимого по сигнатуре (magic bytes)**
- 📞 **Голосовые и видеозвонки** через WebRTC-сигналинг и LiveKit (опционально)
- 🔐 **Безопасная аутентификация** — хеширование паролей Argon2, JWT (с проверкой issuer/audience/nbf), хешированные refresh-токены, сессии по устройствам с отзывом, журнал аудита
- ⚡ **Реальное время** — рассылка по WebSocket на основе транзакционного outbox через Redis stream
- 🚦 **Ограничение частоты** — лимитер на Redis по маршрутам с резервом в памяти
- 🩺 **Эксплуатируемость** — пробы `/live`, `/health`, `/ready`, трассировка OpenTelemetry, структурированные логи
- 🖥️ **Кроссплатформенные клиенты** — веб (Vite/React) и десктоп (Tauri) с локализацией (английский/русский)

### Архитектура

```
                         ┌──────────────────────────────────────────────┐
    Веб-клиент (React) ──┤                                              │
                         │             Бэкенд на Rust (Axum)            │
 Десктоп (Tauri) ────────┤  REST  /api/v1/*      WebSocket  /ws         │
                         │  Auth · Rooms · Messages · Users · Presence  │
                         │  Загрузки · Токены и вебхуки LiveKit         │
                         └───────┬───────────────┬───────────────┬──────┘
                                 │               │               │
                         ┌───────▼──────┐ ┌──────▼─────┐ ┌───────▼───────┐
                         │ PostgreSQL   │ │   Redis    │ │   LiveKit     │
                         │ (данные +    │ │ (лимиты +  │ │ (SFU голос/   │
                         │  outbox)     │ │  события + │ │  видео,       │
                         │              │ │  присут-   │ │  опционально) │
                         │              │ │  ствие)    │ │               │
                         └──────────────┘ └────────────┘ └───────────────┘
```

**Доставка в реальном времени (транзакционный outbox).** При создании сообщения сама запись **и** событие `MessageCreated` записываются в *одной* транзакции БД (`server/src/outbox.rs`). Фоновый диспетчер публикует закоммиченные события в Redis stream (`EVENT_STREAM_NAME`); подписчик рассылает их нужным подключённым WebSocket-сессиям (`server/src/realtime.rs`, `server/src/ws/mod.rs`). Событие доставляется **тогда и только тогда**, когда транзакция зафиксирована — никаких потерянных или «фантомных» уведомлений.

### Технологический стек

| Область | Технологии |
|---------|-----------|
| **Бэкенд** | Rust (2021), Axum 0.8, Tokio, SQLx 0.8 (PostgreSQL), Redis, Argon2, jsonwebtoken, livekit-api, tracing + OpenTelemetry, reqwest (rustls) |
| **Веб-клиент** | React 19, TypeScript, Vite, Zustand, React Router, framer-motion, livekit-client, Vitest |
| **Десктоп** | Tauri 2 (Rust), React 19, Vite, Tailwind CSS 4, emoji-mart, lucide-react |
| **Общий код** | `@cotton/chat-core` — доменные модели, API-клиент, realtime и презентеры на TypeScript |
| **Инфраструктура** | PostgreSQL 16, Redis 7, Docker / Docker Compose, Caddy, LiveKit |

### Структура репозитория

```
cotton-opensource/
├── server/                # Бэкенд на Rust (бинарь: cotton-backend)
│   ├── src/               #   api/ · auth · ws · realtime · outbox · rate_limit · ...
│   ├── migrations/        #   SQL-схема (применяется автоматически при старте)
│   ├── tests/             #   интеграционные тесты (пропускаются без БД)
│   └── Dockerfile
├── web-client/            # SPA на React + Vite
├── desktop-app/           # Десктоп на Tauri 2 + React (src-tauri/ = оболочка на Rust)
├── packages/chat-core/    # Общий пакет на TypeScript (@cotton/chat-core)
├── openspec/              # Процесс разработки от спецификации (OpenSpec)
├── docs/screenshots/      # Скриншоты для этого README
├── docker-compose.yml     # Прод-стек (Postgres + Redis + бэкенд)
├── docker-compose.dev.yml # Локальный dev-стек одной командой
├── Caddyfile              # Пример reverse-proxy + TLS + заголовки безопасности
├── api-endpoints.txt      # Полный справочник REST/WebSocket
└── .github/workflows/     # ci.yml (проверки качества) · deploy-simple.yml (деплой на VPS)
```

### Требования

- **Rust** (стабильный тулчейн, edition 2021) + Cargo
- **Node.js 22+** и **pnpm 10.33** (`corepack enable` или `npm i -g pnpm@10.33.0`)
- **PostgreSQL 16** и **Redis 7** — либо **Docker** + **Docker Compose**, чтобы поднять их автоматически
- *(только для десктопа)* [требования Tauri 2](https://tauri.app/start/prerequisites/) для вашей ОС (например, WebKitGTK и сборочные инструменты на Linux)
- *(опционально)* сервер **LiveKit** для голосовых/видеозвонков

### Быстрый старт (разработка)

Самый быстрый путь — поднять зависимости и сам бэкенд через Docker:

```bash
# 1. Запустить PostgreSQL + Redis + бэкенд (миграции применяются автоматически)
docker compose -f docker-compose.dev.yml up -d --build
#    Бэкенд доступен на http://localhost:8008  (GET /health -> {"status":"ok"})

# 2. Запустить веб-клиент (проксирует /api и /ws на бэкенд)
cd web-client
cp .env.example .env
pnpm install
pnpm dev
#    Откройте http://localhost:4173

# 3. (опционально) Запустить десктоп против того же бэкенда
cd ../desktop-app
pnpm install
pnpm tauri:dev
```

**Запуск бэкенда без Docker:**

```bash
# Поднимите локальные PostgreSQL и Redis, затем:
cd server
cp .env.example .env          # при необходимости поправьте DATABASE_URL / REDIS_URL
cargo run                     # миграции схемы применяются при старте
```

### Конфигурация

Бэкенд настраивается полностью через переменные окружения (см. `server/.env.example`). Самые важные:

| Переменная | По умолчанию | Описание |
|------------|--------------|----------|
| `DATABASE_URL` | `postgres://cotton:cotton@localhost/cotton` | Строка подключения к PostgreSQL |
| `REDIS_URL` | `redis://127.0.0.1/` | Строка подключения к Redis |
| `PORT` | `8008` | Порт HTTP |
| `APP_ENV` | `development` | `development` ослабляет ряд проверок; **для любого другого значения нужен реальный `JWT_SECRET`** |
| `JWT_SECRET` | `change-me-in-production` | **Задайте длинный случайный секрет в проде** (иначе запуск падает при `APP_ENV != development`) |
| `JWT_TTL_HOURS` | `168` | Время жизни access-токена |
| `REFRESH_TOKEN_TTL_DAYS` | `30` | Время жизни refresh-токена |
| `AUTH_MIN_PASSWORD_LENGTH` | `10` | Минимальная длина пароля при регистрации |
| `MAX_UPLOAD_SIZE` | `10485760` | Максимальный размер загрузки в байтах (10 МБ) |
| `UPLOAD_DIR` | `./uploads` | Каталог хранения вложений |
| `WS_ALLOWED_ORIGINS` | *(desktop-origins)* | Список разрешённых источников CORS/WS через запятую; в проде добавьте ваш веб-домен |
| `*_RATE_LIMIT_*` | см. `.env.example` | Лимиты частоты по группам (auth, messages, rooms, users, avatar, ws) |
| `LIVEKIT_URL` / `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` | *(пусто)* | Включают голос/видео; нужны все три |
| `RUST_LOG` | `info` | Уровень логирования |

Клиенты выбирают бэкенд через переменные сборки (`web-client/.env.example`, `desktop-app/.env.example`): `VITE_API_BASE_URL` для веба; профильные переменные `VITE_*`/`COTTON_*` для десктопа. **По умолчанию используется `http://127.0.0.1:8008`** — укажите ваш реальный хост для прод-сборок.

### Развёртывание в продакшене

**1. Бэкенд (Docker Compose).** Создайте игнорируемый git-ом файл `.env` рядом с `docker-compose.yml`:

```env
POSTGRES_PASSWORD=<надёжный пароль>
JWT_SECRET=<openssl rand -hex 32>
WS_ALLOWED_ORIGINS=https://app.your-domain.example
APP_ENV=production
# Опционально голос/видео:
# LIVEKIT_URL=wss://livekit.your-domain.example
# LIVEKIT_API_KEY=...
# LIVEKIT_API_SECRET=...
```

```bash
docker compose up -d --build      # Postgres + Redis + бэкенд, миграции применяются автоматически
```

**2. Веб-клиент (статический SPA).** Соберите с вашим API-хостом и отдавайте `dist/` любым статическим хостингом или reverse-proxy:

```bash
cd web-client
VITE_API_BASE_URL=https://api.your-domain.example pnpm build   # результат в web-client/dist
```

**3. Reverse-proxy и TLS.** Поставьте перед бэкендом и SPA **Caddy** (см. `Caddyfile`) или nginx для терминирования TLS и добавления заголовков безопасности (в примере Caddyfile настроены HSTS, `X-Frame-Options`, `X-Content-Type-Options`, CSP для веб-приложения и проброс `X-Forwarded-For`).

> **Важно о лимитах и прокси.** Бэкенд определяет клиента для ограничения частоты по заголовкам `X-Forwarded-For`/`X-Real-IP`. Всегда запускайте его **за доверенным прокси, который перезаписывает эти заголовки** (пример Caddyfile это делает через `header_up X-Forwarded-For {remote_host}`). Если бэкенд открыт напрямую, клиент может подделать эти заголовки и обойти лимиты по IP.

**4. Десктопное приложение.** Соберите инсталляторы с зашитыми эндпоинтами:

```bash
cd desktop-app
VITE_COTTON_ENV_PROFILE=production \
VITE_API_BASE_URL=https://api.your-domain.example \
pnpm tauri:build
```

**5. Автоматический деплой на VPS (опционально).** `.github/workflows/deploy-simple.yml` собирает и доставляет бэкенд и веб-клиент на сервер по SSH. Требуются **секреты** репозитория: `COTTON_SERVER_HOST`, `COTTON_SERVER_PORT`, `COTTON_SERVER_USER`, `COTTON_SERVER_PASSWORD`. PowerShell-скрипты в `scripts/` читают те же значения из параметров или переменных окружения `COTTON_SERVER_*` — **никогда не зашивайте учётные данные в код**.

### Непрерывная интеграция

`.github/workflows/ci.yml` запускается при каждом push в `main` и на pull request:

- **Бэкенд** — `cargo build` + `cargo test` (с временными контейнерами PostgreSQL и Redis) как обязательные проверки; `cargo fmt` и `clippy` — информационные.
- **Аудит зависимостей** — `cargo audit` (информационно) для выявления известных уязвимостей.
- **Веб-клиент** — установка, проверка типов + сборка (`pnpm build`), тесты `vitest`.
- **Десктоп (фронтенд)** — установка, линт (информационно), проверка типов + сборка.

### Справочник API

Базовый URL `http://<host>:8008`, префикс API `/api/v1`. Аутентифицированные запросы используют `Authorization: Bearer <jwt>`. Полный список — в [`api-endpoints.txt`](./api-endpoints.txt); основное:

| Метод | Путь | Назначение |
|-------|------|-----------|
| `POST` | `/api/v1/auth/register` · `/login` · `/refresh` · `/logout` | Аутентификация и сессии |
| `GET/PATCH` | `/api/v1/users/me` | Профиль текущего пользователя |
| `GET/POST` | `/api/v1/rooms` · `/rooms/direct` | Список/создание комнат и ЛС |
| `GET/POST` | `/api/v1/messages/{room_id}` | Чтение и отправка сообщений (курсорная пагинация) |
| `POST` | `/api/v1/messages/{room_id}/attachments` | Загрузка вложения (multipart) |
| `POST` | `/api/v1/messages/{room_id}/receipts/{delivered,read}` | Статусы доставки/прочтения |
| `POST` | `/api/v1/livekit/rooms/{room_id}/token` | Выдача ограниченного токена LiveKit |
| `WS` | `/ws?token=<jwt>` | События реального времени (сообщения, набор текста, присутствие, звонки, голос) |

Изменяющие `POST`/`PATCH` эндпоинты поддерживают необязательный заголовок `X-Idempotency-Key`.

### Безопасность

Проект прошёл аудит безопасности; хеширование паролей (Argon2), проверка JWT, параметризованный SQL, проверка членства в комнате на каждой операции, проверка подписи вебхуков LiveKit, валидация загрузок по сигнатуре и защитные HTTP-заголовки — всё это реализовано. При самостоятельном хостинге также учитывайте:

- **Задайте надёжные `JWT_SECRET` и `POSTGRES_PASSWORD`**; никогда не запускайте прод со значениями по умолчанию.
- **Работайте за reverse-proxy с TLS и санитизацией заголовков** (см. примечание о прокси выше).
- **Десктоп** поставляется с Content-Security-Policy (`script-src 'self'`) и HTTP-разрешением, суженным до схем `http(s)`/`ws(s)` (`src-tauri/tauri.conf.json`, `capabilities/default.json`). Поскольку хост бэкенда задаётся пользователем, эти схемы всё ещё допускают любой хост — для одно-арендной защищённой сборки закрепите `url` в capability и `connect-src`/`img-src` в CSP на свой домен. (Проверьте в реальном `tauri dev`/`tauri build`: поведение CSP нельзя проверить headless-сборкой веба.)
- Токены сохраняются на стороне клиента (веб — `localStorage`, десктоп — файл снапшота). Это удобно, но доступно локальному коду — для сред с высокими требованиями рассмотрите системное защищённое хранилище.
- **Меняйте любой секрет, когда-либо попадавший в историю git.** Ранние версии скриптов деплоя содержали пароль сервера; смените его и связанные секреты.

Об уязвимостях сообщайте, пожалуйста, через приватный security advisory, а не публичный issue.

### Участие в разработке

1. Сделайте форк и ветку от `main`.
2. Держите изменения сфокусированными; следуйте стилю окружающего кода.
3. Убедитесь, что проходят `cargo test` (бэкенд) и `pnpm build`/`pnpm test` (клиенты) — CI проверяет сборку и тесты.
4. Откройте pull request с описанием изменения.

**Разработка от спецификации (OpenSpec).** Нетривиальные фичи проектируются «сначала спецификация» с помощью [OpenSpec](https://github.com/Fission-AI/OpenSpec). Рабочий процесс живёт в `openspec/` (контекст проекта и правила — в `openspec/config.yaml`) и интегрирован с Claude Code через `.claude/commands/opsx/*` и `.claude/skills/`. Начните предложение командой `/opsx:propose` (или `npx @fission-ai/openspec propose`), пройдите ревью, затем реализуйте по согласованной спецификации.

### Лицензия

Распространяется под **Apache License 2.0** — см. [`LICENSE`](./LICENSE).

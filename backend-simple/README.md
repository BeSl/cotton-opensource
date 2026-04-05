# Cotton Backend (Simplified)

Упрощенная версия бэкенда Cotton без федеративности и сложных функций.

## Особенности

- ✅ Регистрация и аутентификация пользователей (JWT)
- ✅ Создание комнат и управление ими
- ✅ Отправка и получение сообщений
- ✅ WebSocket поддержка для real-time
- ✅ PostgreSQL база данных
- ❌ Нет федеративности (Matrix protocol)
- ❌ Нет сложных функций (E2EE, VoIP, и т.д.)

## Быстрый старт

### Требования

- Rust 1.70+
- PostgreSQL 14+

### Установка

1. Клонируйте репозиторий
2. Создайте базу данных:
```bash
createdb cotton
```

3. Скопируйте `.env.example` в `.env` и настройте:
```bash
cp .env.example .env
```

4. Запустите сервер:
```bash
cargo run --release
```

Сервер запустится на `http://localhost:8008`

## API Endpoints

### Аутентификация

- `POST /api/v1/auth/register` - Регистрация
- `POST /api/v1/auth/login` - Вход

### Пользователи

- `GET /api/v1/users/me` - Текущий пользователь
- `GET /api/v1/users/:id` - Получить пользователя

### Комнаты

- `POST /api/v1/rooms` - Создать комнату
- `GET /api/v1/rooms` - Список комнат
- `GET /api/v1/rooms/:id` - Получить комнату
- `POST /api/v1/rooms/:id/join` - Присоединиться к комнате

### Сообщения

- `POST /api/v1/messages/:room_id` - Отправить сообщение
- `GET /api/v1/messages/:room_id` - Получить сообщения

### WebSocket

- `WS /ws` - WebSocket соединение

## Примеры использования

### Регистрация
```bash
curl -X POST http://localhost:8008/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "alice",
    "email": "alice@example.com",
    "password": "secure_password",
    "display_name": "Alice"
  }'
```

### Вход
```bash
curl -X POST http://localhost:8008/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "username": "alice",
    "password": "secure_password"
  }'
```

### Создание комнаты
```bash
curl -X POST http://localhost:8008/api/v1/rooms \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "name": "General",
    "topic": "General discussion",
    "is_direct": false
  }'
```

### Отправка сообщения
```bash
curl -X POST http://localhost:8008/api/v1/messages/ROOM_ID \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "content": "Hello, world!",
    "message_type": "text"
  }'
```

## Структура проекта

```
backend-simple/
├── src/
│   ├── main.rs          # Точка входа
│   ├── config.rs        # Конфигурация
│   ├── db.rs            # База данных
│   ├── error.rs         # Обработка ошибок
│   ├── models.rs        # Модели данных
│   ├── auth.rs          # Аутентификация
│   ├── api/             # API endpoints
│   │   ├── mod.rs
│   │   ├── auth.rs
│   │   ├── rooms.rs
│   │   ├── messages.rs
│   │   └── users.rs
│   └── ws/              # WebSocket
│       └── mod.rs
├── Cargo.toml
├── .env.example
└── README.md
```

## Лицензия

Apache-2.0

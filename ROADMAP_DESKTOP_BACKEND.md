# Desktop + Backend Roadmap

## Scale

- `S` — small: до 0.5-1 дня
- `M` — medium: 1-3 дня
- `L` — large: 3-7 дней
- `XL` — very large: 1-2+ недели

## Iteration 1: Quick Wins

### 1. Runtime environment profiles
- Area: `desktop`
- Complexity: `S`
- Value: high
- Why:
  Убрать зависимость от случайных env-значений и жёстких URL, разделить `dev/stage/prod`.
- Notes:
  Нужен единый resolver для API/WS/LiveKit endpoints.

### 2. Registration/login validation hardening
- Area: `backend`
- Complexity: `S`
- Value: medium
- Why:
  Добить форматную валидацию email, username policy и нормализацию edge-cases.
- Notes:
  Желательно покрыть unit tests.

## Iteration 2: Stability

### 3. Outgoing message retry queue
- Area: `desktop`
- Complexity: `L`
- Value: very high
- Why:
  Сообщения не должны теряться при кратком обрыве сети или reconnect.
- Notes:
  Нужны pending messages, retry/backoff, reconciliation после подтверждения сервера.

### 4. Better realtime reconnect policy
- Area: `desktop`
- Complexity: `M`
- Value: high
- Why:
  Сейчас reconnect рабочий, но базовый. Нужны jitter, max backoff и явные статусы причин деградации.
- Notes:
  Разделить `offline`, `ws_closed`, `auth_expired`, `backend_unreachable`.

### 5. Full integration test stack
- Area: `backend`
- Complexity: `L`
- Value: very high
- Why:
  Ключевые integration tests сейчас зависят от внешнего Postgres/Redis и часто будут пропускаться.
- Notes:
  Лучший путь: testcontainers/dev services для CI.

## Iteration 3: Security

### 6. Upload scanning pipeline
- Area: `backend`
- Complexity: `XL`
- Value: very high
- Why:
  MIME/signature checks полезны, но этого мало для production-grade uploads.
- Notes:
  Нужны quarantine, async scan, result state, rejection flow.

### 7. Per-user and per-room upload quotas
- Area: `backend`
- Complexity: `M`
- Value: high
- Why:
  Это защита от abuse и предсказуемость расходов на storage/traffic.
- Notes:
  Добавить hourly/daily limits и admin override.

### 8. Session anomaly detection
- Area: `backend`
- Complexity: `M`
- Value: medium
- Why:
  Полезно видеть suspicious refresh/login activity и массовые ошибки авторизации.
- Notes:
  Начать с audit + metrics, без авто-блокировок.

### 9. Safer link handling
- Area: `desktop` + `backend`
- Complexity: `L`
- Value: medium
- Why:
  В мессенджере часто открывают ссылки. Нужны preview policy, allowlist/denylist и безопасное открытие.
- Notes:
  Если делать preview, лучше через backend proxy, а не прямым клиентским fetch.

## Iteration 4: Product Features

### 10. Pinned messages
- Area: `desktop` + `backend`
- Complexity: `M`
- Value: high
- Why:
  Одна из самых полезных прикладных фич для рабочих чатов.

### 11. Message reactions
- Area: `desktop` + `backend`
- Complexity: `L`
- Value: high
- Why:
  Даёт лёгкое взаимодействие без лишнего шума в канале.

### 12. Scheduled send / reminders
- Area: `desktop` + `backend`
- Complexity: `L`
- Value: medium
- Why:
  Полезно для async-команд и personal workflows.

### 13. Notification rules per chat
- Area: `desktop` + `backend`
- Complexity: `M`
- Value: high
- Why:
  Мессенджер быстро становится шумным без mute/priority настроек.

## Recommended Order

1. `S/M`: env profiles, validation hardening, better reconnect
2. `M/L`: retry queue, integration test stack
3. `L/XL`: upload scanning, quotas
4. `M/L`: pinned messages, reactions, notification rules

## Best Next Step

Если брать один следующий блок с максимальной отдачей, я бы делал так:

1. Outgoing message retry queue
2. Better realtime reconnect policy
3. Runtime environment profiles
4. Integration test stack for Postgres/Redis

Это даст самый заметный прирост по надёжности без расползания проекта в слишком большую продуктовую ветку.

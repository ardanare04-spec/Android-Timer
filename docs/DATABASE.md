# Database Documentation
# Android Billing Timer Controller

## Overview

PostgreSQL 16 digunakan sebagai database utama. Semua waktu disimpan dalam format TIMESTAMPTZ (UTC).
UUID digunakan sebagai primary key pada semua tabel.

---

## Entity Relationship Diagram

```
sites ──< users
sites ──< devices
sites ──< packages
sites ──< sessions
sites ──< audit_logs
sites ──< system_settings
sites ──< cloud_sync_state

devices ──< sessions
devices ──< commands
devices ──< device_events
devices ──1 device_settings
devices ──< command_deduplication

users ──< sessions
users ──< commands
users ──< audit_logs
users ──< refresh_tokens

packages ──< sessions
sessions ──< commands
```

## Tables

### `sites`
Multi-branch location support.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID PK | Primary key |
| name | VARCHAR(100) | Site name |
| code | VARCHAR(20) UNIQUE | Short code (e.g. MAIN) |
| address | TEXT | Physical address |
| phone | VARCHAR(20) | Contact number |
| is_active | BOOLEAN | Active flag |
| metadata | JSONB | Extra data |
| created_at | TIMESTAMPTZ | Created timestamp |
| updated_at | TIMESTAMPTZ | Updated timestamp |

### `users`
Admin, Cashier, Operator accounts.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID PK | Primary key |
| site_id | UUID FK → sites | Site membership |
| username | VARCHAR(50) UNIQUE | Login username |
| email | VARCHAR(100) UNIQUE | Email |
| password_hash | TEXT | Argon2id hash |
| role | ENUM | ADMIN/CASHIER/OPERATOR |
| full_name | VARCHAR(100) | Display name |
| is_active | BOOLEAN | Active flag |
| last_login_at | TIMESTAMPTZ | Last login time |
| metadata | JSONB | Extra data |

> **Security**: Password stored as Argon2id hash. Never stored plaintext.

### `refresh_tokens`
JWT refresh token rotation.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID PK | Primary key |
| user_id | UUID FK → users | Owner |
| token_hash | TEXT UNIQUE | Argon2id hash of token |
| is_revoked | BOOLEAN | Revocation flag |
| expires_at | TIMESTAMPTZ | Expiry time |
| revoked_at | TIMESTAMPTZ | When revoked |

### `devices`
Android TV Box registrations.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID PK | Primary key |
| site_id | UUID FK → sites | Site |
| device_uuid | VARCHAR(36) UNIQUE | Android-generated UUID |
| device_secret | TEXT | Hashed device secret |
| name | VARCHAR(100) | Display name |
| status | ENUM | PENDING/ACTIVE/INACTIVE/BANNED |
| pairing_code | VARCHAR(10) UNIQUE | 6-char pairing code |
| pairing_expires_at | TIMESTAMPTZ | Pairing code expiry |
| android_version | VARCHAR(10) | e.g. "11" |
| sdk_version | INT | e.g. 30 |
| manufacturer | VARCHAR(50) | e.g. "Tanix" |
| model | VARCHAR(50) | e.g. "TX6" |
| app_version | VARCHAR(20) | Agent app version |
| overlay_supported | BOOLEAN | SystemAlertWindow supported |
| overlay_permission_granted | BOOLEAN | Permission status |
| sleep_supported | BOOLEAN | Sleep mode available |
| boot_receiver_supported | BOOLEAN | BootReceiver works |
| foreground_service_active | BOOLEAN | FG service running |
| device_owner_active | BOOLEAN | Device owner mode |
| ip_address | VARCHAR(45) | Last known IP |
| last_seen_at | TIMESTAMPTZ | Last heartbeat |
| is_online | BOOLEAN | Current online status |
| current_overlay_mode | ENUM | NORMAL/BLACK_SCREEN/SLEEP |
| default_lock_mode | ENUM | Default when session expires |

### `packages`
Duration packages for sessions.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID PK | Primary key |
| site_id | UUID FK → sites | Site |
| name | VARCHAR(100) | Package name (e.g. "1 Jam") |
| duration_seconds | INT | Duration in seconds |
| description | TEXT | Optional description |
| is_active | BOOLEAN | Available for use |
| sort_order | INT | Display order |

### `sessions`
Timer sessions — the core table.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID PK | Primary key |
| site_id | UUID FK → sites | Site |
| device_id | UUID FK → devices | Target device |
| user_id | UUID FK → users | Operator who started |
| package_id | UUID FK → packages | Package used (nullable) |
| status | ENUM | ACTIVE/PAUSED/EXPIRED/STOPPED/PENDING |
| started_at | TIMESTAMPTZ | Server-authoritative start time |
| paused_at | TIMESTAMPTZ | When paused |
| resumed_at | TIMESTAMPTZ | When last resumed |
| stopped_at | TIMESTAMPTZ | When stopped |
| expired_at | TIMESTAMPTZ | When naturally expired |
| expires_at | TIMESTAMPTZ | Calculated expiry time |
| duration_seconds | INT | Original duration |
| remaining_seconds | INT | Remaining when paused |
| extended_seconds | INT | Total time added |
| idempotency_key | VARCHAR(100) UNIQUE | Dedup key |
| lock_mode | ENUM | Lock behavior on expiry |
| locked_at | TIMESTAMPTZ | When device was locked |

**Constraint**: One active session per device enforced by `@@unique([deviceId, status])` partial (only for ACTIVE/PAUSED states via application logic).

### `commands`
MQTT command queue with delivery tracking.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID PK | Primary key |
| command_type | ENUM | START_SESSION, PAUSE_SESSION, etc. |
| status | ENUM | PENDING/SENT/ACKNOWLEDGED/EXECUTED/FAILED/EXPIRED |
| idempotency_key | VARCHAR(100) UNIQUE | Prevent duplicate execution |
| payload | JSONB | Command data |
| expires_at | TIMESTAMPTZ | Command expiry (5 min default) |
| retry_count | INT | Delivery retry count |

### `command_deduplication`
Per-device idempotency table to prevent double execution.

| Column | Type | Description |
|--------|------|-------------|
| device_id | UUID FK | Target device |
| idempotency_key | VARCHAR(100) | Unique key |
| command_type | VARCHAR(50) | Command type |
| executed_at | TIMESTAMPTZ | Execution time |
| expires_at | TIMESTAMPTZ | Record expiry |

**Unique constraint**: `(device_id, idempotency_key)`

### `device_events`
Append-only event log from Android devices.

| Column | Type | Description |
|--------|------|-------------|
| event_type | ENUM | CONNECTED, HEARTBEAT, SESSION_STARTED, etc. |
| payload | JSONB | Event data |
| occurred_at | TIMESTAMPTZ | Event timestamp |

### `audit_logs`
Full audit trail for admin/cashier actions.

| Column | Type | Description |
|--------|------|-------------|
| action | VARCHAR(100) | Action name |
| resource | VARCHAR(50) | Resource type |
| resource_id | VARCHAR(36) | Resource ID |
| old_data | JSONB | Before state |
| new_data | JSONB | After state |
| ip_address | VARCHAR(45) | Client IP |
| user_agent | TEXT | Client user agent |

### `cloud_sync_state`
Prepared for future cloud integration.

| Column | Type | Description |
|--------|------|-------------|
| resource | VARCHAR(50) | Resource type |
| resource_id | VARCHAR(36) | Resource ID |
| sync_status | VARCHAR(20) | PENDING/SYNCED/ERROR |
| local_checksum | VARCHAR(64) | SHA256 of local data |
| cloud_checksum | VARCHAR(64) | SHA256 from cloud |

## Index Strategy

All foreign key columns are indexed. Additional indexes:
- `sessions(status)` — fast active session lookup
- `sessions(expires_at)` — timer expiry scheduler
- `devices(is_online)` — dashboard overview
- `commands(device_id, status)` — pending command delivery
- `audit_logs(created_at)` — time-based audit queries
- `device_events(occurred_at)` — recent event queries

## Migration Commands

```bash
# Generate new migration
npx prisma migrate dev --name <migration-name>

# Apply to production
npx prisma migrate deploy

# Reset and re-seed (DEV ONLY)
npx prisma migrate reset

# View migration status
npx prisma migrate status
```

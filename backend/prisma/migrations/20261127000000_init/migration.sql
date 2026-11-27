-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'CASHIER', 'OPERATOR');

-- CreateEnum
CREATE TYPE "DeviceStatus" AS ENUM ('PENDING', 'ACTIVE', 'INACTIVE', 'BANNED');

-- CreateEnum
CREATE TYPE "OverlayMode" AS ENUM ('NORMAL', 'BLACK_SCREEN', 'SLEEP');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('ACTIVE', 'PAUSED', 'EXPIRED', 'STOPPED', 'PENDING');

-- CreateEnum
CREATE TYPE "CommandType" AS ENUM ('START_SESSION', 'PAUSE_SESSION', 'RESUME_SESSION', 'EXTEND_SESSION', 'STOP_SESSION', 'LOCK_SCREEN', 'UNLOCK_SCREEN', 'SET_LOCK_MODE', 'SYNC_SESSION', 'PING', 'REBOOT', 'UPDATE_CONFIG');

-- CreateEnum
CREATE TYPE "CommandStatus" AS ENUM ('PENDING', 'SENT', 'ACKNOWLEDGED', 'EXECUTED', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "DeviceEventType" AS ENUM ('CONNECTED', 'DISCONNECTED', 'HEARTBEAT', 'SESSION_STARTED', 'SESSION_PAUSED', 'SESSION_RESUMED', 'SESSION_EXPIRED', 'SESSION_STOPPED', 'OVERLAY_SHOWN', 'OVERLAY_HIDDEN', 'OVERLAY_FAILED', 'PERMISSION_GRANTED', 'PERMISSION_DENIED', 'REBOOT_DETECTED', 'SYNC_COMPLETED', 'SYNC_FAILED', 'CAPABILITY_REPORT', 'ERROR');

-- CreateTable
CREATE TABLE "sites" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "address" TEXT,
    "phone" VARCHAR(20),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "sites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "username" VARCHAR(50) NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'CASHIER',
    "full_name" VARCHAR(100) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMPTZ,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "is_revoked" BOOLEAN NOT NULL DEFAULT false,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "devices" (
    "id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "device_uuid" VARCHAR(36) NOT NULL,
    "device_secret" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "status" "DeviceStatus" NOT NULL DEFAULT 'PENDING',
    "pairing_code" VARCHAR(10),
    "pairing_expires_at" TIMESTAMPTZ,
    "android_version" VARCHAR(10),
    "sdk_version" INTEGER,
    "manufacturer" VARCHAR(50),
    "model" VARCHAR(50),
    "app_version" VARCHAR(20),
    "overlay_supported" BOOLEAN NOT NULL DEFAULT false,
    "overlay_permission_granted" BOOLEAN NOT NULL DEFAULT false,
    "sleep_supported" BOOLEAN NOT NULL DEFAULT false,
    "boot_receiver_supported" BOOLEAN NOT NULL DEFAULT false,
    "foreground_service_active" BOOLEAN NOT NULL DEFAULT false,
    "device_owner_active" BOOLEAN NOT NULL DEFAULT false,
    "ip_address" VARCHAR(45),
    "last_seen_at" TIMESTAMPTZ,
    "is_online" BOOLEAN NOT NULL DEFAULT false,
    "current_overlay_mode" "OverlayMode" NOT NULL DEFAULT 'NORMAL',
    "default_lock_mode" "OverlayMode" NOT NULL DEFAULT 'BLACK_SCREEN',
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "packages" (
    "id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "duration_seconds" INTEGER NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "package_id" UUID,
    "status" "SessionStatus" NOT NULL DEFAULT 'PENDING',
    "started_at" TIMESTAMPTZ,
    "paused_at" TIMESTAMPTZ,
    "resumed_at" TIMESTAMPTZ,
    "stopped_at" TIMESTAMPTZ,
    "expired_at" TIMESTAMPTZ,
    "expires_at" TIMESTAMPTZ,
    "duration_seconds" INTEGER NOT NULL,
    "remaining_seconds" INTEGER,
    "extended_seconds" INTEGER NOT NULL DEFAULT 0,
    "idempotency_key" VARCHAR(100) NOT NULL,
    "lock_mode" "OverlayMode" NOT NULL DEFAULT 'BLACK_SCREEN',
    "locked_at" TIMESTAMPTZ,
    "metadata" JSONB,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commands" (
    "id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "session_id" UUID,
    "user_id" UUID,
    "command_type" "CommandType" NOT NULL,
    "status" "CommandStatus" NOT NULL DEFAULT 'PENDING',
    "idempotency_key" VARCHAR(100) NOT NULL,
    "payload" JSONB NOT NULL,
    "sent_at" TIMESTAMPTZ,
    "acknowledged_at" TIMESTAMPTZ,
    "executed_at" TIMESTAMPTZ,
    "failed_at" TIMESTAMPTZ,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "error_message" TEXT,
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "commands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "command_deduplication" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "idempotency_key" VARCHAR(100) NOT NULL,
    "command_type" VARCHAR(50) NOT NULL,
    "executed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "command_deduplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "device_events" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "event_type" "DeviceEventType" NOT NULL,
    "payload" JSONB,
    "occurred_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "device_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "device_settings" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "default_lock_mode" "OverlayMode" NOT NULL DEFAULT 'BLACK_SCREEN',
    "heartbeat_interval" INTEGER NOT NULL DEFAULT 30,
    "offline_threshold" INTEGER NOT NULL DEFAULT 90,
    "auto_lock_on_expiry" BOOLEAN NOT NULL DEFAULT true,
    "extra_config" JSONB,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "device_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_settings" (
    "id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "value" JSONB NOT NULL,
    "description" TEXT,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "site_id" UUID,
    "user_id" UUID,
    "action" VARCHAR(100) NOT NULL,
    "resource" VARCHAR(50) NOT NULL,
    "resource_id" VARCHAR(36),
    "old_data" JSONB,
    "new_data" JSONB,
    "ip_address" VARCHAR(45),
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cloud_sync_state" (
    "id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "resource" VARCHAR(50) NOT NULL,
    "resource_id" VARCHAR(36) NOT NULL,
    "last_synced_at" TIMESTAMPTZ,
    "sync_status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "sync_error" TEXT,
    "local_checksum" VARCHAR(64),
    "cloud_checksum" VARCHAR(64),
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "cloud_sync_state_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sites_code_key" ON "sites"("code");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_site_id_idx" ON "users"("site_id");

-- CreateIndex
CREATE INDEX "users_username_idx" ON "users"("username");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_token_hash_idx" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "devices_device_uuid_key" ON "devices"("device_uuid");

-- CreateIndex
CREATE UNIQUE INDEX "devices_pairing_code_key" ON "devices"("pairing_code");

-- CreateIndex
CREATE INDEX "devices_site_id_idx" ON "devices"("site_id");

-- CreateIndex
CREATE INDEX "devices_device_uuid_idx" ON "devices"("device_uuid");

-- CreateIndex
CREATE INDEX "devices_status_idx" ON "devices"("status");

-- CreateIndex
CREATE INDEX "devices_is_online_idx" ON "devices"("is_online");

-- CreateIndex
CREATE INDEX "packages_site_id_idx" ON "packages"("site_id");

-- CreateIndex
CREATE INDEX "packages_is_active_idx" ON "packages"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_idempotency_key_key" ON "sessions"("idempotency_key");

-- CreateIndex
CREATE INDEX "sessions_site_id_idx" ON "sessions"("site_id");

-- CreateIndex
CREATE INDEX "sessions_device_id_idx" ON "sessions"("device_id");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_status_idx" ON "sessions"("status");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_device_id_status_key" ON "sessions"("device_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "commands_idempotency_key_key" ON "commands"("idempotency_key");

-- CreateIndex
CREATE INDEX "commands_device_id_status_idx" ON "commands"("device_id", "status");

-- CreateIndex
CREATE INDEX "commands_site_id_idx" ON "commands"("site_id");

-- CreateIndex
CREATE INDEX "commands_expires_at_idx" ON "commands"("expires_at");

-- CreateIndex
CREATE INDEX "commands_idempotency_key_idx" ON "commands"("idempotency_key");

-- CreateIndex
CREATE INDEX "command_deduplication_expires_at_idx" ON "command_deduplication"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "command_deduplication_device_id_idempotency_key_key" ON "command_deduplication"("device_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "device_events_device_id_idx" ON "device_events"("device_id");

-- CreateIndex
CREATE INDEX "device_events_event_type_idx" ON "device_events"("event_type");

-- CreateIndex
CREATE INDEX "device_events_occurred_at_idx" ON "device_events"("occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "device_settings_device_id_key" ON "device_settings"("device_id");

-- CreateIndex
CREATE INDEX "system_settings_site_id_idx" ON "system_settings"("site_id");

-- CreateIndex
CREATE UNIQUE INDEX "system_settings_site_id_key_key" ON "system_settings"("site_id", "key");

-- CreateIndex
CREATE INDEX "audit_logs_site_id_idx" ON "audit_logs"("site_id");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_idx" ON "audit_logs"("user_id");

-- CreateIndex
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");

-- CreateIndex
CREATE INDEX "audit_logs_resource_idx" ON "audit_logs"("resource");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "cloud_sync_state_site_id_idx" ON "cloud_sync_state"("site_id");

-- CreateIndex
CREATE INDEX "cloud_sync_state_sync_status_idx" ON "cloud_sync_state"("sync_status");

-- CreateIndex
CREATE UNIQUE INDEX "cloud_sync_state_site_id_resource_resource_id_key" ON "cloud_sync_state"("site_id", "resource", "resource_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devices" ADD CONSTRAINT "devices_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "packages" ADD CONSTRAINT "packages_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_package_id_fkey" FOREIGN KEY ("package_id") REFERENCES "packages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commands" ADD CONSTRAINT "commands_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commands" ADD CONSTRAINT "commands_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commands" ADD CONSTRAINT "commands_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commands" ADD CONSTRAINT "commands_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "command_deduplication" ADD CONSTRAINT "command_deduplication_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "device_events" ADD CONSTRAINT "device_events_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "device_settings" ADD CONSTRAINT "device_settings_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cloud_sync_state" ADD CONSTRAINT "cloud_sync_state_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


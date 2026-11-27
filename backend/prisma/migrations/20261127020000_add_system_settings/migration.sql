-- Migration: add_system_settings
-- Creates system_settings table for per-site configurable values (e.g. banner config)

CREATE TABLE "system_settings" (
  "id"          UUID        NOT NULL DEFAULT gen_random_uuid(),
  "site_id"     UUID        NOT NULL,
  "key"         VARCHAR(100) NOT NULL,
  "value"       JSONB       NOT NULL,
  "description" TEXT,
  "updated_at"  TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "system_settings_site_id_key_key" UNIQUE ("site_id", "key"),
  CONSTRAINT "system_settings_site_id_fkey" FOREIGN KEY ("site_id")
    REFERENCES "sites" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "system_settings_site_id_idx" ON "system_settings" ("site_id");

'use client';

import React from 'react';
import { Card } from '@/components/ui/primitives';

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-neutral-400">Konfigurasi global Windows Local Server & Cloud Sync</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="p-5 space-y-2">
          <h2 className="font-semibold">Timer & Heartbeat Policy</h2>
          <p className="text-xs text-neutral-400">
            Heartbeat Interval: 30 detik • Offline Threshold: 90 detik • Server-authoritative UTC.
          </p>
        </Card>
        <Card className="p-5 space-y-2">
          <h2 className="font-semibold">Cloud Integration (Phase 6 Ready)</h2>
          <p className="text-xs text-neutral-400">
            Local Server tetap menjadi otoritas operasional. Sinkronisasi cloud bersifat opsional via koneksi outbound terenkripsi.
          </p>
        </Card>
      </div>
    </div>
  );
}

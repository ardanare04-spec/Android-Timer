'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { Device } from '@/lib/types';
import { Badge, Card } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';

interface DiagnosticsResponse {
  device: Device;
  recentEvents: Array<{
    id: string;
    eventType: string;
    payload: Record<string, unknown> | null;
    occurredAt: string;
  }>;
}

export default function DeviceDiagnosticsPage() {
  const [selectedId, setSelectedId] = useState<string>('');

  const { data: devices = [] } = useQuery({
    queryKey: ['devices'],
    queryFn: () => apiFetch<Device[]>('/api/v1/devices'),
  });

  const targetId = selectedId || devices[0]?.id || '';

  const { data: diag } = useQuery({
    queryKey: ['device-diagnostics', targetId],
    queryFn: () => apiFetch<DiagnosticsResponse>(`/api/v1/devices/${targetId}/diagnostics`),
    enabled: !!targetId,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Device Diagnostics</h1>
          <p className="text-sm text-neutral-400">Capability Profile & Event Log dari Android Agent</p>
        </div>

        <select
          value={targetId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="h-9 rounded-lg border border-border bg-card px-3 text-sm text-white"
        >
          {devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.isOnline ? 'Online' : 'Offline'})
            </option>
          ))}
        </select>
      </div>

      {diag ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="p-5 space-y-3">
            <h2 className="text-base font-semibold">Compatibility Profile</h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-[#0B0B0B] p-3">
                <div className="text-neutral-500">Android / SDK</div>
                <div className="mt-1 font-medium">
                  {diag.device.androidVersion ?? '-'} (SDK {diag.device.sdkVersion ?? '-'})
                </div>
              </div>
              <div className="rounded-lg bg-[#0B0B0B] p-3">
                <div className="text-neutral-500">Hardware</div>
                <div className="mt-1 font-medium">
                  {diag.device.manufacturer ?? '-'} {diag.device.model ?? ''}
                </div>
              </div>
              <div className="rounded-lg bg-[#0B0B0B] p-3">
                <div className="text-neutral-500">Overlay Permission</div>
                <div className="mt-1">
                  <Badge tone={diag.device.overlayPermissionGranted ? 'green' : 'red'}>
                    {diag.device.overlayPermissionGranted ? 'Granted' : 'Missing'}
                  </Badge>
                </div>
              </div>
              <div className="rounded-lg bg-[#0B0B0B] p-3">
                <div className="text-neutral-500">Sleep Mode Supported</div>
                <div className="mt-1">
                  <Badge tone={diag.device.sleepSupported ? 'green' : 'orange'}>
                    {diag.device.sleepSupported ? 'Supported' : 'Fallback: Black Screen'}
                  </Badge>
                </div>
              </div>
              <div className="rounded-lg bg-[#0B0B0B] p-3">
                <div className="text-neutral-500">Boot Receiver</div>
                <div className="mt-1 font-medium">
                  {diag.device.bootReceiverSupported ? 'Enabled' : 'Disabled'}
                </div>
              </div>
              <div className="rounded-lg bg-[#0B0B0B] p-3">
                <div className="text-neutral-500">Device Owner</div>
                <div className="mt-1 font-medium">
                  {diag.device.deviceOwnerActive ? 'Active' : 'No'}
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="text-base font-semibold">Recent Device Events</h2>
            <div className="max-h-96 space-y-2 overflow-y-auto">
              {diag.recentEvents.length === 0 ? (
                <p className="text-sm text-neutral-500">Belum ada event tercatat.</p>
              ) : (
                diag.recentEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between rounded-lg bg-[#0B0B0B] px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-accent">{ev.eventType}</span>
                    <span className="text-neutral-400">{formatDateTime(ev.occurredAt)}</span>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      ) : (
        <Card className="p-8 text-center text-sm text-neutral-500">
          Pilih perangkat untuk melihat diagnostik.
        </Card>
      )}
    </div>
  );
}

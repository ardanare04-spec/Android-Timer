'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { Badge, Card } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';

export default function SystemPage() {
  const { data: health } = useQuery({
    queryKey: ['system-health'],
    queryFn: () =>
      apiFetch<{ status: string; timestamp: string; service: string; version: string }>(
        '/api/v1/health'
      ),
    refetchInterval: 10000,
  });

  const { data: mqtt } = useQuery({
    queryKey: ['mqtt-status'],
    queryFn: () => apiFetch<{ connected: boolean }>('/api/v1/mqtt/status'),
    refetchInterval: 10000,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">MQTT & Server Health</h1>
        <p className="text-sm text-neutral-400">Status koneksi broker MQTT dan backend NestJS</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Backend API</h2>
            <Badge tone={health?.status === 'ok' ? 'green' : 'red'}>
              {health?.status === 'ok' ? 'Healthy' : 'Unreachable'}
            </Badge>
          </div>
          <p className="text-xs text-neutral-400">
            Service: {health?.service ?? '-'} • v{health?.version ?? '-'}
          </p>
          <p className="text-xs text-neutral-500">
            Server Time: {formatDateTime(health?.timestamp)}
          </p>
        </Card>

        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">MQTT Broker (Mosquitto)</h2>
            <Badge tone={mqtt?.connected ? 'green' : 'red'}>
              {mqtt?.connected ? 'Connected' : 'Disconnected'}
            </Badge>
          </div>
          <p className="text-xs text-neutral-400">
            QoS 1 • Heartbeat 30s • Offline Threshold 90s
          </p>
        </Card>
      </div>
    </div>
  );
}

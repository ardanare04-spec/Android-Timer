'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, Pause, RotateCcw, Plus, Square, Lock, Unlock } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Device, OverlayMode, PackageItem, Session } from '@/lib/types';
import { useAuth } from '@/components/providers';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';
import { formatDuration } from '@/lib/utils';

export default function LiveSessionsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [nowMs, setNowMs] = useState(Date.now());
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [customMinutes, setCustomMinutes] = useState('60');
  const [lockMode, setLockMode] = useState<OverlayMode>('BLACK_SCREEN');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const { data: devices = [] } = useQuery({
    queryKey: ['devices'],
    queryFn: () => apiFetch<Device[]>('/api/v1/devices'),
    refetchInterval: 10000,
  });

  const { data: packages = [] } = useQuery({
    queryKey: ['packages'],
    queryFn: () => apiFetch<PackageItem[]>('/api/v1/packages'),
  });

  const { data: activeSessions = [] } = useQuery({
    queryKey: ['sessions', 'active'],
    queryFn: () => apiFetch<Session[]>('/api/v1/sessions/active'),
    refetchInterval: 5000,
  });

  const activeDeviceIds = new Set(activeSessions.map((s) => s.deviceId));
  const availableDevices = devices.filter(
    (d) => d.status === 'ACTIVE' && !activeDeviceIds.has(d.id)
  );
  const selectedDevice = devices.find((d) => d.id === selectedDeviceId);

  const startMutation = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {
        deviceId: selectedDeviceId,
        lockMode,
        idempotencyKey: `web-${selectedDeviceId}-${Date.now()}`,
      };
      if (selectedPackageId) {
        body.packageId = selectedPackageId;
      } else {
        body.durationSeconds = Math.max(60, (parseInt(customMinutes, 10) || 60) * 60);
      }
      return apiFetch('/api/v1/sessions/start', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      setSelectedDeviceId('');
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['devices'] });
    },
    onError: (e: Error) => setErrorMsg(e.message),
  });

  const actionMutation = useMutation({
    mutationFn: ({ url, body }: { url: string; body?: object }) =>
      apiFetch(url, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      }),
    onSuccess: () => {
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['devices'] });
    },
    onError: (e: Error) => setErrorMsg(e.message),
  });

  const canOperate = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN' || user?.role === 'CASHIER';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Live Sessions</h1>
        <p className="text-sm text-neutral-400">Kontrol timer realtime dari komputer kasir</p>
      </div>

      {canOperate && (
        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-semibold">Mulai Sesi Baru</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
            <select
              value={selectedDeviceId}
              onChange={(e) => {
                setSelectedDeviceId(e.target.value);
                setLockMode('BLACK_SCREEN');
              }}
              className="h-9 rounded-lg border border-border bg-[#0B0B0B] px-3 text-sm text-white"
            >
              <option value="">-- Pilih TV Box --</option>
              {availableDevices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.isOnline ? 'Online' : 'Offline'})
                </option>
              ))}
            </select>

            <select
              value={selectedPackageId}
              onChange={(e) => setSelectedPackageId(e.target.value)}
              className="h-9 rounded-lg border border-border bg-[#0B0B0B] px-3 text-sm text-white"
            >
              <option value="">Custom Durasi (Menit)</option>
              {packages
                .filter((p) => p.isActive)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({Math.round(p.durationSeconds / 60)}m)
                  </option>
                ))}
            </select>

            <Input
              type="number"
              min={1}
              disabled={!!selectedPackageId}
              value={customMinutes}
              onChange={(e) => setCustomMinutes(e.target.value)}
              placeholder="Menit"
            />

            <select
              value={lockMode}
              onChange={(e) => setLockMode(e.target.value as OverlayMode)}
              className="h-9 rounded-lg border border-border bg-[#0B0B0B] px-3 text-sm text-white"
            >
              <option value="BLACK_SCREEN">Black Screen</option>
              <option value="SLEEP" disabled={!selectedDevice?.sleepSupported}>
                Sleep {!selectedDevice?.sleepSupported ? '(Tidak Didukung)' : ''}
              </option>
              <option value="NORMAL">Normal (No Lock)</option>
            </select>

            <Button
              onClick={() => startMutation.mutate()}
              disabled={!selectedDeviceId || startMutation.isPending}
            >
              <Play className="h-4 w-4" />
              Mulai Timer
            </Button>
          </div>
          {errorMsg && <p className="text-xs text-status-offline">{errorMsg}</p>}
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {activeSessions.length === 0 ? (
          <Card className="col-span-full p-8 text-center text-sm text-neutral-500">
            Tidak ada sesi yang sedang berjalan.
          </Card>
        ) : (
          activeSessions.map((s) => {
            const rem =
              s.status === 'ACTIVE' && s.expiresAt
                ? Math.max(0, Math.floor((new Date(s.expiresAt).getTime() - nowMs) / 1000))
                : s.remainingSeconds ?? 0;

            return (
              <Card key={s.id} className="p-5 space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-semibold text-white">
                      {s.device?.name ?? s.deviceId}
                    </div>
                    <div className="text-xs text-neutral-400">
                      {s.package?.name ?? 'Custom Duration'} • Lock: {s.lockMode}
                    </div>
                  </div>
                  <Badge tone={s.status === 'ACTIVE' ? 'green' : 'orange'}>{s.status}</Badge>
                </div>

                <div className="rounded-lg bg-[#0B0B0B] py-4 text-center">
                  <div className="font-mono text-3xl font-bold text-accent">
                    {formatDuration(rem)}
                  </div>
                  <div className="mt-1 text-[11px] text-neutral-500">
                    Overlay: {s.device?.currentOverlayMode ?? 'NORMAL'}
                  </div>
                </div>

                {canOperate && (
                  <div className="flex flex-wrap gap-2">
                    {s.status === 'ACTIVE' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          actionMutation.mutate({ url: `/api/v1/sessions/${s.id}/pause` })
                        }
                      >
                        <Pause className="h-3.5 w-3.5" />
                        Pause
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        onClick={() =>
                          actionMutation.mutate({ url: `/api/v1/sessions/${s.id}/resume` })
                        }
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Resume
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        actionMutation.mutate({
                          url: `/api/v1/sessions/${s.id}/extend`,
                          body: { additionalSeconds: 1800 },
                        })
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      +30m
                    </Button>

                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() =>
                        actionMutation.mutate({ url: `/api/v1/sessions/${s.id}/stop` })
                      }
                    >
                      <Square className="h-3.5 w-3.5" />
                      Stop
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        actionMutation.mutate({
                          url: `/api/v1/devices/${s.deviceId}/lock`,
                          body: { lockMode: 'BLACK_SCREEN' },
                        })
                      }
                    >
                      <Lock className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        actionMutation.mutate({
                          url: `/api/v1/devices/${s.deviceId}/unlock`,
                        })
                      }
                    >
                      <Unlock className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Tv, Wifi, WifiOff, Timer, AlertTriangle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Device, Session } from '@/lib/types';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { formatDuration } from '@/lib/utils';

export default function OverviewPage() {
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const { data: devices = [] } = useQuery({
    queryKey: ['devices'],
    queryFn: () => apiFetch<Device[]>('/api/v1/devices'),
    refetchInterval: 10000,
  });

  const { data: activeSessions = [] } = useQuery({
    queryKey: ['sessions', 'active'],
    queryFn: () => apiFetch<Session[]>('/api/v1/sessions/active'),
    refetchInterval: 10000,
  });

  const { data: historyData } = useQuery({
    queryKey: ['sessions', 'history', 1],
    queryFn: () => apiFetch<{ data: Session[]; total: number }>('/api/v1/sessions/history?page=1&limit=50'),
  });

  const totalDevices = devices.length;
  const onlineDevices = devices.filter((d) => d.isOnline).length;
  const offlineDevices = totalDevices - onlineDevices;
  const activeCount = activeSessions.length;
  const expiredCount = (historyData?.data ?? []).filter((s) => s.status === 'EXPIRED').length;

  const stats = [
    { label: 'Total Devices', value: totalDevices, icon: Tv, tone: 'text-white' },
    { label: 'Online Devices', value: onlineDevices, icon: Wifi, tone: 'text-status-online' },
    { label: 'Offline Devices', value: offlineDevices, icon: WifiOff, tone: 'text-status-offline' },
    { label: 'Active Sessions', value: activeCount, icon: Timer, tone: 'text-accent' },
    { label: 'Expired Sessions', value: expiredCount, icon: AlertTriangle, tone: 'text-red-400' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Overview</h1>
          <p className="text-sm text-neutral-400">Ringkasan perangkat Android TV Box dan sesi aktif</p>
        </div>
        <div className="flex gap-2">
          <Link href="/sessions">
            <Button>Buka Live Sessions</Button>
          </Link>
          <Link href="/devices">
            <Button variant="outline">Kelola Devices</Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label} className="p-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-neutral-400">{s.label}</div>
                <div className={`mt-1 text-2xl font-bold ${s.tone}`}>{s.value}</div>
              </div>
              <Icon className={`h-6 w-6 ${s.tone} opacity-80`} />
            </Card>
          );
        })}
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Active Sessions</h2>
          <Link href="/sessions" className="text-xs text-accent hover:underline">
            Lihat semua →
          </Link>
        </div>

        {activeSessions.length === 0 ? (
          <div className="py-8 text-center text-sm text-neutral-500">
            Belum ada sesi aktif saat ini.
          </div>
        ) : (
          <>
            {/* Mobile Card View */}
            <div className="space-y-3 md:hidden">
              {activeSessions.map((s) => {
                const rem =
                  s.status === 'ACTIVE' && s.expiresAt
                    ? Math.max(0, Math.floor((new Date(s.expiresAt).getTime() - nowMs) / 1000))
                    : s.remainingSeconds ?? 0;
                return (
                  <div key={s.id} className="rounded-lg border border-border bg-[#0B0B0B] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm">{s.device?.name ?? s.deviceId}</span>
                      <Badge tone={s.status === 'ACTIVE' ? 'green' : 'orange'}>{s.status}</Badge>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-lg font-bold text-accent">{formatDuration(rem)}</span>
                      <span className="text-neutral-400">{s.lockMode} • {s.user?.fullName ?? '-'}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop/Tablet Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs text-neutral-400">
                  <tr>
                    <th className="py-2 pr-4">Device</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Sisa Waktu</th>
                    <th className="py-2 pr-4">Lock Mode</th>
                    <th className="py-2">Operator</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {activeSessions.map((s) => {
                    const rem =
                      s.status === 'ACTIVE' && s.expiresAt
                        ? Math.max(0, Math.floor((new Date(s.expiresAt).getTime() - nowMs) / 1000))
                        : s.remainingSeconds ?? 0;
                    return (
                      <tr key={s.id}>
                        <td className="py-3 pr-4 font-medium">{s.device?.name ?? s.deviceId}</td>
                        <td className="py-3 pr-4">
                          <Badge tone={s.status === 'ACTIVE' ? 'green' : 'orange'}>{s.status}</Badge>
                        </td>
                        <td className="py-3 pr-4 font-mono text-accent font-semibold">
                          {formatDuration(rem)}
                        </td>
                        <td className="py-3 pr-4 text-neutral-300">{s.lockMode}</td>
                        <td className="py-3 text-neutral-400">{s.user?.fullName ?? '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

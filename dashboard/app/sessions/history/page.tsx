'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { Session } from '@/lib/types';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { formatDateTime, formatDuration } from '@/lib/utils';

export default function SessionHistoryPage() {
  const [page, setPage] = useState(1);

  const { data } = useQuery({
    queryKey: ['sessions', 'history', page],
    queryFn: () =>
      apiFetch<{ data: Session[]; total: number; page: number; totalPages: number }>(
        `/api/v1/sessions/history?page=${page}&limit=20`
      ),
  });

  const rows = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Session History</h1>
        <p className="text-sm text-neutral-400">Riwayat sesi yang telah selesai atau kedaluwarsa</p>
      </div>

      <Card className="p-5 space-y-4">
        {/* Mobile Card View */}
        <div className="space-y-3 md:hidden">
          {rows.length === 0 ? (
            <div className="py-6 text-center text-sm text-neutral-500">Belum ada riwayat sesi.</div>
          ) : (
            rows.map((s) => (
              <div key={s.id} className="rounded-lg border border-border bg-[#0B0B0B] p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{s.device?.name ?? s.deviceId}</span>
                  <Badge tone={s.status === 'EXPIRED' ? 'red' : 'neutral'}>{s.status}</Badge>
                </div>
                <div className="flex items-center justify-between text-neutral-400">
                  <span>Durasi: <strong className="font-mono text-white">{formatDuration(s.durationSeconds + s.extendedSeconds)}</strong></span>
                  <span>{s.user?.fullName ?? '-'}</span>
                </div>
                <div className="text-[11px] text-neutral-500">
                  {formatDateTime(s.startedAt)} → {formatDateTime(s.stoppedAt ?? s.expiredAt ?? s.expiresAt)}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop/Tablet Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs text-neutral-400">
              <tr>
                <th className="py-2 pr-4">Perangkat</th>
                <th className="py-2 pr-4">Waktu Mulai</th>
                <th className="py-2 pr-4">Waktu Berakhir</th>
                <th className="py-2 pr-4">Durasi</th>
                <th className="py-2 pr-4">Operator</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-neutral-500">
                    Belum ada riwayat sesi.
                  </td>
                </tr>
              ) : (
                rows.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 pr-4 font-medium">{s.device?.name ?? s.deviceId}</td>
                    <td className="py-3 pr-4 text-xs text-neutral-300">
                      {formatDateTime(s.startedAt)}
                    </td>
                    <td className="py-3 pr-4 text-xs text-neutral-300">
                      {formatDateTime(s.stoppedAt ?? s.expiredAt ?? s.expiresAt)}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs">
                      {formatDuration(s.durationSeconds + s.extendedSeconds)}
                    </td>
                    <td className="py-3 pr-4 text-xs text-neutral-400">
                      {s.user?.fullName ?? '-'}
                    </td>
                    <td className="py-3">
                      <Badge tone={s.status === 'EXPIRED' ? 'red' : 'neutral'}>
                        {s.status}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-xs text-neutral-400">
          <span>
            Halaman {data?.page ?? 1} dari {data?.totalPages || 1} (Total: {data?.total ?? 0})
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Prev
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!data || page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

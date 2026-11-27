'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { AuditLogItem } from '@/lib/types';
import { Badge, Card } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';

export default function AuditLogsPage() {
  const { data } = useQuery({
    queryKey: ['audit'],
    queryFn: () => apiFetch<{ data: AuditLogItem[]; total: number }>('/api/v1/audit?page=1&limit=50'),
  });

  const logs = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Audit Logs</h1>
        <p className="text-sm text-neutral-400">Jejak aktivitas sistem & operator</p>
      </div>

      <Card className="p-5">
        {/* Mobile Card View */}
        <div className="space-y-2.5 md:hidden">
          {logs.length === 0 ? (
            <div className="py-6 text-center text-sm text-neutral-500">Belum ada audit log.</div>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="rounded-lg border border-border bg-[#0B0B0B] p-3 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <Badge tone="orange">{l.action}</Badge>
                  <span className="text-neutral-400">{l.user?.username ?? 'System'}</span>
                </div>
                <div className="text-neutral-300">
                  {l.resource} {l.resourceId ? `(${l.resourceId.slice(0, 8)})` : ''}
                </div>
                <div className="text-[11px] text-neutral-500">{formatDateTime(l.createdAt)}</div>
              </div>
            ))
          )}
        </div>

        {/* Desktop/Tablet Table */}
        <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs text-neutral-400">
            <tr>
              <th className="py-2 pr-4">Waktu</th>
              <th className="py-2 pr-4">User</th>
              <th className="py-2 pr-4">Action</th>
              <th className="py-2 pr-4">Resource</th>
              <th className="py-2">IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-neutral-500">
                  Belum ada audit log.
                </td>
              </tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-3 pr-4 text-xs text-neutral-400">
                    {formatDateTime(l.createdAt)}
                  </td>
                  <td className="py-3 pr-4">{l.user?.username ?? 'System'}</td>
                  <td className="py-3 pr-4">
                    <Badge tone="orange">{l.action}</Badge>
                  </td>
                  <td className="py-3 pr-4 text-xs text-neutral-300">
                    {l.resource} {l.resourceId ? `(${l.resourceId.slice(0, 8)})` : ''}
                  </td>
                  <td className="py-3 text-xs text-neutral-500">{l.ipAddress ?? '-'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
      </Card>
    </div>
  );
}

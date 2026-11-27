'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Unlock, Trash2, Edit3, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Device, OverlayMode } from '@/lib/types';
import { useAuth } from '@/components/providers';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';

export default function DevicesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [pairingCode, setPairingCode] = useState('');
  const [pairingName, setPairingName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: devices = [], isLoading } = useQuery({
    queryKey: ['devices'],
    queryFn: () => apiFetch<Device[]>('/api/v1/devices'),
    refetchInterval: 10000,
  });

  const approveMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/devices/approve-pairing', {
        method: 'POST',
        body: JSON.stringify({
          pairingCode: pairingCode.trim().toUpperCase(),
          deviceName: pairingName.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      setPairingCode('');
      setPairingName('');
      setFeedback('Perangkat berhasil di-pairing!');
      queryClient.invalidateQueries({ queryKey: ['devices'] });
    },
    onError: (e: Error) => setFeedback(`Gagal: ${e.message}`),
  });

  const renameMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      apiFetch(`/api/v1/devices/${id}/name`, {
        method: 'PUT',
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => {
      setEditingId(null);
      queryClient.invalidateQueries({ queryKey: ['devices'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/devices/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['devices'] }),
    onError: (e: Error) => setFeedback(`Gagal hapus: ${e.message}`),
  });

  const lockMutation = useMutation({
    mutationFn: ({ id, lockMode }: { id: string; lockMode: OverlayMode }) =>
      apiFetch(`/api/v1/devices/${id}/lock`, {
        method: 'POST',
        body: JSON.stringify({ lockMode }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['devices'] }),
    onError: (e: Error) => setFeedback(`Error lock: ${e.message}`),
  });

  const unlockMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/devices/${id}/unlock`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['devices'] }),
  });

  const canControl = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN' || user?.role === 'CASHIER';
  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">All Devices</h1>
        <p className="text-sm text-neutral-400">Manajemen perangkat Android TV Box & Pairing</p>
      </div>

      {canControl && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-semibold">Pairing Android TV Box Baru</h2>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Input
              placeholder="Kode Pairing (6 karakter)"
              value={pairingCode}
              onChange={(e) => setPairingCode(e.target.value)}
              className="w-full sm:w-48 uppercase"
            />
            <Input
              placeholder="Nama Perangkat (opsional, misal: TV-01)"
              value={pairingName}
              onChange={(e) => setPairingName(e.target.value)}
              className="w-full sm:w-64"
            />
            <Button
              onClick={() => approveMutation.mutate()}
              disabled={!pairingCode.trim() || approveMutation.isPending}
              className="w-full sm:w-auto"
            >
              <CheckCircle2 className="h-4 w-4" />
              Approve Pairing
            </Button>
          </div>
          {feedback && <p className="text-xs text-accent">{feedback}</p>}
        </Card>
      )}

      <Card className="p-5">
        {isLoading ? (
          <div className="py-8 text-center text-sm text-neutral-400">Memuat devices...</div>
        ) : devices.length === 0 ? (
          <div className="py-8 text-center text-sm text-neutral-500">Belum ada perangkat terdaftar.</div>
        ) : (
          <>
            {/* Mobile Card View */}
            <div className="space-y-3 md:hidden">
              {devices.map((d) => (
                <div key={d.id} className="rounded-lg border border-border bg-[#0B0B0B] p-3.5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-white">{d.name}</div>
                      <div className="text-xs text-neutral-400">
                        {d.manufacturer ?? '-'} {d.model ?? ''} • Android {d.androidVersion ?? '-'}
                      </div>
                      <div className="text-[11px] text-neutral-500">
                        IP: {d.ipAddress ?? '-'} • {d.currentOverlayMode}
                      </div>
                    </div>
                    <Badge tone={d.isOnline ? 'green' : 'red'}>
                      {d.isOnline ? 'Online' : 'Offline'}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {canControl && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => lockMutation.mutate({ id: d.id, lockMode: 'BLACK_SCREEN' })}
                        >
                          <Lock className="h-3.5 w-3.5" />
                          Black
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!d.sleepSupported}
                          onClick={() => lockMutation.mutate({ id: d.id, lockMode: 'SLEEP' })}
                        >
                          Sleep
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => unlockMutation.mutate(d.id)}
                        >
                          <Unlock className="h-3.5 w-3.5" />
                          Unlock
                        </Button>
                      </>
                    )}
                    {isAdmin && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => deleteMutation.mutate(d.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop/Tablet Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs text-neutral-400">
                <tr>
                  <th className="py-2 pr-4">Nama</th>
                  <th className="py-2 pr-4">Koneksi</th>
                  <th className="py-2 pr-4">Hardware / Android</th>
                  <th className="py-2 pr-4">Overlay / Sleep</th>
                  <th className="py-2 pr-4">Last Seen</th>
                  <th className="py-2">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {devices.map((d) => (
                  <tr key={d.id}>
                    <td className="py-3 pr-4">
                      {editingId === d.id ? (
                        <div className="flex items-center gap-2">
                          <Input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="h-8 w-40"
                          />
                          <Button
                            size="sm"
                            onClick={() => renameMutation.mutate({ id: d.id, name: editName })}
                          >
                            Simpan
                          </Button>
                        </div>
                      ) : (
                        <div>
                          <div className="font-medium text-white">{d.name}</div>
                          <div className="text-xs text-neutral-500">
                            {d.ipAddress ?? '-'} • {d.status}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge tone={d.isOnline ? 'green' : 'red'}>
                        {d.isOnline ? 'Online' : 'Offline'}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4 text-xs text-neutral-300">
                      <div>
                        {d.manufacturer ?? '-'} {d.model ?? ''}
                      </div>
                      <div className="text-neutral-500">
                        Android {d.androidVersion ?? '-'} (SDK {d.sdkVersion ?? '-'})
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs">
                      <div className="space-y-1">
                        <Badge tone={d.overlayPermissionGranted ? 'green' : 'red'}>
                          Overlay: {d.overlayPermissionGranted ? 'OK' : 'No Perm'}
                        </Badge>
                        <div className="text-neutral-400">
                          Mode: {d.currentOverlayMode} | Sleep: {d.sleepSupported ? 'Yes' : 'No'}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs text-neutral-400">
                      {formatDateTime(d.lastSeenAt)}
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {canControl && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => lockMutation.mutate({ id: d.id, lockMode: 'BLACK_SCREEN' })}
                              title="Lock Black Screen"
                            >
                              <Lock className="h-3.5 w-3.5" />
                              Black
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={!d.sleepSupported}
                              onClick={() => lockMutation.mutate({ id: d.id, lockMode: 'SLEEP' })}
                              title={d.sleepSupported ? 'Sleep Mode' : 'Perangkat tidak mendukung Sleep'}
                            >
                              Sleep
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => unlockMutation.mutate(d.id)}
                            >
                              <Unlock className="h-3.5 w-3.5" />
                              Unlock
                            </Button>
                          </>
                        )}
                        {isAdmin && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setEditingId(d.id);
                                setEditName(d.name);
                              }}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => deleteMutation.mutate(d.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

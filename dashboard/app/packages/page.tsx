'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Power } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { PackageItem } from '@/lib/types';
import { useAuth } from '@/components/providers';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';

export default function PackagesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [minutes, setMinutes] = useState('60');
  const [description, setDescription] = useState('');

  const { data: packages = [] } = useQuery({
    queryKey: ['packages'],
    queryFn: () => apiFetch<PackageItem[]>('/api/v1/packages'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/packages', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          durationSeconds: Math.max(60, (parseInt(minutes, 10) || 60) * 60),
          description: description.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      setName('');
      setDescription('');
      queryClient.invalidateQueries({ queryKey: ['packages'] });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/packages/${id}/toggle`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['packages'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/packages/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['packages'] }),
  });

  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Packages</h1>
        <p className="text-sm text-neutral-400">Kelola paket durasi timer</p>
      </div>

      {isAdmin && (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-semibold">Buat Paket Baru</h2>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Input
              placeholder="Nama Paket (misal: 2 Jam)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full sm:w-52"
            />
            <Input
              type="number"
              min={1}
              placeholder="Durasi (menit)"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              className="w-full sm:w-36"
            />
            <Input
              placeholder="Deskripsi (opsional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full sm:w-64"
            />
            <Button
              onClick={() => createMutation.mutate()}
              disabled={!name.trim() || createMutation.isPending}
              className="w-full sm:w-auto"
            >
              <Plus className="h-4 w-4" />
              Tambah Paket
            </Button>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {packages.map((p) => (
          <Card key={p.id} className="p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold text-white">{p.name}</h3>
                <p className="text-xs text-neutral-400">
                  {Math.round(p.durationSeconds / 60)} menit ({p.durationSeconds} detik)
                </p>
                {p.description && (
                  <p className="mt-1 text-xs text-neutral-500">{p.description}</p>
                )}
              </div>
              <Badge tone={p.isActive ? 'green' : 'red'}>
                {p.isActive ? 'Aktif' : 'Nonaktif'}
              </Badge>
            </div>

            {isAdmin && (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => toggleMutation.mutate(p.id)}
                >
                  <Power className="h-3.5 w-3.5" />
                  {p.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => deleteMutation.mutate(p.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

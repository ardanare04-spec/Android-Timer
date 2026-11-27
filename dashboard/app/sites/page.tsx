'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus, Power } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/providers';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';

interface SiteItem {
  id: string;
  name: string;
  code: string;
  address?: string | null;
  phone?: string | null;
  isActive: boolean;
  _count?: {
    devices: number;
    users: number;
    sessions: number;
  };
}

export default function SitesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminFullName, setAdminFullName] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: sites = [] } = useQuery({
    queryKey: ['sites'],
    queryFn: () => apiFetch<SiteItem[]>('/api/v1/sites'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/sites', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          code: code.trim().toUpperCase(),
          address: address.trim() || undefined,
          adminUsername: adminUsername.trim(),
          adminEmail: adminEmail.trim(),
          adminFullName: adminFullName.trim(),
          adminPassword,
        }),
      }),
    onSuccess: () => {
      setName('');
      setCode('');
      setAddress('');
      setAdminUsername('');
      setAdminEmail('');
      setAdminFullName('');
      setAdminPassword('');
      setFeedback('Tenant / cabang baru beserta akun Admin berhasil dibuat!');
      queryClient.invalidateQueries({ queryKey: ['sites'] });
    },
    onError: (e: Error) => setFeedback(`Gagal: ${e.message}`),
  });

  const toggleMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/sites/${id}/toggle`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sites'] }),
  });

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Sites & Tenants</h1>
        <p className="text-sm text-neutral-400">
          Manajemen cabang / tenant terisolasi (setiap tenant punya perangkat, paket, user, dan sesi sendiri)
        </p>
      </div>

      {isSuperAdmin && (
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Building2 className="h-4 w-4 text-accent" />
            <span>Buat Tenant / Cabang Baru</span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Input
              placeholder="Nama Tenant (misal: Rental PS Cabang B)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              placeholder="Site Code (huruf besar, misal: CABANG_B)"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
            <Input
              placeholder="Alamat (opsional)"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <Input
              placeholder="Username Admin Tenant"
              value={adminUsername}
              onChange={(e) => setAdminUsername(e.target.value)}
            />
            <Input
              placeholder="Email Admin"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
            />
            <Input
              placeholder="Nama Lengkap Admin"
              value={adminFullName}
              onChange={(e) => setAdminFullName(e.target.value)}
            />
            <Input
              type="password"
              placeholder="Password Admin (min 8, Aa1)"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-3">
            <Button
              onClick={() => createMutation.mutate()}
              disabled={!name || !code || !adminUsername || !adminPassword || createMutation.isPending}
            >
              <Plus className="h-4 w-4" />
              Buat Tenant + Admin
            </Button>
            {feedback && <span className="text-xs text-accent">{feedback}</span>}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {sites.map((s) => (
          <Card key={s.id} className="p-5 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-white">{s.name}</span>
                <Badge tone="orange">{s.code}</Badge>
              </div>
              <div className="text-xs text-neutral-400">
                {s.address ?? 'Alamat belum diisi'}
              </div>
              {s._count && (
                <div className="text-[11px] text-neutral-500">
                  {s._count.devices} Devices • {s._count.users} Users • {s._count.sessions} Sessions
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Badge tone={s.isActive ? 'green' : 'red'}>
                {s.isActive ? 'Active' : 'Suspended'}
              </Badge>
              {isSuperAdmin && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => toggleMutation.mutate(s.id)}
                  title="Aktif/Nonaktifkan Tenant"
                >
                  <Power className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus, Power } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { UserRole } from '@/lib/types';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';

interface UserRow {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  fullName: string;
  isActive: boolean;
  lastLoginAt?: string | null;
}

export default function UsersPage() {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('CASHIER');
  const [err, setErr] = useState<string | null>(null);

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<UserRow[]>('/api/v1/users'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/users', {
        method: 'POST',
        body: JSON.stringify({ username, email, fullName, password, role }),
      }),
    onSuccess: () => {
      setUsername('');
      setEmail('');
      setFullName('');
      setPassword('');
      setErr(null);
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  const toggleMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/users/${id}/toggle`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Users</h1>
        <p className="text-sm text-neutral-400">Kelola akun Admin, Cashier, dan Operator</p>
      </div>

      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-semibold">Tambah User</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-6">
          <Input placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} />
          <Input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input placeholder="Nama Lengkap" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <Input type="password" placeholder="Password (min 8, Aa1)" value={password} onChange={(e) => setPassword(e.target.value)} />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="h-9 rounded-lg border border-border bg-[#0B0B0B] px-3 text-sm text-white"
          >
            <option value="ADMIN">ADMIN</option>
            <option value="CASHIER">CASHIER</option>
            <option value="OPERATOR">OPERATOR</option>
          </select>
          <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
            <UserPlus className="h-4 w-4" />
            Buat User
          </Button>
        </div>
        {err && <p className="text-xs text-status-offline">{err}</p>}
      </Card>

      <Card className="p-5">
        {/* Mobile Card View */}
        <div className="space-y-3 md:hidden">
          {users.map((u) => (
            <div key={u.id} className="rounded-lg border border-border bg-[#0B0B0B] p-3 flex items-center justify-between gap-2 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-white">{u.username}</span>
                  <Badge tone="orange">{u.role}</Badge>
                </div>
                <div className="text-neutral-400">{u.fullName}</div>
                <div className="text-[11px] text-neutral-500">Login: {formatDateTime(u.lastLoginAt)}</div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <Badge tone={u.isActive ? 'green' : 'red'}>{u.isActive ? 'Aktif' : 'Nonaktif'}</Badge>
                <Button size="sm" variant="outline" onClick={() => toggleMutation.mutate(u.id)}>
                  <Power className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop/Tablet Table */}
        <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs text-neutral-400">
            <tr>
              <th className="py-2 pr-4">Username</th>
              <th className="py-2 pr-4">Nama</th>
              <th className="py-2 pr-4">Role</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2 pr-4">Login Terakhir</th>
              <th className="py-2">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="py-3 pr-4 font-medium">{u.username}</td>
                <td className="py-3 pr-4 text-neutral-300">{u.fullName}</td>
                <td className="py-3 pr-4">
                  <Badge tone="orange">{u.role}</Badge>
                </td>
                <td className="py-3 pr-4">
                  <Badge tone={u.isActive ? 'green' : 'red'}>
                    {u.isActive ? 'Aktif' : 'Nonaktif'}
                  </Badge>
                </td>
                <td className="py-3 pr-4 text-xs text-neutral-400">
                  {formatDateTime(u.lastLoginAt)}
                </td>
                <td className="py-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => toggleMutation.mutate(u.id)}
                  >
                    <Power className="h-3.5 w-3.5" />
                    Toggle
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </Card>
    </div>
  );
}

'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { Badge, Card } from '@/components/ui/primitives';

interface SiteItem {
  id: string;
  name: string;
  code: string;
  address?: string | null;
  phone?: string | null;
  isActive: boolean;
}

export default function SitesPage() {
  const { data: sites = [] } = useQuery({
    queryKey: ['sites'],
    queryFn: () => apiFetch<SiteItem[]>('/api/v1/sites'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Sites</h1>
        <p className="text-sm text-neutral-400">Daftar lokasi / cabang terdaftar</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {sites.map((s) => (
          <Card key={s.id} className="p-5 flex items-center justify-between">
            <div>
              <div className="font-semibold text-white">{s.name}</div>
              <div className="text-xs text-neutral-400">
                Kode: {s.code} • {s.address ?? 'Alamat belum diisi'}
              </div>
            </div>
            <Badge tone={s.isActive ? 'green' : 'red'}>
              {s.isActive ? 'Active' : 'Inactive'}
            </Badge>
          </Card>
        ))}
      </div>
    </div>
  );
}

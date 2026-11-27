'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { Device } from '@/lib/types';
import { Badge, Card } from '@/components/ui/primitives';

export default function DeviceGroupsPage() {
  const { data: devices = [] } = useQuery({
    queryKey: ['devices'],
    queryFn: () => apiFetch<Device[]>('/api/v1/devices'),
  });

  const grouped = devices.reduce<Record<string, Device[]>>((acc, d) => {
    const key = d.manufacturer || 'Unknown Brand';
    acc[key] = acc[key] || [];
    acc[key].push(d);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Device Groups</h1>
        <p className="text-sm text-neutral-400">Pengelompokan perangkat berdasarkan merek / hardware</p>
      </div>

      {Object.keys(grouped).length === 0 ? (
        <Card className="p-8 text-center text-sm text-neutral-500">
          Belum ada perangkat untuk dikelompokkan.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Object.entries(grouped).map(([brand, list]) => (
            <Card key={brand} className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-white">{brand}</h2>
                <Badge tone="orange">{list.length} unit</Badge>
              </div>
              <div className="space-y-2">
                {list.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-lg bg-[#0B0B0B] px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-medium text-white">{d.name}</div>
                      <div className="text-neutral-500">
                        {d.model ?? '-'} • Android {d.androidVersion ?? '-'}
                      </div>
                    </div>
                    <Badge tone={d.isOnline ? 'green' : 'red'}>
                      {d.isOnline ? 'Online' : 'Offline'}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

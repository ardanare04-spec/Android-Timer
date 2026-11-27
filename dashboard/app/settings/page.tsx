'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, Bell, Clock } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';

interface BannerConfig {
  enabled: boolean;
  initialShowSeconds: number;
  reminderThresholdMinutes: number;
  startMessage: string;
  reminderMessage: string;
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<BannerConfig>({
    enabled: true,
    initialShowSeconds: 15,
    reminderThresholdMinutes: 15,
    startMessage: 'Sesi dimulai. Selamat menikmati!',
    reminderMessage: 'Waktu hampir habis! Silakan hubungi kasir untuk perpanjangan.',
  });
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['settings-banner'],
    queryFn: () => apiFetch<BannerConfig>('/api/v1/settings/banner'),
  });

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<BannerConfig>('/api/v1/settings/banner', {
        method: 'PUT',
        body: JSON.stringify(form),
      }),
    onSuccess: (updated) => {
      setForm(updated);
      setSavedMsg('Pengaturan banner & reminder disimpan dan dikirim ke semua TV Box!');
      queryClient.invalidateQueries({ queryKey: ['settings-banner'] });
    },
    onError: (e: Error) => setSavedMsg(`Gagal menyimpan: ${e.message}`),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-neutral-400">
          Konfigurasi banner timer transparan di Android TV Box & pengingat sebelum waktu habis
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-accent" />
              <h2 className="font-semibold">Banner Transparan & Reminder</h2>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
                className="h-4 w-4 accent-orange-500"
              />
              <span>Aktifkan Banner</span>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">Tampil di Awal Sesi (detik)</label>
              <Input
                type="number"
                min={3}
                max={120}
                value={form.initialShowSeconds}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    initialShowSeconds: parseInt(e.target.value, 10) || 15,
                  }))
                }
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-neutral-400">
                Muncul Kembali Sebelum Habis (menit)
              </label>
              <Input
                type="number"
                min={1}
                max={120}
                value={form.reminderThresholdMinutes}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    reminderThresholdMinutes: parseInt(e.target.value, 10) || 15,
                  }))
                }
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-neutral-400">Pesan Awal Sesi</label>
            <Input
              value={form.startMessage}
              onChange={(e) => setForm((f) => ({ ...f, startMessage: e.target.value }))}
              placeholder="Sesi dimulai. Selamat menikmati!"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs text-neutral-400">
              Pesan Reminder ({form.reminderThresholdMinutes} menit terakhir)
            </label>
            <textarea
              rows={3}
              value={form.reminderMessage}
              onChange={(e) => setForm((f) => ({ ...f, reminderMessage: e.target.value }))}
              className="w-full rounded-lg border border-border bg-[#0B0B0B] px-3 py-2 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-accent"
              placeholder="Waktu hampir habis! Silakan hubungi kasir untuk perpanjangan."
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              <Save className="h-4 w-4" />
              {saveMutation.isPending ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </Button>
            {savedMsg && <span className="text-xs text-accent">{savedMsg}</span>}
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Preview Banner di Layar TV Box</h2>
            <Badge tone={form.enabled ? 'green' : 'red'}>
              {form.enabled ? 'Non-Intrusif / Pass-Through' : 'Nonaktif'}
            </Badge>
          </div>

          <p className="text-xs text-neutral-400">
            Banner melayang semi-transparan di pojok kanan atas TV, tidak mencuri fokus remote/touch sehingga YouTube, game, atau aplikasi lain tetap berjalan lancar.
          </p>

          <div className="relative rounded-xl border border-border bg-gradient-to-br from-neutral-900 to-black p-6 min-h-[220px] flex flex-col justify-between">
            <div className="flex justify-end">
              <div className="max-w-xs rounded-xl border border-orange-500/40 bg-black/70 backdrop-blur-md px-4 py-2.5 shadow-lg">
                <div className="flex items-center justify-between gap-4">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent">
                    <Clock className="h-3.5 w-3.5" />
                    PENGINGAT WAKTU
                  </span>
                  <span className="font-mono text-sm font-bold text-white">14:59</span>
                </div>
                <p className="mt-1 text-xs text-neutral-200 leading-snug">
                  {form.reminderMessage}
                </p>
              </div>
            </div>

            <div className="text-center text-xs text-neutral-500">
              [Tampilan aplikasi TV / Game tetap aktif di belakang banner]
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

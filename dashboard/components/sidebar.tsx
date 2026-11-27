'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  Tv,
  Layers,
  Stethoscope,
  Timer,
  Package,
  History,
  Building2,
  Users,
  FileText,
  Activity,
  Settings,
  LogOut,
  Menu,
  X,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '@/components/providers';
import { cn } from '@/lib/utils';

const NAV_GROUPS = [
  {
    label: 'DASHBOARD',
    items: [{ href: '/', label: 'Overview', icon: LayoutDashboard }],
  },
  {
    label: 'DEVICES',
    items: [
      { href: '/devices', label: 'All Devices', icon: Tv },
      { href: '/devices/groups', label: 'Device Groups', icon: Layers },
      { href: '/devices/diagnostics', label: 'Device Diagnostics', icon: Stethoscope },
    ],
  },
  {
    label: 'TIMER',
    items: [
      { href: '/sessions', label: 'Live Sessions', icon: Timer },
      { href: '/packages', label: 'Packages', icon: Package },
      { href: '/sessions/history', label: 'Session History', icon: History },
    ],
  },
  {
    label: 'MANAGEMENT',
    items: [
      { href: '/sites', label: 'Sites', icon: Building2, adminOnly: true },
      { href: '/users', label: 'Users', icon: Users, adminOnly: true },
      { href: '/audit', label: 'Audit Logs', icon: FileText, adminOnly: true },
    ],
  },
  {
    label: 'SYSTEM',
    items: [
      { href: '/system', label: 'MQTT & Health', icon: Activity },
      { href: '/settings', label: 'Settings', icon: Settings, adminOnly: true },
    ],
  },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, loading, wsConnected, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (pathname === '/login') {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-neutral-400">
        Loading Billing Timer Controller...
      </div>
    );
  }

  if (!user) return null;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between overflow-y-auto bg-sidebar border-r border-border p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white font-bold">
              BT
            </div>
            <div>
              <div className="text-sm font-semibold text-white">Billing Timer</div>
              <div className="text-[11px] text-neutral-400">TV Box Controller</div>
            </div>
          </div>
          <button
            className="lg:hidden text-neutral-400"
            onClick={() => setMobileOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-5">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter(
              (item) => !item.adminOnly || user.role === 'ADMIN' || user.role === 'SUPER_ADMIN'
            );
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.label}>
                <div className="px-2 pb-1.5 text-[10px] font-semibold tracking-wider text-neutral-500">
                  {group.label}
                </div>
                <div className="space-y-1">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors',
                          active
                            ? 'bg-accent/15 text-accent font-medium'
                            : 'text-neutral-400 hover:bg-neutral-800/70 hover:text-white'
                        )}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-border pt-4">
        <div className="flex items-center justify-between px-2 text-xs">
          <span className="text-neutral-400">Realtime</span>
          <span
            className={cn(
              'inline-flex items-center gap-1 font-medium',
              wsConnected ? 'text-status-online' : 'text-status-offline'
            )}
          >
            {wsConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {wsConnected ? 'Live' : 'Disconnected'}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-lg bg-[#0B0B0B] px-3 py-2">
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-white">{user.fullName}</div>
            <div className="text-[11px] text-accent">{user.role}</div>
          </div>
          <button
            onClick={logout}
            title="Logout"
            className="text-neutral-400 hover:text-red-400 transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-white">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="h-full w-64">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/95 backdrop-blur px-4 lg:hidden">
          <button
            onClick={() => setMobileOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-neutral-300"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold">Billing Timer</span>
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium',
              wsConnected ? 'bg-green-500/15 text-status-online' : 'bg-red-500/15 text-status-offline'
            )}
          >
            {wsConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {wsConnected ? 'Live' : 'Off'}
          </span>
        </header>

        <motion.main
          key={pathname}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="flex-1 p-4 pb-24 md:p-6 md:pb-8 lg:p-8"
        >
          {children}
        </motion.main>

        {/* Mobile Bottom Navigation Bar */}
        <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-border bg-sidebar/95 backdrop-blur md:hidden">
          {[
            { href: '/', label: 'Home', icon: LayoutDashboard },
            { href: '/devices', label: 'Devices', icon: Tv },
            { href: '/sessions', label: 'Timer', icon: Timer },
            { href: '/packages', label: 'Paket', icon: Package },
          ].map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex flex-col items-center justify-center gap-1 py-2 text-[11px]',
                  active ? 'text-accent font-medium' : 'text-neutral-400'
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <button
            onClick={() => setMobileOpen(true)}
            className="flex flex-col items-center justify-center gap-1 py-2 text-[11px] text-neutral-400"
          >
            <Menu className="h-4 w-4" />
            <span>Menu</span>
          </button>
        </nav>
      </div>
    </div>
  );
}

'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { io, Socket } from 'socket.io-client';
import { usePathname, useRouter } from 'next/navigation';
import { apiFetch, clearStoredTokens, getStoredTokens, setStoredTokens } from '@/lib/api';
import { AuthUser } from '@/lib/types';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  wsConnected: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within Providers');
  return ctx;
}

function AuthAndSocketBridge({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();

  useEffect(() => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setLoading(false);
      if (pathname !== '/login') router.replace('/login');
      return;
    }

    apiFetch<AuthUser>('/api/v1/auth/me')
      .then((u) => {
        setUser(u);
      })
      .catch(() => {
        clearStoredTokens();
        if (pathname !== '/login') router.replace('/login');
      })
      .finally(() => setLoading(false));
  }, [pathname, router]);

  useEffect(() => {
    if (!user) return;
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || (typeof window !== 'undefined' ? window.location.origin : '');
    const { accessToken } = getStoredTokens();
    const socket: Socket = io(`${wsUrl}/ws`, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => setWsConnected(true));
    socket.on('disconnect', () => setWsConnected(false));

    const invalidateAll = () => {
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['devices'] });
    };

    socket.on('session:started', invalidateAll);
    socket.on('session:paused', invalidateAll);
    socket.on('session:resumed', invalidateAll);
    socket.on('session:extended', invalidateAll);
    socket.on('session:stopped', invalidateAll);
    socket.on('session:expired', invalidateAll);
    socket.on('device:approved', invalidateAll);
    socket.on('device:status', invalidateAll);

    return () => {
      socket.disconnect();
    };
  }, [user, queryClient]);

  const login = async (username: string, password: string) => {
    const data = await apiFetch<{ accessToken: string; refreshToken: string }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setStoredTokens(data.accessToken, data.refreshToken);
    const me = await apiFetch<AuthUser>('/api/v1/auth/me');
    setUser(me);
    router.replace('/');
  };

  const logout = async () => {
    const { refreshToken } = getStoredTokens();
    await apiFetch('/api/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }).catch(() => {});
    clearStoredTokens();
    setUser(null);
    router.replace('/login');
  };

  return (
    <AuthContext.Provider value={{ user, loading, wsConnected, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthAndSocketBridge>{children}</AuthAndSocketBridge>
    </QueryClientProvider>
  );
}

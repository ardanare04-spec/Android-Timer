export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'CASHIER' | 'OPERATOR';
export type DeviceStatus = 'PENDING' | 'ACTIVE' | 'INACTIVE' | 'BANNED';
export type OverlayMode = 'NORMAL' | 'BLACK_SCREEN' | 'SLEEP';
export type SessionStatus = 'ACTIVE' | 'PAUSED' | 'EXPIRED' | 'STOPPED' | 'PENDING';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  fullName: string;
  siteId: string;
}

export interface Device {
  id: string;
  siteId: string;
  deviceUuid: string;
  name: string;
  status: DeviceStatus;
  pairingCode?: string | null;
  androidVersion?: string | null;
  sdkVersion?: number | null;
  manufacturer?: string | null;
  model?: string | null;
  appVersion?: string | null;
  overlaySupported: boolean;
  overlayPermissionGranted: boolean;
  sleepSupported: boolean;
  bootReceiverSupported: boolean;
  foregroundServiceActive: boolean;
  deviceOwnerActive: boolean;
  ipAddress?: string | null;
  lastSeenAt?: string | null;
  isOnline: boolean;
  currentOverlayMode: OverlayMode;
  defaultLockMode: OverlayMode;
  sessions?: Session[];
}

export interface PackageItem {
  id: string;
  siteId: string;
  name: string;
  durationSeconds: number;
  description?: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface Session {
  id: string;
  siteId: string;
  deviceId: string;
  userId: string;
  packageId?: string | null;
  status: SessionStatus;
  startedAt?: string | null;
  pausedAt?: string | null;
  stoppedAt?: string | null;
  expiredAt?: string | null;
  expiresAt?: string | null;
  durationSeconds: number;
  remainingSeconds?: number | null;
  extendedSeconds: number;
  lockMode: OverlayMode;
  notes?: string | null;
  device?: Device;
  user?: { id: string; username: string; fullName: string };
  package?: PackageItem | null;
}

export interface AuditLogItem {
  id: string;
  action: string;
  resource: string;
  resourceId?: string | null;
  ipAddress?: string | null;
  createdAt: string;
  user?: { username: string; fullName: string } | null;
}

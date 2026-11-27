import type { Metadata } from 'next';
import './globals.css';
import { Providers } from '@/components/providers';
import { DashboardShell } from '@/components/sidebar';

export const metadata: Metadata = {
  title: 'Android Billing Timer Controller',
  description: 'Centralized Android TV Box timer & lock controller',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="dark">
      <body className="font-sans antialiased bg-background text-white">
        <Providers>
          <DashboardShell>{children}</DashboardShell>
        </Providers>
      </body>
    </html>
  );
}

import type { Metadata } from 'next';
import './globals.css';
import { AppShell } from '@/components/layout/AppShell';

export const metadata: Metadata = {
  title: 'Warisan Mandeh - Aplikasi Pencatatan UMKM Snack',
  description: 'Pencatatan produk, stok konsinyasi toko mitra, dan arus keuangan UMKM Warisan Mandeh',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-gray-50 text-gray-900 font-sans"
      >
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}

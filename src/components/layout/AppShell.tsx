'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AuthProvider, useAuth } from '@/lib/firebase/auth-context';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';

function LoadingScreen() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 text-gray-500">
      <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mb-3" />
      <p className="text-sm font-medium">Memuat Warisan Mandeh...</p>
    </div>
  );
}

function InnerAppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isLoginPage = pathname === '/login';

  useEffect(() => {
    if (!loading && !user && !isLoginPage) {
      router.push('/login');
    }
    if (!loading && user && isLoginPage) {
      router.push('/');
    }
  }, [user, loading, isLoginPage, router]);

  if (isLoginPage) {
    return <main className="min-h-screen bg-gray-50">{children}</main>;
  }

  if (loading || !user) {
    return <LoadingScreen />;
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col text-gray-900 print:bg-white print:min-h-0">
      <Navbar />
      <div className="flex flex-1 print:block">
        <Sidebar
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full pb-24 md:pb-8 print:p-0 print:pb-0 print:max-w-none print:w-full">
          {children}
        </main>
      </div>
      <BottomNav onOpenMobileMenu={() => setMobileMenuOpen(true)} />
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Cegah hydration mismatch: render LoadingScreen yang identik antara server & client sebelum mount
  if (!mounted) {
    return <LoadingScreen />;
  }

  return (
    <AuthProvider>
      <Suspense fallback={<LoadingScreen />}>
        <InnerAppShell>{children}</InnerAppShell>
      </Suspense>
    </AuthProvider>
  );
}

'use client';

import React from 'react';
import { useAuth } from '@/lib/firebase/auth-context';
import { LogOut, Store, AlertCircle } from 'lucide-react';

export function Navbar() {
  const { user, logout, isMock } = useAuth();

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-gray-100 px-4 py-3 sm:px-6 flex items-center justify-between print:hidden">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-sm shadow-emerald-600/30">
          <Store className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-base font-bold text-gray-900 leading-tight">Warisan Mandeh</h1>
          <p className="text-[11px] text-gray-500 font-medium leading-none">Manajemen Usaha</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {isMock && (
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium bg-amber-50 text-amber-700 px-2.5 py-1 rounded-full border border-amber-200">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
            Mode Lokal / Demo
          </span>
        )}

        {user && (
          <button
            onClick={() => logout()}
            title="Keluar"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:text-red-600 hover:bg-red-50 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        )}
      </div>
    </header>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu } from 'lucide-react';
import { FITUR } from '@/lib/istilah';

interface BottomNavProps {
  onOpenMobileMenu: () => void;
}

export function BottomNav({ onOpenMobileMenu }: BottomNavProps) {
  const pathname = usePathname();

  // Nama pendek dari daftar istilah bersama; nama lengkapnya dibacakan pembaca layar.
  const navItems = [
    { ...FITUR.beranda, highlight: false },
    { ...FITUR.hitungUlang, highlight: false },
    { ...FITUR.titip, highlight: true },
    { ...FITUR.pembayaran, highlight: false },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200 px-2 py-1 shadow-lg safe-bottom print:hidden">
      <div className="flex items-center justify-around max-w-lg mx-auto">
        {navItems.map((item) => {
          const Icon = item.ikon;
          const isActive = pathname === item.href;

          if (item.highlight) {
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.nama}
                aria-current={isActive ? 'page' : undefined}
                className="flex flex-col items-center -mt-5 min-h-[52px] min-w-[52px] justify-center"
              >
                <div
                  className={`w-12 h-12 rounded-full flex items-center justify-center shadow-md transition-transform active:scale-90 ${isActive
                    ? 'bg-emerald-700 text-white ring-4 ring-emerald-100'
                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                >
                  <Icon className="w-6 h-6" />
                </div>
                <span className="text-xs font-bold text-emerald-700 mt-1">{item.pendek}</span>
              </Link>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.nama}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center min-h-[48px] min-w-[48px] py-1 px-2.5 rounded-xl transition-all active:scale-95 ${isActive
                ? 'text-emerald-700 font-extrabold'
                : 'text-gray-600 hover:text-gray-900'
                }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span className="text-xs leading-tight">{item.pendek}</span>
            </Link>
          );
        })}

        {/* Tombol Menu Semua Fitur */}
        <button
          onClick={onOpenMobileMenu}
          aria-label="Buka menu"
          className="flex flex-col items-center justify-center min-h-[48px] min-w-[48px] py-1 px-2.5 rounded-xl text-gray-600 hover:text-gray-900 active:scale-95 transition-all"
        >
          <Menu className="w-5 h-5 mb-0.5" />
          <span className="text-xs leading-tight">Menu</span>
        </button>
      </div>
    </nav>
  );
}

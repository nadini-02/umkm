'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  PackagePlus,
  Calculator,
  Wallet,
  Menu,
} from 'lucide-react';

interface BottomNavProps {
  onOpenMobileMenu: () => void;
}

export function BottomNav({ onOpenMobileMenu }: BottomNavProps) {
  const pathname = usePathname();

  const navItems = [
    { label: 'Beranda', href: '/', icon: LayoutDashboard },
    { label: 'Hitung', href: '/hitung-ulang', icon: Calculator },
    { label: 'Titip', href: '/titip', icon: PackagePlus, highlight: true },
    { label: 'Bayar', href: '/pembayaran', icon: Wallet },
  ];

  return (
<<<<<<< HEAD
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 px-2 py-1.5 shadow-lg safe-bottom print:hidden">
=======
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200 px-2 py-1 shadow-lg safe-bottom">
>>>>>>> d8de6553bddd341f99fe96269a0b91ce735eceac
      <div className="flex items-center justify-around max-w-lg mx-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;

          if (item.highlight) {
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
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
                <span className="text-[11px] font-bold text-emerald-700 mt-1">
                  {item.label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              className={`flex flex-col items-center justify-center min-h-[48px] min-w-[48px] py-1 px-2.5 rounded-xl transition-all active:scale-95 ${isActive
                  ? 'text-emerald-700 font-extrabold'
                  : 'text-gray-500 hover:text-gray-800'
                }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span className="text-[10px] leading-tight">{item.label}</span>
            </Link>
          );
        })}

        {/* Tombol Menu Semua Fitur */}
        <button
          onClick={onOpenMobileMenu}
          aria-label="Buka Semua Menu"
          className="flex flex-col items-center justify-center min-h-[48px] min-w-[48px] py-1 px-2.5 rounded-xl text-gray-500 hover:text-gray-800 active:scale-95 transition-all"
        >
          <Menu className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] leading-tight">Menu</span>
        </button>
      </div>
    </nav>
  );
}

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
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 px-2 py-1.5 shadow-lg safe-bottom print:hidden">
      <div className="flex items-center justify-around max-w-lg mx-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;

          if (item.highlight) {
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-center -mt-5"
              >
                <div
                  className={`w-12 h-12 rounded-full flex items-center justify-center shadow-md transition-transform active:scale-95 ${
                    isActive
                      ? 'bg-emerald-700 text-white ring-4 ring-emerald-100'
                      : 'bg-emerald-600 text-white'
                  }`}
                >
                  <Icon className="w-6 h-6" />
                </div>
                <span className="text-[11px] font-semibold text-emerald-700 mt-1">
                  {item.label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center py-1 px-3 rounded-xl transition-colors ${
                isActive
                  ? 'text-emerald-700 font-semibold'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span className="text-[10px]">{item.label}</span>
            </Link>
          );
        })}

        {/* Tombol Menu Semua Fitur */}
        <button
          onClick={onOpenMobileMenu}
          className="flex flex-col items-center py-1 px-3 rounded-xl text-gray-500 hover:text-gray-800"
        >
          <Menu className="w-5 h-5 mb-0.5" />
          <span className="text-[10px]">Menu</span>
        </button>
      </div>
    </nav>
  );
}

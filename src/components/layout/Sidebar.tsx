'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  PackagePlus,
  Calculator,
  RefreshCw,
  Wallet,
  Receipt,
  Boxes,
  Layers,
  Store,
  FileBarChart,
  History,
  X,
} from 'lucide-react';

interface SidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({ mobileOpen = false, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();

  const navigationGroups = [
    {
      title: 'Operasional',
      items: [
        { label: 'Dashboard', href: '/', icon: LayoutDashboard },
        { label: 'Distribusi', href: '/titip', icon: PackagePlus },
        { label: 'Rekap Laku', href: '/hitung-ulang', icon: Calculator },
        { label: 'Tarik & Ganti', href: '/tarik-ganti', icon: RefreshCw },
        { label: 'Pembayaran', href: '/pembayaran', icon: Wallet },
      ],
    },
    {
      title: 'Master Data & Stok',
      items: [
        { label: 'Katalog & Varian', href: '/katalog', icon: Boxes },
        { label: 'Batch Produksi & Stok', href: '/batch', icon: Layers },
        { label: 'Mitra Toko', href: '/mitra', icon: Store },
      ],
    },
    {
      title: 'Keuangan & Audit',
      items: [
        { label: 'Pengeluaran', href: '/pengeluaran', icon: Receipt },
        { label: 'Laporan', href: '/laporan', icon: FileBarChart },
        { label: 'Riwayat', href: '/riwayat', icon: History },
      ],
    },
  ];

  const content = (
    <div className="flex flex-col h-full bg-emerald-50/60 border-r border-emerald-100/80 p-4">
      {/* Mobile Drawer Header */}
      <div className="flex items-center justify-between pb-4 border-b border-emerald-100 md:hidden mb-4">
        <div>
          <h2 className="font-bold text-gray-900">Menu Navigasi</h2>
          <p className="text-xs text-emerald-800/70">Semua Fitur Warisan Mandeh</p>
        </div>
        <button
          onClick={onCloseMobile}
          className="p-1.5 rounded-lg text-emerald-700 hover:text-emerald-950 hover:bg-emerald-100/80 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto">
        {navigationGroups.map((group) => (
          <div key={group.title}>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800/70 mb-2 px-2.5">
              {group.title}
            </p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onCloseMobile}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${isActive
                      ? 'bg-emerald-700 text-white font-semibold shadow-xs'
                      : 'text-emerald-950/80 hover:bg-emerald-100/70 hover:text-emerald-950'
                      }`}
                  >
                    <Icon
                      className={`w-4 h-4 ${isActive ? 'text-white' : 'text-emerald-700/70'
                        }`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar (Sticky & Stay on Scroll) */}
      <aside className="hidden md:block w-64 shrink-0 border-r border-emerald-100/80 sticky top-[61px] h-[calc(100vh-61px)] overflow-hidden print:hidden">
        {content}
      </aside>

      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden print:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs animate-in fade-in"
            onClick={onCloseMobile}
          />
          <div className="fixed inset-y-0 right-0 w-4/5 max-w-xs bg-emerald-50/95 shadow-2xl z-50 animate-in slide-in-from-right duration-200">
            {content}
          </div>
        </div>
      )}
    </>
  );
}

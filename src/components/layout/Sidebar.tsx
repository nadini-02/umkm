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
      title: 'Operasional Lapangan (HP)',
      items: [
        { label: 'Beranda / Ringkasan', href: '/', icon: LayoutDashboard },
        { label: 'Titip Barang', href: '/titip', icon: PackagePlus },
        { label: 'Hitung Ulang (Sesuai Laku)', href: '/hitung-ulang', icon: Calculator },
        { label: 'Tarik & Ganti (Bayar Awal)', href: '/tarik-ganti', icon: RefreshCw },
        { label: 'Catat Pembayaran', href: '/pembayaran', icon: Wallet },
      ],
    },
    {
      title: 'Master Data & Stok',
      items: [
        { label: 'Katalog & Varian', href: '/katalog', icon: Boxes },
        { label: 'Batch Produksi & Stok', href: '/batch', icon: Layers },
        { label: 'Mitra Toko Titipan', href: '/mitra', icon: Store },
      ],
    },
    {
      title: 'Keuangan & Audit',
      items: [
        { label: 'Catat Pengeluaran', href: '/pengeluaran', icon: Receipt },
        { label: 'Laporan Keuangan & Stok', href: '/laporan', icon: FileBarChart },
        { label: 'Riwayat Semua Kejadian', href: '/riwayat', icon: History },
      ],
    },
  ];

  const content = (
    <div className="flex flex-col h-full bg-white border-r border-gray-100 p-4">
      {/* Mobile Drawer Header */}
      <div className="flex items-center justify-between pb-4 border-b border-gray-100 md:hidden mb-4">
        <div>
          <h2 className="font-bold text-gray-900">Menu Navigasi</h2>
          <p className="text-xs text-gray-500">Semua Fitur Warisan Mandeh</p>
        </div>
        <button
          onClick={onCloseMobile}
          className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto">
        {navigationGroups.map((group) => (
          <div key={group.title}>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2 px-2.5">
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
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-emerald-50 text-emerald-800 font-semibold'
                        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 ${
                        isActive ? 'text-emerald-700' : 'text-gray-400'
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
      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-64 shrink-0 border-r border-gray-100 min-h-[calc(100vh-61px)]">
        {content}
      </aside>

      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs animate-in fade-in"
            onClick={onCloseMobile}
          />
          <div className="fixed inset-y-0 right-0 w-4/5 max-w-xs bg-white shadow-2xl z-50 animate-in slide-in-from-right duration-200">
            {content}
          </div>
        </div>
      )}
    </>
  );
}

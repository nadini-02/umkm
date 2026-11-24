'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/firebase/auth-context';
import { Store, Lock, Mail, AlertCircle, ArrowRight, Eye, EyeOff, X, KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export default function LoginPage() {
  const router = useRouter();
  const { login, isMock } = useAuth();
  const demoEmail = process.env.NEXT_PUBLIC_OWNER_EMAIL || 'admin123@gmail.com';
  const demoPassword = process.env.NEXT_PUBLIC_OWNER_PASSWORD || 'password123';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUseDemo = () => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Email wajib diisi.');
      return;
    }

    if (!password) {
      setError('Kata sandi wajib diisi.');
      return;
    }

    setLoading(true);

    try {
      await login(trimmedEmail, password);
      router.push('/');
    } catch (err: unknown) {
      const errObj = typeof err === 'object' && err !== null ? (err as { code?: string; message?: string }) : null;
      const code = errObj?.code || '';
      const message = errObj?.message || '';

      if (
        [
          'auth/invalid-credential',
          'auth/user-not-found',
          'auth/wrong-password',
          'auth/invalid-login-credentials',
        ].includes(code) ||
        message.includes('auth/invalid-credential') ||
        message.includes('auth/wrong-password') ||
        message.includes('auth/user-not-found') ||
        message.includes('Email atau kata sandi salah')
      ) {
        setError('Email atau kata sandi yang Anda masukkan salah. Silakan periksa kembali.');
      } else if (code === 'auth/invalid-email' || message.includes('auth/invalid-email')) {
        setError('Format email tidak valid. Pastikan penulisan email sudah benar (contoh: owner@warisanmandeh.com).');
      } else if (code === 'auth/user-disabled' || message.includes('auth/user-disabled')) {
        setError('Akun ini telah dinonaktifkan. Silakan hubungi administrator.');
      } else if (code === 'auth/too-many-requests' || message.includes('auth/too-many-requests')) {
        setError('Terlalu banyak percobaan masuk yang gagal. Akses sementara dibatasi demi keamanan, coba lagi beberapa menit lagi.');
      } else if (code === 'auth/network-request-failed' || message.includes('auth/network-request-failed')) {
        setError('Gagal terhubung ke server. Periksa koneksi internet Anda dan coba lagi.');
      } else if (err instanceof Error && err.message) {
        setError(err.message);
      } else {
        setError('Email atau kata sandi salah. Silakan periksa kembali.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-b from-emerald-50/70 via-gray-50 to-gray-100">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-gray-100 p-6 sm:p-8 transition-all">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <div className="w-14 h-14 bg-gradient-to-br from-emerald-600 to-emerald-700 rounded-2xl flex items-center justify-center text-white mx-auto shadow-lg shadow-emerald-600/30 mb-3.5">
            <Store className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-black text-gray-900 tracking-tight">Warisan Mandeh</h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">Sistem Pencatatan Operasional & Finansial UMKM</p>
        </div>

        {/* Demo Mode Banner (if mock) */}
        {isMock && (
          <div className="mb-5 p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5">
              <KeyRound className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-amber-900">Mode Demo / Uji Coba</p>
                <p className="mt-0.5 text-amber-800 text-[11px]">
                  Email: <span className="font-mono font-bold text-amber-950">{demoEmail}</span>
                  <br />
                  Password: <span className="font-mono font-bold text-amber-950">{demoPassword}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleUseDemo}
              className="px-2.5 py-1 text-[11px] font-bold bg-amber-200/80 hover:bg-amber-300 text-amber-950 rounded-lg transition-colors shrink-0"
            >
              Isi Demo
            </button>
          </div>
        )}

        {/* NOTIFIKASI ERROR (TAMPIL JELAS KETIKA EMAIL/PASSWORD SALAH) */}
        {error && (
          <div
            role="alert"
            aria-live="assertive"
            className="mb-5 p-4 bg-red-50 border-2 border-red-300 rounded-2xl text-xs text-red-900 shadow-sm animate-in fade-in slide-in-from-top-1 duration-200"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-extrabold text-red-950 text-sm">Gagal Masuk</p>
                  <p className="text-red-800 leading-relaxed font-medium">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                className="p-1 text-red-500 hover:text-red-800 rounded-lg transition-colors shrink-0 -mr-1 -mt-1"
                aria-label="Tutup notifikasi error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Form Login */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Email Input */}
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
              Email Owner
            </label>
            <div className="relative">
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="nama@warisanmandeh.com"
                className={`w-full pl-10 pr-3.5 py-2.5 bg-white border rounded-xl text-sm transition-colors text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 min-h-[44px] ${
                  error
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                    : 'border-gray-300 focus:border-emerald-500 focus:ring-emerald-200'
                }`}
              />
              <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Password Input with Visibility Toggle */}
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
              Kata Sandi
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="••••••••"
                className={`w-full pl-10 pr-11 py-2.5 bg-white border rounded-xl text-sm transition-colors text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 min-h-[44px] ${
                  error
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                    : 'border-gray-300 focus:border-emerald-500 focus:ring-emerald-200'
                }`}
              />
              <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-600 rounded-lg transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center"
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Submit Button */}
          <div className="pt-2">
            <Button
              type="submit"
              size="lg"
              loading={loading}
              className="w-full flex items-center justify-center gap-2 font-bold min-h-[48px] text-sm shadow-md shadow-emerald-700/20 active:scale-[0.99] transition-transform"
            >
              <span>{loading ? 'Memverifikasi Akun...' : 'Masuk Sekarang'}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </Button>
          </div>
        </form>

        <div className="mt-6 text-center text-xs text-gray-400">
          Aplikasi Internal Khusus Owner • Warisan Mandeh
        </div>
      </div>
    </div>
  );
}

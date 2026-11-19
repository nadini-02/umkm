'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/firebase/auth-context';
import { Store, Lock, Mail, AlertCircle, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export default function LoginPage() {
  const router = useRouter();
  const { login, isMock } = useAuth();

  const [email, setEmail] = useState('owner@warisanmandeh.com');
  const [password, setPassword] = useState('password123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await login(email, password);
      router.push('/');
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Gagal masuk ke sistem. Silakan periksa kredensial Anda.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-b from-emerald-50/60 to-gray-100">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-gray-100 p-6 sm:p-8">
        <div className="text-center mb-6">
          <div className="w-14 h-14 bg-emerald-600 rounded-2xl flex items-center justify-center text-white mx-auto shadow-lg shadow-emerald-600/30 mb-3">
            <Store className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900">Warisan Mandeh</h2>
          <p className="text-sm text-gray-500 mt-1">Masuk ke Sistem Pencatatan UMKM</p>
        </div>

        {isMock && (
          <div className="mb-6 p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-800 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Mode Uji Coba Lokal / Demo</p>
              <p className="mt-0.5 text-amber-700">
                Gunakan email: <span className="font-mono font-medium">owner@warisanmandeh.com</span> dan kata sandi: <span className="font-mono font-medium">password123</span>
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <div className="relative">
              <Input
                label="Email Owner"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@warisanmandeh.com"
                className="pl-10"
              />
              <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-[34px]" />
            </div>
          </div>

          <div>
            <div className="relative">
              <Input
                label="Kata Sandi"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="pl-10"
              />
              <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-[34px]" />
            </div>
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              size="lg"
              loading={loading}
              className="w-full flex items-center justify-center gap-2"
            >
              <span>Masuk Sekarang</span>
              <ArrowRight className="w-4 h-4" />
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

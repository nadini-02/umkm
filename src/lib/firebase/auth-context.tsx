'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  browserSessionPersistence,
  setPersistence,
} from 'firebase/auth';
import { auth, isMockFirebase } from './config';

interface AuthContextType {
  user: User | { email: string; uid: string } | null;
  loading: boolean;
  isMock: boolean;
  login: (email: string, pass: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  isMock: false,
  login: async () => { },
  logout: async () => { },
});

export const MOCK_STORAGE_KEY = 'warisan_mandeh_mock_user';
export const SESSION_EXPIRY_KEY = 'warisan_mandeh_session_expires_at';
// Session login dibatasi maksimal 10 jam dan berakhir saat browser ditutup
export const SESSION_DURATION_MS = 10 * 60 * 60 * 1000;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | { email: string; uid: string } | null>(null);
  const [loading, setLoading] = useState(true);

  // Bersihkan sisa legacy session di localStorage agar tidak ada sesi lama yang menggantung
  const purgeLegacyLocalStorage = () => {
    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem(MOCK_STORAGE_KEY);
        localStorage.removeItem(SESSION_EXPIRY_KEY);
      }
    } catch {
      // Abaikan jika storage diblokir
    }
  };

  useEffect(() => {
    purgeLegacyLocalStorage();

    if (isMockFirebase) {
      let restoredUser: { email: string; uid: string } | null = null;
      try {
        const stored = sessionStorage.getItem(MOCK_STORAGE_KEY);
        const expiresAt = Number(sessionStorage.getItem(SESSION_EXPIRY_KEY));

        if (stored && expiresAt && expiresAt > Date.now()) {
          restoredUser = JSON.parse(stored);
        } else {
          sessionStorage.removeItem(MOCK_STORAGE_KEY);
          sessionStorage.removeItem(SESSION_EXPIRY_KEY);
        }
      } catch {
        sessionStorage.removeItem(MOCK_STORAGE_KEY);
        sessionStorage.removeItem(SESSION_EXPIRY_KEY);
      }

      queueMicrotask(() => {
        setUser(restoredUser);
        setLoading(false);
      });
      return;
    }

    let unsubscribe = () => { };
    let active = true;

    // Pastikan Firebase Auth hanya bertahan di sesi browser (sessionStorage)
    void setPersistence(auth, browserSessionPersistence)
      .then(() => {
        if (!active) return;
        unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
          if (!active) return;

          let sessionExpiresAt: number | null = null;
          try {
            const raw = sessionStorage.getItem(SESSION_EXPIRY_KEY);
            if (raw) sessionExpiresAt = Number(raw);
          } catch {
            sessionExpiresAt = null;
          }

          // Jika ada currentUser dari Firebase tapi sessionStorage kosong (browser baru dibuka setelah ditutup)
          // atau session telah melewati 10 jam (sessionExpiresAt <= Date.now()), paksa sign out!
          if (currentUser && (!sessionExpiresAt || sessionExpiresAt <= Date.now())) {
            try {
              sessionStorage.removeItem(SESSION_EXPIRY_KEY);
              await firebaseSignOut(auth);
            } catch {
              // Abaikan jika gagal
            }
            if (active) {
              setUser(null);
              setLoading(false);
            }
          } else {
            if (active) {
              setUser(currentUser);
              setLoading(false);
            }
          }
        });
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Monitor aktif untuk auto-logout jika melewati 10 jam atau saat tab kembali aktif
  useEffect(() => {
    if (!user) return;

    const checkExpiry = () => {
      try {
        const raw = sessionStorage.getItem(SESSION_EXPIRY_KEY);
        const expiresAt = raw ? Number(raw) : null;
        if (!expiresAt || expiresAt <= Date.now()) {
          sessionStorage.removeItem(SESSION_EXPIRY_KEY);
          if (isMockFirebase) {
            sessionStorage.removeItem(MOCK_STORAGE_KEY);
            setUser(null);
          } else {
            void firebaseSignOut(auth).then(() => setUser(null));
          }
        }
      } catch {
        // Abaikan
      }
    };

    let remainingTime = 0;
    try {
      const raw = sessionStorage.getItem(SESSION_EXPIRY_KEY);
      const expiresAt = raw ? Number(raw) : null;
      if (expiresAt) {
        remainingTime = Math.max(0, expiresAt - Date.now());
      }
    } catch {
      remainingTime = 0;
    }

    const timeout = window.setTimeout(() => {
      checkExpiry();
    }, remainingTime || SESSION_DURATION_MS);

    // Cek ketika tab/jendela kembali dibuka atau difokuskan (misal laptop baru nyala dari sleep)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkExpiry();
      }
    };

    window.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', checkExpiry);

    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', checkExpiry);
    };
  }, [user]);

  const login = async (email: string, pass: string) => {
    const expiresAt = Date.now() + SESSION_DURATION_MS;

    if (isMockFirebase) {
      const ownerEmail = process.env.NEXT_PUBLIC_OWNER_EMAIL || 'admin123@gmail.com';
      const ownerPassword = process.env.NEXT_PUBLIC_OWNER_PASSWORD || 'password123';
      if (email.toLowerCase() === ownerEmail.toLowerCase() && pass === ownerPassword) {
        const mockUser = {
          email: ownerEmail,
          uid: 'owner-mandeh-uid-1',
        };
        // Gunakan sessionStorage agar hilang saat browser ditutup
        sessionStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(mockUser));
        sessionStorage.setItem(SESSION_EXPIRY_KEY, String(expiresAt));
        purgeLegacyLocalStorage();
        setUser(mockUser);
      } else {
        throw new Error('Email atau kata sandi salah.');
      }
    } else {
      // Tetapkan browserSessionPersistence sebelum login agar token tidak disimpan di local disk
      await setPersistence(auth, browserSessionPersistence);
      try {
        // Simpan sebelum sign-in agar listener auth tidak menganggap sesi baru kedaluwarsa.
        sessionStorage.setItem(SESSION_EXPIRY_KEY, String(expiresAt));
        await signInWithEmailAndPassword(auth, email, pass);
        purgeLegacyLocalStorage();
      } catch (error) {
        sessionStorage.removeItem(SESSION_EXPIRY_KEY);
        throw error;
      }
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      sessionStorage.removeItem(MOCK_STORAGE_KEY);
      sessionStorage.removeItem(SESSION_EXPIRY_KEY);
      purgeLegacyLocalStorage();

      if (isMockFirebase) {
        setUser(null);
      } else {
        await firebaseSignOut(auth);
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, isMock: isMockFirebase, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

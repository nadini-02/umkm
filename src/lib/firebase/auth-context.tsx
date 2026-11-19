'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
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
  login: async () => {},
  logout: async () => {},
});

const MOCK_STORAGE_KEY = 'warisan_mandeh_mock_user';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | { email: string; uid: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isMockFirebase) {
      const stored = localStorage.getItem(MOCK_STORAGE_KEY);
      if (stored) {
        try {
          setUser(JSON.parse(stored));
        } catch {
          setUser(null);
        }
      }
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const login = async (email: string, pass: string) => {
    setLoading(true);
    try {
      if (isMockFirebase) {
        // Mock authentication check
        const ownerEmail = process.env.NEXT_PUBLIC_OWNER_EMAIL || 'owner@warisanmandeh.com';
        if (email.toLowerCase() === ownerEmail.toLowerCase() && pass.length >= 6) {
          const mockUser = {
            email: ownerEmail,
            uid: 'owner-mandeh-uid-1',
          };
          localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(mockUser));
          setUser(mockUser);
        } else {
          throw new Error('Email atau kata sandi owner salah. (Default demo: owner@warisanmandeh.com / password123)');
        }
      } else {
        await signInWithEmailAndPassword(auth, email, pass);
      }
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      if (isMockFirebase) {
        localStorage.removeItem(MOCK_STORAGE_KEY);
        setUser(null);
      } else {
        await firebaseSignOut(auth);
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

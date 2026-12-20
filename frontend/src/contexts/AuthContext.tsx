import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../services/api';

export type UserRole = 'DONOR' | 'HOSPITAL' | 'BLOOD_BANK' | 'NGO' | 'ADMIN';

export interface AuthUser {
  id: string;
  email: string;
  phone: string;
  full_name: string;
  role: UserRole;
  language: string;
  is_phone_verified: boolean;
  is_email_verified: boolean;
  profile: Record<string, any>;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  lastWsEvent: any;
  login: (email: string, password: string) => Promise<AuthUser>;
  setSessionFromTokenResponse: (data: { access_token: string; refresh_token: string; user: AuthUser }) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastWsEvent, setLastWsEvent] = useState<any>(null);

  const refreshUser = async () => {
    const token = localStorage.getItem('lc_access_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiFetch<AuthUser>('/auth/me');
      setUser(me);
    } catch {
      localStorage.removeItem('lc_access_token');
      localStorage.removeItem('lc_refresh_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  useEffect(() => {
    if (!user) return;
    const token = localStorage.getItem('lc_access_token');
    const wsBase = import.meta.env.VITE_WS_BASE_URL || 'ws://127.0.0.1:8000/ws';
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`${wsBase}?token=${token || ''}`);
      ws.onmessage = (event) => {
        try {
          setLastWsEvent(JSON.parse(event.data));
        } catch {
          // ignore malformed ws message
        }
      };
    } catch {
      // ignore ws connection errors in offline mode
    }
    return () => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [user?.id]);

  const setSessionFromTokenResponse = (data: { access_token: string; refresh_token: string; user: AuthUser }) => {
    localStorage.setItem('lc_access_token', data.access_token);
    localStorage.setItem('lc_refresh_token', data.refresh_token);
    setUser(data.user);
  };

  const login = async (email: string, password: string): Promise<AuthUser> => {
    const data = await apiFetch<{ access_token: string; refresh_token: string; user: AuthUser }>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }
    );
    setSessionFromTokenResponse(data);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('lc_access_token');
    localStorage.removeItem('lc_refresh_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, lastWsEvent, login, setSessionFromTokenResponse, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};

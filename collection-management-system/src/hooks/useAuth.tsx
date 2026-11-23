import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../shared/types';
import { apiRequest, storeTokens, clearTokens, getAccessToken } from '../services/api/client';
import { getDatabase } from '../database/sqlite';

interface AuthContextType {
  user: User | null;
  role: 'admin' | 'agent' | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isOfflineMode: boolean;
  login: (username: string, password: string) => Promise<{ success: boolean; message?: string }>;
  logout: () => Promise<void>;
  refreshOfflineStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as any);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOfflineMode, setIsOfflineMode] = useState(false);

  useEffect(() => {
    restoreSession();
  }, []);

  async function restoreSession() {
    setIsLoading(true);
    try {
      const db = await getDatabase();
      const cached = await db.getFirstAsync<any>('SELECT * FROM cached_session LIMIT 1');

      if (cached) {
        const cachedUser: User = {
          id: cached.user_id,
          username: cached.username,
          fullName: cached.full_name,
          role: cached.role as any,
          status: cached.status as any,
          createdAt: cached.last_active_at,
        };
        setUser(cachedUser);

        // Verify if token is still valid with server
        const token = await getAccessToken();
        if (token) {
          const testRes = await apiRequest('/api/members?limit=1');
          if (!testRes.success) {
            setIsOfflineMode(true);
          } else {
            setIsOfflineMode(false);
          }
        } else {
          setIsOfflineMode(true);
        }
      }
    } catch (e) {
      console.error('Session restore error', e);
    } finally {
      setIsLoading(false);
    }
  }

  async function login(username: string, password: string): Promise<{ success: boolean; message?: string }> {
    setIsLoading(true);
    try {
      const res = await apiRequest<{ accessToken: string; refreshToken: string; user: User }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ username, password, deviceId: 'mobile-app' }),
        }
      );

      if (res.success && res.data) {
        await storeTokens(res.data.accessToken, res.data.refreshToken);
        setUser(res.data.user);
        setIsOfflineMode(false);

        // Persist to local SQLite cached_session
        const db = await getDatabase();
        await db.runAsync('DELETE FROM cached_session');
        await db.runAsync(
          `INSERT INTO cached_session (user_id, username, full_name, role, status, last_active_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            res.data.user.id,
            res.data.user.username,
            res.data.user.fullName,
            res.data.user.role,
            res.data.user.status,
            new Date().toISOString(),
          ]
        );

        return { success: true };
      } else {
        return { success: false, message: res.message || 'Login failed' };
      }
    } catch (err: any) {
      return { success: false, message: err.message || 'Login request error' };
    } finally {
      setIsLoading(false);
    }
  }

  async function logout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {}
    await clearTokens();
    const db = await getDatabase();
    await db.runAsync('DELETE FROM cached_session');
    setUser(null);
  }

  async function refreshOfflineStatus() {
    const res = await apiRequest('/health');
    setIsOfflineMode(!res.success);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role || null,
        isAuthenticated: !!user,
        isLoading,
        isOfflineMode,
        login,
        logout,
        refreshOfflineStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

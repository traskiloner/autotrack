import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getApiBaseUrl } from '../lib/mediaUrl';

interface User {
  id: number;
  username: string;
  email: string;
  role: string;
}

interface AuthContextType {
  token: string | null;
  user: User | null;
  isAuthenticated: boolean;
  loading: boolean;
  isOfflineMode: boolean;
  lastCacheSyncAt: string | null;
  login: (token: string, user: User, refreshToken?: string) => void;
  registerUser: (token: string, user: User, refreshToken?: string) => void;
  logout: () => void;
  apiFetch: <T = any>(path: string, options?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const OFFLINE_CACHE_PREFIX = 'autotrack_offline_cache_';

// Shared singleton promise to avoid race conditions when multiple requests return 401
let refreshPromise: Promise<string | null> | null = null;

function buildCacheKey(userId: number | undefined, path: string): string {
  return `${OFFLINE_CACHE_PREFIX}u${userId || 0}_${path}`;
}

function clearUserOfflineCache() {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(OFFLINE_CACHE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore storage cleanup error
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [lastCacheSyncAt, setLastCacheSyncAt] = useState<string | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOfflineMode(false);
    const handleOffline = () => setIsOfflineMode(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('refreshToken');
    clearUserOfflineCache();
    setToken(null);
    setUser(null);
  }, []);

  const login = useCallback((newToken: string, newUser: User, newRefreshToken?: string) => {
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(newUser));
    if (newRefreshToken) {
      localStorage.setItem('refreshToken', newRefreshToken);
    }
    setToken(newToken);
    setUser(newUser);
  }, []);

  const registerUser = useCallback((newToken: string, newUser: User, newRefreshToken?: string) => {
    login(newToken, newUser, newRefreshToken);
  }, [login]);

  useEffect(() => {
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');

    if (storedToken && storedUser) {
      try {
        const parsed = JSON.parse(storedUser);
        setToken(storedToken);
        setUser(parsed);
      } catch {
        logout();
      }
    }
    setLoading(false);
  }, [logout]);

  const apiFetch = useCallback(async <T = any>(path: string, options: RequestInit = {}): Promise<T> => {
    const apiBase = getApiBaseUrl();
    const url = `${apiBase}${path}`;
    const method = (options.method || 'GET').toUpperCase();
    const isCacheableGet = method === 'GET' && path.startsWith('/api/') && !path.startsWith('/api/admin/setup-check');

    let currentUserId = user?.id;
    if (!currentUserId) {
      try {
        const rawUser = localStorage.getItem('user');
        if (rawUser) currentUserId = JSON.parse(rawUser)?.id;
      } catch {
        // Ignore
      }
    }

    const headers = new Headers(options.headers || {});
    const currentToken = token || localStorage.getItem('token');
    if (currentToken) {
      headers.set('Authorization', `Bearer ${currentToken}`);
    }
    if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    let res: Response;
    try {
      res = await fetch(url, {
        ...options,
        headers,
      });
    } catch (networkErr) {
      // Offline read-cache fallback for GET requests (e.g. underground garage without signal)
      if (isCacheableGet) {
        try {
          const cachedRaw = localStorage.getItem(buildCacheKey(currentUserId, path));
          if (cachedRaw) {
            const parsedCache = JSON.parse(cachedRaw) as { timestamp: string; data: T };
            setIsOfflineMode(true);
            setLastCacheSyncAt(parsedCache.timestamp);
            return parsedCache.data;
          }
        } catch {
          // Ignore malformed cache
        }
      }
      setIsOfflineMode(true);
      throw new Error(
        method === 'GET'
          ? 'Sin conexión al servidor y sin datos guardados en caché para esta vista.'
          : 'No se puede guardar cambios sin conexión a Internet.'
      );
    }

    if (!res.ok) {
      const currentRefreshToken = localStorage.getItem('refreshToken');
      const isAuthEndpoint =
        path.startsWith('/api/auth/refresh') ||
        path.startsWith('/api/auth/login') ||
        path.startsWith('/api/auth/register') ||
        path.startsWith('/api/auth/forgot-password') ||
        path.startsWith('/api/auth/reset-password');

      if (res.status === 401 && currentRefreshToken && !isAuthEndpoint) {
        if (!refreshPromise) {
          refreshPromise = (async () => {
            try {
              const refreshRes = await fetch(`${apiBase}/api/auth/refresh`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refreshToken: currentRefreshToken }),
              });

              if (refreshRes.ok) {
                const refreshData = await refreshRes.json();
                login(refreshData.token, refreshData.user, refreshData.refreshToken);
                return refreshData.token as string;
              } else {
                logout();
                return null;
              }
            } catch (err) {
              console.error('Error refreshing token:', err);
              return null;
            } finally {
              refreshPromise = null;
            }
          })();
        }

        const refreshedToken = await refreshPromise;

        if (refreshedToken) {
          const newHeaders = new Headers(options.headers || {});
          newHeaders.set('Authorization', `Bearer ${refreshedToken}`);
          if (!(options.body instanceof FormData) && !newHeaders.has('Content-Type')) {
            newHeaders.set('Content-Type', 'application/json');
          }

          res = await fetch(url, {
            ...options,
            headers: newHeaders,
          });
        }
      }
    }

    if (!res.ok) {
      let errorMessage = 'Ha ocurrido un error en el servidor';
      try {
        const errJson = await res.json();
        errorMessage = errJson.message || errorMessage;
      } catch {
        // Fallback to text or generic error
      }

      // ONLY logout on 401 when token cannot be refreshed. Never on 403 (Forbidden)!
      if (
        res.status === 401 &&
        (errorMessage === 'Token is not valid' ||
          errorMessage === 'No token provided, authorization denied' ||
          errorMessage === 'Sesión expirada. Por favor, inicia sesión de nuevo.' ||
          errorMessage === 'Tu cuenta ha sido deshabilitada por el administrador')
      ) {
        logout();
      }

      throw new Error(errorMessage);
    }

    setIsOfflineMode(false);

    if (res.status === 204) return null as T;

    try {
      const jsonData = (await res.json()) as T;
      if (isCacheableGet && currentToken) {
        try {
          const nowIso = new Date().toISOString();
          localStorage.setItem(
            buildCacheKey(currentUserId, path),
            JSON.stringify({ timestamp: nowIso, data: jsonData })
          );
          setLastCacheSyncAt(nowIso);
        } catch {
          // Ignore quota exceeded
        }
      }
      return jsonData;
    } catch {
      return null as T;
    }
  }, [token, user?.id, login, logout]);

  const value: AuthContextType = {
    token,
    user,
    isAuthenticated: !!token,
    loading,
    isOfflineMode,
    lastCacheSyncAt,
    login,
    registerUser,
    logout,
    apiFetch,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth debe ser utilizado dentro de un AuthProvider');
  }
  return context;
};

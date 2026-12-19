import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { userHasPermission } from '../config/rbac';
import {
  ApiError,
  apiRequest,
  getStoredToken,
  setStoredToken,
} from '../lib/apiClient';
import { offlineDb } from '../lib/offlineDb';
import { isOfflineNetworkError } from '../lib/offlineSyncEngine';
import type { AuthUser, Permission, SessionInfo } from '../types/common';

interface AuthContextValue {
  user: AuthUser | null;
  session: SessionInfo | null;
  isAuthenticated: boolean;
  isOfflineSession: boolean;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  signOutAll: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasPermission: (permission: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function notifyAuthChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('agfms:auth-changed'));
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [isOfflineSession, setIsOfflineSession] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(() => Boolean(getStoredToken()));

  const clearSessionState = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setSession(null);
    setIsOfflineSession(false);
    void offlineDb.clearAuthSessionSnapshot();
    void offlineDb.clearCachedRecords();
    notifyAuthChanged();
  }, []);

  const refreshProfile = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setSession(null);
      setIsOfflineSession(false);
      setLoading(false);
      return;
    }

    try {
      const res = await apiRequest<{ user: AuthUser; session: SessionInfo | null }>(
        '/auth/me'
      );
      setUser(res.user);
      setSession(res.session);
      setIsOfflineSession(false);
      await offlineDb.saveAuthSessionSnapshot(res.user, res.session);
      notifyAuthChanged();
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        clearSessionState();
      } else if (isOfflineNetworkError(err)) {
        // Offline cold launch or reload: keep previously authenticated staff session
        // active using cached IndexedDB snapshot so field data stays accessible & never lost.
        const cachedAuth = await offlineDb.getAuthSessionSnapshot();
        if (cachedAuth?.user) {
          setUser(cachedAuth.user);
          setSession(cachedAuth.session);
          setIsOfflineSession(true);
        } else {
          setUser(null);
          setSession(null);
        }
      } else {
        const cachedAuth = await offlineDb.getAuthSessionSnapshot();
        if (cachedAuth?.user) {
          setUser(cachedAuth.user);
          setSession(cachedAuth.session);
          setIsOfflineSession(true);
        } else {
          clearSessionState();
        }
      }
    } finally {
      setLoading(false);
    }
  }, [clearSessionState]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    const handleOnline = () => {
      if (getStoredToken()) {
        void refreshProfile();
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [refreshProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    const res = await apiRequest<{
      token: string;
      session: SessionInfo;
      user: AuthUser;
    }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setStoredToken(res.token);
    setUser(res.user);
    setSession(res.session);
    setIsOfflineSession(false);
    await offlineDb.saveAuthSessionSnapshot(res.user, res.session);
    notifyAuthChanged();
  }, []);

  const signOut = useCallback(async () => {
    const token = getStoredToken();
    if (token) {
      try {
        await apiRequest<{ revoked: boolean }>('/auth/logout', {
          method: 'POST',
          timeoutMs: 3000,
        });
      } catch {
        // Always revoke locally even if offline or already expired
      }
    }
    clearSessionState();
  }, [clearSessionState]);

  const signOutAll = useCallback(async () => {
    const token = getStoredToken();
    if (token) {
      try {
        await apiRequest<{ revokedCount: number }>('/auth/logout-all', {
          method: 'POST',
          timeoutMs: 4000,
        });
      } catch {
        // Fall through to local cleanup
      }
    }
    clearSessionState();
  }, [clearSessionState]);

  const hasPermission = useCallback(
    (permission: Permission) => userHasPermission(user, permission),
    [user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      isAuthenticated: Boolean(user),
      isOfflineSession,
      loading,
      signIn,
      signOut,
      signOutAll,
      refreshProfile,
      hasPermission,
    }),
    [
      user,
      session,
      isOfflineSession,
      loading,
      signIn,
      signOut,
      signOutAll,
      refreshProfile,
      hasPermission,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

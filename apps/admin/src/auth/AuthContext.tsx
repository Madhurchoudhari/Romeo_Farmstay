import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { RoleName, type AdminLoginInput } from '@romeo/shared';
import {
  api,
  configureApiAuth,
  type AuthSessionResponse,
  type AuthUser,
  type FarmhouseRecord,
} from '../lib/apiClient.js';

const REFRESH_STORAGE_KEY = 'romeo_admin_refresh_token';
const USER_STORAGE_KEY = 'romeo_admin_user';

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  assignedFarmhouses: FarmhouseRecord[];
  activeFarmhouse: FarmhouseRecord | null;
  setActiveFarmhouseId: (id: string) => void;
  hasRole: (role: string) => boolean;
  hasPermission: (permission: string) => boolean;
  login: (input: AdminLoginInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const raw = sessionStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AuthUser;
    } catch {
      return null;
    }
  });
  const [isInitializing, setIsInitializing] = useState<boolean>(
    () => Boolean(sessionStorage.getItem(REFRESH_STORAGE_KEY))
  );
  const [assignedFarmhouses, setAssignedFarmhouses] = useState<FarmhouseRecord[]>([]);
  const [activeFarmhouseId, setActiveFarmhouseId] = useState<string>('');

  const accessTokenRef = useRef<string | null>(null);
  const refreshPromiseRef = useRef<Promise<string | null> | null>(null);

  const clearSession = useCallback(() => {
    accessTokenRef.current = null;
    sessionStorage.removeItem(REFRESH_STORAGE_KEY);
    sessionStorage.removeItem(USER_STORAGE_KEY);
    setUser(null);
    setAssignedFarmhouses([]);
    setActiveFarmhouseId('');
  }, []);

  const applySession = useCallback((session: AuthSessionResponse) => {
    accessTokenRef.current = session.accessToken;
    sessionStorage.setItem(REFRESH_STORAGE_KEY, session.refreshToken);
    sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(session.user));
    setUser(session.user);
  }, []);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    const storedRefresh = sessionStorage.getItem(REFRESH_STORAGE_KEY);
    if (!storedRefresh) {
      return null;
    }

    const promise = api
      .refresh(storedRefresh)
      .then((res) => {
        applySession(res.data);
        return res.data.accessToken;
      })
      .catch(() => {
        clearSession();
        return null;
      })
      .finally(() => {
        refreshPromiseRef.current = null;
      });

    refreshPromiseRef.current = promise;
    return promise;
  }, [applySession, clearSession]);

  useEffect(() => {
    configureApiAuth({
      getAccessToken: () => accessTokenRef.current,
      refreshSession,
      onUnauthorized: clearSession,
    });
  }, [refreshSession, clearSession]);

  useEffect(() => {
    const storedRefresh = sessionStorage.getItem(REFRESH_STORAGE_KEY);
    if (!storedRefresh) {
      setIsInitializing(false);
      return;
    }
    void refreshSession().finally(() => setIsInitializing(false));
  }, [refreshSession]);

  useEffect(() => {
    const isFarmhouseStaff = Boolean(
      user?.roles.some((r) => r !== RoleName.SUPER_ADMIN && r !== RoleName.CUSTOMER)
    );
    if (!user || !isFarmhouseStaff) {
      setAssignedFarmhouses([]);
      return;
    }
    void api
      .getMyFarmhouses()
      .then((res) => {
        setAssignedFarmhouses(res.data);
        setActiveFarmhouseId((prev) =>
          prev && res.data.some((f) => f.id === prev) ? prev : (res.data[0]?.id ?? '')
        );
      })
      .catch(() => undefined);
  }, [user]);

  const login = useCallback(
    async (input: AdminLoginInput): Promise<AuthUser> => {
      const res = await api.loginAdmin(input);
      applySession(res.data);
      return res.data.user;
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    try {
      await api.logout(false);
    } catch {
      // ignore if already expired
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const hasRole = useCallback(
    (role: string) => Boolean(user?.roles.includes(role)),
    [user]
  );

  const hasPermission = useCallback(
    (permission: string) => Boolean(user?.permissions?.includes(permission)),
    [user]
  );

  const activeFarmhouse =
    assignedFarmhouses.find((f) => f.id === activeFarmhouseId) ?? assignedFarmhouses[0] ?? null;

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isInitializing,
        assignedFarmhouses,
        activeFarmhouse,
        setActiveFarmhouseId,
        hasRole,
        hasPermission,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

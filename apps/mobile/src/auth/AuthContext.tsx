import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import type { AdminLoginInput } from '@romeo/shared';
import {
  configureMobileApiAuth,
  mobileApi,
  type MobileAuthUser,
  type MobileFarmhouse,
  type MobileSessionResponse,
} from '../lib/apiClient';

const REFRESH_KEY = 'romeo_mobile_refresh_token';
const USER_KEY = 'romeo_mobile_user';
const BIOMETRIC_KEY = 'romeo_mobile_biometric_enabled';
const PUSH_TOKEN_KEY = 'romeo_mobile_push_token';

interface AuthContextValue {
  user: MobileAuthUser | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  isLockedByBiometrics: boolean;
  biometricEnabled: boolean;
  farmhouses: MobileFarmhouse[];
  activeFarmhouse: MobileFarmhouse | null;
  setActiveFarmhouseId: (id: string) => void;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
  unlockWithBiometrics: () => Promise<boolean>;
  login: (input: AdminLoginInput) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<MobileAuthUser | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  const [isLockedByBiometrics, setIsLockedByBiometrics] = useState(false);
  const [farmhouses, setFarmhouses] = useState<MobileFarmhouse[]>([]);
  const [activeFarmhouseId, setActiveFarmhouseId] = useState('');

  const accessTokenRef = useRef<string | null>(null);
  const refreshPromiseRef = useRef<Promise<string | null> | null>(null);

  const clearSession = useCallback(async () => {
    accessTokenRef.current = null;
    await SecureStore.deleteItemAsync(REFRESH_KEY).catch(() => undefined);
    await SecureStore.deleteItemAsync(USER_KEY).catch(() => undefined);
    setUser(null);
    setFarmhouses([]);
    setActiveFarmhouseId('');
    setIsLockedByBiometrics(false);
  }, []);

  const applySession = useCallback(async (session: MobileSessionResponse) => {
    accessTokenRef.current = session.accessToken;
    await SecureStore.setItemAsync(REFRESH_KEY, session.refreshToken);
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(session.user));
    setUser(session.user);
  }, []);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    const storedRefresh = await SecureStore.getItemAsync(REFRESH_KEY);
    if (!storedRefresh) return null;

    const promise = mobileApi
      .refresh(storedRefresh)
      .then(async (res) => {
        await applySession(res.data);
        return res.data.accessToken;
      })
      .catch(async () => {
        await clearSession();
        return null;
      })
      .finally(() => {
        refreshPromiseRef.current = null;
      });

    refreshPromiseRef.current = promise;
    return promise;
  }, [applySession, clearSession]);

  useEffect(() => {
    configureMobileApiAuth({
      getAccessToken: () => accessTokenRef.current,
      refreshSession,
      onUnauthorized: () => {
        void clearSession();
      },
    });
  }, [refreshSession, clearSession]);

  useEffect(() => {
    void (async () => {
      try {
        const [bioRaw, storedRefresh] = await Promise.all([
          SecureStore.getItemAsync(BIOMETRIC_KEY),
          SecureStore.getItemAsync(REFRESH_KEY),
        ]);
        const bioOn = bioRaw === 'true';
        setBiometricEnabledState(bioOn);

        if (storedRefresh) {
          const refreshed = await refreshSession();
          if (refreshed && bioOn) {
            setIsLockedByBiometrics(true);
          }
        }
      } finally {
        setIsInitializing(false);
      }
    })();
  }, [refreshSession]);

  useEffect(() => {
    if (!user) {
      setFarmhouses([]);
      return;
    }
    void mobileApi
      .getMyFarmhouses()
      .then((res) => {
        setFarmhouses(res.data);
        setActiveFarmhouseId((prev) =>
          prev && res.data.some((f) => f.id === prev) ? prev : (res.data[0]?.id ?? '')
        );
      })
      .catch(() => undefined);
  }, [user]);

  const login = useCallback(
    async (input: AdminLoginInput) => {
      const res = await mobileApi.login(input);
      await applySession(res.data);
      setIsLockedByBiometrics(false);
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    try {
      const pushToken = await SecureStore.getItemAsync(PUSH_TOKEN_KEY);
      if (pushToken) {
        await mobileApi.unregisterDeviceToken({ token: pushToken }).catch(() => undefined);
        await SecureStore.deleteItemAsync(PUSH_TOKEN_KEY).catch(() => undefined);
      }
      await mobileApi.logout().catch(() => undefined);
    } finally {
      await clearSession();
    }
  }, [clearSession]);

  const setBiometricEnabled = useCallback(async (enabled: boolean) => {
    await SecureStore.setItemAsync(BIOMETRIC_KEY, enabled ? 'true' : 'false');
    setBiometricEnabledState(enabled);
  }, []);

  const unlockWithBiometrics = useCallback(async () => {
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock Romeo Farmstay Admin',
    });
    if (res.success) {
      setIsLockedByBiometrics(false);
      return true;
    }
    return false;
  }, []);

  const activeFarmhouse =
    farmhouses.find((f) => f.id === activeFarmhouseId) ??
    (farmhouses.length > 0 ? farmhouses[0] : null);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isInitializing,
        isLockedByBiometrics,
        biometricEnabled,
        farmhouses,
        activeFarmhouse,
        setActiveFarmhouseId,
        setBiometricEnabled,
        unlockWithBiometrics,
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

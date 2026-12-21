import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { secureDelete, secureGet, secureSet } from '../lib/secureStorage';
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
    await secureDelete(REFRESH_KEY).catch(() => undefined);
    await secureDelete(USER_KEY).catch(() => undefined);
    setUser(null);
    setFarmhouses([]);
    setActiveFarmhouseId('');
    setIsLockedByBiometrics(false);
  }, []);

  const applySession = useCallback(async (session: MobileSessionResponse) => {
    accessTokenRef.current = session.accessToken;
    await secureSet(REFRESH_KEY, session.refreshToken);
    await secureSet(USER_KEY, JSON.stringify(session.user));
    setUser(session.user);
  }, []);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    const storedRefresh = await secureGet(REFRESH_KEY);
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
          secureGet(BIOMETRIC_KEY),
          secureGet(REFRESH_KEY),
        ]);
        const bioOn = bioRaw === 'true' && Platform.OS !== 'web';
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
      const pushToken = await secureGet(PUSH_TOKEN_KEY);
      if (pushToken) {
        await mobileApi.unregisterDeviceToken({ token: pushToken }).catch(() => undefined);
        await secureDelete(PUSH_TOKEN_KEY).catch(() => undefined);
      }
      await mobileApi.logout().catch(() => undefined);
    } finally {
      await clearSession();
    }
  }, [clearSession]);

  const setBiometricEnabled = useCallback(async (enabled: boolean) => {
    await secureSet(BIOMETRIC_KEY, enabled ? 'true' : 'false');
    setBiometricEnabledState(enabled);
  }, []);

  const unlockWithBiometrics = useCallback(async () => {
    if (Platform.OS === 'web') return false;
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock Roamio Farmstay Admin',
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

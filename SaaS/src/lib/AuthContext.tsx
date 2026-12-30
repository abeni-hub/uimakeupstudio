import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, clearTokens, getAccessToken, setTokens } from '@/lib/api';
import type { AuthPayload, Profile, Tenant } from '@/lib/types';

interface AuthContextValue {
  profile: Profile | null;
  tenant: Tenant | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  demoLogin: (email: string) => Promise<void>;
  registerSalon: (payload: {
    salon_name: string;
    slug: string;
    full_name: string;
    email: string;
    password: string;
    phone?: string;
    currency?: string;
  }) => Promise<void>;
  acceptInvite: (payload: {
    token: string;
    password: string;
    full_name?: string;
    phone?: string;
  }) => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [loading, setLoading] = useState(true);

  const applyPayload = useCallback((data: AuthPayload) => {
    setTokens(data.access, data.refresh);
    setProfile(data.user);
    setTenant(data.tenant);
  }, []);

  const refreshWorkspace = useCallback(async () => {
    const data = await api.get<{ user: Profile; tenant: Tenant | null }>('/auth/me/');
    setProfile(data.user);
    setTenant(data.tenant);
  }, []);

  const signOut = useCallback(() => {
    clearTokens();
    setProfile(null);
    setTenant(null);
  }, []);

  useEffect(() => {
    const onExpired = () => signOut();
    window.addEventListener('beautyos:session-expired', onExpired);

    (async () => {
      if (!getAccessToken()) {
        setLoading(false);
        return;
      }
      try {
        await refreshWorkspace();
      } catch {
        signOut();
      } finally {
        setLoading(false);
      }
    })();

    return () => window.removeEventListener('beautyos:session-expired', onExpired);
  }, [refreshWorkspace, signOut]);

  const login = useCallback(
    async (email: string, password: string) => {
      const data = await api.post<AuthPayload>('/auth/login/', { email, password }, { auth: false });
      applyPayload(data);
    },
    [applyPayload]
  );

  const demoLogin = useCallback(
    async (email: string) => {
      const data = await api.post<AuthPayload>('/auth/demo-login/', { email }, { auth: false });
      applyPayload(data);
    },
    [applyPayload]
  );

  const registerSalon = useCallback(
    async (payload: {
      salon_name: string;
      slug: string;
      full_name: string;
      email: string;
      password: string;
      phone?: string;
      currency?: string;
    }) => {
      const data = await api.post<AuthPayload>('/auth/register-salon/', payload, { auth: false });
      applyPayload(data);
    },
    [applyPayload]
  );

  const acceptInvite = useCallback(
    async (payload: { token: string; password: string; full_name?: string; phone?: string }) => {
      const data = await api.post<AuthPayload>('/auth/accept-invite/', payload, { auth: false });
      applyPayload(data);
    },
    [applyPayload]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      profile,
      tenant,
      loading,
      login,
      demoLogin,
      registerSalon,
      acceptInvite,
      refreshWorkspace,
      signOut,
    }),
    [profile, tenant, loading, login, demoLogin, registerSalon, acceptInvite, refreshWorkspace, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

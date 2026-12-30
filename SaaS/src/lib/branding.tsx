import { useEffect } from 'react';
import { useAuth } from '@/lib/AuthContext';
import type { Tenant } from '@/lib/types';

export function applyBranding(tenant: Tenant | null) {
  const root = document.documentElement;
  if (tenant) {
    root.style.setProperty('--brand-primary', tenant.primary_color);
    root.style.setProperty('--brand-secondary', tenant.secondary_color);
    root.style.setProperty('--brand-accent', tenant.accent_color);
    document.title = `${tenant.name} — BeautyOS`;
  } else {
    root.style.setProperty('--brand-primary', '#B4854C');
    root.style.setProperty('--brand-secondary', '#8A5F2C');
    root.style.setProperty('--brand-accent', '#D97706');
    document.title = 'BeautyOS';
  }
}

export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const { tenant } = useAuth();
  useEffect(() => {
    applyBranding(tenant);
  }, [tenant]);
  return <>{children}</>;
}

export function useBranding() {
  const { tenant } = useAuth();
  return {
    tenant,
    primary: tenant?.primary_color ?? '#B4854C',
    secondary: tenant?.secondary_color ?? '#8A5F2C',
    accent: tenant?.accent_color ?? '#D97706',
    name: tenant?.name ?? 'BeautyOS',
    currency: tenant?.currency ?? 'ETB',
  };
}

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { PlatformOverview } from '@/lib/types';

export function usePlatformData(months = 6) {
  const [data, setData] = useState<PlatformOverview>({
    tenants: [],
    stats: {
      total_tenants: 0,
      active_tenants: 0,
      trial_tenants: 0,
      suspended_tenants: 0,
      total_staff: 0,
      monthly_revenue: 0,
    },
    plans: [],
    growth: [],
    mrr_history: [],
    users: [],
    activity: [],
    tickets: [],
    branches: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const overview = await api.get<PlatformOverview>(`/platform/overview/?months=${months}`);
      setData(overview);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load platform console.');
    } finally {
      setLoading(false);
    }
  }, [months]);

  useEffect(() => {
    void load();
  }, [load]);

  return { ...data, loading, error, reload: load };
}

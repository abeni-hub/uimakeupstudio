import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarDays,
  ShoppingCart,
  Users,
  Scissors,
  Package,
  Building2,
  Wallet,
  Menu,
  X,
  LogOut,
  Bell,
  Truck,
  BanknoteIcon,
  Gift,
  BarChart3,
  Settings,
  LifeBuoy,
  Film,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { ROLE_LABELS, type AppNotification } from '@/lib/types';

export type PageKey =
  | 'dashboard'
  | 'appointments'
  | 'orders'
  | 'customers'
  | 'services'
  | 'website'
  | 'inventory'
  | 'branches'
  | 'finance'
  | 'suppliers'
  | 'packages'
  | 'payroll'
  | 'reports'
  | 'settings'
  | 'support';

const NAV_ITEMS: { key: PageKey; path: string; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'dashboard', path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'appointments', path: '/appointments', label: 'Appointments', icon: CalendarDays },
  { key: 'orders', path: '/orders', label: 'Orders & POS', icon: ShoppingCart },
  { key: 'customers', path: '/customers', label: 'Customers', icon: Users },
  { key: 'packages', path: '/packages', label: 'Packages', icon: Gift },
  { key: 'services', path: '/services', label: 'Services', icon: Scissors },
  { key: 'website', path: '/website', label: 'Website Media', icon: Film },
  { key: 'inventory', path: '/inventory', label: 'Inventory', icon: Package },
  { key: 'suppliers', path: '/suppliers', label: 'Suppliers & POs', icon: Truck },
  { key: 'branches', path: '/branches', label: 'Branches & Staff', icon: Building2 },
  { key: 'payroll', path: '/payroll', label: 'Payroll', icon: BanknoteIcon },
  { key: 'finance', path: '/finance', label: 'Finance', icon: Wallet },
  { key: 'reports', path: '/reports', label: 'Reports', icon: BarChart3 },
  { key: 'settings', path: '/settings', label: 'Settings', icon: Settings },
  { key: 'support', path: '/support', label: 'Support', icon: LifeBuoy },
];

export function Shell({ children }: { children: ReactNode }) {
  const { profile, tenant, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [bellOpen, setBellOpen] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (!tenant) return;
    try {
      const data = await api.get<AppNotification[]>('/salon/notifications/');
      setNotifications(data);
    } catch {
      // silent background poll
    }
  }, [tenant]);

  useEffect(() => {
    if (!tenant) return;
    void loadNotifications();
    const timer = window.setInterval(() => {
      if (!document.hidden) void loadNotifications();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [tenant, loadNotifications]);

  const unread = notifications.filter((n) => !n.is_read).length;

  const markAllRead = async () => {
    if (unread === 0) return;
    await api.post('/salon/notifications/mark-all-read/');
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const activeItem = NAV_ITEMS.find((i) => location.pathname.startsWith(i.path)) ?? NAV_ITEMS[0];

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5 pr-12 lg:pr-5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg brand-bg shadow-sm">
          <Scissors className="text-white" size={18} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">{tenant?.name ?? 'BeautyOS'}</p>
          <p className="text-xs text-stone-400">{profile ? ROLE_LABELS[profile.role] : ''}</p>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.key}
            to={item.path}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive ? 'bg-white/10 text-white' : 'text-stone-400 hover:bg-white/5 hover:text-white'
              }`
            }
          >
            <item.icon size={18} />
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 px-2 py-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-semibold text-white">
            {(profile?.full_name ?? '?').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{profile?.full_name}</p>
            <p className="truncate text-xs text-stone-400">{profile?.email}</p>
          </div>
          <button
            onClick={signOut}
            title="Sign out"
            className="rounded-lg p-2 text-stone-400 hover:bg-white/10 hover:text-white"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#faf8f5]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-[#120a05] lg:block">
        {sidebar}
      </aside>

      {mobileOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setMobileOpen(false)} />
          <aside className="fixed inset-y-0 left-0 z-50 w-64 bg-[#120a05] lg:hidden">
            <button
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-4 rounded-lg p-1 text-stone-400 hover:text-white"
            >
              <X size={18} />
            </button>
            {sidebar}
          </aside>
        </>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-stone-200 bg-white/90 px-4 backdrop-blur lg:px-8">
          <button
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 lg:hidden"
          >
            <Menu size={20} />
          </button>
          <h1 className="text-sm font-semibold text-stone-900">{activeItem.label}</h1>
          <div className="ml-auto flex items-center gap-2">
            {tenant && (
              <span
                className={`badge capitalize ${
                  tenant.status === 'active'
                    ? 'bg-emerald-50 text-emerald-700'
                    : tenant.status === 'trial'
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-red-50 text-red-700'
                }`}
              >
                {tenant.status}
              </span>
            )}
            <div className="relative">
              <button
                onClick={() => {
                  const next = !bellOpen;
                  setBellOpen(next);
                  if (next) void loadNotifications();
                }}
                className="relative rounded-lg p-2 text-stone-500 hover:bg-stone-100"
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell size={18} />
                {unread > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
                    {unread}
                  </span>
                )}
              </button>
              {bellOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setBellOpen(false)} />
                  <div className="absolute right-0 z-40 mt-2 w-80 rounded-xl border border-stone-200 bg-white shadow-xl">
                    <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
                      <p className="text-sm font-semibold text-stone-900">Notifications</p>
                      {unread > 0 && (
                        <button className="brand-text text-xs font-medium hover:underline" onClick={markAllRead}>
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-8 text-center text-sm text-stone-400">No notifications yet.</p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setBellOpen(false);
                              if (n.link_page) navigate(`/${n.link_page}`);
                            }}
                            className={`block w-full border-b border-stone-50 px-4 py-3 text-left hover:bg-stone-50 ${
                              n.is_read ? '' : 'bg-amber-50/40'
                            }`}
                          >
                            <p className="text-sm font-medium text-stone-900">{n.title}</p>
                            {n.body && <p className="mt-0.5 text-xs text-stone-500">{n.body}</p>}
                            <p className="mt-1 text-[11px] text-stone-400">
                              {new Date(n.created_at).toLocaleString()}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
        <main className="p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

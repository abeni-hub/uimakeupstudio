import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import { BrandingProvider } from '@/lib/branding';
import { Shell } from '@/components/Shell';
import { Spinner } from '@/components/ui';
import { PlatformConsole } from '@/platform/PlatformConsole';
import { TicketsScreen } from '@/platform/TicketsScreen';
import { LoginScreen } from '@/screens/LoginScreen';
import { SignupScreen } from '@/screens/SignupScreen';
import { DashboardScreen } from '@/screens/DashboardScreen';
import { AppointmentsScreen } from '@/screens/AppointmentsScreen';
import { OrdersScreen } from '@/screens/OrdersScreen';
import { CustomersScreen } from '@/screens/CustomersScreen';
import { ServicesScreen } from '@/screens/ServicesScreen';
import { InventoryScreen } from '@/screens/InventoryScreen';
import { BranchesScreen } from '@/screens/BranchesScreen';
import { FinanceScreen } from '@/screens/FinanceScreen';
import { SuppliersScreen } from '@/screens/SuppliersScreen';
import { PackagesScreen } from '@/screens/PackagesScreen';
import { PayrollScreen } from '@/screens/PayrollScreen';
import { ReportsScreen } from '@/screens/ReportsScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { WebsiteMediaScreen } from '@/screens/WebsiteMediaScreen';

function AppRoutes() {
  const { profile, tenant, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf8f5]">
        <Spinner label="Loading BeautyOS…" />
      </div>
    );
  }

  if (!profile) {
    return (
      <Routes>
        <Route path="/login" element={<LoginScreen />} />
        <Route path="/signup" element={<SignupScreen />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  if (profile.role === 'platform_owner') {
    return (
      <Routes>
        <Route path="/platform/*" element={<PlatformConsole />} />
        <Route path="*" element={<Navigate to="/platform" replace />} />
      </Routes>
    );
  }

  if (!tenant) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] px-4 text-center">
        <div>
          <h1 className="text-lg font-semibold text-stone-900">No workspace linked</h1>
          <p className="mt-2 max-w-md text-sm text-stone-500">
            Your account is not linked to a salon workspace. Ask your salon owner to send you a staff invite.
          </p>
        </div>
      </div>
    );
  }

  return (
    <Shell>
      <Routes>
        <Route path="/dashboard" element={<DashboardScreen />} />
        <Route path="/appointments" element={<AppointmentsScreen />} />
        <Route path="/orders" element={<OrdersScreen />} />
        <Route path="/customers" element={<CustomersScreen />} />
        <Route path="/packages" element={<PackagesScreen />} />
        <Route path="/services" element={<ServicesScreen />} />
        <Route path="/website" element={<WebsiteMediaScreen />} />
        <Route path="/inventory" element={<InventoryScreen />} />
        <Route path="/suppliers" element={<SuppliersScreen />} />
        <Route path="/branches" element={<BranchesScreen />} />
        <Route path="/payroll" element={<PayrollScreen />} />
        <Route path="/finance" element={<FinanceScreen />} />
        <Route path="/reports" element={<ReportsScreen />} />
        <Route path="/settings" element={<SettingsScreen />} />
        <Route path="/support" element={<TicketsScreen />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Shell>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <BrandingProvider>
          <AppRoutes />
        </BrandingProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views_auth import (
    AcceptInviteView,
    ChangePasswordView,
    DemoAccountsView,
    DemoLoginView,
    LoginView,
    MeView,
    RefreshTokenView,
    RegisterSalonView,
)
from .views_platform import (
    PlatformOverviewView,
    PlatformPlansView,
    PlatformTenantDetailView,
    PlatformTenantStatusView,
    PlatformTenantSubscriptionView,
    PlatformTenantsView,
    PlatformTicketStatusView,
    PlatformTicketsView,
)
from .views_public import HealthCheckView, PublicBookingCreateView, PublicCatalogView
from .views_salon import (
    AppointmentViewSet,
    BranchViewSet,
    CustomerPackageViewSet,
    CustomerViewSet,
    DashboardView,
    ExpenseViewSet,
    FinanceOverviewView,
    InventoryItemViewSet,
    NotificationViewSet,
    OrderViewSet,
    PackageViewSet,
    PayrollPeriodViewSet,
    PurchaseOrderViewSet,
    ReportsView,
    ServiceCategoryViewSet,
    ServiceViewSet,
    StaffViewSet,
    SupplierViewSet,
    SupportTicketViewSet,
    TenantSettingsView,
    WebsiteMediaUploadView,
    WebsiteMediaViewSet,
)

salon_router = DefaultRouter()
salon_router.register('branches', BranchViewSet, basename='branch')
salon_router.register('staff', StaffViewSet, basename='staff')
salon_router.register('service-categories', ServiceCategoryViewSet, basename='service-category')
salon_router.register('services', ServiceViewSet, basename='service')
salon_router.register('customers', CustomerViewSet, basename='customer')
salon_router.register('appointments', AppointmentViewSet, basename='appointment')
salon_router.register('orders', OrderViewSet, basename='order')
salon_router.register('inventory', InventoryItemViewSet, basename='inventory')
salon_router.register('suppliers', SupplierViewSet, basename='supplier')
salon_router.register('purchase-orders', PurchaseOrderViewSet, basename='purchase-order')
salon_router.register('packages', PackageViewSet, basename='package')
salon_router.register('customer-packages', CustomerPackageViewSet, basename='customer-package')
salon_router.register('payroll', PayrollPeriodViewSet, basename='payroll')
salon_router.register('expenses', ExpenseViewSet, basename='expense')
salon_router.register('notifications', NotificationViewSet, basename='notification')
salon_router.register('tickets', SupportTicketViewSet, basename='ticket')
salon_router.register('website-media', WebsiteMediaViewSet, basename='website-media')

urlpatterns = [
    # Auth
    path('auth/login/', LoginView.as_view(), name='auth-login'),
    path('auth/refresh/', RefreshTokenView.as_view(), name='auth-refresh'),
    path('auth/register-salon/', RegisterSalonView.as_view(), name='auth-register-salon'),
    path('auth/accept-invite/', AcceptInviteView.as_view(), name='auth-accept-invite'),
    path('auth/me/', MeView.as_view(), name='auth-me'),
    path('auth/change-password/', ChangePasswordView.as_view(), name='auth-change-password'),
    path('auth/demo-accounts/', DemoAccountsView.as_view(), name='auth-demo-accounts'),
    path('auth/demo-login/', DemoLoginView.as_view(), name='auth-demo-login'),

    # Salon workspace
    path('salon/dashboard/', DashboardView.as_view(), name='salon-dashboard'),
    path('salon/finance/', FinanceOverviewView.as_view(), name='salon-finance'),
    path('salon/reports/', ReportsView.as_view(), name='salon-reports'),
    path('salon/settings/', TenantSettingsView.as_view(), name='salon-settings'),
    path('salon/website-media/upload/', WebsiteMediaUploadView.as_view(), name='salon-website-media-upload'),
    path('salon/', include(salon_router.urls)),

    # Platform super-admin (strictly IsPlatformOwner)
    path('platform/overview/', PlatformOverviewView.as_view(), name='platform-overview'),
    path('platform/tenants/', PlatformTenantsView.as_view(), name='platform-tenants'),
    path('platform/tenants/<uuid:pk>/', PlatformTenantDetailView.as_view(), name='platform-tenant-detail'),
    path('platform/tenants/<uuid:pk>/status/', PlatformTenantStatusView.as_view(), name='platform-tenant-status'),
    path('platform/tenants/<uuid:pk>/subscription/', PlatformTenantSubscriptionView.as_view(), name='platform-tenant-subscription'),
    path('platform/plans/', PlatformPlansView.as_view(), name='platform-plans'),
    path('platform/tickets/', PlatformTicketsView.as_view(), name='platform-tickets'),
    path('platform/tickets/<uuid:pk>/', PlatformTicketStatusView.as_view(), name='platform-ticket-status'),

    # Public health & website API
    path('health/', HealthCheckView.as_view(), name='health-check'),
    path('public/<slug:slug>/catalog/', PublicCatalogView.as_view(), name='public-catalog'),
    path('public/<slug:slug>/bookings/', PublicBookingCreateView.as_view(), name='public-booking'),
]

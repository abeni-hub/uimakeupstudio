from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import (
    Appointment,
    AuditLog,
    Branch,
    Customer,
    CustomerPackage,
    Employee,
    Expense,
    InventoryItem,
    Notification,
    Order,
    OrderItem,
    Package,
    Payment,
    PayrollEntry,
    PayrollPeriod,
    Plan,
    PurchaseOrder,
    PurchaseOrderItem,
    Service,
    ServiceCategory,
    StaffInvite,
    StockMovement,
    Supplier,
    SupportTicket,
    Tenant,
    User,
    WebsiteMedia,
)


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    ordering = ['email']
    list_display = ['email', 'full_name', 'role', 'tenant', 'status', 'is_active']
    list_filter = ['role', 'status', 'is_active']
    search_fields = ['email', 'full_name']
    fieldsets = (
        (None, {'fields': ('email', 'password')}),
        ('Profile', {'fields': ('full_name', 'phone', 'tenant', 'role', 'status', 'avatar_url')}),
        ('Permissions', {'fields': ('is_active', 'is_staff', 'is_superuser', 'groups', 'user_permissions')}),
    )
    add_fieldsets = (
        (None, {'classes': ('wide',), 'fields': ('email', 'full_name', 'role', 'tenant', 'password1', 'password2')}),
    )


admin.site.register([
    Plan, Tenant, Branch, StaffInvite, ServiceCategory, Service, Customer, Employee,
    Appointment, Supplier, InventoryItem, StockMovement, Order, OrderItem, Payment,
    Expense, PurchaseOrder, PurchaseOrderItem, PayrollPeriod, PayrollEntry,
    Package, CustomerPackage, Notification, AuditLog, SupportTicket, WebsiteMedia,
])

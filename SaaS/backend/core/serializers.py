from decimal import Decimal

from rest_framework import serializers

from .models import (
    Appointment,
    AuditLog,
    Branch,
    Customer,
    CustomerPackage,
    Employee,
    Expense,
    INVITABLE_ROLES,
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
    Role,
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


class PlanSerializer(serializers.ModelSerializer):
    price_monthly_major = serializers.SerializerMethodField()

    class Meta:
        model = Plan
        fields = [
            'id', 'code', 'name', 'price_monthly', 'price_monthly_major',
            'currency', 'max_branches', 'max_staff', 'max_storage_mb',
            'max_services', 'enabled_modules', 'is_active', 'created_at',
        ]

    def get_price_monthly_major(self, obj: Plan) -> float:
        return round(obj.price_monthly / 100, 2)


class TenantSerializer(serializers.ModelSerializer):
    plan_id = serializers.UUIDField(read_only=True)
    plan_name = serializers.CharField(source='plan.name', read_only=True, default=None)

    class Meta:
        model = Tenant
        fields = [
            'id', 'name', 'slug', 'status', 'plan_id', 'plan_name',
            'owner_email', 'phone', 'address', 'currency', 'timezone',
            'primary_color', 'secondary_color', 'accent_color',
            'logo_url', 'favicon_url', 'login_tagline',
            'secondary_phone', 'telegram_url', 'instagram_url', 'tiktok_url',
            'hours_text', 'hours_text_am', 'hero_title', 'hero_title_am', 'hero_copy', 'hero_copy_am',
            'work_title', 'work_title_am', 'work_copy', 'work_copy_am',
            'gallery_title', 'gallery_title_am', 'gallery_copy', 'gallery_copy_am',
            'studio_title', 'studio_title_am', 'studio_copy', 'studio_copy_am',
            'trial_ends_at', 'subscription_ends_at', 'created_at', 'updated_at',
        ]
        # Owners/GMs cannot change status, plan, slug, or subscription expiry.
        read_only_fields = ['id', 'slug', 'status', 'plan_id', 'plan_name', 'owner_email', 'trial_ends_at', 'subscription_ends_at', 'created_at', 'updated_at']


class UserSerializer(serializers.ModelSerializer):
    tenant_id = serializers.UUIDField(read_only=True)
    tenant_name = serializers.CharField(source='tenant.name', read_only=True, default=None)

    class Meta:
        model = User
        fields = [
            'id', 'email', 'full_name', 'phone', 'tenant_id', 'tenant_name',
            'role', 'status', 'avatar_url', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'email', 'tenant_id', 'tenant_name', 'role', 'status', 'created_at', 'updated_at']


class BranchSerializer(serializers.ModelSerializer):
    tenant_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = Branch
        fields = ['id', 'tenant_id', 'name', 'address', 'phone', 'is_main', 'working_hours', 'is_active', 'created_at']
        read_only_fields = ['id', 'tenant_id', 'created_at']


class EmployeeBriefSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source='user.full_name', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)
    role = serializers.CharField(source='user.role', read_only=True)
    status = serializers.CharField(source='user.status', read_only=True)
    phone = serializers.CharField(source='user.phone', read_only=True)
    branch_id = serializers.UUIDField(read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True, default=None)

    class Meta:
        model = Employee
        fields = [
            'id', 'user_id', 'full_name', 'email', 'phone', 'role', 'status',
            'employee_code', 'position', 'branch_id', 'branch_name',
            'salary_type', 'salary_amount', 'commission_pct', 'commission_fixed',
            'hire_date', 'is_active', 'created_at',
        ]


class StaffInviteSerializer(serializers.ModelSerializer):
    branch_id = serializers.UUIDField(required=False, allow_null=True)
    role = serializers.ChoiceField(choices=[(r, Role(r).label) for r in INVITABLE_ROLES])
    is_valid = serializers.BooleanField(read_only=True)

    class Meta:
        model = StaffInvite
        fields = ['id', 'email', 'full_name', 'phone', 'role', 'position', 'branch_id', 'token', 'is_valid', 'accepted_at', 'expires_at', 'created_at']
        read_only_fields = ['id', 'token', 'is_valid', 'accepted_at', 'expires_at', 'created_at']


class ServiceCategorySerializer(serializers.ModelSerializer):
    tenant_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = ServiceCategory
        fields = ['id', 'tenant_id', 'name', 'sort_order']
        read_only_fields = ['id', 'tenant_id']


class ServiceSerializer(serializers.ModelSerializer):
    tenant_id = serializers.UUIDField(read_only=True)
    category_id = serializers.UUIDField(required=False, allow_null=True)
    category_name = serializers.CharField(source='category.name', read_only=True, default=None)

    class Meta:
        model = Service
        fields = [
            'id', 'tenant_id', 'category_id', 'category_name', 'name', 'name_am',
            'description', 'description_am', 'image_url', 'price', 'duration_minutes',
            'prep_minutes', 'cleanup_minutes', 'required_skill',
            'sort_order', 'show_on_website', 'is_bundle', 'is_active', 'created_at',
        ]
        read_only_fields = ['id', 'tenant_id', 'category_name', 'created_at']


class CustomerSerializer(serializers.ModelSerializer):
    tenant_id = serializers.UUIDField(read_only=True)
    orders_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Customer
        fields = [
            'id', 'tenant_id', 'full_name', 'phone', 'email', 'birthday', 'gender',
            'notes', 'loyalty_points', 'preferred_services', 'photo_consent',
            'is_active', 'orders_count', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'tenant_id', 'loyalty_points', 'orders_count', 'created_at', 'updated_at']


class AppointmentSerializer(serializers.ModelSerializer):
    tenant_id = serializers.UUIDField(read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    customer_name = serializers.CharField(source='customer.full_name', read_only=True)
    customer_phone = serializers.CharField(source='customer.phone', read_only=True, default=None)
    employee_name = serializers.CharField(source='employee.user.full_name', read_only=True, default=None)
    service_name = serializers.CharField(source='service.name', read_only=True, default=None)

    class Meta:
        model = Appointment
        fields = [
            'id', 'tenant_id', 'branch_id', 'branch_name', 'customer_id', 'customer_name',
            'customer_phone', 'employee_id', 'employee_name', 'service_id', 'service_name',
            'appointment_number', 'scheduled_date', 'start_time', 'end_time',
            'status', 'source', 'deposit', 'notes', 'created_at', 'updated_at',
        ]


class PaymentSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source='order.order_number', read_only=True)
    received_by_name = serializers.CharField(source='received_by.full_name', read_only=True, default=None)

    class Meta:
        model = Payment
        fields = ['id', 'order_id', 'order_number', 'amount', 'method', 'reference', 'received_by_name', 'received_at', 'notes']


class OrderItemSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.full_name', read_only=True, default=None)

    class Meta:
        model = OrderItem
        fields = [
            'id', 'item_kind', 'service_id', 'inventory_item_id', 'name',
            'quantity', 'unit_price', 'total_line', 'employee_id', 'employee_name', 'commission_rate',
        ]


class OrderSerializer(serializers.ModelSerializer):
    tenant_id = serializers.UUIDField(read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    customer_name = serializers.CharField(source='customer.full_name', read_only=True, default=None)
    customer_phone = serializers.CharField(source='customer.phone', read_only=True, default=None)
    order_items = OrderItemSerializer(many=True, read_only=True)
    payments = PaymentSerializer(many=True, read_only=True)
    paid_total = serializers.SerializerMethodField()
    balance_due = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            'id', 'tenant_id', 'branch_id', 'branch_name', 'customer_id', 'customer_name', 'customer_phone',
            'order_number', 'order_type', 'status', 'payment_status',
            'subtotal', 'discount', 'tax', 'total', 'paid_total', 'balance_due',
            'notes', 'appointment_id', 'order_items', 'payments', 'created_at', 'updated_at',
        ]

    def get_paid_total(self, obj: Order) -> float:
        return float(sum((p.amount for p in obj.payments.all()), Decimal('0')))

    def get_balance_due(self, obj: Order) -> float:
        paid = sum((p.amount for p in obj.payments.all()), Decimal('0'))
        return float(max(Decimal('0'), obj.total - paid))


class SupplierSerializer(serializers.ModelSerializer):
    tenant_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = Supplier
        fields = ['id', 'tenant_id', 'name', 'phone', 'email', 'address', 'notes', 'is_active', 'created_at']
        read_only_fields = ['id', 'tenant_id', 'created_at']


class InventoryItemSerializer(serializers.ModelSerializer):
    tenant_id = serializers.UUIDField(read_only=True)
    branch_id = serializers.UUIDField(required=False, allow_null=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True, default=None)

    class Meta:
        model = InventoryItem
        fields = [
            'id', 'tenant_id', 'branch_id', 'branch_name', 'name', 'sku', 'category', 'unit',
            'purchase_price', 'selling_price', 'stock_quantity', 'min_stock_level',
            'expiry_date', 'is_active', 'created_at', 'updated_at',
        ]
        # Stock levels only move via stock-movement ledger endpoint.
        read_only_fields = ['id', 'tenant_id', 'branch_name', 'stock_quantity', 'created_at', 'updated_at']


class StockMovementSerializer(serializers.ModelSerializer):
    inventory_item_name = serializers.CharField(source='inventory_item.name', read_only=True)
    inventory_item_unit = serializers.CharField(source='inventory_item.unit', read_only=True)
    created_by_name = serializers.CharField(source='created_by.full_name', read_only=True, default=None)

    class Meta:
        model = StockMovement
        fields = [
            'id', 'inventory_item_id', 'inventory_item_name', 'inventory_item_unit',
            'movement_type', 'quantity', 'reference', 'notes', 'created_by_name', 'created_at',
        ]


class ExpenseSerializer(serializers.ModelSerializer):
    tenant_id = serializers.UUIDField(read_only=True)
    branch_id = serializers.UUIDField(required=False, allow_null=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True, default=None)

    class Meta:
        model = Expense
        fields = ['id', 'tenant_id', 'branch_id', 'branch_name', 'category', 'description', 'amount', 'expense_date', 'paid_to', 'created_at']
        read_only_fields = ['id', 'tenant_id', 'branch_name', 'created_at']


class PurchaseOrderItemSerializer(serializers.ModelSerializer):
    inventory_item_name = serializers.CharField(source='inventory_item.name', read_only=True)
    inventory_item_unit = serializers.CharField(source='inventory_item.unit', read_only=True)

    class Meta:
        model = PurchaseOrderItem
        fields = ['id', 'inventory_item_id', 'inventory_item_name', 'inventory_item_unit', 'quantity', 'unit_cost', 'received_quantity', 'total_line']


class PurchaseOrderSerializer(serializers.ModelSerializer):
    supplier_name = serializers.CharField(source='supplier.name', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True, default=None)
    purchase_order_items = PurchaseOrderItemSerializer(many=True, read_only=True)

    class Meta:
        model = PurchaseOrder
        fields = [
            'id', 'supplier_id', 'supplier_name', 'branch_id', 'branch_name',
            'po_number', 'status', 'total', 'expected_date', 'received_at',
            'notes', 'purchase_order_items', 'created_at',
        ]


class PayrollEntrySerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.full_name', read_only=True)
    position = serializers.CharField(source='employee.position', read_only=True)
    salary_type = serializers.CharField(source='employee.salary_type', read_only=True)

    class Meta:
        model = PayrollEntry
        fields = [
            'id', 'period_id', 'employee_id', 'employee_name', 'position', 'salary_type',
            'units_worked', 'salary_amount', 'commission_amount', 'bonus_amount',
            'deduction_amount', 'net_amount', 'notes',
        ]


class PayrollPeriodSerializer(serializers.ModelSerializer):
    payroll_entries = PayrollEntrySerializer(many=True, read_only=True)

    class Meta:
        model = PayrollPeriod
        fields = ['id', 'period_start', 'period_end', 'status', 'total', 'paid_at', 'payroll_entries', 'created_at']


class PackageSerializer(serializers.ModelSerializer):
    tenant_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = Package
        fields = [
            'id', 'tenant_id', 'name', 'name_am', 'price', 'sessions_total', 'validity_days',
            'description', 'description_am', 'best_for', 'best_for_am',
            'items', 'items_am', 'photo_urls', 'sort_order', 'show_on_website',
            'is_active', 'created_at',
        ]
        read_only_fields = ['id', 'tenant_id', 'created_at']


class CustomerPackageSerializer(serializers.ModelSerializer):
    package_name = serializers.CharField(source='package.name', read_only=True)
    package_price = serializers.DecimalField(source='package.price', max_digits=12, decimal_places=2, read_only=True)
    customer_name = serializers.CharField(source='customer.full_name', read_only=True)
    customer_phone = serializers.CharField(source='customer.phone', read_only=True, default=None)
    order_number = serializers.CharField(source='order.order_number', read_only=True, default=None)

    class Meta:
        model = CustomerPackage
        fields = [
            'id', 'package_id', 'package_name', 'package_price',
            'customer_id', 'customer_name', 'customer_phone',
            'order_id', 'order_number', 'sessions_left', 'purchase_date',
            'expiry_date', 'status', 'created_at',
        ]


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ['id', 'audience_role', 'title', 'body', 'kind', 'link_page', 'is_read', 'created_at']


class AuditLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source='actor.full_name', read_only=True, default=None)
    tenant_name = serializers.CharField(source='tenant.name', read_only=True, default=None)

    class Meta:
        model = AuditLog
        fields = ['id', 'action', 'entity', 'entity_id', 'details', 'actor_name', 'tenant_name', 'created_at']


class SupportTicketSerializer(serializers.ModelSerializer):
    tenant_name = serializers.CharField(source='tenant.name', read_only=True, default=None)
    tenant_slug = serializers.CharField(source='tenant.slug', read_only=True, default=None)
    created_by_name = serializers.CharField(source='created_by.full_name', read_only=True, default=None)

    class Meta:
        model = SupportTicket
        fields = ['id', 'tenant_id', 'tenant_name', 'tenant_slug', 'subject', 'message', 'status', 'priority', 'created_by_name', 'created_at', 'updated_at']
        read_only_fields = ['id', 'tenant_id', 'tenant_name', 'tenant_slug', 'status', 'created_by_name', 'created_at', 'updated_at']


class WebsiteMediaSerializer(serializers.ModelSerializer):
    tenant_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = WebsiteMedia
        fields = [
            'id', 'tenant_id', 'section', 'title', 'title_am', 'subtitle', 'subtitle_am',
            'category', 'category_label', 'category_label_am', 'service_name',
            'media_type', 'media_url', 'poster_url', 'secondary_url', 'meta',
            'is_lead', 'is_tour', 'is_active', 'sort_order', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'tenant_id', 'created_at', 'updated_at']

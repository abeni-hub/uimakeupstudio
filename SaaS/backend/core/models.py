import secrets
import uuid
from decimal import Decimal

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.core.validators import MinValueValidator, RegexValidator
from django.db import models
from django.db.models import Q
from django.utils import timezone


def generate_invite_token() -> str:
    return secrets.token_urlsafe(32)


slug_validator = RegexValidator(
    regex=r'^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$',
    message='Workspace address must be 3-50 lowercase letters, numbers, or hyphens.',
)
hex_color_validator = RegexValidator(
    regex=r'^#[0-9a-fA-F]{6}$',
    message='Colors must be 6-digit hex codes like #9D174D.',
)


class Role(models.TextChoices):
    PLATFORM_OWNER = 'platform_owner', 'Platform Owner'
    SALON_OWNER = 'salon_owner', 'Salon Owner'
    GENERAL_MANAGER = 'general_manager', 'General Manager'
    BRANCH_MANAGER = 'branch_manager', 'Branch Manager'
    RECEPTIONIST = 'receptionist', 'Receptionist'
    HAIR_STYLIST = 'hair_stylist', 'Hair Stylist'
    NAIL_TECHNICIAN = 'nail_technician', 'Nail Technician'
    MAKEUP_ARTIST = 'makeup_artist', 'Makeup Artist'
    INVENTORY_MANAGER = 'inventory_manager', 'Inventory Manager'
    ACCOUNTANT = 'accountant', 'Accountant'
    HR_MANAGER = 'hr_manager', 'HR Manager'


STAFF_NON_PLATFORM_ROLES = [c for c in Role.values if c != Role.PLATFORM_OWNER]
INVITABLE_ROLES = [c for c in STAFF_NON_PLATFORM_ROLES if c != Role.SALON_OWNER]
MANAGER_ROLES = [Role.SALON_OWNER, Role.GENERAL_MANAGER]
OPS_MANAGER_ROLES = [Role.SALON_OWNER, Role.GENERAL_MANAGER, Role.BRANCH_MANAGER]
FRONT_DESK_ROLES = [*OPS_MANAGER_ROLES, Role.RECEPTIONIST]
ORDER_ROLES = [*FRONT_DESK_ROLES, Role.ACCOUNTANT]
INVENTORY_ROLES = [*OPS_MANAGER_ROLES, Role.INVENTORY_MANAGER]
STOCK_MOVE_ROLES = [*INVENTORY_ROLES, Role.RECEPTIONIST]
HR_ROLES = [*MANAGER_ROLES, Role.HR_MANAGER]
PAYROLL_READ_ROLES = [*OPS_MANAGER_ROLES, Role.ACCOUNTANT, Role.HR_MANAGER]
PAYROLL_PAY_ROLES = [*MANAGER_ROLES, Role.ACCOUNTANT]


class UserStatus(models.TextChoices):
    ACTIVE = 'active', 'Active'
    INACTIVE = 'inactive', 'Inactive'
    SUSPENDED = 'suspended', 'Suspended'


class TenantStatus(models.TextChoices):
    ACTIVE = 'active', 'Active'
    SUSPENDED = 'suspended', 'Suspended'
    TRIAL = 'trial', 'Trial'


class Plan(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=120)
    # Stored in integer minor units (e.g., USD cents: 5900 = $59.00)
    price_monthly = models.PositiveIntegerField(default=0)
    currency = models.CharField(max_length=10, default='USD')
    max_branches = models.PositiveIntegerField(default=1)
    max_staff = models.PositiveIntegerField(default=5)
    max_storage_mb = models.PositiveIntegerField(default=512)
    max_services = models.PositiveIntegerField(default=30)
    enabled_modules = models.JSONField(default=list, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['price_monthly', 'name']

    def __str__(self) -> str:
        return f'{self.name} ({self.code})'


class Tenant(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=60, unique=True, validators=[slug_validator])
    status = models.CharField(max_length=20, choices=TenantStatus.choices, default=TenantStatus.TRIAL)
    plan = models.ForeignKey(Plan, on_delete=models.SET_NULL, null=True, blank=True, related_name='tenants')
    owner_email = models.EmailField(null=True, blank=True)
    phone = models.CharField(max_length=40, null=True, blank=True)
    address = models.TextField(null=True, blank=True)
    currency = models.CharField(max_length=10, default='ETB')
    timezone = models.CharField(max_length=60, default='Africa/Addis_Ababa')
    primary_color = models.CharField(max_length=7, default='#B4854C', validators=[hex_color_validator])
    secondary_color = models.CharField(max_length=7, default='#8A5F2C', validators=[hex_color_validator])
    accent_color = models.CharField(max_length=7, default='#D97706', validators=[hex_color_validator])
    logo_url = models.URLField(max_length=500, null=True, blank=True)
    favicon_url = models.URLField(max_length=500, null=True, blank=True)
    login_tagline = models.CharField(max_length=240, null=True, blank=True)
    # Public website overrides (optional — frontend falls back to built-in copy when blank)
    secondary_phone = models.CharField(max_length=40, null=True, blank=True)
    telegram_url = models.URLField(max_length=300, null=True, blank=True)
    instagram_url = models.URLField(max_length=300, null=True, blank=True)
    tiktok_url = models.URLField(max_length=300, null=True, blank=True)
    hours_text = models.CharField(max_length=160, null=True, blank=True)
    hours_text_am = models.CharField(max_length=160, null=True, blank=True)
    hero_title = models.CharField(max_length=160, null=True, blank=True)
    hero_title_am = models.CharField(max_length=160, null=True, blank=True)
    hero_copy = models.TextField(null=True, blank=True)
    hero_copy_am = models.TextField(null=True, blank=True)
    work_title = models.CharField(max_length=160, null=True, blank=True)
    work_title_am = models.CharField(max_length=160, null=True, blank=True)
    work_copy = models.TextField(null=True, blank=True)
    work_copy_am = models.TextField(null=True, blank=True)
    gallery_title = models.CharField(max_length=160, null=True, blank=True)
    gallery_title_am = models.CharField(max_length=160, null=True, blank=True)
    gallery_copy = models.TextField(null=True, blank=True)
    gallery_copy_am = models.TextField(null=True, blank=True)
    studio_title = models.CharField(max_length=160, null=True, blank=True)
    studio_title_am = models.CharField(max_length=160, null=True, blank=True)
    studio_copy = models.TextField(null=True, blank=True)
    studio_copy_am = models.TextField(null=True, blank=True)
    trial_ends_at = models.DateTimeField(null=True, blank=True)
    subscription_ends_at = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self) -> str:
        return self.name


class UserManager(BaseUserManager):
    def create_user(self, email: str, password: str | None = None, **extra_fields):
        if not email:
            raise ValueError('Email is required.')
        email = self.normalize_email(email).lower()
        user = self.model(email=email, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email: str, password: str, **extra_fields):
        extra_fields.setdefault('full_name', 'Platform Owner')
        extra_fields.setdefault('role', Role.PLATFORM_OWNER)
        extra_fields.setdefault('status', UserStatus.ACTIVE)
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        return self.create_user(email, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    full_name = models.CharField(max_length=160)
    phone = models.CharField(max_length=40, null=True, blank=True)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, null=True, blank=True, related_name='users')
    role = models.CharField(max_length=32, choices=Role.choices, default=Role.RECEPTIONIST)
    status = models.CharField(max_length=20, choices=UserStatus.choices, default=UserStatus.ACTIVE)
    avatar_url = models.URLField(max_length=500, null=True, blank=True)
    is_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['full_name']

    objects = UserManager()

    class Meta:
        ordering = ['full_name']

    def __str__(self) -> str:
        return f'{self.full_name} <{self.email}>'


class Branch(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='branches')
    name = models.CharField(max_length=160)
    address = models.TextField(null=True, blank=True)
    phone = models.CharField(max_length=40, null=True, blank=True)
    is_main = models.BooleanField(default=False)
    working_hours = models.JSONField(default=dict, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-is_main', 'name']
        indexes = [models.Index(fields=['tenant'])]

    def __str__(self) -> str:
        return f'{self.name} ({self.tenant.slug})'


class StaffInvite(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='invites')
    email = models.EmailField()
    full_name = models.CharField(max_length=160)
    phone = models.CharField(max_length=40, null=True, blank=True)
    role = models.CharField(max_length=32, choices=[(r, Role(r).label) for r in INVITABLE_ROLES], default=Role.RECEPTIONIST)
    position = models.CharField(max_length=120, default='Staff')
    branch = models.ForeignKey(Branch, on_delete=models.SET_NULL, null=True, blank=True)
    token = models.CharField(max_length=96, unique=True, default=generate_invite_token)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='sent_invites')
    accepted_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    @property
    def is_valid(self) -> bool:
        return self.accepted_at is None and self.expires_at > timezone.now()


class ServiceCategory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='service_categories')
    name = models.CharField(max_length=120)
    sort_order = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['sort_order', 'name']
        constraints = [
            models.UniqueConstraint(fields=['tenant', 'name'], name='unique_category_per_tenant'),
        ]

    def __str__(self) -> str:
        return self.name


class Service(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='services')
    category = models.ForeignKey(ServiceCategory, on_delete=models.SET_NULL, null=True, blank=True, related_name='services')
    name = models.CharField(max_length=160)
    name_am = models.CharField(max_length=160, null=True, blank=True)
    description = models.TextField(null=True, blank=True)
    description_am = models.TextField(null=True, blank=True)
    image_url = models.URLField(max_length=500, null=True, blank=True)
    price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    duration_minutes = models.PositiveIntegerField(default=60, validators=[MinValueValidator(1)])
    prep_minutes = models.PositiveIntegerField(default=0)
    cleanup_minutes = models.PositiveIntegerField(default=0)
    required_skill = models.CharField(max_length=80, null=True, blank=True)
    sort_order = models.IntegerField(default=0)
    show_on_website = models.BooleanField(default=True)
    is_bundle = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['sort_order', 'name']
        indexes = [models.Index(fields=['tenant'])]

    def __str__(self) -> str:
        return self.name


class Customer(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='customers')
    full_name = models.CharField(max_length=160)
    phone = models.CharField(max_length=40, null=True, blank=True)
    email = models.EmailField(null=True, blank=True)
    birthday = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=20, null=True, blank=True)
    notes = models.TextField(null=True, blank=True)
    loyalty_points = models.PositiveIntegerField(default=0)
    preferred_services = models.JSONField(default=list, blank=True)
    photo_consent = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [models.Index(fields=['tenant'])]
        constraints = [
            models.UniqueConstraint(
                fields=['tenant', 'phone'],
                condition=Q(phone__isnull=False) & ~Q(phone=''),
                name='customers_tenant_phone_key',
            ),
        ]

    def __str__(self) -> str:
        return self.full_name


class SalaryType(models.TextChoices):
    MONTHLY = 'monthly', 'Monthly'
    DAILY = 'daily', 'Daily'
    HOURLY = 'hourly', 'Hourly'
    COMMISSION = 'commission', 'Commission Only'


class Employee(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='employees')
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='employee_profile')
    employee_code = models.CharField(max_length=40, null=True, blank=True)
    position = models.CharField(max_length=120, default='Staff')
    branch = models.ForeignKey(Branch, on_delete=models.SET_NULL, null=True, blank=True, related_name='employees')
    salary_type = models.CharField(max_length=20, choices=SalaryType.choices, default=SalaryType.MONTHLY)
    salary_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    commission_pct = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    commission_fixed = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    weekly_schedule = models.JSONField(default=dict, blank=True)
    hire_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    services = models.ManyToManyField(Service, blank=True, related_name='qualified_employees')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['user__full_name']

    def __str__(self) -> str:
        return f'{self.user.full_name} ({self.position})'


class AppointmentStatus(models.TextChoices):
    SCHEDULED = 'scheduled', 'Scheduled'
    CONFIRMED = 'confirmed', 'Confirmed'
    IN_PROGRESS = 'in_progress', 'In Progress'
    COMPLETED = 'completed', 'Completed'
    CANCELLED = 'cancelled', 'Cancelled'
    NO_SHOW = 'no_show', 'No Show'
    RESCHEDULED = 'rescheduled', 'Rescheduled'


class AppointmentSource(models.TextChoices):
    ONLINE = 'online', 'Online'
    RECEPTION = 'reception', 'Reception'
    WALK_IN = 'walk_in', 'Walk-in'
    PHONE = 'phone', 'Phone'
    TELEGRAM = 'telegram', 'Telegram'


LIVE_APPOINTMENT_STATUSES = [
    AppointmentStatus.SCHEDULED,
    AppointmentStatus.CONFIRMED,
    AppointmentStatus.IN_PROGRESS,
    AppointmentStatus.COMPLETED,
]


class Appointment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='appointments')
    branch = models.ForeignKey(Branch, on_delete=models.PROTECT, related_name='appointments')
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='appointments')
    employee = models.ForeignKey(Employee, on_delete=models.PROTECT, null=True, blank=True, related_name='appointments')
    service = models.ForeignKey(Service, on_delete=models.SET_NULL, null=True, blank=True, related_name='appointments')
    appointment_number = models.CharField(max_length=40)
    scheduled_date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    status = models.CharField(max_length=20, choices=AppointmentStatus.choices, default=AppointmentStatus.SCHEDULED)
    source = models.CharField(max_length=20, choices=AppointmentSource.choices, default=AppointmentSource.RECEPTION)
    deposit = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    notes = models.TextField(null=True, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='created_appointments')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['scheduled_date', 'start_time']
        indexes = [models.Index(fields=['tenant', 'scheduled_date'])]
        constraints = [
            models.UniqueConstraint(fields=['tenant', 'appointment_number'], name='appointments_tenant_number_key'),
            models.UniqueConstraint(
                fields=['tenant', 'employee', 'scheduled_date', 'start_time'],
                condition=Q(employee__isnull=False) & ~Q(status__in=['cancelled', 'no_show', 'rescheduled']),
                name='appointments_no_conflict_key',
            ),
        ]

    def __str__(self) -> str:
        return self.appointment_number


class Supplier(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='suppliers')
    name = models.CharField(max_length=160)
    phone = models.CharField(max_length=40, null=True, blank=True)
    email = models.EmailField(null=True, blank=True)
    address = models.TextField(null=True, blank=True)
    notes = models.TextField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']

    def __str__(self) -> str:
        return self.name


class InventoryItem(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='inventory_items')
    branch = models.ForeignKey(Branch, on_delete=models.SET_NULL, null=True, blank=True, related_name='inventory_items')
    name = models.CharField(max_length=160)
    sku = models.CharField(max_length=80, null=True, blank=True)
    category = models.CharField(max_length=80, null=True, blank=True)
    unit = models.CharField(max_length=32, default='pcs')
    purchase_price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    selling_price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    stock_quantity = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    min_stock_level = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('5.00'), validators=[MinValueValidator(Decimal('0'))])
    expiry_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']
        indexes = [models.Index(fields=['tenant'])]
        constraints = [
            models.UniqueConstraint(
                fields=['tenant', 'sku'],
                condition=Q(sku__isnull=False) & ~Q(sku=''),
                name='inventory_tenant_sku_key',
            ),
            models.CheckConstraint(condition=Q(stock_quantity__gte=0), name='inventory_stock_non_negative'),
        ]

    def __str__(self) -> str:
        return self.name


class StockMovementType(models.TextChoices):
    PURCHASE = 'purchase', 'Purchase'
    SALE = 'sale', 'Sale'
    ADJUSTMENT = 'adjustment', 'Adjustment'
    TRANSFER_IN = 'transfer_in', 'Transfer In'
    TRANSFER_OUT = 'transfer_out', 'Transfer Out'
    DAMAGE = 'damage', 'Damage'
    SERVICE_CONSUMPTION = 'service_consumption', 'Service Consumption'


class StockMovement(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='stock_movements')
    inventory_item = models.ForeignKey(InventoryItem, on_delete=models.CASCADE, related_name='movements')
    movement_type = models.CharField(max_length=32, choices=StockMovementType.choices)
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    reference = models.CharField(max_length=120, null=True, blank=True)
    notes = models.TextField(null=True, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.CheckConstraint(condition=~Q(quantity=0), name='stock_movement_nonzero'),
        ]


class OrderType(models.TextChoices):
    APPOINTMENT = 'appointment', 'Appointment Order'
    WALK_IN = 'walk_in', 'Walk-in'
    PRE_BOOKED = 'pre_booked', 'Pre-booked'
    BRIDAL = 'bridal', 'Bridal Order'
    WEDDING_PACKAGE = 'wedding_package', 'Wedding Package'
    GROUP = 'group', 'Group Booking'
    EVENT_MAKEUP = 'event_makeup', 'Event Makeup'
    HAIR_MAKEUP = 'hair_makeup', 'Hair + Makeup'
    NAILS = 'nails', 'Nail Service'
    PRODUCT_SALE = 'product_sale', 'Product Sale'
    CUSTOM = 'custom', 'Custom Order'
    HOME_SERVICE = 'home_service', 'Home Service'


class OrderStatus(models.TextChoices):
    DRAFT = 'draft', 'Draft'
    PENDING = 'pending', 'Pending'
    CONFIRMED = 'confirmed', 'Confirmed'
    IN_PROGRESS = 'in_progress', 'In Progress'
    COMPLETED = 'completed', 'Completed'
    CLOSED = 'closed', 'Closed'
    CANCELLED = 'cancelled', 'Cancelled'
    ON_HOLD = 'on_hold', 'On Hold'
    REFUNDED = 'refunded', 'Refunded'


class PaymentStatus(models.TextChoices):
    UNPAID = 'unpaid', 'Unpaid'
    PARTIALLY_PAID = 'partially_paid', 'Partially Paid'
    PAID = 'paid', 'Paid'
    PARTIALLY_REFUNDED = 'partially_refunded', 'Partially Refunded'
    REFUNDED = 'refunded', 'Refunded'


class Order(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='orders')
    branch = models.ForeignKey(Branch, on_delete=models.PROTECT, related_name='orders')
    customer = models.ForeignKey(Customer, on_delete=models.SET_NULL, null=True, blank=True, related_name='orders')
    order_number = models.CharField(max_length=40)
    order_type = models.CharField(max_length=32, choices=OrderType.choices, default=OrderType.WALK_IN)
    status = models.CharField(max_length=20, choices=OrderStatus.choices, default=OrderStatus.PENDING)
    payment_status = models.CharField(max_length=24, choices=PaymentStatus.choices, default=PaymentStatus.UNPAID)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    discount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    tax = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    notes = models.TextField(null=True, blank=True)
    appointment = models.ForeignKey(Appointment, on_delete=models.SET_NULL, null=True, blank=True, related_name='orders')
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='created_orders')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['tenant', 'status']),
            models.Index(fields=['tenant', '-created_at']),
        ]
        constraints = [
            models.UniqueConstraint(fields=['tenant', 'order_number'], name='orders_tenant_number_key'),
        ]

    def __str__(self) -> str:
        return self.order_number


class OrderItem(models.Model):
    KIND_CHOICES = [('service', 'Service'), ('product', 'Product'), ('package', 'Package')]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='order_items')
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='order_items')
    item_kind = models.CharField(max_length=16, choices=KIND_CHOICES)
    service = models.ForeignKey(Service, on_delete=models.SET_NULL, null=True, blank=True)
    inventory_item = models.ForeignKey(InventoryItem, on_delete=models.SET_NULL, null=True, blank=True)
    name = models.CharField(max_length=180)
    quantity = models.PositiveIntegerField(default=1, validators=[MinValueValidator(1)])
    unit_price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    total_line = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    employee = models.ForeignKey(Employee, on_delete=models.SET_NULL, null=True, blank=True, related_name='order_items')
    commission_rate = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'))

    class Meta:
        indexes = [models.Index(fields=['order'])]


class PaymentMethod(models.TextChoices):
    CASH = 'cash', 'Cash'
    BANK_TRANSFER = 'bank_transfer', 'Bank Transfer'
    MOBILE_MONEY = 'mobile_money', 'Mobile Money'
    CARD = 'card', 'Card'
    OTHER = 'other', 'Other'


class Payment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='payments')
    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name='payments')
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))])
    method = models.CharField(max_length=24, choices=PaymentMethod.choices, default=PaymentMethod.CASH)
    reference = models.CharField(max_length=120, null=True, blank=True)
    received_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    received_at = models.DateTimeField(default=timezone.now)
    notes = models.TextField(null=True, blank=True)

    class Meta:
        ordering = ['-received_at']
        indexes = [models.Index(fields=['tenant', '-received_at'])]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name='payment_amount_positive'),
        ]


class Expense(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='expenses')
    branch = models.ForeignKey(Branch, on_delete=models.SET_NULL, null=True, blank=True, related_name='expenses')
    category = models.CharField(max_length=60, default='general')
    description = models.CharField(max_length=240)
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))])
    expense_date = models.DateField(default=timezone.localdate)
    paid_to = models.CharField(max_length=160, null=True, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-expense_date', '-created_at']
        indexes = [models.Index(fields=['tenant', 'expense_date'])]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name='expense_amount_positive'),
        ]


class PurchaseOrderStatus(models.TextChoices):
    DRAFT = 'draft', 'Draft'
    SUBMITTED = 'submitted', 'Submitted'
    RECEIVED = 'received', 'Received'
    CANCELLED = 'cancelled', 'Cancelled'


class PurchaseOrder(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='purchase_orders')
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name='purchase_orders')
    branch = models.ForeignKey(Branch, on_delete=models.SET_NULL, null=True, blank=True)
    po_number = models.CharField(max_length=40)
    status = models.CharField(max_length=20, choices=PurchaseOrderStatus.choices, default=PurchaseOrderStatus.DRAFT)
    total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    expected_date = models.DateField(null=True, blank=True)
    received_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(null=True, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(fields=['tenant', 'po_number'], name='po_tenant_number_key'),
        ]


class PurchaseOrderItem(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE)
    po = models.ForeignKey(PurchaseOrder, on_delete=models.CASCADE, related_name='purchase_order_items')
    inventory_item = models.ForeignKey(InventoryItem, on_delete=models.PROTECT)
    quantity = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))])
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    received_quantity = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    total_line = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))


class PayrollStatus(models.TextChoices):
    DRAFT = 'draft', 'Draft'
    APPROVED = 'approved', 'Approved'
    PAID = 'paid', 'Paid'


class PayrollPeriod(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='payroll_periods')
    period_start = models.DateField()
    period_end = models.DateField()
    status = models.CharField(max_length=20, choices=PayrollStatus.choices, default=PayrollStatus.DRAFT)
    total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    paid_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-period_start', '-created_at']


class PayrollEntry(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE)
    period = models.ForeignKey(PayrollPeriod, on_delete=models.CASCADE, related_name='payroll_entries')
    employee = models.ForeignKey(Employee, on_delete=models.PROTECT)
    units_worked = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal('1.00'))
    salary_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    commission_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    bonus_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    deduction_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    net_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    notes = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-net_amount']


class Package(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='packages')
    name = models.CharField(max_length=160)
    name_am = models.CharField(max_length=160, null=True, blank=True)
    price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0'))])
    sessions_total = models.PositiveIntegerField(default=1, validators=[MinValueValidator(1)])
    validity_days = models.PositiveIntegerField(default=90, validators=[MinValueValidator(1)])
    description = models.TextField(null=True, blank=True)
    description_am = models.TextField(null=True, blank=True)
    best_for = models.CharField(max_length=240, null=True, blank=True)
    best_for_am = models.CharField(max_length=240, null=True, blank=True)
    items = models.JSONField(default=list, blank=True)
    items_am = models.JSONField(default=list, blank=True)
    photo_urls = models.JSONField(default=list, blank=True)
    sort_order = models.IntegerField(default=0)
    show_on_website = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['sort_order', '-created_at']


class CustomerPackage(models.Model):
    STATUS_CHOICES = [('active', 'Active'), ('expired', 'Expired'), ('used_up', 'Used Up')]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='customer_packages')
    package = models.ForeignKey(Package, on_delete=models.PROTECT, related_name='sold_packages')
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='customer_packages')
    order = models.ForeignKey(Order, on_delete=models.SET_NULL, null=True, blank=True, related_name='sold_customer_packages')
    sessions_left = models.PositiveIntegerField(default=0)
    purchase_date = models.DateField(default=timezone.localdate)
    expiry_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


class Notification(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='notifications')
    audience_role = models.CharField(max_length=32, null=True, blank=True)
    title = models.CharField(max_length=180)
    body = models.TextField(null=True, blank=True)
    kind = models.CharField(max_length=40, default='info')
    link_page = models.CharField(max_length=60, null=True, blank=True)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [models.Index(fields=['tenant', '-created_at'])]


class AuditLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, null=True, blank=True, related_name='audit_logs')
    actor = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='audit_logs')
    action = models.CharField(max_length=80)
    entity = models.CharField(max_length=80, null=True, blank=True)
    entity_id = models.CharField(max_length=80, null=True, blank=True)
    details = models.JSONField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [models.Index(fields=['tenant', '-created_at'])]


class TicketStatus(models.TextChoices):
    OPEN = 'open', 'Open'
    IN_PROGRESS = 'in_progress', 'In Progress'
    RESOLVED = 'resolved', 'Resolved'


class TicketPriority(models.TextChoices):
    LOW = 'low', 'Low'
    NORMAL = 'normal', 'Normal'
    HIGH = 'high', 'High'


class SupportTicket(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, null=True, blank=True, related_name='tickets')
    subject = models.CharField(max_length=180)
    message = models.TextField()
    status = models.CharField(max_length=20, choices=TicketStatus.choices, default=TicketStatus.OPEN)
    priority = models.CharField(max_length=20, choices=TicketPriority.choices, default=TicketPriority.NORMAL)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']


class TenantCounter(models.Model):
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE)
    year_month = models.CharField(max_length=4)
    order_seq = models.PositiveIntegerField(default=0)
    appt_seq = models.PositiveIntegerField(default=0)
    po_seq = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['tenant', 'year_month'], name='tenant_counter_ym_key'),
        ]


class WebsiteMediaSection(models.TextChoices):
    WORK = 'work', 'See It Before You Book (Videos)'
    GALLERY = 'gallery', 'Photo Gallery'
    BEFORE_AFTER = 'before_after', 'Before & After'
    STUDIO = 'studio', 'Studio Lamps'


class WebsiteMediaType(models.TextChoices):
    VIDEO = 'video', 'Video'
    IMAGE = 'image', 'Image'


class WebsiteMedia(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='website_media')
    section = models.CharField(max_length=24, choices=WebsiteMediaSection.choices, db_index=True)
    title = models.CharField(max_length=120)
    title_am = models.CharField(max_length=120, blank=True, default='')
    subtitle = models.CharField(max_length=260, blank=True, default='')
    subtitle_am = models.CharField(max_length=260, blank=True, default='')
    category = models.CharField(max_length=80, blank=True, default='')
    category_label = models.CharField(max_length=120, blank=True, default='')
    category_label_am = models.CharField(max_length=120, blank=True, default='')
    service_name = models.CharField(max_length=120, blank=True, default='')
    media_type = models.CharField(max_length=12, choices=WebsiteMediaType.choices, default=WebsiteMediaType.IMAGE)
    media_url = models.CharField(max_length=500, blank=True, default='')
    poster_url = models.CharField(max_length=500, blank=True, default='')
    secondary_url = models.CharField(max_length=500, blank=True, default='')
    meta = models.JSONField(default=dict, blank=True)
    is_lead = models.BooleanField(default=False)
    is_tour = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['section', 'sort_order', 'created_at']
        indexes = [models.Index(fields=['tenant', 'section', 'sort_order'])]

    def __str__(self) -> str:
        return f'{self.section}: {self.title}'

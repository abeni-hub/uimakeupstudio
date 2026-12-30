from datetime import date, datetime, time, timedelta
from decimal import Decimal, ROUND_HALF_UP

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import F, Sum
from django.utils import timezone

from .models import (
    Appointment,
    AppointmentSource,
    AppointmentStatus,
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
    OrderStatus,
    OrderType,
    Package,
    Payment,
    PaymentMethod,
    PaymentStatus,
    PayrollEntry,
    PayrollPeriod,
    PayrollStatus,
    Plan,
    PurchaseOrder,
    PurchaseOrderItem,
    PurchaseOrderStatus,
    Role,
    SalaryType,
    Service,
    ServiceCategory,
    StaffInvite,
    StockMovement,
    StockMovementType,
    Supplier,
    Tenant,
    TenantCounter,
    TenantStatus,
    User,
    UserStatus,
)

ZERO = Decimal('0.00')
DEFAULT_CATEGORIES = ['Hair Services', 'Nail Services', 'Makeup Services', 'Other Services']
ACTIVE_CONFLICT_STATUSES = [
    AppointmentStatus.SCHEDULED,
    AppointmentStatus.CONFIRMED,
    AppointmentStatus.IN_PROGRESS,
    AppointmentStatus.COMPLETED,
]


def _money(value) -> Decimal:
    return Decimal(str(value)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)


def next_number(tenant: Tenant, kind: str) -> str:
    ym = timezone.localdate().strftime('%y%m')
    with transaction.atomic():
        counter, _ = TenantCounter.objects.select_for_update().get_or_create(
            tenant=tenant, year_month=ym,
        )
        if kind == 'order':
            counter.order_seq += 1
            counter.save(update_fields=['order_seq'])
            return f'{ym}-{counter.order_seq:04d}'
        if kind == 'appointment':
            counter.appt_seq += 1
            counter.save(update_fields=['appt_seq'])
            return f'A{ym}-{counter.appt_seq:04d}'
        if kind == 'po':
            counter.po_seq += 1
            counter.save(update_fields=['po_seq'])
            return f'PO-{ym}-{counter.po_seq:04d}'
        raise ValueError(f'Unknown counter kind: {kind}')


def notify(
    tenant: Tenant,
    title: str,
    body: str = '',
    kind: str = 'info',
    link_page: str | None = None,
    audience_role: str | None = None,
) -> Notification:
    return Notification.objects.create(
        tenant=tenant,
        title=title,
        body=body or None,
        kind=kind,
        link_page=link_page,
        audience_role=audience_role,
    )


def audit(
    tenant: Tenant | None,
    actor: User | None,
    action: str,
    entity: str = '',
    entity_id: str = '',
    details: dict | None = None,
) -> AuditLog:
    return AuditLog.objects.create(
        tenant=tenant,
        actor=actor,
        action=action,
        entity=entity or None,
        entity_id=str(entity_id) if entity_id else None,
        details=details,
    )


@transaction.atomic
def provision_tenant(
    *,
    name: str,
    slug: str,
    owner_email: str | None = None,
    phone: str | None = None,
    address: str | None = None,
    plan: Plan | None = None,
    currency: str = 'ETB',
    tz_name: str = 'Africa/Addis_Ababa',
    primary_color: str = '#B4854C',
    secondary_color: str = '#8A5F2C',
    accent_color: str = '#D97706',
    login_tagline: str | None = None,
    status: str = TenantStatus.TRIAL,
    actor: User | None = None,
) -> Tenant:
    slug = slug.strip().lower()
    if Tenant.objects.filter(slug=slug).exists():
        raise ValidationError('That workspace address is already taken.')
    if plan is None:
        plan = Plan.objects.filter(code='trial').first()
    tenant = Tenant.objects.create(
        name=name.strip(),
        slug=slug,
        status=status,
        plan=plan,
        owner_email=owner_email.strip().lower() if owner_email else None,
        phone=phone or None,
        address=address or None,
        currency=currency or 'ETB',
        timezone=tz_name or 'Africa/Addis_Ababa',
        primary_color=primary_color or '#B4854C',
        secondary_color=secondary_color or '#8A5F2C',
        accent_color=accent_color or '#D97706',
        login_tagline=login_tagline or None,
        trial_ends_at=timezone.now() + timedelta(days=14) if status == TenantStatus.TRIAL else None,
    )
    Branch.objects.create(tenant=tenant, name='Main Branch', address=address or None, phone=phone or None, is_main=True)
    for idx, cat_name in enumerate(DEFAULT_CATEGORIES, start=1):
        ServiceCategory.objects.create(tenant=tenant, name=cat_name, sort_order=idx)
    audit(tenant, actor, 'provision_tenant', 'tenants', str(tenant.id), {'slug': tenant.slug, 'name': tenant.name})
    return tenant


@transaction.atomic
def register_salon(
    *,
    salon_name: str,
    slug: str,
    owner_name: str,
    email: str,
    password: str,
    phone: str | None = None,
    currency: str = 'ETB',
    tz_name: str = 'Africa/Addis_Ababa',
) -> tuple[User, Tenant]:
    email_norm = email.strip().lower()
    if User.objects.filter(email=email_norm).exists():
        raise ValidationError('An account with that email already exists.')
    tenant = provision_tenant(
        name=salon_name,
        slug=slug,
        owner_email=email_norm,
        phone=phone,
        currency=currency,
        tz_name=tz_name,
    )
    main_branch = tenant.branches.filter(is_main=True).first()
    user = User.objects.create_user(
        email=email_norm,
        password=password,
        full_name=owner_name.strip(),
        phone=phone or None,
        tenant=tenant,
        role=Role.SALON_OWNER,
        status=UserStatus.ACTIVE,
    )
    Employee.objects.create(
        tenant=tenant,
        user=user,
        position='Salon Owner',
        branch=main_branch,
        hire_date=timezone.localdate(),
    )
    audit(tenant, user, 'register_salon', 'tenants', str(tenant.id), {'owner_email': email_norm})
    return user, tenant


@transaction.atomic
def accept_invite(*, token: str, password: str, full_name: str | None = None, phone: str | None = None) -> User:
    try:
        invite = StaffInvite.objects.select_for_update().select_related('tenant', 'branch').get(token=token.strip())
    except StaffInvite.DoesNotExist:
        raise ValidationError('Invite link is invalid or has expired.')
    if not invite.is_valid:
        raise ValidationError('This invite link has already been used or has expired.')
    if invite.tenant.status == TenantStatus.SUSPENDED:
        raise ValidationError('This salon workspace is suspended.')
    if User.objects.filter(email=invite.email.lower()).exists():
        raise ValidationError('An account with this email already exists. Please sign in instead.')

    user = User.objects.create_user(
        email=invite.email.lower(),
        password=password,
        full_name=(full_name or invite.full_name).strip(),
        phone=(phone or invite.phone) or None,
        tenant=invite.tenant,
        role=invite.role,
        status=UserStatus.ACTIVE,
    )
    Employee.objects.create(
        tenant=invite.tenant,
        user=user,
        position=invite.position or 'Staff',
        branch=invite.branch or invite.tenant.branches.filter(is_main=True).first(),
        hire_date=timezone.localdate(),
    )
    invite.accepted_at = timezone.now()
    invite.save(update_fields=['accepted_at'])
    notify(invite.tenant, 'New team member joined', f'{user.full_name} accepted their invite.', kind='staff', link_page='branches')
    audit(invite.tenant, user, 'accept_invite', 'users', str(user.id), {'role': user.role})
    return user


@transaction.atomic
def record_stock_movement(
    *,
    tenant: Tenant,
    item_id,
    movement_type: str,
    quantity: Decimal,
    reference: str | None = None,
    notes: str | None = None,
    actor: User | None = None,
) -> tuple[StockMovement, InventoryItem]:
    qty = _money(quantity)
    if qty == 0 or abs(qty) > Decimal('100000'):
        raise ValidationError('Quantity must be non-zero and within ±100,000.')
    if movement_type not in StockMovementType.values:
        raise ValidationError('Invalid movement type.')

    try:
        item = InventoryItem.objects.select_for_update().get(id=item_id, tenant=tenant)
    except InventoryItem.DoesNotExist:
        raise ValidationError('Inventory item not found in your workspace.')

    new_qty = item.stock_quantity + qty
    if new_qty < 0:
        raise ValidationError(f'Insufficient stock for {item.name}. Available: {item.stock_quantity} {item.unit}.')

    was_low = item.stock_quantity <= item.min_stock_level
    item.stock_quantity = new_qty
    item.save(update_fields=['stock_quantity', 'updated_at'])

    movement = StockMovement.objects.create(
        tenant=tenant,
        inventory_item=item,
        movement_type=movement_type,
        quantity=qty,
        reference=reference or None,
        notes=notes or None,
        created_by=actor,
    )
    if new_qty <= item.min_stock_level and not was_low:
        notify(
            tenant,
            'Low stock alert',
            f'{item.name} is down to {new_qty} {item.unit} (min {item.min_stock_level}).',
            kind='stock',
            link_page='inventory',
        )
    return movement, item


def _compute_end_time(start: time, duration_minutes: int) -> time:
    end_dt = datetime.combine(date.today(), start) + timedelta(minutes=duration_minutes)
    if end_dt.date() != date.today():
        raise ValidationError('Appointment runs past midnight. Pick an earlier start time.')
    return end_dt.time()


@transaction.atomic
def create_appointment(
    *,
    tenant: Tenant,
    branch_id,
    customer_id,
    employee_id=None,
    service_id,
    scheduled_date: date,
    start_time: time,
    source: str = AppointmentSource.RECEPTION,
    deposit: Decimal = ZERO,
    notes: str | None = None,
    actor: User | None = None,
    status: str = AppointmentStatus.SCHEDULED,
) -> Appointment:
    try:
        branch = Branch.objects.get(id=branch_id, tenant=tenant)
    except Branch.DoesNotExist:
        raise ValidationError('Invalid branch.')

    try:
        customer = Customer.objects.get(id=customer_id, tenant=tenant)
    except Customer.DoesNotExist:
        raise ValidationError('Invalid customer.')

    try:
        service = Service.objects.get(id=service_id, tenant=tenant, is_active=True)
    except Service.DoesNotExist:
        raise ValidationError('Invalid service.')

    if source not in AppointmentSource.values:
        raise ValidationError('Invalid booking source.')

    deposit_amt = _money(deposit or 0)
    if deposit_amt < 0 or deposit_amt > Decimal('1000000'):
        raise ValidationError('Invalid deposit amount.')

    duration = service.duration_minutes + service.prep_minutes + service.cleanup_minutes
    end_time = _compute_end_time(start_time, duration)

    employee = None
    if employee_id:
        try:
            employee = Employee.objects.select_for_update().get(id=employee_id, tenant=tenant, is_active=True)
        except Employee.DoesNotExist:
            raise ValidationError('Invalid staff member.')
        # True interval overlap check (not just exact start_time collision!)
        conflict = Appointment.objects.filter(
            tenant=tenant,
            employee=employee,
            scheduled_date=scheduled_date,
            status__in=ACTIVE_CONFLICT_STATUSES,
            start_time__lt=end_time,
            end_time__gt=start_time,
        ).exists()
        if conflict:
            raise ValidationError(
                'That staff member already has an overlapping booking during this time slot.'
            )

    number = next_number(tenant, 'appointment')
    try:
        appt = Appointment.objects.create(
            tenant=tenant,
            branch=branch,
            customer=customer,
            employee=employee,
            service=service,
            appointment_number=number,
            scheduled_date=scheduled_date,
            start_time=start_time,
            end_time=end_time,
            status=status,
            source=source,
            deposit=deposit_amt,
            notes=notes or None,
            created_by=actor,
        )
    except IntegrityError:
        raise ValidationError('That staff member already has a booking starting at this time.')

    notify(
        tenant,
        'New appointment' if source != AppointmentSource.ONLINE else 'New online booking request',
        f'{customer.full_name} — {service.name} on {scheduled_date} at {start_time.strftime("%H:%M")}.',
        kind='booking',
        link_page='appointments',
    )
    audit(tenant, actor, 'create_appointment', 'appointments', str(appt.id), {'number': number, 'source': source})
    return appt


ALLOWED_APPT_TRANSITIONS = {
    AppointmentStatus.SCHEDULED: {AppointmentStatus.CONFIRMED, AppointmentStatus.IN_PROGRESS, AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW, AppointmentStatus.RESCHEDULED},
    AppointmentStatus.CONFIRMED: {AppointmentStatus.IN_PROGRESS, AppointmentStatus.COMPLETED, AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW, AppointmentStatus.RESCHEDULED},
    AppointmentStatus.IN_PROGRESS: {AppointmentStatus.COMPLETED, AppointmentStatus.CANCELLED},
    AppointmentStatus.RESCHEDULED: {AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED, AppointmentStatus.CANCELLED},
}


@transaction.atomic
def set_appointment_status(*, tenant: Tenant, appointment_id, new_status: str, actor: User | None = None) -> Appointment:
    try:
        appt = Appointment.objects.select_for_update().get(id=appointment_id, tenant=tenant)
    except Appointment.DoesNotExist:
        raise ValidationError('Appointment not found.')
    if new_status not in AppointmentStatus.values:
        raise ValidationError('Invalid status.')
    if appt.status in (AppointmentStatus.COMPLETED, AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW):
        raise ValidationError('This appointment is already closed.')
    allowed = ALLOWED_APPT_TRANSITIONS.get(appt.status, set())
    if new_status not in allowed:
        raise ValidationError(f'Cannot move appointment from {appt.status} to {new_status}.')
    appt.status = new_status
    appt.save(update_fields=['status', 'updated_at'])
    audit(tenant, actor, 'set_appointment_status', 'appointments', str(appt.id), {'status': new_status})
    return appt


@transaction.atomic
def create_order(
    *,
    tenant: Tenant,
    branch_id,
    customer_id=None,
    order_type: str = OrderType.WALK_IN,
    items: list[dict],
    discount: Decimal = ZERO,
    tax: Decimal = ZERO,
    notes: str | None = None,
    appointment_id=None,
    status: str = OrderStatus.PENDING,
    actor: User | None = None,
) -> Order:
    try:
        branch = Branch.objects.get(id=branch_id, tenant=tenant)
    except Branch.DoesNotExist:
        raise ValidationError('Invalid branch.')

    customer = None
    if customer_id:
        try:
            customer = Customer.objects.get(id=customer_id, tenant=tenant)
        except Customer.DoesNotExist:
            raise ValidationError('Invalid customer.')

    appointment = None
    if appointment_id:
        try:
            appointment = Appointment.objects.get(id=appointment_id, tenant=tenant)
        except Appointment.DoesNotExist:
            raise ValidationError('Invalid appointment.')

    if order_type not in OrderType.values:
        raise ValidationError('Invalid order type.')
    if status not in (OrderStatus.DRAFT, OrderStatus.PENDING, OrderStatus.CONFIRMED):
        raise ValidationError('Invalid initial order status.')

    disc = _money(discount or 0)
    tax_amt = _money(tax or 0)
    if disc < 0 or disc > Decimal('1000000') or tax_amt < 0 or tax_amt > Decimal('1000000'):
        raise ValidationError('Invalid discount or tax.')

    if not items or len(items) > 100:
        raise ValidationError('Order must have between 1 and 100 items.')

    number = next_number(tenant, 'order')
    order = Order.objects.create(
        tenant=tenant,
        branch=branch,
        customer=customer,
        order_number=number,
        order_type=order_type,
        status=status,
        discount=disc,
        tax=tax_amt,
        notes=notes or None,
        appointment=appointment,
        created_by=actor,
    )

    subtotal = ZERO
    for raw in items:
        kind = raw.get('kind')
        try:
            qty = int(raw.get('quantity', 0))
        except (TypeError, ValueError):
            raise ValidationError('Invalid item quantity.')
        if qty < 1 or qty > 500:
            raise ValidationError('Item quantity must be between 1 and 500.')

        emp = None
        commission_rate = ZERO
        if kind == 'service':
            try:
                svc = Service.objects.get(id=raw.get('id'), tenant=tenant)
            except Service.DoesNotExist:
                raise ValidationError('Service not found in your workspace.')
            if raw.get('employee_id'):
                try:
                    emp = Employee.objects.get(id=raw['employee_id'], tenant=tenant)
                    commission_rate = emp.commission_pct
                except Employee.DoesNotExist:
                    raise ValidationError('Assigned staff member not found.')
            line_total = _money(svc.price * qty)
            OrderItem.objects.create(
                tenant=tenant,
                order=order,
                item_kind='service',
                service=svc,
                name=svc.name,
                quantity=qty,
                unit_price=svc.price,
                total_line=line_total,
                employee=emp,
                commission_rate=commission_rate,
            )
            subtotal += line_total
        elif kind == 'product':
            try:
                prod = InventoryItem.objects.get(id=raw.get('id'), tenant=tenant)
            except InventoryItem.DoesNotExist:
                raise ValidationError('Product not found in your workspace.')
            line_total = _money(prod.selling_price * qty)
            OrderItem.objects.create(
                tenant=tenant,
                order=order,
                item_kind='product',
                inventory_item=prod,
                name=prod.name,
                quantity=qty,
                unit_price=prod.selling_price,
                total_line=line_total,
            )
            # Keep inventory ledger consistent on retail product sales.
            record_stock_movement(
                tenant=tenant,
                item_id=prod.id,
                movement_type=StockMovementType.SALE,
                quantity=Decimal(-qty),
                reference=number,
                notes=f'Order {number}',
                actor=actor,
            )
            subtotal += line_total
        else:
            raise ValidationError('Invalid item kind.')

    total = _money(subtotal - disc + tax_amt)
    if total < 0:
        raise ValidationError('Order total cannot be negative.')

    order.subtotal = subtotal
    order.total = total
    order.save(update_fields=['subtotal', 'total', 'updated_at'])
    audit(tenant, actor, 'create_order', 'orders', str(order.id), {'number': number, 'total': float(total)})
    return order


@transaction.atomic
def record_payment(
    *,
    tenant: Tenant,
    order_id,
    amount: Decimal,
    method: str = PaymentMethod.CASH,
    reference: str | None = None,
    notes: str | None = None,
    actor: User | None = None,
) -> tuple[Payment, Order, Decimal]:
    try:
        order = Order.objects.select_for_update().get(id=order_id, tenant=tenant)
    except Order.DoesNotExist:
        raise ValidationError('Order not found.')

    if order.status in (OrderStatus.CANCELLED, OrderStatus.REFUNDED):
        raise ValidationError('Cannot record payment on a cancelled or refunded order.')

    amt = _money(amount)
    if amt <= 0 or amt > Decimal('10000000'):
        raise ValidationError('Invalid payment amount.')
    if method not in PaymentMethod.values:
        raise ValidationError('Invalid payment method.')

    paid_so_far = order.payments.aggregate(s=Sum('amount'))['s'] or ZERO
    new_paid = _money(paid_so_far + amt)
    if new_paid > order.total:
        raise ValidationError(f'Payment exceeds remaining balance ({order.total - paid_so_far}).')

    payment = Payment.objects.create(
        tenant=tenant,
        order=order,
        amount=amt,
        method=method,
        reference=reference or None,
        notes=notes or None,
        received_by=actor,
    )

    was_paid = order.payment_status == PaymentStatus.PAID
    order.payment_status = PaymentStatus.PAID if new_paid >= order.total else PaymentStatus.PARTIALLY_PAID
    order.save(update_fields=['payment_status', 'updated_at'])

    if not was_paid and order.payment_status == PaymentStatus.PAID and order.customer_id:
        points = int(order.total // Decimal('100'))
        if points > 0:
            Customer.objects.filter(id=order.customer_id).update(loyalty_points=F('loyalty_points') + points)

    audit(tenant, actor, 'record_payment', 'payments', str(payment.id), {'order': order.order_number, 'amount': float(amt), 'method': method})
    return payment, order, new_paid


@transaction.atomic
def create_purchase_order(
    *,
    tenant: Tenant,
    supplier_id,
    branch_id=None,
    expected_date=None,
    notes: str | None = None,
    items: list[dict],
    actor: User | None = None,
) -> PurchaseOrder:
    try:
        supplier = Supplier.objects.get(id=supplier_id, tenant=tenant)
    except Supplier.DoesNotExist:
        raise ValidationError('Invalid supplier.')

    branch = None
    if branch_id:
        try:
            branch = Branch.objects.get(id=branch_id, tenant=tenant)
        except Branch.DoesNotExist:
            raise ValidationError('Invalid branch.')

    if not items or len(items) > 100:
        raise ValidationError('Add between 1 and 100 items.')

    po_number = next_number(tenant, 'po')
    po = PurchaseOrder.objects.create(
        tenant=tenant,
        supplier=supplier,
        branch=branch,
        po_number=po_number,
        expected_date=expected_date or None,
        notes=notes or None,
        created_by=actor,
    )
    total = ZERO
    for raw in items:
        try:
            item = InventoryItem.objects.get(id=raw.get('inventory_item_id'), tenant=tenant)
        except InventoryItem.DoesNotExist:
            raise ValidationError('Product not found in your workspace.')
        qty = _money(raw.get('quantity', 0))
        if qty <= 0:
            raise ValidationError('Quantity must be greater than zero.')
        line_total = _money(item.purchase_price * qty)
        PurchaseOrderItem.objects.create(
            tenant=tenant,
            po=po,
            inventory_item=item,
            quantity=qty,
            unit_cost=item.purchase_price,
            total_line=line_total,
        )
        total += line_total

    po.total = total
    po.save(update_fields=['total'])
    audit(tenant, actor, 'create_purchase_order', 'purchase_orders', str(po.id), {'po_number': po_number, 'total': float(total)})
    return po


@transaction.atomic
def receive_purchase_order(*, tenant: Tenant, po_id, actor: User | None = None) -> PurchaseOrder:
    try:
        po = PurchaseOrder.objects.select_for_update().get(id=po_id, tenant=tenant)
    except PurchaseOrder.DoesNotExist:
        raise ValidationError('Purchase order not found.')
    if po.status == PurchaseOrderStatus.RECEIVED:
        raise ValidationError('This purchase order was already received.')
    if po.status == PurchaseOrderStatus.CANCELLED:
        raise ValidationError('This purchase order was cancelled.')

    for line in po.purchase_order_items.select_related('inventory_item').all():
        record_stock_movement(
            tenant=tenant,
            item_id=line.inventory_item_id,
            movement_type=StockMovementType.PURCHASE,
            quantity=line.quantity,
            reference=po.po_number,
            notes='Goods received',
            actor=actor,
        )
        line.received_quantity = line.quantity
        line.save(update_fields=['received_quantity'])

    po.status = PurchaseOrderStatus.RECEIVED
    po.received_at = timezone.now()
    po.save(update_fields=['status', 'received_at'])
    notify(tenant, 'Purchase order received', f'Stock added from {po.po_number}.', kind='stock', link_page='suppliers')
    audit(tenant, actor, 'receive_purchase_order', 'purchase_orders', str(po.id), {'po_number': po.po_number})
    return po


def _compute_salary(emp: Employee, units_worked: Decimal) -> Decimal:
    if emp.salary_type == SalaryType.MONTHLY:
        return _money(emp.salary_amount)
    if emp.salary_type in (SalaryType.DAILY, SalaryType.HOURLY):
        return _money(emp.salary_amount * units_worked)
    # Commission-only staff earn 0 base salary.
    return ZERO


@transaction.atomic
def run_payroll(
    *,
    tenant: Tenant,
    period_start: date,
    period_end: date,
    units_by_employee: dict[str, Decimal] | None = None,
    actor: User | None = None,
) -> PayrollPeriod:
    if period_end < period_start:
        raise ValidationError('End date cannot be earlier than start date.')

    days_in_period = Decimal((period_end - period_start).days + 1)
    period = PayrollPeriod.objects.create(
        tenant=tenant,
        period_start=period_start,
        period_end=period_end,
        created_by=actor,
    )
    total = ZERO
    units_map = units_by_employee or {}

    for emp in Employee.objects.filter(tenant=tenant, is_active=True).select_related('user'):
        default_units = days_in_period if emp.salary_type == SalaryType.DAILY else (ZERO if emp.salary_type in (SalaryType.HOURLY, SalaryType.COMMISSION) else Decimal('1.00'))
        units = _money(units_map.get(str(emp.id), default_units))
        salary = _compute_salary(emp, units)
        comm_agg = OrderItem.objects.filter(
            tenant=tenant,
            employee=emp,
            order__status__in=[OrderStatus.COMPLETED, OrderStatus.CLOSED],
            order__created_at__date__gte=period_start,
            order__created_at__date__lte=period_end,
        ).values('total_line', 'commission_rate')
        commission = _money(sum((row['total_line'] * row['commission_rate'] / Decimal('100')) for row in comm_agg))
        net = _money(salary + commission)
        PayrollEntry.objects.create(
            tenant=tenant,
            period=period,
            employee=emp,
            units_worked=units,
            salary_amount=salary,
            commission_amount=commission,
            net_amount=net,
        )
        total += net

    period.total = total
    period.save(update_fields=['total'])
    audit(tenant, actor, 'run_payroll', 'payroll_periods', str(period.id), {'total': float(total)})
    return period


@transaction.atomic
def update_payroll_entry(
    *,
    tenant: Tenant,
    entry_id,
    bonus_amount: Decimal | None = None,
    deduction_amount: Decimal | None = None,
    units_worked: Decimal | None = None,
    notes: str | None = None,
    actor: User | None = None,
) -> PayrollEntry:
    try:
        entry = PayrollEntry.objects.select_for_update().select_related('period', 'employee').get(id=entry_id, tenant=tenant)
    except PayrollEntry.DoesNotExist:
        raise ValidationError('Payroll entry not found.')
    if entry.period.status != PayrollStatus.DRAFT:
        raise ValidationError('Only draft payroll entries can be edited.')
    if units_worked is not None:
        entry.units_worked = max(ZERO, _money(units_worked))
        entry.salary_amount = _compute_salary(entry.employee, entry.units_worked)
    if bonus_amount is not None:
        entry.bonus_amount = max(ZERO, _money(bonus_amount))
    if deduction_amount is not None:
        entry.deduction_amount = max(ZERO, _money(deduction_amount))
    if notes is not None:
        entry.notes = notes.strip() or None
    entry.net_amount = max(ZERO, _money(entry.salary_amount + entry.commission_amount + entry.bonus_amount - entry.deduction_amount))
    entry.save()

    new_total = entry.period.payroll_entries.aggregate(s=Sum('net_amount'))['s'] or ZERO
    entry.period.total = _money(new_total)
    entry.period.save(update_fields=['total'])
    audit(tenant, actor, 'update_payroll_entry', 'payroll_entries', str(entry.id), {'net': float(entry.net_amount)})
    return entry


@transaction.atomic
def mark_payroll_paid(*, tenant: Tenant, period_id, actor: User | None = None) -> PayrollPeriod:
    try:
        period = PayrollPeriod.objects.select_for_update().get(id=period_id, tenant=tenant)
    except PayrollPeriod.DoesNotExist:
        raise ValidationError('Payroll period not found.')
    if period.status == PayrollStatus.PAID:
        raise ValidationError('This payroll was already marked paid.')
    if period.status == PayrollStatus.DRAFT:
        raise ValidationError('Approve this payroll before marking it paid.')
    period.status = PayrollStatus.PAID
    period.paid_at = timezone.now()
    period.save(update_fields=['status', 'paid_at'])

    if period.total > 0:
        Expense.objects.create(
            tenant=tenant,
            category='salaries',
            description=f'Payroll {period.period_start} to {period.period_end}',
            amount=period.total,
            expense_date=timezone.localdate(),
            paid_to='Staff payroll',
            created_by=actor,
        )

    notify(tenant, 'Payroll paid', f'Payroll {period.period_start} → {period.period_end} marked as paid.', kind='payroll', link_page='payroll')
    audit(tenant, actor, 'mark_payroll_paid', 'payroll_periods', str(period.id), {'total': float(period.total)})
    return period


@transaction.atomic
def sell_customer_package(
    *,
    tenant: Tenant,
    package_id,
    customer_id,
    branch_id=None,
    payment_method: str | None = PaymentMethod.CASH,
    record_immediate_payment: bool = True,
    actor: User | None = None,
) -> CustomerPackage:
    try:
        pkg = Package.objects.get(id=package_id, tenant=tenant, is_active=True)
    except Package.DoesNotExist:
        raise ValidationError('Package not found.')
    try:
        customer = Customer.objects.get(id=customer_id, tenant=tenant)
    except Customer.DoesNotExist:
        raise ValidationError('Invalid customer.')

    branch = (
        Branch.objects.filter(id=branch_id, tenant=tenant).first()
        if branch_id else tenant.branches.filter(is_main=True).first() or tenant.branches.first()
    )
    if not branch:
        raise ValidationError('Create a branch before selling packages.')

    order_number = next_number(tenant, 'order')
    order = Order.objects.create(
        tenant=tenant,
        branch=branch,
        customer=customer,
        order_number=order_number,
        order_type=OrderType.CUSTOM,
        status=OrderStatus.COMPLETED,
        payment_status=PaymentStatus.UNPAID,
        subtotal=pkg.price,
        total=pkg.price,
        notes=f'Prepaid package: {pkg.name}',
        created_by=actor,
    )
    OrderItem.objects.create(
        tenant=tenant,
        order=order,
        item_kind='package',
        name=pkg.name,
        quantity=1,
        unit_price=pkg.price,
        total_line=pkg.price,
    )
    if record_immediate_payment and pkg.price > 0:
        record_payment(
            tenant=tenant,
            order_id=order.id,
            amount=pkg.price,
            method=payment_method or PaymentMethod.CASH,
            reference=order_number,
            notes=f'Package sale: {pkg.name}',
            actor=actor,
        )

    cp = CustomerPackage.objects.create(
        tenant=tenant,
        package=pkg,
        customer=customer,
        order=order,
        sessions_left=pkg.sessions_total,
        expiry_date=timezone.localdate() + timedelta(days=pkg.validity_days),
    )
    notify(tenant, 'Package sold', f'{pkg.name} sold to {customer.full_name} (Order #{order_number}).', kind='package', link_page='packages')
    audit(tenant, actor, 'sell_package', 'customer_packages', str(cp.id), {'package': pkg.name, 'order_number': order_number})
    return cp


@transaction.atomic
def redeem_customer_package(*, tenant: Tenant, customer_package_id, actor: User | None = None) -> CustomerPackage:
    try:
        cp = CustomerPackage.objects.select_for_update().get(id=customer_package_id, tenant=tenant)
    except CustomerPackage.DoesNotExist:
        raise ValidationError('Package not found.')
    if cp.status != 'active':
        raise ValidationError('This package is no longer active.')
    if cp.expiry_date and cp.expiry_date < timezone.localdate():
        cp.status = 'expired'
        cp.save(update_fields=['status'])
        raise ValidationError('This package has expired.')
    if cp.sessions_left < 1:
        cp.status = 'used_up'
        cp.save(update_fields=['status'])
        raise ValidationError('No sessions left on this package.')
    cp.sessions_left -= 1
    if cp.sessions_left == 0:
        cp.status = 'used_up'
    cp.save(update_fields=['sessions_left', 'status'])
    audit(tenant, actor, 'redeem_package', 'customer_packages', str(cp.id), {'sessions_left': cp.sessions_left})
    return cp

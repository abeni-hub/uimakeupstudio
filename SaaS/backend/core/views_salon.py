from datetime import date, datetime, timedelta
from decimal import Decimal
from pathlib import Path
import uuid

from django.conf import settings
from django.core.files.storage import default_storage
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.db.models import Count, F, Q, Sum
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    Appointment,
    AuditLog,
    Branch,
    Customer,
    CustomerPackage,
    Employee,
    Expense,
    FRONT_DESK_ROLES,
    HR_ROLES,
    INVENTORY_ROLES,
    INVITABLE_ROLES,
    InventoryItem,
    MANAGER_ROLES,
    Notification,
    OPS_MANAGER_ROLES,
    ORDER_ROLES,
    Order,
    OrderItem,
    OrderStatus,
    PAYROLL_PAY_ROLES,
    PAYROLL_READ_ROLES,
    Package,
    Payment,
    PaymentStatus,
    PayrollEntry,
    PayrollPeriod,
    PayrollStatus,
    PurchaseOrder,
    PurchaseOrderStatus,
    Role,
    STOCK_MOVE_ROLES,
    Service,
    ServiceCategory,
    StaffInvite,
    StockMovement,
    Supplier,
    SupportTicket,
    User,
    UserStatus,
    WebsiteMedia,
)
from .permissions import IsActiveTenantMember, require_roles
from .serializers import (
    AppointmentSerializer,
    AuditLogSerializer,
    BranchSerializer,
    CustomerPackageSerializer,
    CustomerSerializer,
    EmployeeBriefSerializer,
    ExpenseSerializer,
    InventoryItemSerializer,
    NotificationSerializer,
    OrderSerializer,
    PackageSerializer,
    PaymentSerializer,
    PayrollEntrySerializer,
    PayrollPeriodSerializer,
    PurchaseOrderSerializer,
    ServiceCategorySerializer,
    ServiceSerializer,
    StaffInviteSerializer,
    StockMovementSerializer,
    SupplierSerializer,
    SupportTicketSerializer,
    TenantSerializer,
    WebsiteMediaSerializer,
)
from .services import (
    audit,
    create_appointment,
    create_order,
    create_purchase_order,
    mark_payroll_paid,
    receive_purchase_order,
    record_payment,
    record_stock_movement,
    redeem_customer_package,
    run_payroll,
    sell_customer_package,
    set_appointment_status,
    update_payroll_entry,
)
from .views_public import invalidate_public_catalog


def _err(exc: DjangoValidationError):
    msg = exc.messages[0] if hasattr(exc, 'messages') and exc.messages else str(exc)
    return Response({'detail': msg}, status=status.HTTP_400_BAD_REQUEST)


def _parse_date(raw: str | None, fallback: date) -> date:
    if not raw:
        return fallback
    try:
        return date.fromisoformat(raw)
    except ValueError:
        return fallback


class TenantScopedModelViewSet(viewsets.ModelViewSet):
    """Strictly scopes every query and write to request.user.tenant."""

    def get_queryset(self):
        return super().get_queryset().filter(tenant=self.request.user.tenant)

    def perform_create(self, serializer):
        serializer.save(tenant=self.request.user.tenant)


class PublicCatalogInvalidationMixin:
    """Clears the cached public website catalog immediately when content changes in Admin."""

    def perform_create(self, serializer):
        super().perform_create(serializer)
        invalidate_public_catalog(self.request.user.tenant.slug)

    def perform_update(self, serializer):
        super().perform_update(serializer)
        invalidate_public_catalog(self.request.user.tenant.slug)

    def perform_destroy(self, instance):
        slug = self.request.user.tenant.slug
        super().perform_destroy(instance)
        invalidate_public_catalog(slug)


class DashboardView(APIView):
    permission_classes = [IsActiveTenantMember]

    def get(self, request):
        tenant = request.user.tenant
        today = timezone.localdate()
        month_start = today.replace(day=1)

        month_orders = Order.objects.filter(
            tenant=tenant, created_at__date__gte=month_start,
        ).exclude(status=OrderStatus.CANCELLED)

        month_payments = Payment.objects.filter(tenant=tenant, received_at__date__gte=month_start)
        today_payments = month_payments.filter(received_at__date=today)
        month_expenses = Expense.objects.filter(tenant=tenant, expense_date__gte=month_start)

        today_appts = Appointment.objects.filter(
            tenant=tenant, scheduled_date=today,
        ).select_related('customer', 'employee__user', 'service', 'branch').order_by('start_time')

        upcoming_appts = Appointment.objects.filter(
            tenant=tenant,
            scheduled_date__gt=today,
            status__in=['scheduled', 'confirmed'],
        ).select_related('customer', 'employee__user', 'service', 'branch').order_by('scheduled_date', 'start_time')[:5]

        month_collected = month_payments.aggregate(s=Sum('amount'))['s'] or Decimal('0')
        today_collected = today_payments.aggregate(s=Sum('amount'))['s'] or Decimal('0')
        month_invoiced = month_orders.aggregate(s=Sum('total'))['s'] or Decimal('0')
        expenses_total = month_expenses.aggregate(s=Sum('amount'))['s'] or Decimal('0')

        unpaid_orders = Order.objects.filter(
            tenant=tenant,
            payment_status__in=[PaymentStatus.UNPAID, PaymentStatus.PARTIALLY_PAID],
        ).exclude(status__in=[OrderStatus.CANCELLED, OrderStatus.REFUNDED]).annotate(
            paid=Sum('payments__amount')
        )
        outstanding = sum(
            (max(Decimal('0'), o.total - (o.paid or Decimal('0'))) for o in unpaid_orders),
            Decimal('0'),
        )

        low_stock_count = InventoryItem.objects.filter(
            tenant=tenant, is_active=True, stock_quantity__lte=F('min_stock_level'),
        ).count()

        return Response({
            'today_revenue': float(today_collected),
            'month_revenue': float(month_collected),
            'month_invoiced': float(month_invoiced),
            'month_expenses': float(expenses_total),
            'gross_margin': float(month_collected - expenses_total),
            'outstanding_balance': float(outstanding),
            'today_orders_count': month_orders.filter(created_at__date=today).count(),
            'pending_orders_count': month_orders.filter(status__in=['pending', 'confirmed', 'in_progress']).count(),
            'completed_orders_count': month_orders.filter(status__in=['completed', 'closed']).count(),
            'today_appointments_count': today_appts.count(),
            'low_stock_count': low_stock_count,
            'customers_count': Customer.objects.filter(tenant=tenant, is_active=True).count(),
            'today_appointments': AppointmentSerializer(today_appts, many=True).data,
            'upcoming_appointments': AppointmentSerializer(upcoming_appts, many=True).data,
        })


class BranchViewSet(TenantScopedModelViewSet):
    queryset = Branch.objects.all()
    serializer_class = BranchSerializer
    permission_classes = [require_roles(OPS_MANAGER_ROLES)]


class StaffViewSet(viewsets.GenericViewSet):
    queryset = Employee.objects.select_related('user', 'branch')
    serializer_class = EmployeeBriefSerializer
    permission_classes = [require_roles(HR_ROLES)]

    def get_queryset(self):
        return self.queryset.filter(tenant=self.request.user.tenant)

    def list(self, request):
        employees = self.get_queryset()
        invites = StaffInvite.objects.filter(tenant=request.user.tenant, accepted_at__isnull=True, expires_at__gt=timezone.now())
        return Response({
            'staff': EmployeeBriefSerializer(employees, many=True).data,
            'invites': StaffInviteSerializer(invites, many=True).data,
        })

    def create(self, request):
        """Directly create a staff account with password (owner/GM/HR only)."""
        email = str(request.data.get('email', '')).strip().lower()
        full_name = str(request.data.get('full_name', '')).strip()
        password = str(request.data.get('password', ''))
        role = str(request.data.get('role', Role.RECEPTIONIST))
        position = str(request.data.get('position', 'Staff')).strip() or 'Staff'
        phone = str(request.data.get('phone', '')).strip() or None
        branch_id = request.data.get('branch_id') or None
        salary_type = str(request.data.get('salary_type', 'monthly'))
        salary_amount = Decimal(str(request.data.get('salary_amount') or '0'))
        commission_pct = Decimal(str(request.data.get('commission_pct') or '0'))

        if role not in INVITABLE_ROLES:
            return Response({'detail': 'Invalid staff role.'}, status=status.HTTP_400_BAD_REQUEST)
        if not email or not full_name or not password:
            return Response({'detail': 'Name, email, and temporary password are required.'}, status=status.HTTP_400_BAD_REQUEST)
        if User.objects.filter(email=email).exists():
            return Response({'detail': 'An account with that email already exists.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_password(password)
        except DjangoValidationError as exc:
            return _err(exc)

        branch = Branch.objects.filter(id=branch_id, tenant=request.user.tenant).first() if branch_id else request.user.tenant.branches.filter(is_main=True).first()
        with transaction.atomic():
            user = User.objects.create_user(
                email=email,
                password=password,
                full_name=full_name,
                phone=phone,
                tenant=request.user.tenant,
                role=role,
                status=UserStatus.ACTIVE,
            )
            emp = Employee.objects.create(
                tenant=request.user.tenant,
                user=user,
                position=position,
                branch=branch,
                salary_type=salary_type,
                salary_amount=salary_amount,
                commission_pct=commission_pct,
                hire_date=timezone.localdate(),
            )
            audit(request.user.tenant, request.user, 'create_staff', 'employees', str(emp.id), {'email': email, 'role': role})
        return Response(EmployeeBriefSerializer(emp).data, status=status.HTTP_201_CREATED)

    def partial_update(self, request, pk=None):
        emp = self.get_object()
        if emp.user.role == Role.SALON_OWNER and request.user.role != Role.SALON_OWNER:
            raise PermissionDenied('Only the salon owner can edit owner details.')
        for field in ('position', 'salary_type', 'salary_amount', 'commission_pct', 'commission_fixed', 'is_active'):
            if field in request.data:
                setattr(emp, field, request.data[field])
        if 'branch_id' in request.data:
            b_id = request.data['branch_id']
            emp.branch = Branch.objects.filter(id=b_id, tenant=request.user.tenant).first() if b_id else None
        emp.save()
        if 'role' in request.data and emp.user.role != Role.SALON_OWNER:
            role = request.data['role']
            if role in INVITABLE_ROLES:
                emp.user.role = role
                emp.user.save(update_fields=['role'])
        if 'full_name' in request.data:
            emp.user.full_name = str(request.data['full_name']).strip() or emp.user.full_name
            emp.user.save(update_fields=['full_name'])
        audit(request.user.tenant, request.user, 'update_staff', 'employees', str(emp.id))
        return Response(EmployeeBriefSerializer(emp).data)

    @action(detail=True, methods=['post'], url_path='toggle-status')
    def toggle_status(self, request, pk=None):
        emp = self.get_object()
        if emp.user_id == request.user.id:
            return Response({'detail': 'You cannot deactivate your own account.'}, status=status.HTTP_400_BAD_REQUEST)
        if emp.user.role == Role.SALON_OWNER:
            return Response({'detail': 'The salon owner account cannot be deactivated.'}, status=status.HTTP_400_BAD_REQUEST)
        emp.is_active = not emp.is_active
        emp.save(update_fields=['is_active'])
        emp.user.status = UserStatus.ACTIVE if emp.is_active else UserStatus.INACTIVE
        emp.user.is_active = emp.is_active
        emp.user.save(update_fields=['status', 'is_active'])
        audit(request.user.tenant, request.user, 'toggle_staff_status', 'employees', str(emp.id), {'is_active': emp.is_active})
        return Response(EmployeeBriefSerializer(emp).data)

    @action(detail=False, methods=['post'])
    def invite(self, request):
        serializer = StaffInviteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email'].lower()
        if User.objects.filter(email=email).exists():
            return Response({'detail': 'An account with this email already exists.'}, status=status.HTTP_400_BAD_REQUEST)
        branch_id = serializer.validated_data.get('branch_id')
        branch = Branch.objects.filter(id=branch_id, tenant=request.user.tenant).first() if branch_id else None
        invite = StaffInvite.objects.create(
            tenant=request.user.tenant,
            email=email,
            full_name=serializer.validated_data['full_name'],
            phone=serializer.validated_data.get('phone'),
            role=serializer.validated_data['role'],
            position=serializer.validated_data.get('position', 'Staff'),
            branch=branch,
            created_by=request.user,
            expires_at=timezone.now() + timedelta(days=7),
        )
        audit(request.user.tenant, request.user, 'invite_staff', 'staff_invites', str(invite.id), {'email': email, 'role': invite.role})
        return Response(StaffInviteSerializer(invite).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['delete'], url_path=r'invites/(?P<invite_id>[^/.]+)')
    def revoke_invite(self, request, invite_id=None):
        StaffInvite.objects.filter(id=invite_id, tenant=request.user.tenant, accepted_at__isnull=True).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ServiceCategoryViewSet(TenantScopedModelViewSet):
    queryset = ServiceCategory.objects.all()
    serializer_class = ServiceCategorySerializer
    permission_classes = [require_roles(OPS_MANAGER_ROLES)]


class ServiceViewSet(PublicCatalogInvalidationMixin, TenantScopedModelViewSet):
    queryset = Service.objects.select_related('category')
    serializer_class = ServiceSerializer
    permission_classes = [require_roles(OPS_MANAGER_ROLES)]
    filterset_fields = ['is_active', 'category']
    search_fields = ['name', 'description', 'required_skill']

    def perform_create(self, serializer):
        cat_id = serializer.validated_data.get('category_id')
        cat = ServiceCategory.objects.filter(id=cat_id, tenant=self.request.user.tenant).first() if cat_id else None
        serializer.save(tenant=self.request.user.tenant, category=cat)
        invalidate_public_catalog(self.request.user.tenant.slug)

    def perform_update(self, serializer):
        if 'category_id' in serializer.validated_data:
            cat_id = serializer.validated_data.get('category_id')
            cat = ServiceCategory.objects.filter(id=cat_id, tenant=self.request.user.tenant).first() if cat_id else None
            serializer.save(category=cat)
        else:
            serializer.save()
        invalidate_public_catalog(self.request.user.tenant.slug)


class CustomerViewSet(TenantScopedModelViewSet):
    queryset = Customer.objects.all()
    serializer_class = CustomerSerializer
    permission_classes = [IsActiveTenantMember]
    search_fields = ['full_name', 'phone', 'email']

    def get_queryset(self):
        return super().get_queryset().annotate(orders_count=Count('orders'))

    def perform_create(self, serializer):
        try:
            serializer.save(tenant=self.request.user.tenant)
        except IntegrityError:
            raise ValidationError('A customer with that phone number already exists.')

    def perform_destroy(self, instance):
        if self.request.user.role not in MANAGER_ROLES:
            raise PermissionDenied('Only salon owners or general managers can delete customers.')
        instance.delete()

    @action(detail=True, methods=['get'])
    def orders(self, request, pk=None):
        customer = self.get_object()
        orders = Order.objects.filter(tenant=request.user.tenant, customer=customer).prefetch_related('order_items', 'payments')[:30]
        return Response(OrderSerializer(orders, many=True).data)


class AppointmentViewSet(TenantScopedModelViewSet):
    queryset = Appointment.objects.select_related('branch', 'customer', 'employee__user', 'service')
    serializer_class = AppointmentSerializer
    permission_classes = [IsActiveTenantMember]
    filterset_fields = ['status', 'scheduled_date', 'branch', 'employee']

    def create(self, request, *args, **kwargs):
        data = request.data
        try:
            sched_date = date.fromisoformat(str(data.get('scheduled_date', '')))
            start_t = datetime.strptime(str(data.get('start_time', ''))[:5], '%H:%M').time()
        except ValueError:
            return Response({'detail': 'Valid date (YYYY-MM-DD) and start time (HH:MM) are required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            appt = create_appointment(
                tenant=request.user.tenant,
                branch_id=data.get('branch_id'),
                customer_id=data.get('customer_id'),
                employee_id=data.get('employee_id') or None,
                service_id=data.get('service_id'),
                scheduled_date=sched_date,
                start_time=start_t,
                source=data.get('source', 'reception'),
                deposit=Decimal(str(data.get('deposit') or '0')),
                notes=str(data.get('notes') or '').strip() or None,
                actor=request.user,
            )
        except DjangoValidationError as exc:
            return _err(exc)
        return Response(AppointmentSerializer(appt).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='set-status')
    def update_status(self, request, pk=None):
        try:
            appt = set_appointment_status(
                tenant=request.user.tenant,
                appointment_id=pk,
                new_status=str(request.data.get('status', '')),
                actor=request.user,
            )
        except DjangoValidationError as exc:
            return _err(exc)
        return Response(AppointmentSerializer(appt).data)


class OrderViewSet(TenantScopedModelViewSet):
    queryset = Order.objects.select_related('branch', 'customer').prefetch_related('order_items__employee__user', 'payments__received_by')
    serializer_class = OrderSerializer
    permission_classes = [require_roles(ORDER_ROLES)]
    filterset_fields = ['status', 'payment_status', 'order_type', 'branch']

    def get_queryset(self):
        qs = super().get_queryset()
        pay = self.request.query_params.get('payment')
        if pay == 'unpaid':
            qs = qs.filter(payment_status__in=[PaymentStatus.UNPAID, PaymentStatus.PARTIALLY_PAID])
        return qs

    def create(self, request, *args, **kwargs):
        data = request.data
        try:
            order = create_order(
                tenant=request.user.tenant,
                branch_id=data.get('branch_id'),
                customer_id=data.get('customer_id') or None,
                order_type=data.get('order_type', 'walk_in'),
                items=data.get('items', []),
                discount=Decimal(str(data.get('discount') or '0')),
                tax=Decimal(str(data.get('tax') or '0')),
                notes=str(data.get('notes') or '').strip() or None,
                appointment_id=data.get('appointment_id') or None,
                status=data.get('status', 'confirmed'),
                actor=request.user,
            )
        except DjangoValidationError as exc:
            return _err(exc)
        order = self.get_queryset().get(id=order.id)
        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='set-status')
    def update_status(self, request, pk=None):
        order = self.get_object()
        new_status = str(request.data.get('status', ''))
        if new_status not in OrderStatus.values:
            return Response({'detail': 'Invalid order status.'}, status=status.HTTP_400_BAD_REQUEST)
        order.status = new_status
        order.save(update_fields=['status', 'updated_at'])
        audit(request.user.tenant, request.user, 'set_order_status', 'orders', str(order.id), {'status': new_status})
        return Response(OrderSerializer(order).data)

    @action(detail=True, methods=['post'], url_path='payments')
    def add_payment(self, request, pk=None):
        try:
            payment, order, _paid = record_payment(
                tenant=request.user.tenant,
                order_id=pk,
                amount=Decimal(str(request.data.get('amount') or '0')),
                method=str(request.data.get('method', 'cash')),
                reference=str(request.data.get('reference') or '').strip() or None,
                notes=str(request.data.get('notes') or '').strip() or None,
                actor=request.user,
            )
        except DjangoValidationError as exc:
            return _err(exc)
        return Response({
            'payment': PaymentSerializer(payment).data,
            'order': OrderSerializer(self.get_queryset().get(id=order.id)).data,
        }, status=status.HTTP_201_CREATED)


class InventoryItemViewSet(TenantScopedModelViewSet):
    queryset = InventoryItem.objects.select_related('branch')
    serializer_class = InventoryItemSerializer
    permission_classes = [require_roles(INVENTORY_ROLES)]
    filterset_fields = ['is_active', 'category', 'branch']
    search_fields = ['name', 'sku', 'category']

    def perform_create(self, serializer):
        try:
            b_id = serializer.validated_data.get('branch_id')
            branch = Branch.objects.filter(id=b_id, tenant=self.request.user.tenant).first() if b_id else None
            serializer.save(tenant=self.request.user.tenant, branch=branch)
        except IntegrityError:
            raise ValidationError('That SKU is already used by another product.')

    def perform_update(self, serializer):
        try:
            if 'branch_id' in serializer.validated_data:
                b_id = serializer.validated_data.get('branch_id')
                branch = Branch.objects.filter(id=b_id, tenant=self.request.user.tenant).first() if b_id else None
                serializer.save(branch=branch)
            else:
                serializer.save()
        except IntegrityError:
            raise ValidationError('That SKU is already used by another product.')

    @action(detail=True, methods=['post'], permission_classes=[require_roles(STOCK_MOVE_ROLES, read_only_for_all=False)])
    def move(self, request, pk=None):
        try:
            movement, item = record_stock_movement(
                tenant=request.user.tenant,
                item_id=pk,
                movement_type=str(request.data.get('movement_type', '')),
                quantity=Decimal(str(request.data.get('quantity') or '0')),
                reference=str(request.data.get('reference') or '').strip() or None,
                notes=str(request.data.get('notes') or '').strip() or None,
                actor=request.user,
            )
        except DjangoValidationError as exc:
            return _err(exc)
        return Response({
            'movement': StockMovementSerializer(movement).data,
            'item': InventoryItemSerializer(item).data,
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get'])
    def movements(self, request, pk=None):
        item = self.get_object()
        rows = StockMovement.objects.filter(tenant=request.user.tenant, inventory_item=item).select_related('inventory_item', 'created_by')[:100]
        return Response(StockMovementSerializer(rows, many=True).data)


class SupplierViewSet(TenantScopedModelViewSet):
    queryset = Supplier.objects.all()
    serializer_class = SupplierSerializer
    permission_classes = [require_roles(INVENTORY_ROLES)]


class PurchaseOrderViewSet(TenantScopedModelViewSet):
    queryset = PurchaseOrder.objects.select_related('supplier', 'branch').prefetch_related('purchase_order_items__inventory_item')
    serializer_class = PurchaseOrderSerializer
    permission_classes = [require_roles(INVENTORY_ROLES)]

    def create(self, request, *args, **kwargs):
        exp = request.data.get('expected_date') or None
        try:
            exp_date = date.fromisoformat(exp) if exp else None
        except ValueError:
            return Response({'detail': 'Invalid expected date.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            po = create_purchase_order(
                tenant=request.user.tenant,
                supplier_id=request.data.get('supplier_id'),
                branch_id=request.data.get('branch_id') or None,
                expected_date=exp_date,
                notes=str(request.data.get('notes') or '').strip() or None,
                items=request.data.get('items', []),
                actor=request.user,
            )
        except DjangoValidationError as exc:
            return _err(exc)
        return Response(PurchaseOrderSerializer(self.get_queryset().get(id=po.id)).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def receive(self, request, pk=None):
        try:
            po = receive_purchase_order(tenant=request.user.tenant, po_id=pk, actor=request.user)
        except DjangoValidationError as exc:
            return _err(exc)
        return Response(PurchaseOrderSerializer(self.get_queryset().get(id=po.id)).data)

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        po = self.get_object()
        if po.status == PurchaseOrderStatus.RECEIVED:
            return Response({'detail': 'Cannot cancel a received purchase order.'}, status=status.HTTP_400_BAD_REQUEST)
        po.status = PurchaseOrderStatus.CANCELLED
        po.save(update_fields=['status'])
        audit(request.user.tenant, request.user, 'cancel_purchase_order', 'purchase_orders', str(po.id))
        return Response(PurchaseOrderSerializer(po).data)


class PackageViewSet(PublicCatalogInvalidationMixin, TenantScopedModelViewSet):
    queryset = Package.objects.all()
    serializer_class = PackageSerializer
    permission_classes = [require_roles(OPS_MANAGER_ROLES)]

    @action(detail=True, methods=['post'], permission_classes=[require_roles(FRONT_DESK_ROLES, read_only_for_all=False)])
    def sell(self, request, pk=None):
        try:
            cp = sell_customer_package(
                tenant=request.user.tenant,
                package_id=pk,
                customer_id=request.data.get('customer_id'),
                branch_id=request.data.get('branch_id') or None,
                payment_method=request.data.get('payment_method', 'cash'),
                record_immediate_payment=bool(request.data.get('paid_now', True)),
                actor=request.user,
            )
        except DjangoValidationError as exc:
            return _err(exc)
        return Response(CustomerPackageSerializer(cp).data, status=status.HTTP_201_CREATED)


class CustomerPackageViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = CustomerPackage.objects.select_related('package', 'customer', 'order')
    serializer_class = CustomerPackageSerializer
    permission_classes = [IsActiveTenantMember]

    def get_queryset(self):
        return self.queryset.filter(tenant=self.request.user.tenant)

    @action(detail=True, methods=['post'], permission_classes=[require_roles(FRONT_DESK_ROLES, read_only_for_all=False)])
    def redeem(self, request, pk=None):
        try:
            cp = redeem_customer_package(tenant=request.user.tenant, customer_package_id=pk, actor=request.user)
        except DjangoValidationError as exc:
            return _err(exc)
        return Response(CustomerPackageSerializer(cp).data)


class PayrollPeriodViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = PayrollPeriod.objects.prefetch_related('payroll_entries__employee__user')
    serializer_class = PayrollPeriodSerializer
    permission_classes = [require_roles(PAYROLL_READ_ROLES, read_only_for_all=False)]

    def get_queryset(self):
        return self.queryset.filter(tenant=self.request.user.tenant)

    @action(detail=False, methods=['post'], permission_classes=[require_roles(HR_ROLES, read_only_for_all=False)])
    def run(self, request):
        try:
            start = date.fromisoformat(str(request.data.get('period_start', '')))
            end = date.fromisoformat(str(request.data.get('period_end', '')))
        except ValueError:
            return Response({'detail': 'Valid start and end dates are required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            period = run_payroll(
                tenant=request.user.tenant,
                period_start=start,
                period_end=end,
                units_by_employee=request.data.get('units_by_employee'),
                actor=request.user,
            )
        except DjangoValidationError as exc:
            return _err(exc)
        return Response(PayrollPeriodSerializer(self.get_queryset().get(id=period.id)).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], permission_classes=[require_roles(HR_ROLES, read_only_for_all=False)])
    def approve(self, request, pk=None):
        period = self.get_object()
        if period.status != PayrollStatus.DRAFT:
            return Response({'detail': 'Only draft payroll periods can be approved.'}, status=status.HTTP_400_BAD_REQUEST)
        period.status = PayrollStatus.APPROVED
        period.save(update_fields=['status'])
        audit(request.user.tenant, request.user, 'approve_payroll', 'payroll_periods', str(period.id))
        return Response(PayrollPeriodSerializer(period).data)

    @action(detail=True, methods=['post'], permission_classes=[require_roles(PAYROLL_PAY_ROLES, read_only_for_all=False)])
    def pay(self, request, pk=None):
        try:
            period = mark_payroll_paid(tenant=request.user.tenant, period_id=pk, actor=request.user)
        except DjangoValidationError as exc:
            return _err(exc)
        return Response(PayrollPeriodSerializer(self.get_queryset().get(id=period.id)).data)

    @action(detail=False, methods=['patch'], url_path=r'entries/(?P<entry_id>[^/.]+)', permission_classes=[require_roles(HR_ROLES, read_only_for_all=False)])
    def edit_entry(self, request, entry_id=None):
        try:
            entry = update_payroll_entry(
                tenant=request.user.tenant,
                entry_id=entry_id,
                bonus_amount=Decimal(str(request.data['bonus_amount'])) if 'bonus_amount' in request.data else None,
                deduction_amount=Decimal(str(request.data['deduction_amount'])) if 'deduction_amount' in request.data else None,
                units_worked=Decimal(str(request.data['units_worked'])) if 'units_worked' in request.data else None,
                notes=request.data.get('notes'),
                actor=request.user,
            )
        except DjangoValidationError as exc:
            return _err(exc)
        return Response(PayrollEntrySerializer(entry).data)


class ExpenseViewSet(TenantScopedModelViewSet):
    queryset = Expense.objects.select_related('branch')
    serializer_class = ExpenseSerializer
    permission_classes = [require_roles(ORDER_ROLES)]

    def perform_create(self, serializer):
        b_id = serializer.validated_data.get('branch_id')
        branch = Branch.objects.filter(id=b_id, tenant=self.request.user.tenant).first() if b_id else None
        exp = serializer.save(tenant=self.request.user.tenant, branch=branch, created_by=self.request.user)
        audit(self.request.user.tenant, self.request.user, 'record_expense', 'expenses', str(exp.id), {'amount': float(exp.amount)})


class FinanceOverviewView(APIView):
    permission_classes = [require_roles(ORDER_ROLES, read_only_for_all=True)]

    def get(self, request):
        tenant = request.user.tenant
        today = timezone.localdate()
        date_from = _parse_date(request.query_params.get('from'), today.replace(day=1))
        date_to = _parse_date(request.query_params.get('to'), today)

        payments = Payment.objects.filter(
            tenant=tenant, received_at__date__gte=date_from, received_at__date__lte=date_to,
        ).select_related('order', 'received_by').order_by('-received_at')

        expenses = Expense.objects.filter(
            tenant=tenant, expense_date__gte=date_from, expense_date__lte=date_to,
        ).select_related('branch').order_by('-expense_date', '-created_at')

        # Compute exact outstanding across ALL payments for each unpaid/partial order (fixes date-window mismatch bug!).
        unpaid_orders = Order.objects.filter(
            tenant=tenant,
            payment_status__in=[PaymentStatus.UNPAID, PaymentStatus.PARTIALLY_PAID],
        ).exclude(status__in=[OrderStatus.CANCELLED, OrderStatus.REFUNDED]).annotate(
            paid=Sum('payments__amount')
        )
        outstanding = sum(
            (max(Decimal('0'), o.total - (o.paid or Decimal('0'))) for o in unpaid_orders),
            Decimal('0'),
        )
        collected = payments.aggregate(s=Sum('amount'))['s'] or Decimal('0')
        expense_total = expenses.aggregate(s=Sum('amount'))['s'] or Decimal('0')

        return Response({
            'from': date_from.isoformat(),
            'to': date_to.isoformat(),
            'collected': float(collected),
            'expenses_total': float(expense_total),
            'net': float(collected - expense_total),
            'outstanding': float(outstanding),
            'payments': PaymentSerializer(payments[:50], many=True).data,
            'expenses': ExpenseSerializer(expenses[:50], many=True).data,
            'branches': BranchSerializer(tenant.branches.all(), many=True).data,
        })


class ReportsView(APIView):
    permission_classes = [require_roles(PAYROLL_READ_ROLES, read_only_for_all=False)]

    def get(self, request):
        tenant = request.user.tenant
        today = timezone.localdate()
        date_from = _parse_date(request.query_params.get('from'), today.replace(day=1))
        date_to = _parse_date(request.query_params.get('to'), today)

        orders = Order.objects.filter(
            tenant=tenant, created_at__date__gte=date_from, created_at__date__lte=date_to,
        ).exclude(status__in=['cancelled', 'refunded', 'draft'])

        # Real collected total from Payment rows (fixes Reports bug where collected was always 0!)
        payments = Payment.objects.filter(
            tenant=tenant, received_at__date__gte=date_from, received_at__date__lte=date_to,
        )
        expenses = Expense.objects.filter(
            tenant=tenant, expense_date__gte=date_from, expense_date__lte=date_to,
        )
        appts = Appointment.objects.filter(
            tenant=tenant, scheduled_date__gte=date_from, scheduled_date__lte=date_to,
        )

        invoiced = orders.aggregate(s=Sum('total'))['s'] or Decimal('0')
        collected = payments.aggregate(s=Sum('amount'))['s'] or Decimal('0')
        expense_total = expenses.aggregate(s=Sum('amount'))['s'] or Decimal('0')

        items_agg = (
            OrderItem.objects.filter(order__in=orders)
            .values('name', 'item_kind')
            .annotate(qty=Sum('quantity'), total=Sum('total_line'))
            .order_by('-total')
        )
        emp_rows: dict[str, dict] = {}
        for item in OrderItem.objects.filter(order__in=orders, employee__isnull=False).select_related('employee__user'):
            key = str(item.employee_id)
            if key not in emp_rows:
                emp_rows[key] = {'name': item.employee.user.full_name, 'total': 0.0, 'commission': 0.0, 'items': 0}
            emp_rows[key]['total'] += float(item.total_line)
            emp_rows[key]['commission'] += float(item.total_line * item.commission_rate / Decimal('100'))
            emp_rows[key]['items'] += item.quantity

        by_method = list(payments.values('method').annotate(total=Sum('amount'), count=Count('id')).order_by('-total'))
        by_appt_status = list(appts.values('status').annotate(count=Count('id')))

        return Response({
            'from': date_from.isoformat(),
            'to': date_to.isoformat(),
            'orders_count': orders.count(),
            'invoiced': float(invoiced),
            'collected': float(collected),
            'expenses': float(expense_total),
            'net': float(collected - expense_total),
            'by_item': [
                {'name': r['name'], 'kind': r['item_kind'], 'qty': int(r['qty'] or 0), 'total': float(r['total'] or 0)}
                for r in items_agg
            ],
            'by_employee': sorted(emp_rows.values(), key=lambda x: x['total'], reverse=True),
            'by_payment_method': [
                {'method': r['method'], 'total': float(r['total'] or 0), 'count': r['count']}
                for r in by_method
            ],
            'appointments_total': appts.count(),
            'appointments_by_status': by_appt_status,
        })


class TenantSettingsView(APIView):
    permission_classes = [require_roles(MANAGER_ROLES, read_only_for_all=True)]

    def get(self, request):
        return Response({
            'tenant': TenantSerializer(request.user.tenant).data,
            'audit_logs': AuditLogSerializer(
                AuditLog.objects.filter(tenant=request.user.tenant).select_related('actor')[:30],
                many=True,
            ).data if request.user.role in MANAGER_ROLES else [],
        })

    def patch(self, request):
        tenant = request.user.tenant
        serializer = TenantSerializer(tenant, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        invalidate_public_catalog(tenant.slug)
        audit(tenant, request.user, 'update_settings', 'tenants', str(tenant.id))
        return Response(TenantSerializer(tenant).data)


class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [IsActiveTenantMember]

    def get_queryset(self):
        return Notification.objects.filter(tenant=self.request.user.tenant).filter(
            Q(audience_role__isnull=True) | Q(audience_role=self.request.user.role)
        )[:30]

    @action(detail=False, methods=['post'], url_path='mark-all-read')
    def mark_all_read(self, request):
        Notification.objects.filter(tenant=request.user.tenant, is_read=False).filter(
            Q(audience_role__isnull=True) | Q(audience_role=request.user.role)
        ).update(is_read=True)
        return Response({'ok': True})


class SupportTicketViewSet(viewsets.ModelViewSet):
    serializer_class = SupportTicketSerializer
    permission_classes = [IsActiveTenantMember]

    def get_queryset(self):
        return SupportTicket.objects.filter(tenant=self.request.user.tenant).select_related('tenant', 'created_by')

    def perform_create(self, serializer):
        serializer.save(tenant=self.request.user.tenant, created_by=self.request.user)


ALLOWED_IMAGE_EXTS = {'.jpg', '.jpeg', '.png', '.webp', '.avif'}
ALLOWED_VIDEO_EXTS = {'.mp4', '.webm', '.mov'}
MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_VIDEO_BYTES = 50 * 1024 * 1024


class WebsiteMediaViewSet(PublicCatalogInvalidationMixin, TenantScopedModelViewSet):
    """Owner/Manager CMS for public website videos, gallery photos, before/after pairs, and studio clips."""
    queryset = WebsiteMedia.objects.all()
    serializer_class = WebsiteMediaSerializer
    permission_classes = [require_roles(OPS_MANAGER_ROLES)]

    def get_queryset(self):
        qs = super().get_queryset()
        section = self.request.query_params.get('section')
        if section:
            qs = qs.filter(section=section)
        return qs.order_by('sort_order', 'created_at')


class WebsiteMediaUploadView(APIView):
    """Uploads a photo or video to tenant media storage and returns a ready-to-use URL."""
    parser_classes = [MultiPartParser, FormParser]
    permission_classes = [require_roles(OPS_MANAGER_ROLES, read_only_for_all=False)]

    def post(self, request):
        upload = request.FILES.get('file')
        if not upload:
            return Response({'detail': 'Please select a photo or video file to upload.'}, status=status.HTTP_400_BAD_REQUEST)

        ext = Path(upload.name).suffix.lower()
        if ext in ALLOWED_IMAGE_EXTS:
            kind = 'image'
            if upload.size > MAX_IMAGE_BYTES:
                return Response({'detail': 'Image must be 10 MB or smaller.'}, status=status.HTTP_400_BAD_REQUEST)
        elif ext in ALLOWED_VIDEO_EXTS:
            kind = 'video'
            if upload.size > MAX_VIDEO_BYTES:
                return Response({'detail': 'Video must be 50 MB or smaller.'}, status=status.HTTP_400_BAD_REQUEST)
        else:
            return Response(
                {'detail': 'Unsupported file type. Upload MP4, WebM, MOV for videos or JPG, PNG, WebP, AVIF for images.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        tenant = request.user.tenant
        folder = str(request.data.get('section') or 'uploads').strip().lower()
        if folder not in {'work', 'gallery', 'before_after', 'studio', 'packages', 'uploads'}:
            folder = 'uploads'
        filename = f'tenants/{tenant.slug}/{folder}/{uuid.uuid4().hex}{ext}'
        saved_path = default_storage.save(filename, upload)
        rel_url = f'{settings.MEDIA_URL.rstrip("/")}/{saved_path}'
        abs_url = request.build_absolute_uri(rel_url)
        audit(tenant, request.user, 'upload_website_media', 'website_media', saved_path, {'kind': kind, 'size': upload.size})
        return Response({'url': abs_url, 'path': rel_url, 'kind': kind, 'size': upload.size}, status=status.HTTP_201_CREATED)

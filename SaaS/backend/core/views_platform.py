from datetime import date, timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import AuditLog, Branch, Plan, SupportTicket, Tenant, TenantStatus, TicketStatus, User
from .permissions import IsPlatformOwner
from .serializers import AuditLogSerializer, PlanSerializer, SupportTicketSerializer
from .services import audit, provision_tenant


def _month_series(months: int) -> list[date]:
    months = max(1, min(months, 24))
    today = timezone.localdate().replace(day=1)
    result = []
    y, m = today.year, today.month
    for _ in range(months):
        result.append(date(y, m, 1))
        m -= 1
        if m == 0:
            m = 12
            y -= 1
    return list(reversed(result))


class PlatformOverviewView(APIView):
    """Every /api/platform/* endpoint strictly enforces IsPlatformOwner."""
    permission_classes = [IsPlatformOwner]

    def get(self, request):
        months = int(request.query_params.get('months', 6) or 6)
        tenants = Tenant.objects.select_related('plan').annotate(
            branch_count=Count('branches', distinct=True),
            staff_count=Count('users', distinct=True),
        ).order_by('-created_at')

        plans = Plan.objects.all().order_by('price_monthly')
        users = User.objects.select_related('tenant').order_by('-created_at')[:200]
        branches = Branch.objects.select_related('tenant').order_by('tenant__name', 'name')
        activity = AuditLog.objects.select_related('actor', 'tenant').order_by('-created_at')[:50]
        tickets = SupportTicket.objects.select_related('tenant', 'created_by').order_by('-created_at')[:100]

        # MRR returned strictly in major USD units (cents / 100) so Dashboard & charts match Plans/Billing!
        mrr_cents = tenants.filter(status=TenantStatus.ACTIVE, plan__isnull=False).aggregate(s=Sum('plan__price_monthly'))['s'] or 0
        stats = {
            'total_tenants': tenants.count(),
            'active_tenants': tenants.filter(status=TenantStatus.ACTIVE).count(),
            'trial_tenants': tenants.filter(status=TenantStatus.TRIAL).count(),
            'suspended_tenants': tenants.filter(status=TenantStatus.SUSPENDED).count(),
            'total_staff': User.objects.filter(tenant__isnull=False).count(),
            'monthly_revenue': round(mrr_cents / 100, 2),
        }

        series = _month_series(months)
        growth = []
        mrr_history = []
        for mo in series:
            next_mo = date(mo.year + (1 if mo.month == 12 else 0), 1 if mo.month == 12 else mo.month + 1, 1)
            new_cnt = Tenant.objects.filter(created_at__date__gte=mo, created_at__date__lt=next_mo).count()
            cum_cnt = Tenant.objects.filter(created_at__date__lt=next_mo).count()
            growth.append({'month': mo.isoformat(), 'new_tenants': new_cnt, 'cumulative_tenants': cum_cnt})

            hist_cents = Tenant.objects.filter(
                status=TenantStatus.ACTIVE,
                plan__isnull=False,
                created_at__date__lt=next_mo,
            ).filter(
                Q(subscription_ends_at__isnull=True) | Q(subscription_ends_at__gt=mo)
            ).aggregate(s=Sum('plan__price_monthly'))['s'] or 0
            mrr_history.append({'month': mo.isoformat(), 'mrr': round(hist_cents / 100, 2)})

        return Response({
            'stats': stats,
            'tenants': [
                {
                    'id': str(t.id),
                    'name': t.name,
                    'slug': t.slug,
                    'status': t.status,
                    'plan_id': str(t.plan_id) if t.plan_id else None,
                    'plan_name': t.plan.name if t.plan else None,
                    'owner_email': t.owner_email,
                    'phone': t.phone,
                    'address': t.address,
                    'currency': t.currency,
                    'timezone': t.timezone,
                    'primary_color': t.primary_color,
                    'secondary_color': t.secondary_color,
                    'accent_color': t.accent_color,
                    'login_tagline': t.login_tagline,
                    'trial_ends_at': t.trial_ends_at,
                    'subscription_ends_at': t.subscription_ends_at,
                    'created_at': t.created_at,
                    'branch_count': t.branch_count,
                    'staff_count': t.staff_count,
                }
                for t in tenants
            ],
            'plans': PlanSerializer(plans, many=True).data,
            'growth': growth,
            'mrr_history': mrr_history,
            'users': [
                {
                    'id': str(u.id),
                    'full_name': u.full_name,
                    'email': u.email,
                    'phone': u.phone,
                    'role': u.role,
                    'status': u.status,
                    'tenant_id': str(u.tenant_id) if u.tenant_id else None,
                    'tenant_name': u.tenant.name if u.tenant else None,
                    'created_at': u.created_at,
                }
                for u in users
            ],
            'branches': [
                {
                    'id': str(b.id),
                    'name': b.name,
                    'address': b.address,
                    'phone': b.phone,
                    'is_main': b.is_main,
                    'is_active': b.is_active,
                    'tenant_id': str(b.tenant_id),
                    'tenant_name': b.tenant.name,
                }
                for b in branches
            ],
            'activity': AuditLogSerializer(activity, many=True).data,
            'tickets': SupportTicketSerializer(tickets, many=True).data,
        })


class PlatformTenantsView(APIView):
    permission_classes = [IsPlatformOwner]

    def post(self, request):
        plan = Plan.objects.filter(id=request.data.get('plan_id')).first() if request.data.get('plan_id') else None
        try:
            tenant = provision_tenant(
                name=str(request.data.get('name', '')),
                slug=str(request.data.get('slug', '')),
                owner_email=request.data.get('owner_email'),
                phone=request.data.get('phone'),
                address=request.data.get('address'),
                plan=plan,
                currency=request.data.get('currency') or 'ETB',
                tz_name=request.data.get('timezone') or 'Africa/Addis_Ababa',
                primary_color=request.data.get('primary_color') or '#B4854C',
                secondary_color=request.data.get('secondary_color') or '#8A5F2C',
                accent_color=request.data.get('accent_color') or '#D97706',
                login_tagline=request.data.get('login_tagline'),
                actor=request.user,
            )
        except DjangoValidationError as exc:
            msg = exc.messages[0] if hasattr(exc, 'messages') and exc.messages else str(exc)
            return Response({'detail': msg}, status=status.HTTP_400_BAD_REQUEST)
        return Response({'id': str(tenant.id), 'slug': tenant.slug}, status=status.HTTP_201_CREATED)


class PlatformTenantDetailView(APIView):
    permission_classes = [IsPlatformOwner]

    def patch(self, request, pk):
        try:
            tenant = Tenant.objects.get(id=pk)
        except Tenant.DoesNotExist:
            return Response({'detail': 'Tenant not found.'}, status=status.HTTP_404_NOT_FOUND)
        for field in ('name', 'phone', 'address', 'currency', 'timezone', 'primary_color', 'secondary_color', 'accent_color', 'login_tagline'):
            if field in request.data:
                setattr(tenant, field, request.data[field])
        if 'plan_id' in request.data:
            tenant.plan = Plan.objects.filter(id=request.data['plan_id']).first() if request.data['plan_id'] else None
        tenant.save()
        audit(tenant, request.user, 'platform_update_tenant', 'tenants', str(tenant.id))
        return Response({'ok': True})


class PlatformTenantStatusView(APIView):
    permission_classes = [IsPlatformOwner]

    def post(self, request, pk):
        new_status = str(request.data.get('status', ''))
        if new_status not in TenantStatus.values:
            return Response({'detail': 'Invalid status.'}, status=status.HTTP_400_BAD_REQUEST)
        updated = Tenant.objects.filter(id=pk).update(status=new_status, updated_at=timezone.now())
        if not updated:
            return Response({'detail': 'Tenant not found.'}, status=status.HTTP_404_NOT_FOUND)
        audit(Tenant.objects.get(id=pk), request.user, 'platform_set_tenant_status', 'tenants', str(pk), {'status': new_status})
        return Response({'ok': True, 'status': new_status})


class PlatformTenantSubscriptionView(APIView):
    permission_classes = [IsPlatformOwner]

    def post(self, request, pk):
        try:
            tenant = Tenant.objects.get(id=pk)
        except Tenant.DoesNotExist:
            return Response({'detail': 'Tenant not found.'}, status=status.HTTP_404_NOT_FOUND)
        plan_id = request.data.get('plan_id')
        if plan_id:
            plan = Plan.objects.filter(id=plan_id).first()
            if not plan:
                return Response({'detail': 'Plan not found.'}, status=status.HTTP_404_NOT_FOUND)
            tenant.plan = plan
        ends = request.data.get('subscription_ends_at')
        tenant.subscription_ends_at = date.fromisoformat(ends) if ends else None
        if tenant.status == TenantStatus.TRIAL and ends:
            tenant.status = TenantStatus.ACTIVE
        tenant.save()
        audit(tenant, request.user, 'platform_set_subscription', 'tenants', str(tenant.id), {'ends_at': ends})
        return Response({'ok': True})


class PlatformPlansView(APIView):
    permission_classes = [IsPlatformOwner]

    def post(self, request):
        code = str(request.data.get('code', '')).strip().lower()
        name = str(request.data.get('name', '')).strip()
        if not code or not name:
            return Response({'detail': 'Plan code and name are required.'}, status=status.HTTP_400_BAD_REQUEST)
        plan, _ = Plan.objects.update_or_create(
            code=code,
            defaults={
                'name': name,
                'price_monthly': max(0, int(request.data.get('price_monthly', 0))),
                'max_branches': max(1, int(request.data.get('max_branches', 1))),
                'max_staff': max(1, int(request.data.get('max_staff', 5))),
                'max_services': max(1, int(request.data.get('max_services', 30))),
                'enabled_modules': request.data.get('enabled_modules', []),
            },
        )
        audit(None, request.user, 'platform_upsert_plan', 'plans', str(plan.id), {'code': code})
        return Response(PlanSerializer(plan).data)


class PlatformTicketsView(APIView):
    permission_classes = [IsPlatformOwner]

    def get(self, request):
        tickets = SupportTicket.objects.select_related('tenant', 'created_by').order_by('-created_at')[:100]
        return Response(SupportTicketSerializer(tickets, many=True).data)


class PlatformTicketStatusView(APIView):
    permission_classes = [IsPlatformOwner]

    def patch(self, request, pk):
        new_status = str(request.data.get('status', ''))
        if new_status not in TicketStatus.values:
            return Response({'detail': 'Invalid status.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            ticket = SupportTicket.objects.get(id=pk)
        except SupportTicket.DoesNotExist:
            return Response({'detail': 'Ticket not found.'}, status=status.HTTP_404_NOT_FOUND)
        ticket.status = new_status
        ticket.save(update_fields=['status', 'updated_at'])
        audit(ticket.tenant, request.user, 'platform_update_ticket', 'support_tickets', str(ticket.id), {'status': new_status})
        return Response(SupportTicketSerializer(ticket).data)

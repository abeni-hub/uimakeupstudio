from datetime import date, datetime

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import AppointmentSource, Customer, Package, Service, Tenant, TenantStatus
from .services import create_appointment


class PublicBookingThrottle(ScopedRateThrottle):
    scope = 'public_booking'


class PublicCatalogView(APIView):
    """Public read-only catalog ready for uimakeupstudio integration."""
    permission_classes = [permissions.AllowAny]

    def get(self, request, slug: str):
        tenant = Tenant.objects.filter(slug=slug.lower()).exclude(status=TenantStatus.SUSPENDED).first()
        if not tenant:
            return Response({'detail': 'Studio not found.'}, status=status.HTTP_404_NOT_FOUND)
        services = Service.objects.filter(tenant=tenant, is_active=True).select_related('category')
        packages = Package.objects.filter(tenant=tenant, is_active=True)
        return Response({
            'salon': {
                'name': tenant.name,
                'slug': tenant.slug,
                'phone': tenant.phone,
                'address': tenant.address,
                'currency': tenant.currency,
                'timezone': tenant.timezone,
            },
            'services': [
                {
                    'id': str(s.id),
                    'name': s.name,
                    'category': s.category.name if s.category else None,
                    'description': s.description,
                    'price': float(s.price),
                    'duration_minutes': s.duration_minutes,
                }
                for s in services
            ],
            'packages': [
                {
                    'id': str(p.id),
                    'name': p.name,
                    'description': p.description,
                    'price': float(p.price),
                    'sessions_total': p.sessions_total,
                    'validity_days': p.validity_days,
                }
                for p in packages
            ],
        })


class PublicBookingCreateView(APIView):
    """Rate-limited public booking endpoint ready for uimakeupstudio -> BeautyOS."""
    permission_classes = [permissions.AllowAny]
    throttle_classes = [PublicBookingThrottle]

    def post(self, request, slug: str):
        tenant = Tenant.objects.filter(slug=slug.lower()).exclude(status=TenantStatus.SUSPENDED).first()
        if not tenant:
            return Response({'detail': 'Studio not found.'}, status=status.HTTP_404_NOT_FOUND)
        branch = tenant.branches.filter(is_main=True, is_active=True).first() or tenant.branches.filter(is_active=True).first()
        if not branch:
            return Response({'detail': 'Studio is not accepting bookings right now.'}, status=status.HTTP_400_BAD_REQUEST)

        full_name = str(request.data.get('name', '')).strip()
        phone = str(request.data.get('phone', '')).strip()
        service_id = request.data.get('service_id')
        if not full_name or not phone or not service_id:
            return Response({'detail': 'Name, phone, and service_id are required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            sched_date = date.fromisoformat(str(request.data.get('date', '')))
            start_t = datetime.strptime(str(request.data.get('time', ''))[:5], '%H:%M').time()
        except ValueError:
            return Response({'detail': 'Valid date (YYYY-MM-DD) and time (HH:MM) are required.'}, status=status.HTTP_400_BAD_REQUEST)

        customer, _ = Customer.objects.get_or_create(
            tenant=tenant,
            phone=phone,
            defaults={'full_name': full_name, 'notes': 'Created from website booking'},
        )
        try:
            appt = create_appointment(
                tenant=tenant,
                branch_id=branch.id,
                customer_id=customer.id,
                employee_id=None,
                service_id=service_id,
                scheduled_date=sched_date,
                start_time=start_t,
                source=AppointmentSource.ONLINE,
                notes=str(request.data.get('notes', '')).strip() or 'Website booking request',
            )
        except DjangoValidationError as exc:
            msg = exc.messages[0] if hasattr(exc, 'messages') and exc.messages else str(exc)
            return Response({'detail': msg}, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            'ok': True,
            'appointment_number': appt.appointment_number,
            'scheduled_date': appt.scheduled_date.isoformat(),
            'start_time': appt.start_time.strftime('%H:%M'),
            'status': appt.status,
        }, status=status.HTTP_201_CREATED)

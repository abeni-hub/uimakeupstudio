import mimetypes
import re
from datetime import date, datetime
from pathlib import Path

from django.conf import settings
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import connection
from django.db.models import Q
from django.http import FileResponse, Http404, HttpResponse, StreamingHttpResponse
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import AppointmentSource, Customer, Package, Service, Tenant, TenantStatus, WebsiteMedia
from .services import create_appointment


RANGE_RE = re.compile(r'bytes=(\d*)-(\d*)')


def _file_chunk_iterator(path: Path, start: int, length: int, chunk_size: int = 8192):
    with path.open('rb') as f:
        f.seek(start)
        remaining = length
        while remaining > 0:
            data = f.read(min(chunk_size, remaining))
            if not data:
                break
            remaining -= len(data)
            yield data


def serve_media(request, path: str):
    """Serve uploaded tenant media with HTTP byte-range support so MP4/WebM videos seek smoothly."""
    media_root = Path(settings.MEDIA_ROOT).resolve()
    full_path = (media_root / path).resolve()
    if not full_path.is_relative_to(media_root) or not full_path.is_file():
        raise Http404('Media file not found.')

    content_type, _ = mimetypes.guess_type(str(full_path))
    content_type = content_type or 'application/octet-stream'
    file_size = full_path.stat().st_size
    range_header = request.META.get('HTTP_RANGE', '').strip()

    if range_header:
        match = RANGE_RE.match(range_header)
        if match:
            start_s, end_s = match.groups()
            start = int(start_s) if start_s else 0
            end = int(end_s) if end_s else file_size - 1
            if start >= file_size or end < start:
                resp = HttpResponse(status=416)
                resp['Content-Range'] = f'bytes */{file_size}'
                return resp
            end = min(end, file_size - 1)
            length = end - start + 1
            resp = StreamingHttpResponse(
                _file_chunk_iterator(full_path, start, length),
                status=206,
                content_type=content_type,
            )
            resp['Content-Length'] = str(length)
            resp['Content-Range'] = f'bytes {start}-{end}/{file_size}'
            resp['Accept-Ranges'] = 'bytes'
            resp['Cache-Control'] = 'public, max-age=604800, stale-while-revalidate=86400'
            return resp

    resp = FileResponse(full_path.open('rb'), content_type=content_type)
    resp['Content-Length'] = str(file_size)
    resp['Accept-Ranges'] = 'bytes'
    resp['Cache-Control'] = 'public, max-age=604800, stale-while-revalidate=86400'
    return resp


def catalog_cache_key(slug: str) -> str:
    return f'public_catalog:{slug.lower()}'


def invalidate_public_catalog(slug: str | None) -> None:
    if not slug:
        return
    try:
        cache.delete(catalog_cache_key(slug))
    except Exception:
        # Cache outage should never block admin saves.
        pass


class HealthCheckView(APIView):
    """Lightweight liveness/readiness probe for Dokploy/Traefik."""
    permission_classes = [permissions.AllowAny]
    throttle_classes = []

    def get(self, request):
        try:
            with connection.cursor() as cursor:
                cursor.execute('SELECT 1')
                cursor.fetchone()
        except Exception:
            return Response({'status': 'error', 'db': 'unreachable'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response({'status': 'ok', 'db': 'connected'})


class PublicBookingThrottle(ScopedRateThrottle):
    scope = 'public_booking'


class PublicCatalogView(APIView):
    """Public read-only catalog & website content controlled from BeautyOS Admin (cached with instant invalidation)."""
    permission_classes = [permissions.AllowAny]

    def get(self, request, slug: str):
        slug_norm = slug.lower()
        ttl = getattr(settings, 'CATALOG_CACHE_TTL', 30)
        key = catalog_cache_key(slug_norm)
        if ttl > 0:
            try:
                cached = cache.get(key)
                if cached is not None:
                    return Response(cached)
            except Exception:
                pass

        tenant = Tenant.objects.filter(slug=slug_norm).exclude(status=TenantStatus.SUSPENDED).first()
        if not tenant:
            return Response({'detail': 'Studio not found.'}, status=status.HTTP_404_NOT_FOUND)
        services = (
            Service.objects.filter(tenant=tenant, is_active=True, show_on_website=True)
            .select_related('category')
            .order_by('sort_order', 'category__sort_order', 'name')
        )
        packages = (
            Package.objects.filter(tenant=tenant, is_active=True, show_on_website=True)
            .order_by('sort_order', 'created_at', 'name')
        )
        hidden_package_names = list(
            Package.objects.filter(tenant=tenant).filter(Q(is_active=False) | Q(show_on_website=False)).values_list('name', flat=True)
        )
        media_rows = (
            WebsiteMedia.objects.filter(tenant=tenant, is_active=True)
            .order_by('section', 'sort_order', 'created_at')
        )
        website_media: dict[str, list[dict]] = {'work': [], 'gallery': [], 'before_after': [], 'studio': []}
        for m in media_rows:
            website_media.setdefault(m.section, []).append({
                'id': str(m.id),
                'section': m.section,
                'title': m.title,
                'title_am': m.title_am,
                'subtitle': m.subtitle,
                'subtitle_am': m.subtitle_am,
                'category': m.category,
                'category_label': m.category_label,
                'category_label_am': m.category_label_am,
                'service_name': m.service_name,
                'media_type': m.media_type,
                'media_url': m.media_url,
                'poster_url': m.poster_url,
                'secondary_url': m.secondary_url,
                'meta': m.meta or {},
                'is_lead': m.is_lead,
                'is_tour': m.is_tour,
                'sort_order': m.sort_order,
            })
        payload = {
            'salon': {
                'name': tenant.name,
                'slug': tenant.slug,
                'phone': tenant.phone,
                'secondary_phone': tenant.secondary_phone,
                'address': tenant.address,
                'currency': tenant.currency,
                'timezone': tenant.timezone,
                'telegram_url': tenant.telegram_url,
                'instagram_url': tenant.instagram_url,
                'tiktok_url': tenant.tiktok_url,
                'hours_text': tenant.hours_text,
                'hours_text_am': tenant.hours_text_am,
                'hero_title': tenant.hero_title,
                'hero_title_am': tenant.hero_title_am,
                'hero_copy': tenant.hero_copy,
                'hero_copy_am': tenant.hero_copy_am,
                'work_title': tenant.work_title,
                'work_title_am': tenant.work_title_am,
                'work_copy': tenant.work_copy,
                'work_copy_am': tenant.work_copy_am,
                'gallery_title': tenant.gallery_title,
                'gallery_title_am': tenant.gallery_title_am,
                'gallery_copy': tenant.gallery_copy,
                'gallery_copy_am': tenant.gallery_copy_am,
                'studio_title': tenant.studio_title,
                'studio_title_am': tenant.studio_title_am,
                'studio_copy': tenant.studio_copy,
                'studio_copy_am': tenant.studio_copy_am,
            },
            'services': [
                {
                    'id': str(s.id),
                    'name': s.name,
                    'name_am': s.name_am,
                    'category': s.category.name if s.category else None,
                    'description': s.description,
                    'description_am': s.description_am,
                    'price': float(s.price),
                    'duration_minutes': s.duration_minutes,
                    'image_url': s.image_url,
                    'sort_order': s.sort_order,
                }
                for s in services
            ],
            'packages': [
                {
                    'id': str(p.id),
                    'name': p.name,
                    'name_am': p.name_am,
                    'description': p.description,
                    'description_am': p.description_am,
                    'best_for': p.best_for,
                    'best_for_am': p.best_for_am,
                    'items': p.items or [],
                    'items_am': p.items_am or [],
                    'photo_urls': p.photo_urls or [],
                    'price': float(p.price),
                    'sessions_total': p.sessions_total,
                    'validity_days': p.validity_days,
                    'sort_order': p.sort_order,
                }
                for p in packages
            ],
            'website_media': website_media,
            'inactive_package_names': hidden_package_names,
        }
        if ttl > 0:
            try:
                cache.set(key, payload, timeout=ttl)
            except Exception:
                pass
        return Response(payload)


class PublicBookingCreateView(APIView):
    """Rate-limited public booking endpoint for uimakeupstudio -> BeautyOS."""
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
        raw_names = request.data.get('service_names') or []
        service_names = [str(n).strip() for n in raw_names if str(n).strip()] if isinstance(raw_names, list) else []

        if not full_name or not phone or (not service_id and not service_names):
            return Response({'detail': 'Name, phone, and at least one service are required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            sched_date = date.fromisoformat(str(request.data.get('date', '')))
            start_t = datetime.strptime(str(request.data.get('time', ''))[:5], '%H:%M').time()
        except ValueError:
            return Response({'detail': 'Valid date (YYYY-MM-DD) and time (HH:MM) are required.'}, status=status.HTTP_400_BAD_REQUEST)

        resolved_service = None
        if service_id:
            resolved_service = Service.objects.filter(tenant=tenant, id=service_id, is_active=True).first()
        if not resolved_service and service_names:
            for nm in service_names:
                resolved_service = Service.objects.filter(tenant=tenant, is_active=True).filter(
                    Q(name__iexact=nm) | Q(name_am__iexact=nm) | Q(name__icontains=nm)
                ).first()
                if resolved_service:
                    break
        if not resolved_service:
            resolved_service = Service.objects.filter(tenant=tenant, is_active=True).first()
        if not resolved_service:
            return Response({'detail': 'No active services configured yet.'}, status=status.HTTP_400_BAD_REQUEST)

        customer, _ = Customer.objects.get_or_create(
            tenant=tenant,
            phone=phone,
            defaults={'full_name': full_name, 'notes': 'Created from website booking'},
        )
        requested_label = ', '.join(service_names) if service_names else resolved_service.name
        extra_note = str(request.data.get('notes', '')).strip()
        notes = f'Requested from website: {requested_label}' + (f' — {extra_note}' if extra_note else '')

        try:
            appt = create_appointment(
                tenant=tenant,
                branch_id=branch.id,
                customer_id=customer.id,
                employee_id=None,
                service_id=resolved_service.id,
                scheduled_date=sched_date,
                start_time=start_t,
                source=AppointmentSource.ONLINE,
                notes=notes,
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

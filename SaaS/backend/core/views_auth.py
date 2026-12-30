from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Role, TenantStatus, User, UserStatus
from .serializers import TenantSerializer, UserSerializer
from .services import accept_invite, register_salon

DEMO_EMAIL_LIST = [
    {'email': 'superadmin@beautyos.app', 'label': 'Super Admin', 'detail': 'Full platform control', 'role': Role.PLATFORM_OWNER},
    {'email': 'owner@uandimakeup.com', 'label': 'Salon Owner', 'detail': 'U and I Make Up Studio', 'role': Role.SALON_OWNER},
    {'email': 'manager@uandimakeup.com', 'label': 'General Manager', 'detail': 'U and I Make Up Studio', 'role': Role.GENERAL_MANAGER},
    {'email': 'receptionist@uandimakeup.com', 'label': 'Receptionist', 'detail': 'U and I Make Up Studio', 'role': Role.RECEPTIONIST},
    {'email': 'artist@uandimakeup.com', 'label': 'Makeup Artist', 'detail': 'U and I Make Up Studio', 'role': Role.MAKEUP_ARTIST},
    {'email': 'accountant@uandimakeup.com', 'label': 'Accountant', 'detail': 'U and I Make Up Studio', 'role': Role.ACCOUNTANT},
    {'email': 'owner@lumieresalon.com', 'label': 'Salon Owner', 'detail': 'Lumière Hair & Nails', 'role': Role.SALON_OWNER},
]


def _token_payload(user: User) -> dict:
    refresh = RefreshToken.for_user(user)
    return {
        'access': str(refresh.access_token),
        'refresh': str(refresh),
        'user': UserSerializer(user).data,
        'tenant': TenantSerializer(user.tenant).data if user.tenant_id else None,
    }


def _check_account_allowed(user: User) -> str | None:
    if not user.is_active or user.status != UserStatus.ACTIVE:
        return 'Your account is inactive or suspended. Contact your salon owner.'
    if user.role != Role.PLATFORM_OWNER and user.tenant_id and user.tenant.status == TenantStatus.SUSPENDED:
        return 'This salon workspace is currently suspended. Contact BeautyOS support.'
    return None


class AuthThrottle(ScopedRateThrottle):
    scope = 'auth'


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [AuthThrottle]

    def post(self, request):
        email = str(request.data.get('email', '')).strip().lower()
        password = str(request.data.get('password', ''))
        if not email or not password:
            return Response({'detail': 'Email and password are required.'}, status=status.HTTP_400_BAD_REQUEST)
        user = authenticate(request, email=email, password=password)
        if not user:
            return Response({'detail': 'Invalid email or password.'}, status=status.HTTP_401_UNAUTHORIZED)
        blocked = _check_account_allowed(user)
        if blocked:
            return Response({'detail': blocked}, status=status.HTTP_403_FORBIDDEN)
        return Response(_token_payload(user))


class RefreshTokenView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [AuthThrottle]

    def post(self, request):
        raw = request.data.get('refresh')
        if not raw:
            return Response({'detail': 'Refresh token required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            refresh = RefreshToken(raw)
            user_id = refresh.get('user_id')
            user = User.objects.select_related('tenant', 'tenant__plan').get(id=user_id)
            blocked = _check_account_allowed(user)
            if blocked:
                return Response({'detail': blocked}, status=status.HTTP_403_FORBIDDEN)
            data = {'access': str(refresh.access_token)}
            if settings.SIMPLE_JWT.get('ROTATE_REFRESH_TOKENS'):
                refresh.set_jti()
                refresh.set_exp()
                data['refresh'] = str(refresh)
            return Response(data)
        except (TokenError, User.DoesNotExist):
            return Response({'detail': 'Session expired. Please sign in again.'}, status=status.HTTP_401_UNAUTHORIZED)


class RegisterSalonView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [AuthThrottle]

    def post(self, request):
        salon_name = str(request.data.get('salon_name', '')).strip()
        slug = str(request.data.get('slug', '')).strip().lower()
        owner_name = str(request.data.get('full_name', '')).strip()
        email = str(request.data.get('email', '')).strip().lower()
        password = str(request.data.get('password', ''))
        phone = str(request.data.get('phone', '')).strip() or None
        currency = str(request.data.get('currency', 'ETB')).strip().upper() or 'ETB'
        tz_name = str(request.data.get('timezone', 'Africa/Addis_Ababa')).strip() or 'Africa/Addis_Ababa'

        if len(salon_name) < 2 or not owner_name or not email or not password:
            return Response({'detail': 'Salon name, full name, email, and password are required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_password(password)
            user, _tenant = register_salon(
                salon_name=salon_name,
                slug=slug,
                owner_name=owner_name,
                email=email,
                password=password,
                phone=phone,
                currency=currency,
                tz_name=tz_name,
            )
        except DjangoValidationError as exc:
            msg = exc.messages[0] if hasattr(exc, 'messages') and exc.messages else str(exc)
            return Response({'detail': msg}, status=status.HTTP_400_BAD_REQUEST)
        return Response(_token_payload(user), status=status.HTTP_201_CREATED)


class AcceptInviteView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [AuthThrottle]

    def post(self, request):
        token = str(request.data.get('token', '')).strip()
        password = str(request.data.get('password', ''))
        full_name = str(request.data.get('full_name', '')).strip() or None
        phone = str(request.data.get('phone', '')).strip() or None
        if not token or not password:
            return Response({'detail': 'Invite token and password are required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_password(password)
            user = accept_invite(token=token, password=password, full_name=full_name, phone=phone)
        except DjangoValidationError as exc:
            msg = exc.messages[0] if hasattr(exc, 'messages') and exc.messages else str(exc)
            return Response({'detail': msg}, status=status.HTTP_400_BAD_REQUEST)
        return Response(_token_payload(user), status=status.HTTP_201_CREATED)


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = User.objects.select_related('tenant', 'tenant__plan').get(id=request.user.id)
        return Response({
            'user': UserSerializer(user).data,
            'tenant': TenantSerializer(user.tenant).data if user.tenant_id else None,
        })

    def patch(self, request):
        user = request.user
        serializer = UserSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({
            'user': UserSerializer(user).data,
            'tenant': TenantSerializer(user.tenant).data if user.tenant_id else None,
        })


class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        current = str(request.data.get('current_password', ''))
        new = str(request.data.get('new_password', ''))
        if not request.user.check_password(current):
            return Response({'detail': 'Current password is incorrect.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_password(new, user=request.user)
        except DjangoValidationError as exc:
            return Response({'detail': exc.messages[0]}, status=status.HTTP_400_BAD_REQUEST)
        request.user.set_password(new)
        request.user.save(update_fields=['password'])
        return Response({'ok': True})


class DemoAccountsView(APIView):
    """Dev-only demo listing. Disabled (404) when ENABLE_DEMO_ACCOUNTS is False. Never resets passwords."""
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        if not settings.ENABLE_DEMO_ACCOUNTS:
            return Response({'detail': 'Demo accounts are disabled.'}, status=status.HTTP_404_NOT_FOUND)
        existing = set(User.objects.filter(email__in=[a['email'] for a in DEMO_EMAIL_LIST]).values_list('email', flat=True))
        return Response([a for a in DEMO_EMAIL_LIST if a['email'] in existing])


class DemoLoginView(APIView):
    """Dev-only 1-click demo login. Strictly gated by ENABLE_DEMO_ACCOUNTS."""
    permission_classes = [permissions.AllowAny]
    throttle_classes = [AuthThrottle]

    def post(self, request):
        if not settings.ENABLE_DEMO_ACCOUNTS:
            return Response({'detail': 'Demo login is disabled.'}, status=status.HTTP_404_NOT_FOUND)
        email = str(request.data.get('email', '')).strip().lower()
        allowed = {a['email'] for a in DEMO_EMAIL_LIST}
        if email not in allowed:
            return Response({'detail': 'Unknown demo account.'}, status=status.HTTP_400_BAD_REQUEST)
        user = authenticate(request, email=email, password=settings.DEMO_DEFAULT_PASSWORD)
        if not user:
            return Response({'detail': 'Demo account not seeded yet. Run `python manage.py seed_beautyos`.'}, status=status.HTTP_404_NOT_FOUND)
        blocked = _check_account_allowed(user)
        if blocked:
            return Response({'detail': blocked}, status=status.HTTP_403_FORBIDDEN)
        return Response(_token_payload(user))

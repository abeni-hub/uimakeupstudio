from rest_framework.permissions import BasePermission, SAFE_METHODS

from .models import Role, TenantStatus, UserStatus


def is_active_user(user) -> bool:
    return bool(user and user.is_authenticated and user.is_active and user.status == UserStatus.ACTIVE)


class IsPlatformOwner(BasePermission):
    message = 'Only the platform owner can access this resource.'

    def has_permission(self, request, view) -> bool:
        return is_active_user(request.user) and request.user.role == Role.PLATFORM_OWNER


class IsActiveTenantMember(BasePermission):
    message = 'An active salon workspace account is required.'

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not is_active_user(user) or not user.tenant_id:
            return False
        if user.tenant.status == TenantStatus.SUSPENDED:
            self.message = 'This salon workspace is currently suspended. Contact BeautyOS support.'
            return False
        return True


def require_roles(roles: list[str], read_only_for_all: bool = True):
    """Build a tenant permission class restricting writes (or all actions) to specific roles."""
    allowed = set(roles)

    class RolePermission(IsActiveTenantMember):
        def has_permission(self, request, view) -> bool:
            if not super().has_permission(request, view):
                return False
            if read_only_for_all and request.method in SAFE_METHODS:
                return True
            return request.user.role in allowed

    return RolePermission

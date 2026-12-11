import logging
from .models import ActivityLog

logger = logging.getLogger(__name__)


def _infer_organization(user):
    """Best-effort resolution of the acting user's Organization for tenant-scoped audit logs."""
    if not user or not getattr(user, 'is_authenticated', False):
        return None
    shop_profile = getattr(user, 'shop_owner_profile', None)
    if shop_profile:
        return shop_profile.organizations.first()
    tech = getattr(user, 'technician_profile_new', None)
    if tech:
        if tech.branch and tech.branch.organization:
            return tech.branch.organization
        if tech.shop:
            return tech.shop.organizations.first()
    return None


def log_action(
    user,
    action: str,
    resource_type: str,
    resource_id=None,
    metadata=None,
    request=None,
    organization=None,
):
    """Record a tenant-scoped audit log entry. Safe to call anywhere — never raises."""
    try:
        ip = None
        if request:
            x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
            ip = x_forwarded_for.split(',')[0].strip() if x_forwarded_for else request.META.get('REMOTE_ADDR')
        org = organization or _infer_organization(user)
        ActivityLog.objects.create(
            user=user,
            organization=org,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            metadata=metadata or {},
            ip_address=ip,
        )
    except Exception as exc:
        logger.error('audit log error: %s', exc)

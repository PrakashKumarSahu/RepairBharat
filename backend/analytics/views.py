from datetime import timedelta
from django.db.models import Count, F, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone
from drf_spectacular.utils import OpenApiTypes, extend_schema
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from billing.models import GSTInvoice
from inventory.models import InventoryItem
from providers.models import Technician
from repairs.models import RepairOrder


def _owner_ticket_filter(request):
    q = Q(branch__organization__owner__user=request.user)
    branch_id = request.GET.get("branch")
    if branch_id:
        q &= Q(branch_id=branch_id)
    return q


def _owner_invoice_filter(request):
    """Match both ticket-linked and standalone manual invoices owned by the shop owner."""
    q = Q(ticket__branch__organization__owner__user=request.user) | Q(
        branch__organization__owner__user=request.user
    )
    branch_id = request.GET.get("branch")
    if branch_id:
        q &= Q(ticket__branch_id=branch_id) | Q(branch_id=branch_id)
    return q


@extend_schema(responses={200: OpenApiTypes.OBJECT}, tags=["Analytics"])
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def revenue_over_time(request):
    """GET /api/analytics/revenue/?range=30d[&branch=id]"""
    if request.user.role != "shop_owner":
        return Response({"detail": "Forbidden."}, status=403)

    days = 90 if request.GET.get("range") == "90d" else (7 if request.GET.get("range") == "7d" else 30)
    since = timezone.now() - timedelta(days=days)

    data = (
        GSTInvoice.objects
        .filter(_owner_invoice_filter(request), created_at__gte=since, payment_status="paid")
        .annotate(date=TruncDate("created_at"))
        .values("date")
        .annotate(revenue=Sum("grand_total"))
        .order_by("date")
    )

    return Response({
        "range_days": days,
        "data": [
            {"date": str(row["date"]), "revenue": float(row["revenue"] or 0)}
            for row in data
        ],
    })


@extend_schema(responses={200: OpenApiTypes.OBJECT}, tags=["Analytics"])
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def ticket_status_summary(request):
    """GET /api/analytics/tickets/status-summary/[?branch=id]"""
    if request.user.role != "shop_owner":
        return Response({"detail": "Forbidden."}, status=403)

    data = (
        RepairOrder.objects
        .filter(_owner_ticket_filter(request))
        .annotate(status_code=F("status__code"))
        .values("status_code")
        .annotate(count=Count("id"))
        .order_by("status_code")
    )
    return Response({"data": list(data)})


@extend_schema(responses={200: OpenApiTypes.OBJECT}, tags=["Analytics"])
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def technician_performance(request):
    """GET /api/analytics/technicians/performance/ — single annotated query (no N+1)."""
    if request.user.role != "shop_owner":
        return Response({"detail": "Forbidden."}, status=403)

    techs = (
        Technician.objects
        .select_related("user")
        .filter(Q(shop__user=request.user) | Q(branch__organization__owner__user=request.user))
        .annotate(
            closed_tickets=Count(
                "repair_orders",
                filter=Q(repair_orders__status__code__in=["ready", "delivered"]),
                distinct=True,
            ),
            active_tickets=Count(
                "repair_orders",
                filter=~Q(repair_orders__status__code__in=["ready", "delivered", "cancelled"]),
                distinct=True,
            ),
        )
        .distinct()
        .order_by("-closed_tickets", "user__username")
    )

    results = [
        {
            "technician_id": tech.id,
            "username": tech.user.username if tech.user else "N/A",
            "display_name": (tech.user.get_full_name() or tech.user.username) if tech.user else "N/A",
            "closed_tickets": tech.closed_tickets,
            "active_tickets": tech.active_tickets,
            "is_verified": tech.is_verified,
        }
        for tech in techs
    ]
    return Response({"data": results})


@extend_schema(responses={200: OpenApiTypes.OBJECT}, tags=["Analytics"])
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def low_stock_summary(request):
    """GET /api/analytics/inventory/low-stock/"""
    if request.user.role not in ("shop_owner", "technician"):
        return Response({"detail": "Forbidden."}, status=403)

    base = InventoryItem.objects.select_related("branch")
    if request.user.role == "shop_owner":
        items = base.filter(branch__organization__owner__user=request.user)
        branch_id = request.GET.get("branch")
        if branch_id:
            items = items.filter(branch_id=branch_id)
    else:
        tech = Technician.objects.filter(user=request.user).first()
        if tech and tech.branch_id:
            items = base.filter(branch_id=tech.branch_id)
        else:
            items = InventoryItem.objects.none()

    low_stock_rows = list(items.filter(stock_level__lte=F("low_stock_threshold")).order_by("stock_level"))
    return Response({
        "count": len(low_stock_rows),
        "items": [
            {
                "id": i.id,
                "name": i.name,
                "sku": i.sku,
                "branch": i.branch.name,
                "stock_level": i.stock_level,
                "low_stock_threshold": i.low_stock_threshold,
            }
            for i in low_stock_rows
        ],
    })


@extend_schema(responses={200: OpenApiTypes.OBJECT}, tags=["Analytics"])
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def dashboard_kpis(request):
    """GET /api/analytics/kpis/[?branch=id]"""
    if request.user.role != "shop_owner":
        return Response({"detail": "Forbidden."}, status=403)

    tickets = RepairOrder.objects.filter(_owner_ticket_filter(request)).annotate(status_code=F("status__code"))
    since_30d = timezone.now() - timedelta(days=30)

    total_revenue = (
        GSTInvoice.objects
        .filter(_owner_invoice_filter(request), payment_status="paid")
        .aggregate(total=Sum("grand_total"))["total"]
        or 0
    )

    low_stock_qs = InventoryItem.objects.filter(
        branch__organization__owner__user=request.user,
        stock_level__lte=F("low_stock_threshold"),
    )
    if request.GET.get("branch"):
        low_stock_qs = low_stock_qs.filter(branch_id=request.GET.get("branch"))

    return Response({
        "total_tickets": tickets.count(),
        "open_tickets": tickets.exclude(status_code__in=["delivered", "cancelled"]).count(),
        "closed_this_month": tickets.filter(
            status_code__in=["ready", "delivered"],
            updated_at__gte=since_30d,
        ).count(),
        "total_revenue_paid": float(total_revenue),
        "low_stock_count": low_stock_qs.count(),
    })

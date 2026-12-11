import csv
from django.db.models import Q
from django.http import HttpResponse
from drf_spectacular.utils import OpenApiTypes, extend_schema
from rest_framework import generics, permissions, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from core.audit import log_action
from core.permissions import IsOwnerOfRepairOrder, get_tech_profile
from .filters import RepairOrderFilter
from .models import RepairOrder
from .serializers import (
    PublicRepairOrderTrackSerializer,
    RepairOrderSerializer,
    RepairReviewSerializer,
)
from .services import (
    cancel_repair_order,
    create_repair_order,
    submit_repair_review,
    update_repair_order,
)


def _scoped_tickets_queryset(user):
    if not getattr(user, "is_authenticated", False):
        return RepairOrder.objects.none()
    base_qs = RepairOrder.objects.select_related(
        "branch",
        "branch__organization",
        "customer",
        "device",
        "status",
        "assigned_technician",
        "assigned_technician__user",
        "review",
        "invoice",
    ).prefetch_related(
        "history",
        "history__stage",
        "history__updated_by",
    )
    if user.role == "customer":
        return base_qs.filter(customer=user).order_by("-created_at")
    if user.role == "technician":
        tech = get_tech_profile(user)
        if tech and (tech.branch_id or tech.shop_id):
            filters = Q(assigned_technician=tech)
            if tech.branch_id:
                filters |= Q(branch_id=tech.branch_id)
            elif tech.shop_id:
                filters |= Q(branch__organization__owner_id=tech.shop_id)
            return base_qs.filter(filters).order_by("-created_at")
        return RepairOrder.objects.none()
    if user.role == "shop_owner":
        return base_qs.filter(branch__organization__owner__user=user).order_by("-created_at")
    return RepairOrder.objects.none()


class RepairOrderListCreateView(generics.ListCreateAPIView):
    serializer_class = RepairOrderSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_class = RepairOrderFilter
    search_fields = ["ticket_number", "customer__username", "device__brand", "device__model"]
    ordering_fields = ["created_at", "priority", "estimated_cost"]

    def get_queryset(self):
        return _scoped_tickets_queryset(self.request.user)

    def create(self, request, *args, **kwargs):
        order = create_repair_order(request)
        serializer = self.get_serializer(order)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class RepairOrderDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = RepairOrderSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwnerOfRepairOrder]

    def get_queryset(self):
        return _scoped_tickets_queryset(self.request.user)

    def perform_update(self, serializer):
        update_repair_order(self.request, self.get_object(), serializer)

    def perform_destroy(self, instance):
        org = instance.branch.organization
        tid = instance.id
        instance.delete()
        log_action(
            user=self.request.user,
            action="ticket.delete",
            resource_type="RepairOrder",
            resource_id=tid,
            organization=org,
            request=self.request,
        )


@extend_schema(request=OpenApiTypes.OBJECT, responses={200: RepairOrderSerializer}, tags=["Repairs"])
@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def cancel_ticket(request, pk):
    """POST /api/repairs/<pk>/cancel/ — cancel a repair order with audit + history."""
    try:
        order = RepairOrder.objects.select_related(
            "branch", "branch__organization", "branch__organization__owner", "status"
        ).get(pk=pk)
    except RepairOrder.DoesNotExist:
        return Response({"detail": "Ticket not found."}, status=status.HTTP_404_NOT_FOUND)

    updated = cancel_repair_order(request, order, reason=request.data.get("reason", ""))
    return Response(RepairOrderSerializer(updated).data, status=status.HTTP_200_OK)


@extend_schema(request=RepairReviewSerializer, responses={201: RepairReviewSerializer}, tags=["Repairs"])
@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def review_ticket(request, pk):
    """POST /api/repairs/<pk>/review/ — customer submits 1–5 star rating for completed repair."""
    try:
        order = RepairOrder.objects.select_related(
            "branch", "branch__organization", "status"
        ).get(pk=pk)
    except RepairOrder.DoesNotExist:
        return Response({"detail": "Ticket not found."}, status=status.HTTP_404_NOT_FOUND)

    serializer = RepairReviewSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    review = submit_repair_review(
        request,
        order,
        rating=serializer.validated_data["rating"],
        comment=serializer.validated_data.get("comment", ""),
    )
    return Response(RepairReviewSerializer(review).data, status=status.HTTP_201_CREATED)


@extend_schema(responses={200: OpenApiTypes.BINARY}, tags=["Repairs"])
@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def export_tickets_csv(request):
    """GET /api/repairs/export/ — download scoped repair tickets as CSV."""
    if request.user.role not in ("shop_owner", "technician"):
        raise PermissionDenied("Only shop staff can export repair orders.")

    qs = RepairOrderFilter(request.GET, queryset=_scoped_tickets_queryset(request.user)).qs
    response = HttpResponse(content_type="text/csv")
    response["Content-Disposition"] = 'attachment; filename="repairbharat_tickets.csv"'
    writer = csv.writer(response)
    writer.writerow([
        "Ticket Number", "Created At", "Branch", "Customer", "Device",
        "Serial/IMEI", "Priority", "Stage", "Technician", "Estimated Cost", "Advance Paid",
    ])
    for t in qs[:1000]:
        writer.writerow([
            t.ticket_number,
            t.created_at.strftime("%Y-%m-%d %H:%M"),
            t.branch.name if t.branch else "",
            t.customer.username if t.customer else "",
            f"{t.device.brand} {t.device.model}" if t.device else "",
            t.device.serial_number_or_imei if t.device else "",
            t.priority,
            t.status.name if t.status else "",
            t.assigned_technician.user.username if t.assigned_technician and t.assigned_technician.user else "Unassigned",
            str(t.estimated_cost),
            str(t.advance_paid),
        ])
    return response


class PublicRepairOrderTrackView(generics.RetrieveAPIView):
    queryset = RepairOrder.objects.select_related(
        "branch", "device", "status",
    ).prefetch_related("history", "history__stage", "history__updated_by")
    serializer_class = PublicRepairOrderTrackSerializer
    permission_classes = [permissions.AllowAny]
    throttle_scope = "public_track"
    lookup_field = "ticket_number"

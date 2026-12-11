import csv
from django.db.models import Q
from django.http import HttpResponse
from drf_spectacular.utils import OpenApiTypes, extend_schema
from rest_framework import generics, permissions, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from core.permissions import IsOwnerOfInvoice, get_tech_profile
from .filters import GSTInvoiceFilter
from .models import GSTInvoice
from .serializers import GSTInvoiceSerializer
from .services import create_gst_invoice, mark_invoice_paid


def _scoped_invoices_queryset(user):
    if not getattr(user, "is_authenticated", False):
        return GSTInvoice.objects.none()
    queryset = GSTInvoice.objects.select_related(
        "ticket",
        "ticket__branch",
        "ticket__branch__organization",
        "ticket__customer",
        "ticket__device",
        "ticket__status",
        "branch",
        "branch__organization",
        "created_by",
    )
    if user.role == "customer":
        return queryset.filter(ticket__customer=user).order_by("-created_at")
    if user.role == "shop_owner":
        return queryset.filter(
            Q(ticket__branch__organization__owner__user=user)
            | Q(branch__organization__owner__user=user)
            | Q(created_by=user)
        ).distinct().order_by("-created_at")
    if user.role == "technician":
        tech_profile = get_tech_profile(user)
        if tech_profile and (tech_profile.shop_id or tech_profile.branch_id):
            q = Q(created_by=user) | Q(ticket__assigned_technician=tech_profile)
            if tech_profile.branch_id:
                q |= Q(branch_id=tech_profile.branch_id) | Q(ticket__branch_id=tech_profile.branch_id)
            elif tech_profile.shop_id:
                q |= Q(branch__organization__owner_id=tech_profile.shop_id)
            return queryset.filter(q).distinct().order_by("-created_at")
        return queryset.filter(created_by=user).order_by("-created_at")
    return GSTInvoice.objects.none()


class GSTInvoiceListCreateView(generics.ListCreateAPIView):
    serializer_class = GSTInvoiceSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_class = GSTInvoiceFilter
    search_fields = ["invoice_number", "billing_address", "customer_gstin", "ticket__ticket_number"]
    ordering_fields = ["created_at", "grand_total", "payment_status"]

    def get_queryset(self):
        return _scoped_invoices_queryset(self.request.user)

    def create(self, request, *args, **kwargs):
        invoice = create_gst_invoice(request)
        serializer = self.get_serializer(invoice)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class GSTInvoiceDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = GSTInvoiceSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwnerOfInvoice]

    def get_queryset(self):
        return _scoped_invoices_queryset(self.request.user)


@extend_schema(request=OpenApiTypes.OBJECT, responses={200: GSTInvoiceSerializer}, tags=["Billing"])
@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def mark_paid_view(request, pk):
    """POST /api/billing/<pk>/mark-paid/ — mark invoice PAID and optionally update payment_method."""
    try:
        invoice = _scoped_invoices_queryset(request.user).get(pk=pk)
    except GSTInvoice.DoesNotExist:
        return Response({"detail": "Invoice not found."}, status=status.HTTP_404_NOT_FOUND)

    perm = IsOwnerOfInvoice()
    if not perm.has_object_permission(request, None, invoice):
        raise PermissionDenied("Not authorized to update this invoice.")

    updated = mark_invoice_paid(request, invoice, payment_method=request.data.get("payment_method"))
    return Response(GSTInvoiceSerializer(updated).data, status=status.HTTP_200_OK)


@extend_schema(responses={200: OpenApiTypes.BINARY}, tags=["Billing"])
@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def export_invoices_csv(request):
    """GET /api/billing/export/ — export scoped GST invoices as GSTR-ready CSV."""
    if request.user.role not in ("shop_owner", "technician"):
        raise PermissionDenied("Only shop staff can export GST invoices.")

    qs = GSTInvoiceFilter(request.GET, queryset=_scoped_invoices_queryset(request.user)).qs
    response = HttpResponse(content_type="text/csv")
    response["Content-Disposition"] = 'attachment; filename="repairbharat_gst_invoices.csv"'
    writer = csv.writer(response)
    writer.writerow([
        "Invoice Number", "Date", "Ticket", "Branch", "Customer GSTIN",
        "Shop GSTIN", "Labor Charges", "CGST", "SGST", "IGST",
        "Grand Total", "Payment Status", "Payment Method",
    ])
    for inv in qs[:1000]:
        branch = inv.branch or (inv.ticket.branch if inv.ticket else None)
        writer.writerow([
            inv.invoice_number,
            inv.created_at.strftime("%Y-%m-%d"),
            inv.ticket.ticket_number if inv.ticket else "Manual",
            branch.name if branch else "",
            inv.customer_gstin or "",
            inv.shop_gstin or "",
            str(inv.labor_charges),
            str(inv.cgst),
            str(inv.sgst),
            str(inv.igst),
            str(inv.grand_total),
            inv.payment_status,
            inv.payment_method,
        ])
    return response

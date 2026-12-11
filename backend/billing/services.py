import json
from decimal import Decimal, InvalidOperation
from django.db import transaction
from rest_framework.exceptions import PermissionDenied, ValidationError

from core.audit import log_action
from core.permissions import get_invoice_branch, get_tech_profile, is_tech_linked_to_branch
from inventory.models import InventoryItem
from notifications.services import notify_invoice_event
from organizations.models import Branch
from repairs.models import RepairOrder, RepairOrderHistory
from workflow.models import WorkflowStage
from .models import GSTInvoice


def _to_decimal(raw, default="0.00", field_name="value") -> Decimal:
    if raw is None or raw == "":
        return Decimal(default)
    try:
        val = Decimal(str(raw))
        if val < 0:
            raise ValidationError({field_name: f"{field_name} cannot be negative."})
        return val
    except (InvalidOperation, ValueError):
        raise ValidationError({field_name: f"Invalid decimal for {field_name}."})


def _is_interstate(shop_gstin: str, customer_gstin: str) -> bool:
    """Return True if both GSTINs start with 2-digit Indian state codes that differ."""
    s = (shop_gstin or "").strip()
    c = (customer_gstin or "").strip()
    if len(s) >= 2 and len(c) >= 2 and s[:2].isdigit() and c[:2].isdigit():
        return s[:2] != c[:2]
    return False


def _resolve_acting_branch(user, branch_id=None, ticket=None):
    if ticket is not None:
        return ticket.branch
    if branch_id:
        try:
            return Branch.objects.select_related("organization", "organization__owner").get(id=branch_id)
        except (Branch.DoesNotExist, ValueError):
            raise ValidationError({"branch": "Selected branch does not exist."})
    if user.role == "shop_owner":
        return Branch.objects.select_related("organization", "organization__owner").filter(
            organization__owner__user=user
        ).first()
    if user.role == "technician":
        tech = get_tech_profile(user)
        if tech and tech.branch:
            return tech.branch
        if tech and tech.shop:
            return Branch.objects.select_related("organization", "organization__owner").filter(
                organization__owner=tech.shop
            ).first()
    return None


@transaction.atomic
def create_gst_invoice(request) -> GSTInvoice:
    """Atomically validate stock, compute CGST/SGST or IGST, create GSTInvoice, and advance ticket."""
    user = request.user
    data = request.data
    if user.role == "customer":
        raise PermissionDenied("Customers cannot create invoices.")

    ticket_id = data.get("ticket")
    labor_charges = _to_decimal(data.get("labor_charges"), "0.00", "labor_charges")
    labor_gst_rate = _to_decimal(data.get("labor_gst_rate"), "18.00", "labor_gst_rate")
    payment_method = data.get("payment_method", "upi")
    payment_status = data.get("payment_status", "unpaid")

    if payment_method not in [c[0] for c in GSTInvoice.PaymentMethods.choices]:
        raise ValidationError({"payment_method": "Invalid payment method."})
    if payment_status not in [c[0] for c in GSTInvoice.PaymentStatuses.choices]:
        raise ValidationError({"payment_status": "Invalid payment status."})

    ticket = None
    if ticket_id:
        try:
            ticket = RepairOrder.objects.select_for_update().select_related(
                "branch", "branch__organization", "branch__organization__owner", "customer", "status"
            ).get(id=ticket_id)
        except (RepairOrder.DoesNotExist, ValueError):
            raise ValidationError({"ticket": "Ticket not found."})

        if user.role == "shop_owner" and ticket.branch.organization.owner.user_id != user.id:
            raise PermissionDenied("Cannot bill a ticket from another shop.")
        if user.role == "technician":
            tech = get_tech_profile(user)
            if not is_tech_linked_to_branch(tech, ticket.branch):
                raise PermissionDenied("Cannot bill a ticket outside your assigned shop.")

        if GSTInvoice.objects.filter(ticket=ticket).exists():
            raise ValidationError({"detail": "Invoice already exists for this ticket."})

    branch = _resolve_acting_branch(user, branch_id=data.get("branch"), ticket=ticket)
    if branch:
        if user.role == "shop_owner" and branch.organization.owner.user_id != user.id:
            raise PermissionDenied("Cannot bill for another shop's branch.")
        if user.role == "technician" and not is_tech_linked_to_branch(get_tech_profile(user), branch):
            raise PermissionDenied("Cannot bill for a branch outside your shop.")

    default_gstin = ""
    if branch:
        default_gstin = branch.gst_number or branch.organization.gst_number or ""
    shop_gstin = (data.get("shop_gstin") or default_gstin or "").strip()
    customer_gstin = (data.get("customer_gstin") or "").strip()
    billing_address = (data.get("billing_address") or "").strip()

    manual_items = data.get("manual_items", "[]")
    if isinstance(manual_items, (list, dict)):
        manual_items_str = json.dumps(manual_items)
    else:
        manual_items_str = str(manual_items or "[]")

    spares_total = Decimal("0.00")
    spares_gst = Decimal("0.00")

    if ticket:
        spares_used = data.get("spares_used", []) or []
        for s in spares_used:
            item_id = s.get("id")
            try:
                qty = int(s.get("quantity", 1))
            except (TypeError, ValueError):
                raise ValidationError({"spares_used": "Spare quantity must be an integer."})
            if qty <= 0:
                raise ValidationError({"spares_used": "Spare quantity must be greater than zero."})

            try:
                item = InventoryItem.objects.select_for_update().select_related(
                    "branch", "branch__organization"
                ).get(id=item_id)
            except (InventoryItem.DoesNotExist, ValueError):
                raise ValidationError({"spares_used": f"Spare item #{item_id} does not exist."})

            if item.branch.organization_id != ticket.branch.organization_id:
                raise PermissionDenied(f"Spare item '{item.name}' does not belong to your organization.")

            if item.stock_level < qty:
                raise ValidationError({"detail": f"Insufficient stock for {item.name} (available: {item.stock_level})."})

            item.stock_level -= qty
            item.save(update_fields=["stock_level", "updated_at"])

            cost = item.selling_price * qty
            gst_part = cost * (item.gst_rate / Decimal("100.00"))
            spares_total += cost
            spares_gst += gst_part
    else:
        try:
            parsed_items = json.loads(manual_items_str) if isinstance(manual_items_str, str) else manual_items
        except json.JSONDecodeError:
            raise ValidationError({"manual_items": "Invalid JSON format for manual items."})
        items_list = parsed_items.get("items", []) if isinstance(parsed_items, dict) else (parsed_items or [])
        for item in items_list:
            price = _to_decimal(item.get("price"), "0.00", "manual_items.price")
            try:
                qty = int(item.get("qty", 1))
            except (TypeError, ValueError):
                raise ValidationError({"manual_items": "Manual item qty must be an integer."})
            if qty <= 0:
                raise ValidationError({"manual_items": "Manual item qty must be greater than zero."})
            gst_rate = _to_decimal(item.get("gst_rate"), "18.00", "manual_items.gst_rate")
            cost = price * qty
            gst_part = cost * (gst_rate / Decimal("100.00"))
            spares_total += cost
            spares_gst += gst_part

    labor_gst = labor_charges * (labor_gst_rate / Decimal("100.00"))
    total_gst = (labor_gst + spares_gst).quantize(Decimal("0.01"))

    if _is_interstate(shop_gstin, customer_gstin):
        cgst = Decimal("0.00")
        sgst = Decimal("0.00")
        igst = total_gst
    else:
        cgst = (total_gst / Decimal("2.00")).quantize(Decimal("0.01"))
        sgst = (total_gst - cgst).quantize(Decimal("0.01"))
        igst = Decimal("0.00")

    grand_total = (labor_charges + spares_total + total_gst).quantize(Decimal("0.01"))

    invoice = GSTInvoice.objects.create(
        ticket=ticket,
        branch=branch,
        created_by=user,
        labor_charges=labor_charges,
        labor_gst_rate=labor_gst_rate,
        cgst=cgst,
        sgst=sgst,
        igst=igst,
        grand_total=grand_total,
        payment_status=payment_status,
        payment_method=payment_method,
        shop_gstin=shop_gstin,
        customer_gstin=customer_gstin,
        billing_address=billing_address,
        manual_items=manual_items_str,
    )

    if ticket:
        target_code = "delivered" if payment_status == "paid" else "ready"
        stage_obj = WorkflowStage.objects.filter(code=target_code).first()
        old_status_id = ticket.status_id
        if stage_obj:
            ticket.status = stage_obj
        ticket.estimated_cost = grand_total
        ticket.save(update_fields=["status", "estimated_cost", "updated_at"])
        if stage_obj and old_status_id != stage_obj.id:
            RepairOrderHistory.objects.create(
                repair_order=ticket,
                stage=stage_obj,
                notes=f"GST Invoice {invoice.invoice_number} generated ({payment_status.upper()}).",
                updated_by=user,
            )

    org = branch.organization if branch else None
    log_action(
        user=user,
        action="invoice.create",
        resource_type="GSTInvoice",
        resource_id=invoice.id,
        organization=org,
        metadata={"invoice_number": invoice.invoice_number, "grand_total": str(grand_total)},
        request=request,
    )
    notify_invoice_event(invoice, "created")
    return invoice


@transaction.atomic
def mark_invoice_paid(request, invoice: GSTInvoice, payment_method: str = None) -> GSTInvoice:
    """Mark an unpaid GST invoice as PAID, optionally updating payment method and advancing ticket."""
    if payment_method:
        if payment_method not in [c[0] for c in GSTInvoice.PaymentMethods.choices]:
            raise ValidationError({"payment_method": "Invalid payment method."})
        invoice.payment_method = payment_method

    invoice.payment_status = GSTInvoice.PaymentStatuses.PAID
    invoice.save(update_fields=["payment_status", "payment_method"])

    if invoice.ticket:
        delivered_stage = WorkflowStage.objects.filter(code="delivered").first()
        if delivered_stage and invoice.ticket.status_id != delivered_stage.id:
            invoice.ticket.status = delivered_stage
            invoice.ticket.save(update_fields=["status", "updated_at"])
            RepairOrderHistory.objects.create(
                repair_order=invoice.ticket,
                stage=delivered_stage,
                notes=f"Invoice {invoice.invoice_number} paid via {invoice.payment_method.upper()}; device delivered.",
                updated_by=request.user,
            )

    branch = get_invoice_branch(invoice)
    log_action(
        user=request.user,
        action="invoice.paid",
        resource_type="GSTInvoice",
        resource_id=invoice.id,
        organization=branch.organization if branch else None,
        metadata={"invoice_number": invoice.invoice_number},
        request=request,
    )
    notify_invoice_event(invoice, "paid")
    return invoice

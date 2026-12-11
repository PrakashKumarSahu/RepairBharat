from decimal import Decimal, InvalidOperation
from django.db import transaction
from django.db.models import Avg
from rest_framework.exceptions import PermissionDenied, ValidationError

from accounts.models import CustomUser
from core.audit import log_action
from core.permissions import get_tech_profile, is_tech_linked_to_branch
from devices.models import Device
from notifications.services import notify_technician_assigned, notify_ticket_created
from organizations.models import Branch
from providers.models import Technician
from workflow.models import WorkflowStage
from .models import RepairOrder, RepairOrderHistory, RepairReview


def _to_decimal(raw, default="0.00", field_name="amount") -> Decimal:
    if raw is None or raw == "":
        return Decimal(default)
    try:
        val = Decimal(str(raw))
        if val < 0:
            raise ValidationError({field_name: f"{field_name} cannot be negative."})
        return val
    except (InvalidOperation, ValueError):
        raise ValidationError({field_name: f"Invalid decimal value for {field_name}."})


@transaction.atomic
def create_repair_order(request) -> RepairOrder:
    """Validate ownership/role constraints and atomically create a RepairOrder + Device + initial History."""
    user = request.user
    data = request.data

    branch_id = data.get("branch")
    if not branch_id:
        raise ValidationError({"branch": "Branch field is required."})
    try:
        branch_obj = Branch.objects.select_related("organization", "organization__owner").get(id=branch_id)
    except (Branch.DoesNotExist, ValueError):
        raise ValidationError({"branch": "Selected workshop branch does not exist."})

    # Verify technician / shop_owner belongs to target branch when creating walk-ins
    if user.role == "shop_owner" and branch_obj.organization.owner.user_id != user.id:
        raise PermissionDenied("Cannot create tickets for another shop's branch.")
    if user.role == "technician":
        tech_me = get_tech_profile(user)
        if not tech_me or not tech_me.is_verified or not is_tech_linked_to_branch(tech_me, branch_obj):
            raise PermissionDenied("You must be a verified technician linked to this shop to create walk-in jobs.")

    # Resolve customer
    customer_user = user
    if user.role in ("shop_owner", "technician") and data.get("customer"):
        try:
            customer_user = CustomUser.objects.get(id=data.get("customer"))
        except (CustomUser.DoesNotExist, ValueError):
            raise ValidationError({"customer": "Specified customer does not exist."})

    # Resolve or auto-create device
    device_obj = None
    device_id = data.get("device")
    if device_id:
        try:
            device_obj = Device.objects.get(id=device_id)
        except (Device.DoesNotExist, ValueError):
            raise ValidationError({"device": "Specified device does not exist."})

    if not device_obj:
        device_obj = Device.objects.create(
            customer=customer_user,
            brand=(data.get("device_brand") or "Generic").strip() or "Generic",
            model=(data.get("device_model") or "Unknown").strip() or "Unknown",
            category=(data.get("device_category") or "Smartphone").strip() or "Smartphone",
            serial_number_or_imei=(data.get("device_serial") or "").strip(),
        )

    # Customers always start at 'received' with zero privileged overrides
    status_obj = None
    if user.role in ("shop_owner", "technician") and data.get("status"):
        try:
            status_obj = WorkflowStage.objects.get(id=data.get("status"))
        except (WorkflowStage.DoesNotExist, ValueError):
            raise ValidationError({"status": "Invalid workflow stage ID."})
    if not status_obj:
        status_obj, _ = WorkflowStage.objects.get_or_create(
            code="received",
            defaults={"name": "Received", "order": 1, "color_hex": "#7c6cff"},
        )

    tech_obj = None
    if user.role in ("shop_owner", "technician") and data.get("assigned_technician"):
        try:
            tech_obj = Technician.objects.get(id=data.get("assigned_technician"))
        except (Technician.DoesNotExist, ValueError):
            raise ValidationError({"assigned_technician": "Technician not found."})
        if not is_tech_linked_to_branch(tech_obj, branch_obj):
            raise ValidationError({"assigned_technician": "Technician does not belong to this shop/branch."})

    priority = data.get("priority", "medium")
    if priority not in [c[0] for c in RepairOrder.Priorities.choices]:
        raise ValidationError({"priority": "Priority must be low, medium, or high."})

    estimated_cost = _to_decimal(data.get("estimated_cost"), "0.00", "estimated_cost") if user.role != "customer" else Decimal("0.00")
    advance_paid = _to_decimal(data.get("advance_paid"), "0.00", "advance_paid") if user.role != "customer" else Decimal("0.00")

    order = RepairOrder.objects.create(
        branch=branch_obj,
        customer=customer_user,
        device=device_obj,
        assigned_technician=tech_obj,
        issue_reported=(data.get("issue_reported") or "System diagnosis request").strip(),
        diagnostics_notes=(data.get("diagnostics_notes") or "") if user.role != "customer" else "",
        status=status_obj,
        priority=priority,
        estimated_cost=estimated_cost,
        advance_paid=advance_paid,
        device_image=data.get("device_image") or "",
    )

    RepairOrderHistory.objects.create(
        repair_order=order,
        stage=status_obj,
        notes=order.issue_reported or "Repair ticket initialized.",
        updated_by=user,
    )

    log_action(
        user=user,
        action="ticket.create",
        resource_type="RepairOrder",
        resource_id=order.id,
        organization=branch_obj.organization,
        metadata={"ticket_number": order.ticket_number},
        request=request,
    )
    notify_ticket_created(order, created_by=user)
    return order


@transaction.atomic
def update_repair_order(request, instance: RepairOrder, serializer) -> RepairOrder:
    """Update a RepairOrder cleanly with stage transition history, technician validation, and notifications."""
    old_status_id = instance.status_id
    old_tech_id = instance.assigned_technician_id

    new_tech = serializer.validated_data.get("assigned_technician")
    if new_tech is not None and not is_tech_linked_to_branch(new_tech, instance.branch):
        raise ValidationError({"assigned_technician": "Technician does not belong to this shop/branch."})

    status_code = request.data.get("status_code")
    extra_kwargs = {}
    if status_code:
        status_obj = WorkflowStage.objects.filter(code=status_code).first()
        if not status_obj:
            raise ValidationError({"status_code": f"Unknown workflow stage '{status_code}'."})
        extra_kwargs["status"] = status_obj

    updated = serializer.save(**extra_kwargs)

    stage_notes = (request.data.get("stage_notes") or "").strip()
    if old_status_id != updated.status_id or stage_notes:
        RepairOrderHistory.objects.create(
            repair_order=updated,
            stage=updated.status,
            notes=stage_notes or f"Repair migrated to {updated.status.name}",
            updated_by=request.user,
        )

    if updated.assigned_technician_id and updated.assigned_technician_id != old_tech_id:
        notify_technician_assigned(updated, assigned_by=request.user)

    log_action(
        user=request.user,
        action="ticket.update",
        resource_type="RepairOrder",
        resource_id=updated.id,
        organization=updated.branch.organization,
        metadata={"ticket_number": updated.ticket_number, "status_code": updated.status.code},
        request=request,
    )
    return updated


@transaction.atomic
def cancel_repair_order(request, order: RepairOrder, reason: str = "") -> RepairOrder:
    """Cancel a repair order. Customers may only cancel before active repair starts."""
    user = request.user
    current_code = order.status.code
    if current_code in ("delivered", "cancelled"):
        raise ValidationError({"detail": f"Cannot cancel a ticket that is already {current_code}."})
    if user.role == "customer":
        if order.customer_id != user.id:
            raise PermissionDenied("You can only cancel your own repair orders.")
        if current_code not in ("received", "diagnosing", "waiting_approval"):
            raise ValidationError({"detail": "Repairs already in progress or ready cannot be cancelled by customer."})
    elif user.role == "shop_owner":
        if order.branch.organization.owner.user_id != user.id:
            raise PermissionDenied("Not authorized for this ticket.")
    else:
        raise PermissionDenied("Technicians cannot cancel tickets; contact the shop owner.")

    cancel_stage, _ = WorkflowStage.objects.get_or_create(
        code="cancelled",
        defaults={"name": "Cancelled", "order": 8, "color_hex": "#ba1a1a"},
    )
    order.status = cancel_stage
    order.save(update_fields=["status", "updated_at"])

    RepairOrderHistory.objects.create(
        repair_order=order,
        stage=cancel_stage,
        notes=reason.strip() or f"Cancelled by {user.username}",
        updated_by=user,
    )
    log_action(
        user=user,
        action="ticket.cancel",
        resource_type="RepairOrder",
        resource_id=order.id,
        organization=order.branch.organization,
        metadata={"ticket_number": order.ticket_number},
        request=request,
    )
    return order


@transaction.atomic
def submit_repair_review(request, order: RepairOrder, rating: int, comment: str = "") -> RepairReview:
    """Create a review on a delivered/ready ticket and recalculate Branch.rating."""
    user = request.user
    if user.role != "customer" or order.customer_id != user.id:
        raise PermissionDenied("Only the ticket's customer can submit a review.")
    if order.status.code not in ("ready", "delivered"):
        raise ValidationError({"detail": "Reviews can only be submitted once repair is ready or delivered."})
    if hasattr(order, "review"):
        raise ValidationError({"detail": "You have already reviewed this repair order."})

    review = RepairReview.objects.create(
        repair_order=order,
        customer=user,
        branch=order.branch,
        rating=rating,
        comment=comment.strip(),
    )
    avg_rating = RepairReview.objects.filter(branch=order.branch).aggregate(avg=Avg("rating"))["avg"]
    if avg_rating is not None:
        order.branch.rating = round(Decimal(str(avg_rating)), 2)
        order.branch.save(update_fields=["rating", "updated_at"])

    log_action(
        user=user,
        action="ticket.review",
        resource_type="RepairReview",
        resource_id=review.id,
        organization=order.branch.organization,
        metadata={"ticket_number": order.ticket_number, "rating": rating},
        request=request,
    )
    return review

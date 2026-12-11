import logging
import requests
from django.conf import settings
from .models import Notification

logger = logging.getLogger(__name__)


def _portal_url() -> str:
    return getattr(settings, 'REPAIRBHARAT_PORTAL_URL', 'http://localhost:8001').rstrip('/')


def notify_user(recipient, title: str, body: str, metadata=None, send_sms: bool = False) -> None:
    """Create a SENT in-app notification for `recipient`, optionally dispatching Fast2SMS."""
    if not recipient:
        return
    try:
        Notification.objects.create(
            recipient=recipient,
            notification_type=Notification.Types.IN_APP,
            title=title,
            body=body,
            status=Notification.Statuses.SENT,
            metadata=metadata or {},
        )
    except Exception as exc:
        logger.error('Failed creating in-app notification: %s', exc)
        return

    if not send_sms:
        return

    api_key = getattr(settings, 'FAST2SMS_API_KEY', '')
    phone = getattr(recipient, 'phone', '')
    if api_key and phone:
        try:
            resp = requests.post(
                'https://www.fast2sms.com/dev/bulkV2',
                headers={'authorization': api_key, 'Content-Type': 'application/json'},
                json={
                    'route': 'q',
                    'message': body,
                    'language': 'english',
                    'flash': 0,
                    'numbers': phone,
                },
                timeout=5,
            )
            if resp.status_code == 200 and resp.json().get('return'):
                Notification.objects.create(
                    recipient=recipient,
                    notification_type=Notification.Types.SMS,
                    title=title,
                    body=body,
                    status=Notification.Statuses.SENT,
                    metadata={**(metadata or {}), 'phone': phone},
                )
            else:
                logger.warning('Fast2SMS returned non-success: %s', resp.text)
        except Exception as exc:
            logger.error('Fast2SMS error: %s', exc)
    elif not api_key:
        logger.debug('FAST2SMS_API_KEY not set — skipping SMS delivery')


def send_repair_status_notification(repair_order, new_stage_name: str) -> None:
    """Notify customer when repair stage updates."""
    customer = repair_order.customer
    ticket_number = repair_order.ticket_number
    device_name = (
        f"{repair_order.device.brand} {repair_order.device.model}"
        if repair_order.device else 'your device'
    )
    notify_user(
        recipient=customer,
        title=f"Repair Update: {ticket_number}",
        body=(
            f"Your repair for {device_name} (Ticket: {ticket_number}) "
            f"moved to stage: {new_stage_name}. Track at {_portal_url()}/track/{ticket_number}"
        ),
        metadata={'ticket_number': ticket_number, 'stage': new_stage_name},
        send_sms=True,
    )


def notify_ticket_created(repair_order, created_by) -> None:
    """Notify branch shop owner (and assigned technician if set) when a ticket is created."""
    owner_user = getattr(getattr(getattr(repair_order.branch, 'organization', None), 'owner', None), 'user', None)
    device_name = (
        f"{repair_order.device.brand} {repair_order.device.model}"
        if repair_order.device else 'Device'
    )
    if owner_user and owner_user.id != getattr(created_by, 'id', None):
        notify_user(
            recipient=owner_user,
            title=f"New Repair Ticket: {repair_order.ticket_number}",
            body=f"{device_name} booked at {repair_order.branch.name} by {repair_order.customer.username}.",
            metadata={'ticket_number': repair_order.ticket_number},
        )
    if repair_order.assigned_technician and repair_order.assigned_technician.user:
        tech_user = repair_order.assigned_technician.user
        if tech_user.id != getattr(created_by, 'id', None):
            notify_user(
                recipient=tech_user,
                title=f"Job Assigned: {repair_order.ticket_number}",
                body=f"You have been assigned {device_name} ({repair_order.priority} priority).",
                metadata={'ticket_number': repair_order.ticket_number},
            )


def notify_technician_assigned(repair_order, assigned_by=None) -> None:
    """Notify technician when assigned or reassigned to a repair order."""
    if not repair_order.assigned_technician or not repair_order.assigned_technician.user:
        return
    tech_user = repair_order.assigned_technician.user
    if assigned_by and tech_user.id == assigned_by.id:
        return
    device_name = (
        f"{repair_order.device.brand} {repair_order.device.model}"
        if repair_order.device else 'Device'
    )
    notify_user(
        recipient=tech_user,
        title=f"Assigned: {repair_order.ticket_number}",
        body=f"Workstation assigned {device_name} at {repair_order.branch.name}.",
        metadata={'ticket_number': repair_order.ticket_number},
    )


def notify_join_request_submitted(join_request) -> None:
    """Notify shop owner when a technician requests to join."""
    owner_user = getattr(join_request.shop, 'user', None)
    if owner_user:
        notify_user(
            recipient=owner_user,
            title="New Technician Join Request",
            body=f"{join_request.technician.user.username} requested to join {join_request.shop.shop_name}.",
            metadata={'join_request_id': join_request.id},
        )


def notify_join_request_decision(join_request) -> None:
    """Notify technician when their join request is approved or rejected."""
    tech_user = getattr(join_request.technician, 'user', None)
    if tech_user:
        notify_user(
            recipient=tech_user,
            title=f"Shop Request {join_request.status.title()}",
            body=f"Your request to join {join_request.shop.shop_name} was {join_request.status}.",
            metadata={'join_request_id': join_request.id, 'status': join_request.status},
        )


def notify_invoice_event(invoice, event: str) -> None:
    """Notify customer when an invoice is created or marked paid."""
    if not invoice.ticket or not invoice.ticket.customer:
        return
    verb = "generated" if event == "created" else "marked as PAID"
    notify_user(
        recipient=invoice.ticket.customer,
        title=f"Invoice {invoice.invoice_number} {verb}",
        body=f"GST Invoice {invoice.invoice_number} for ₹{invoice.grand_total} ({invoice.payment_status.upper()}).",
        metadata={'invoice_number': invoice.invoice_number, 'payment_status': invoice.payment_status},
    )

from rest_framework import permissions


def get_tech_profile(user):
    """Return the canonical providers.Technician profile for a user, or None."""
    return getattr(user, "technician_profile_new", None)


def is_tech_linked_to_branch(tech_profile, branch):
    """Return True if technician is assigned to the branch or its owning shop."""
    if not tech_profile or not branch:
        return False
    if tech_profile.branch_id and tech_profile.branch_id == branch.id:
        return True
    if tech_profile.shop_id and branch.organization and branch.organization.owner_id == tech_profile.shop_id:
        return True
    return False


def get_invoice_branch(invoice):
    """Resolve the owning Branch for both ticket-linked and manual standalone invoices."""
    if invoice.branch:
        return invoice.branch
    if invoice.ticket and invoice.ticket.branch:
        return invoice.ticket.branch
    return None


class IsShopOwner(permissions.BasePermission):
    """Allow access only to users with the 'shop_owner' role."""
    message = "Only shop owners can perform this action."

    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == "shop_owner"


class IsTechnician(permissions.BasePermission):
    """Allow access only to users with the 'technician' role."""
    message = "Only technicians can perform this action."

    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == "technician"


class IsCustomer(permissions.BasePermission):
    """Allow access only to users with the 'customer' role."""
    message = "Only customers can perform this action."

    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == "customer"


class IsShopOwnerOrTechnician(permissions.BasePermission):
    """Allow access only to shop owners or technicians."""
    message = "Only shop owners or technicians can perform this action."

    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and request.user.role in ["shop_owner", "technician"]
        )


class IsOwnerOfInvoice(permissions.BasePermission):
    """Object-level permission for ticket-linked and standalone manual invoices."""

    def has_object_permission(self, request, view, obj):
        user = request.user
        branch = get_invoice_branch(obj)

        if request.method in permissions.SAFE_METHODS:
            if user.role == "customer":
                return bool(obj.ticket and obj.ticket.customer_id == user.id)
            if user.role == "shop_owner":
                return bool(
                    (branch and branch.organization.owner.user_id == user.id)
                    or obj.created_by_id == user.id
                )
            if user.role == "technician":
                tech_profile = get_tech_profile(user)
                return bool(
                    obj.created_by_id == user.id
                    or (obj.ticket and tech_profile and obj.ticket.assigned_technician_id == tech_profile.id)
                    or is_tech_linked_to_branch(tech_profile, branch)
                )
            return False

        # Writes (PUT/PATCH/DELETE) — owning shop owner (or linked tech for non-DELETE)
        if user.role == "shop_owner":
            return bool(
                (branch and branch.organization.owner.user_id == user.id)
                or obj.created_by_id == user.id
            )
        if user.role == "technician" and request.method != "DELETE":
            tech_profile = get_tech_profile(user)
            return bool(obj.created_by_id == user.id or is_tech_linked_to_branch(tech_profile, branch))
        return False


class IsOwnerOfRepairOrder(permissions.BasePermission):
    """Object-level: customers read own tickets; linked techs update; shop owners have full control."""

    def has_object_permission(self, request, view, obj):
        user = request.user
        if request.method in permissions.SAFE_METHODS:
            if user.role == "customer":
                return obj.customer_id == user.id
            if user.role == "shop_owner":
                return obj.branch.organization.owner.user_id == user.id
            if user.role == "technician":
                tech_profile = get_tech_profile(user)
                if not tech_profile:
                    return False
                return (
                    obj.assigned_technician_id == tech_profile.id
                    or is_tech_linked_to_branch(tech_profile, obj.branch)
                )
            return False

        if user.role == "shop_owner":
            return obj.branch.organization.owner.user_id == user.id

        # Technicians may update workflow stage/notes/diagnostics, never DELETE orders
        if user.role == "technician" and request.method != "DELETE":
            tech_profile = get_tech_profile(user)
            if not tech_profile:
                return False
            return (
                obj.assigned_technician_id == tech_profile.id
                or is_tech_linked_to_branch(tech_profile, obj.branch)
            )
        return False


class IsOwnerOfInventoryItem(permissions.BasePermission):
    """Object-level: only the branch's shop owner can modify inventory items."""

    def has_object_permission(self, request, view, obj):
        user = request.user
        if request.method in permissions.SAFE_METHODS:
            if user.role == "shop_owner":
                return obj.branch.organization.owner.user_id == user.id
            if user.role == "technician":
                tech_profile = get_tech_profile(user)
                return is_tech_linked_to_branch(tech_profile, obj.branch)
            return False
        if user.role != "shop_owner":
            return False
        return obj.branch.organization.owner.user_id == user.id


class IsOwnerOfTechnicianRecord(permissions.BasePermission):
    """Object-level: technicians read own record; only owning shop owners manage verification/assignment."""

    def has_object_permission(self, request, view, obj):
        user = request.user
        if request.method in permissions.SAFE_METHODS and user.role == "technician":
            return obj.user_id == user.id
        if user.role == "shop_owner":
            shop_profile = getattr(user, "shop_owner_profile", None)
            return bool(shop_profile and obj.shop_id == shop_profile.id)
        return False


class IsOwnerOfOrganizationEntity(permissions.BasePermission):
    """Object-level permission for Organization and Branch detail endpoints."""

    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        if request.user.role != "shop_owner":
            return False
        owner = getattr(obj, "owner", None) or getattr(getattr(obj, "organization", None), "owner", None)
        return bool(owner and owner.user_id == request.user.id)

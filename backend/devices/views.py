from django.db.models import Q
from rest_framework import generics, permissions
from rest_framework.exceptions import PermissionDenied, ValidationError
from accounts.models import CustomUser
from core.permissions import get_tech_profile
from .models import Device
from .serializers import DeviceSerializer


def _scoped_devices_queryset(user):
    if not getattr(user, "is_authenticated", False):
        return Device.objects.none()
    base = Device.objects.select_related("customer").order_by("-created_at")
    if user.role == "customer":
        return base.filter(customer=user)
    if user.role == "shop_owner":
        return base.filter(
            Q(repair_orders__branch__organization__owner__user=user) | Q(customer=user)
        ).distinct()
    if user.role == "technician":
        tech = get_tech_profile(user)
        if not tech or not tech.shop_id:
            return base.filter(customer=user)
        return base.filter(
            Q(repair_orders__assigned_technician=tech)
            | Q(repair_orders__branch__organization__owner_id=tech.shop_id)
            | Q(customer=user)
        ).distinct()
    return Device.objects.none()


class DeviceListCreateView(generics.ListCreateAPIView):
    serializer_class = DeviceSerializer
    permission_classes = [permissions.IsAuthenticated]
    search_fields = ["brand", "model", "serial_number_or_imei", "category"]

    def get_queryset(self):
        return _scoped_devices_queryset(self.request.user)

    def perform_create(self, serializer):
        user = self.request.user
        if user.role == "customer":
            serializer.save(customer=user)
            return

        cust_id = self.request.data.get("customer")
        if cust_id:
            try:
                cust_user = CustomUser.objects.get(id=cust_id)
            except (CustomUser.DoesNotExist, ValueError):
                raise ValidationError({"customer": "Specified customer does not exist."})
            serializer.save(customer=cust_user)
        else:
            serializer.save(customer=user)


class DeviceDetailView(generics.RetrieveUpdateDestroyAPIView):
    """GET / PATCH / DELETE /api/devices/<pk>/"""
    serializer_class = DeviceSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return _scoped_devices_queryset(self.request.user)

    def perform_destroy(self, instance):
        user = self.request.user
        if user.role == "customer" and instance.customer_id != user.id:
            raise PermissionDenied("You cannot delete another customer's device.")
        if user.role == "technician":
            raise PermissionDenied("Technicians cannot delete registered customer devices.")
        instance.delete()

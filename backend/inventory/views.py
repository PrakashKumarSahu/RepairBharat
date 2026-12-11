from rest_framework import generics, permissions
from rest_framework.exceptions import PermissionDenied
from .models import InventoryItem
from .serializers import InventoryItemSerializer
from .filters import InventoryItemFilter
from core.permissions import IsOwnerOfInventoryItem, get_tech_profile
from core.audit import log_action


class InventoryItemListCreateView(generics.ListCreateAPIView):
    serializer_class = InventoryItemSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_class = InventoryItemFilter
    search_fields = ["name", "sku", "category"]
    ordering_fields = ["name", "stock_level", "selling_price"]

    def get_queryset(self):
        user = self.request.user
        if getattr(self, "swagger_fake_view", False) or not getattr(user, "is_authenticated", False):
            return InventoryItem.objects.none()
        queryset = InventoryItem.objects.select_related("branch", "branch__organization")

        if user.role == "shop_owner":
            queryset = queryset.filter(branch__organization__owner__user=user)
        elif user.role == "technician":
            tech_profile = get_tech_profile(user)
            if tech_profile and tech_profile.is_verified and tech_profile.shop_id:
                queryset = queryset.filter(branch__organization__owner_id=tech_profile.shop_id)
            else:
                return InventoryItem.objects.none()
        else:
            return InventoryItem.objects.none()

        branch_id = self.request.query_params.get("branch")
        if branch_id:
            queryset = queryset.filter(branch_id=branch_id)
        return queryset.order_by("name")

    def perform_create(self, serializer):
        user = self.request.user
        if user.role != "shop_owner":
            raise PermissionDenied("Only shop owners can add spare parts inventory.")
        branch = serializer.validated_data.get("branch")
        if not branch or branch.organization.owner.user_id != user.id:
            raise PermissionDenied("You can only add inventory to your own branches.")
        item = serializer.save()
        log_action(
            user=user,
            action="inventory.create",
            resource_type="InventoryItem",
            resource_id=item.id,
            organization=item.branch.organization,
            metadata={"sku": item.sku, "stock_level": item.stock_level},
            request=self.request,
        )


class InventoryItemDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = InventoryItemSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwnerOfInventoryItem]

    def get_queryset(self):
        user = self.request.user
        base = InventoryItem.objects.select_related("branch", "branch__organization")
        if user.role == "shop_owner":
            return base.filter(branch__organization__owner__user=user)
        if user.role == "technician":
            tech_profile = get_tech_profile(user)
            if tech_profile and tech_profile.is_verified and tech_profile.shop_id:
                return base.filter(branch__organization__owner_id=tech_profile.shop_id)
        return InventoryItem.objects.none()

    def perform_update(self, serializer):
        new_branch = serializer.validated_data.get("branch")
        if new_branch and new_branch.organization.owner.user_id != self.request.user.id:
            raise PermissionDenied("Cannot move inventory item to another shop's branch.")
        item = serializer.save()
        log_action(
            user=self.request.user,
            action="inventory.update",
            resource_type="InventoryItem",
            resource_id=item.id,
            organization=item.branch.organization,
            metadata={"sku": item.sku, "stock_level": item.stock_level},
            request=self.request,
        )

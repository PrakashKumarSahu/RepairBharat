from django.db import transaction
from django.db.models import Q
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from accounts.models import ShopOwnerProfile
from core.audit import log_action
from core.permissions import IsOwnerOfTechnicianRecord
from notifications.services import notify_join_request_decision, notify_join_request_submitted
from organizations.models import Branch
from .models import Skill, Technician, TechnicianJoinRequest
from .serializers import (
    ShopOwnerDetailSerializer,
    SkillSerializer,
    TechnicianJoinRequestSerializer,
    TechnicianSelfUpdateSerializer,
    TechnicianSerializer,
)


class SkillListCreateView(generics.ListCreateAPIView):
    queryset = Skill.objects.all().order_by("name")
    serializer_class = SkillSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]

    def perform_create(self, serializer):
        if self.request.user.role not in ("shop_owner", "technician"):
            raise PermissionDenied("Only repair professionals can register new skills.")
        serializer.save()


class TechnicianListCreateView(generics.ListCreateAPIView):
    serializer_class = TechnicianSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if getattr(self, "swagger_fake_view", False) or not getattr(user, "is_authenticated", False):
            return Technician.objects.none()
        queryset = Technician.objects.select_related("user", "shop", "branch").prefetch_related("skills")
        if user.role == "shop_owner":
            shop_profile = getattr(user, "shop_owner_profile", None)
            if shop_profile:
                join_tech_ids = TechnicianJoinRequest.objects.filter(
                    shop=shop_profile
                ).values_list("technician_id", flat=True)
                return queryset.filter(
                    Q(shop=shop_profile) | Q(id__in=join_tech_ids)
                ).order_by("-is_verified", "user__username")
            return Technician.objects.none()
        if user.role == "technician":
            tech = getattr(user, "technician_profile_new", None)
            if tech and tech.shop:
                return queryset.filter(Q(user=user) | Q(shop=tech.shop)).order_by("-is_verified")
            return queryset.filter(user=user)
        return Technician.objects.none()

    def perform_create(self, serializer):
        if self.request.user.role != "technician":
            raise PermissionDenied("Only technicians can create a technician record.")
        serializer.save(user=self.request.user)


class TechnicianSelfProfileView(generics.RetrieveUpdateAPIView):
    """GET / PATCH /api/providers/me/ — technician manages own skills and experience safely."""
    serializer_class = TechnicianSelfUpdateSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        if self.request.user.role != "technician":
            raise PermissionDenied("Only technicians have a provider profile.")
        tech, _ = Technician.objects.get_or_create(user=self.request.user)
        return tech


class ShopOwnerLookupView(generics.ListAPIView):
    serializer_class = ShopOwnerDetailSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        queryset = ShopOwnerProfile.objects.select_related("user").exclude(shop_name="")
        search_query = self.request.query_params.get("search")
        if search_query:
            q_filter = (
                Q(shop_name__icontains=search_query)
                | Q(user__username__icontains=search_query)
                | Q(shop_address__icontains=search_query)
            )
            try:
                q_filter |= Q(id=int(search_query))
            except ValueError:
                pass
            queryset = queryset.filter(q_filter)
        return queryset.order_by("shop_name")


class JoinRequestListCreateUpdateView(generics.ListCreateAPIView):
    """
    GET   /api/providers/join-requests/       — list role-scoped requests
    POST  /api/providers/join-requests/       — technician requests to join a shop
    PATCH /api/providers/join-requests/[id/]  — shop owner approves or rejects
    """
    serializer_class = TechnicianJoinRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if getattr(self, "swagger_fake_view", False) or not getattr(user, "is_authenticated", False):
            return TechnicianJoinRequest.objects.none()
        base = TechnicianJoinRequest.objects.select_related(
            "technician", "technician__user", "shop", "shop__user"
        ).prefetch_related("technician__skills")
        if user.role == "technician":
            return base.filter(technician__user=user).order_by("-created_at")
        if user.role == "shop_owner":
            shop_profile = getattr(user, "shop_owner_profile", None)
            if shop_profile:
                return base.filter(shop=shop_profile).order_by("-created_at")
        return TechnicianJoinRequest.objects.none()

    def create(self, request, *args, **kwargs):
        user = request.user
        if user.role != "technician":
            raise PermissionDenied("Only technicians can create join requests.")

        tech, _ = Technician.objects.get_or_create(user=user)
        shop_id = request.data.get("shop")
        if not shop_id:
            raise ValidationError({"shop": "shop field is required."})
        try:
            shop = ShopOwnerProfile.objects.get(id=shop_id)
        except (ShopOwnerProfile.DoesNotExist, ValueError):
            raise ValidationError({"shop": "Shop not found."})

        if tech.shop_id == shop.id:
            raise ValidationError({"detail": "You are already linked to this shop."})

        existing = TechnicianJoinRequest.objects.filter(technician=tech, shop=shop).first()
        if existing:
            if existing.status == TechnicianJoinRequest.Statuses.PENDING:
                raise ValidationError({"detail": "A join request to this shop is already pending."})
            if existing.status == TechnicianJoinRequest.Statuses.APPROVED:
                raise ValidationError({"detail": "Your request to this shop was already approved."})
            # Allow cleanly re-submitting a previously rejected request
            existing.status = TechnicianJoinRequest.Statuses.PENDING
            existing.save(update_fields=["status", "updated_at"])
            notify_join_request_submitted(existing)
            return Response(self.get_serializer(existing).data, status=status.HTTP_200_OK)

        join_request = TechnicianJoinRequest.objects.create(
            technician=tech,
            shop=shop,
            status=TechnicianJoinRequest.Statuses.PENDING,
        )
        log_action(
            user=user,
            action="join_request.create",
            resource_type="TechnicianJoinRequest",
            resource_id=join_request.id,
            organization=shop.organizations.first(),
            request=request,
        )
        notify_join_request_submitted(join_request)
        return Response(self.get_serializer(join_request).data, status=status.HTTP_201_CREATED)

    @transaction.atomic
    def patch(self, request, *args, **kwargs):
        request_id = request.data.get("request_id") or kwargs.get("pk")
        if not request_id:
            return Response({"detail": "request_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            join_request = TechnicianJoinRequest.objects.select_related(
                "technician", "technician__user", "shop", "shop__user"
            ).get(id=request_id)
        except (TechnicianJoinRequest.DoesNotExist, ValueError):
            return Response({"detail": "Join request not found."}, status=status.HTTP_404_NOT_FOUND)

        user = request.user
        if user.role != "shop_owner" or join_request.shop.user_id != user.id:
            return Response({"detail": "Not authorized to modify this join request."}, status=status.HTTP_403_FORBIDDEN)

        new_status = request.data.get("status")
        if new_status not in [TechnicianJoinRequest.Statuses.APPROVED, TechnicianJoinRequest.Statuses.REJECTED]:
            return Response({"detail": "Status must be 'approved' or 'rejected'."}, status=status.HTTP_400_BAD_REQUEST)

        join_request.status = new_status
        join_request.save(update_fields=["status", "updated_at"])

        if new_status == TechnicianJoinRequest.Statuses.APPROVED:
            tech = join_request.technician
            tech.shop = join_request.shop
            tech.is_verified = True
            branch = Branch.objects.filter(organization__owner=join_request.shop).first()
            if branch:
                tech.branch = branch
            tech.save()

            legacy_profile = getattr(tech.user, "technician_profile", None)
            if legacy_profile:
                legacy_profile.shop = join_request.shop
                legacy_profile.is_verified = True
                legacy_profile.save(update_fields=["shop", "is_verified"])

        log_action(
            user=user,
            action=f"join_request.{new_status}",
            resource_type="TechnicianJoinRequest",
            resource_id=join_request.id,
            organization=join_request.shop.organizations.first(),
            request=request,
        )
        notify_join_request_decision(join_request)
        serializer = self.get_serializer(join_request)
        return Response(serializer.data, status=status.HTTP_200_OK)


from drf_spectacular.utils import OpenApiTypes, extend_schema

class JoinRequestActionView(generics.UpdateAPIView):
    """PATCH /api/providers/join-requests/<pk>/ — shop owner approves or rejects."""
    serializer_class = TechnicianJoinRequestSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["patch", "options", "head"]

    def get_queryset(self):
        user = self.request.user
        if getattr(self, "swagger_fake_view", False) or not getattr(user, "is_authenticated", False):
            return TechnicianJoinRequest.objects.none()
        if user.role == "shop_owner":
            shop_profile = getattr(user, "shop_owner_profile", None)
            if shop_profile:
                return TechnicianJoinRequest.objects.filter(shop=shop_profile)
        return TechnicianJoinRequest.objects.none()

    @extend_schema(operation_id="api_providers_join_request_action", request=OpenApiTypes.OBJECT)
    def patch(self, request, *args, **kwargs):
        return JoinRequestListCreateUpdateView.patch(self, request, *args, **kwargs)


class TechnicianDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Technician.objects.select_related("user", "shop", "branch").prefetch_related("skills")
    serializer_class = TechnicianSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwnerOfTechnicianRecord]

    def perform_update(self, serializer):
        branch = serializer.validated_data.get("branch")
        if branch and self.request.user.role == "shop_owner":
            shop_profile = getattr(self.request.user, "shop_owner_profile", None)
            if not shop_profile or branch.organization.owner_id != shop_profile.id:
                raise PermissionDenied("Cannot assign a technician to another shop's branch.")

        instance = serializer.save()
        legacy_profile = getattr(instance.user, "technician_profile", None)
        if legacy_profile:
            legacy_profile.is_verified = instance.is_verified
            legacy_profile.shop = instance.shop
            legacy_profile.save(update_fields=["is_verified", "shop"])

        log_action(
            user=self.request.user,
            action="technician.update",
            resource_type="Technician",
            resource_id=instance.id,
            request=self.request,
        )

from django.db.models import Count, Q
from rest_framework import generics, permissions
from rest_framework.exceptions import PermissionDenied
from .models import Organization, Branch
from .serializers import OrganizationSerializer, BranchSerializer
from .services import discover_external_shops
from core.permissions import IsOwnerOfOrganizationEntity, get_tech_profile
from core.audit import log_action


class OrganizationListCreateView(generics.ListCreateAPIView):
    serializer_class = OrganizationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if getattr(self, "swagger_fake_view", False) or not getattr(user, "is_authenticated", False):
            return Organization.objects.none()
        if user.role == "shop_owner":
            return Organization.objects.filter(owner__user=user).order_by("id")
        return Organization.objects.none()

    def perform_create(self, serializer):
        if self.request.user.role != "shop_owner":
            raise PermissionDenied("Only shop owners can create organizations.")
        profile = self.request.user.shop_owner_profile
        org = serializer.save(owner=profile)
        log_action(
            user=self.request.user,
            action="organization.create",
            resource_type="Organization",
            resource_id=org.id,
            organization=org,
            request=self.request,
        )


class OrganizationDetailView(generics.RetrieveUpdateAPIView):
    """GET / PATCH /api/orgs/<pk>/ — manage own organization name & GSTIN."""
    serializer_class = OrganizationSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwnerOfOrganizationEntity]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False) or not self.request.user.is_authenticated:
            return Organization.objects.none()
        if self.request.user.role == "shop_owner":
            return Organization.objects.filter(owner__user=self.request.user)
        return Organization.objects.none()

    def perform_update(self, serializer):
        org = serializer.save()
        log_action(
            user=self.request.user,
            action="organization.update",
            resource_type="Organization",
            resource_id=org.id,
            organization=org,
            request=self.request,
        )


class BranchListCreateView(generics.ListCreateAPIView):
    serializer_class = BranchSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]

    def _parse_user_coords(self):
        try:
            lat = self.request.query_params.get("lat")
            lng = self.request.query_params.get("lng")
            if lat is not None and lng is not None:
                return (float(lat), float(lng))
        except (TypeError, ValueError):
            pass
        return (19.0760, 72.8777)

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["user_coords"] = self._parse_user_coords()
        return ctx

    def get_queryset(self):
        user = self.request.user
        queryset = (
            Branch.objects
            .select_related("organization", "organization__owner")
            .annotate(_reviews_count=Count("reviews"))
            .order_by("-rating", "id")
        )

        # Scope to tenant unless customer discovery portal requests all (?all=true)
        if user.is_authenticated and self.request.query_params.get("all") != "true":
            if user.role == "shop_owner":
                queryset = queryset.filter(organization__owner__user=user)
            elif user.role == "technician":
                tech = get_tech_profile(user)
                if tech and tech.shop:
                    queryset = queryset.filter(organization__owner=tech.shop)
                elif tech and tech.branch:
                    queryset = queryset.filter(id=tech.branch_id)
                else:
                    return Branch.objects.none()

        city = self.request.query_params.get("city")
        specialty = self.request.query_params.get("specialty")
        search = self.request.query_params.get("search")

        if city:
            queryset = queryset.filter(city__iexact=city)
        if specialty:
            queryset = queryset.filter(specialties__icontains=specialty)
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(address__icontains=search)
                | Q(specialties__icontains=search)
                | Q(city__icontains=search)
            )
        return queryset

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)

        if page is not None:
            serializer = self.get_serializer(page, many=True)
            data = list(serializer.data)
            # Optionally enrich page 1 of customer portal discovery with cached external workshops
            if request.query_params.get("discover") == "true" and request.query_params.get("page", "1") == "1":
                u_lat, u_lng = self._parse_user_coords()
                city = request.query_params.get("city") or "Mumbai"
                specialty = request.query_params.get("specialty") or "electronics"
                existing_names = {b["name"].lower().strip() for b in data}
                for ext in discover_external_shops(city=city, specialty=specialty, lat=u_lat, lng=u_lng):
                    if ext["name"].lower().strip() not in existing_names:
                        data.append(ext)
            return self.get_paginated_response(data)

        serializer = self.get_serializer(queryset, many=True)
        return super().list(request, *args, **kwargs)

    def perform_create(self, serializer):
        if self.request.user.role != "shop_owner":
            raise PermissionDenied("Only shop owners can create branches.")
        profile = self.request.user.shop_owner_profile
        org = Organization.objects.filter(owner=profile).first()
        gst_num = (self.request.data.get("gst_number") or profile.gst_number or "").strip()
        if not org:
            org = Organization.objects.create(
                owner=profile,
                name=profile.shop_name or f"{self.request.user.username}'s Shop",
                gst_number=gst_num,
            )
        elif gst_num and not org.gst_number:
            org.gst_number = gst_num
            org.save(update_fields=["gst_number"])
        branch = serializer.save(organization=org)
        log_action(
            user=self.request.user,
            action="branch.create",
            resource_type="Branch",
            resource_id=branch.id,
            organization=org,
            request=self.request,
        )


class BranchDetailView(generics.RetrieveUpdateDestroyAPIView):
    """GET / PATCH / DELETE /api/orgs/branches/<pk>/ — shop owners manage their own branch info."""
    serializer_class = BranchSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwnerOfOrganizationEntity]

    def get_queryset(self):
        user = self.request.user
        qs = Branch.objects.select_related("organization", "organization__owner").annotate(_reviews_count=Count("reviews"))
        if getattr(self, "swagger_fake_view", False) or not getattr(user, "is_authenticated", False):
            return Branch.objects.none()
        if user.role == "shop_owner":
            return qs.filter(organization__owner__user=user)
        return qs

    def perform_update(self, serializer):
        branch = serializer.save()
        log_action(
            user=self.request.user,
            action="branch.update",
            resource_type="Branch",
            resource_id=branch.id,
            organization=branch.organization,
            request=self.request,
        )

    def perform_destroy(self, instance):
        # Prevent deleting the last remaining branch so a shop owner always has an active shop
        if instance.organization.branches.count() <= 1:
            raise PermissionDenied("Cannot delete your only active branch. Edit its details instead.")
        org = instance.organization
        bid = instance.id
        instance.delete()
        log_action(
            user=self.request.user,
            action="branch.delete",
            resource_type="Branch",
            resource_id=bid,
            organization=org,
            request=self.request,
        )

from django.db.models import Q
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import CustomUser
from .serializers import RegisterSerializer, UserSerializer, ChangePasswordSerializer
from .services import bootstrap_user_workspace
from core.permissions import get_tech_profile
from core.audit import log_action


class ThrottledTokenObtainPairView(TokenObtainPairView):
    throttle_scope = "auth"


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def perform_create(self, serializer):
        user = serializer.save()
        bootstrap_user_workspace(user)


class ProfileView(generics.RetrieveUpdateAPIView):
    """GET / PATCH /accounts/profile/ — read or update own profile & shop metadata."""
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user

    def perform_update(self, serializer):
        instance = serializer.save()
        log_action(
            user=self.request.user,
            action="profile.update",
            resource_type="CustomUser",
            resource_id=instance.id,
            request=self.request,
        )


class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ChangePasswordSerializer

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user
        old_password = serializer.validated_data["old_password"]
        new_password = serializer.validated_data["new_password"]

        if not user.check_password(old_password):
            return Response(
                {"detail": "Old password is incorrect"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(new_password)
        user.save()
        return Response(
            {"detail": "Password changed successfully"},
            status=status.HTTP_200_OK,
        )


class CustomerListView(generics.ListAPIView):
    """GET /accounts/customers/ — walk-in customer directory for shop owners and verified staff."""
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]
    search_fields = ["username", "phone", "email"]

    def get_queryset(self):
        user = self.request.user
        if getattr(self, "swagger_fake_view", False) or not getattr(user, "is_authenticated", False):
            return CustomUser.objects.none()
        if user.role == "shop_owner":
            return CustomUser.objects.filter(role="customer").select_related("customer_profile").order_by("username")
        if user.role == "technician":
            tech = get_tech_profile(user)
            if tech and tech.is_verified and (tech.shop_id or tech.branch_id):
                return CustomUser.objects.filter(
                    Q(role="customer")
                ).select_related("customer_profile").order_by("username")
        return CustomUser.objects.none()

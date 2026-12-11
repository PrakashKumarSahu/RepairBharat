from django.urls import path
from rest_framework import generics, permissions, serializers
from .models import ActivityLog


class ActivityLogSerializer(serializers.ModelSerializer):
    username = serializers.SerializerMethodField()

    class Meta:
        model = ActivityLog
        fields = ['id', 'username', 'action', 'resource_type', 'resource_id', 'metadata', 'ip_address', 'created_at']

    def get_username(self, obj) -> str:
        return obj.user.username if obj.user else 'system'


class ActivityLogListView(generics.ListAPIView):
    """GET /api/audit-log/ — paginated, tenant-scoped audit log for shop owners."""
    serializer_class = ActivityLogSerializer
    permission_classes = [permissions.IsAuthenticated]
    search_fields = ['action', 'resource_type', 'user__username']
    ordering_fields = ['created_at', 'action']

    def get_queryset(self):
        user = self.request.user
        if getattr(self, 'swagger_fake_view', False) or not getattr(user, 'is_authenticated', False):
            return ActivityLog.objects.none()
        if user.role != 'shop_owner':
            return ActivityLog.objects.none()
        return ActivityLog.objects.select_related('user', 'organization').filter(
            organization__owner__user=user
        ).order_by('-created_at')


urlpatterns = [
    path('', ActivityLogListView.as_view(), name='audit-log-list'),
]

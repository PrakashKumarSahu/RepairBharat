from drf_spectacular.utils import OpenApiTypes, extend_schema
from rest_framework import generics, permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from .models import Notification
from .serializers import NotificationSerializer


class NotificationListView(generics.ListAPIView):
    """GET /api/notifications/ — list the logged-in user's notifications."""
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False) or not self.request.user.is_authenticated:
            return Notification.objects.none()
        return Notification.objects.filter(
            recipient=self.request.user
        ).select_related('recipient').order_by('-created_at')[:50]

    def list(self, request, *args, **kwargs):
        qs = list(self.get_queryset())  # evaluate slice before DRF touches it
        serializer = self.get_serializer(qs, many=True)
        return Response(serializer.data)


@extend_schema(request=None, responses={200: OpenApiTypes.OBJECT}, tags=["Notifications"])
@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def mark_all_read(request):
    """POST /api/notifications/mark-read/ — mark all as read."""
    Notification.objects.filter(recipient=request.user, is_read=False).update(is_read=True)
    return Response({'status': 'ok', 'marked_read': True})


@extend_schema(responses={200: OpenApiTypes.OBJECT}, tags=["Notifications"])
@api_view(['GET'])
@permission_classes([permissions.IsAuthenticated])
def unread_count(request):
    """GET /api/notifications/unread-count/ — returns {count: N}."""
    count = Notification.objects.filter(recipient=request.user, is_read=False).count()
    return Response({'count': count})

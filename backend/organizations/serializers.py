from rest_framework import serializers
from .models import Organization, Branch
from .services import haversine_km


class OrganizationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = "__all__"
        read_only_fields = ("id", "owner", "created_at", "updated_at")


class BranchSerializer(serializers.ModelSerializer):
    organization_name = serializers.CharField(source="organization.name", read_only=True)
    reviews_count = serializers.SerializerMethodField()
    distance = serializers.SerializerMethodField()
    is_local_db = serializers.SerializerMethodField()

    class Meta:
        model = Branch
        fields = "__all__"
        read_only_fields = ("id", "organization", "rating", "created_at", "updated_at")

    def get_is_local_db(self, obj) -> bool:
        return True

    def get_reviews_count(self, obj) -> int:
        if hasattr(obj, "_reviews_count"):
            return obj._reviews_count
        return obj.reviews.count()

    def get_distance(self, obj) -> float:
        user_coords = self.context.get("user_coords")
        if not user_coords:
            return 0.0
        try:
            u_lat, u_lng = user_coords
            b_lat = float(obj.latitude)
            b_lng = float(obj.longitude)
            return haversine_km(u_lat, u_lng, b_lat, b_lng)
        except (TypeError, ValueError):
            return 0.0

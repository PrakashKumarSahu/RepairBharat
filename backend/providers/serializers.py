from rest_framework import serializers
from accounts.models import ShopOwnerProfile
from .models import Skill, Technician, TechnicianJoinRequest


class SkillSerializer(serializers.ModelSerializer):
    class Meta:
        model = Skill
        fields = "__all__"


class TechnicianSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.CharField(source="user.email", read_only=True)
    phone = serializers.CharField(source="user.phone", read_only=True)
    skills_list = SkillSerializer(source="skills", many=True, read_only=True)
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    shop_name = serializers.SerializerMethodField()

    class Meta:
        model = Technician
        fields = "__all__"
        read_only_fields = ("id", "user", "shop", "created_at", "updated_at")

    def get_shop_name(self, obj) -> str | None:
        if obj.shop:
            return obj.shop.shop_name
        if obj.branch and obj.branch.organization:
            return obj.branch.organization.name
        return None


class TechnicianSelfUpdateSerializer(serializers.ModelSerializer):
    """Restricted serializer for technicians updating their own profile safely."""
    username = serializers.CharField(source="user.username", read_only=True)
    skills_list = SkillSerializer(source="skills", many=True, read_only=True)
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    shop_name = serializers.SerializerMethodField()

    class Meta:
        model = Technician
        fields = (
            "id",
            "username",
            "skills",
            "skills_list",
            "experience_years",
            "is_verified",
            "shop",
            "shop_name",
            "branch",
            "branch_name",
        )
        read_only_fields = ("id", "username", "is_verified", "shop", "branch")

    def get_shop_name(self, obj) -> str | None:
        if obj.shop:
            return obj.shop.shop_name
        if obj.branch and obj.branch.organization:
            return obj.branch.organization.name
        return None


class ShopOwnerDetailSerializer(serializers.ModelSerializer):
    owner_username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.CharField(source="user.email", read_only=True)
    phone = serializers.CharField(source="user.phone", read_only=True)

    class Meta:
        model = ShopOwnerProfile
        fields = ("id", "shop_name", "shop_address", "gst_number", "owner_username", "email", "phone")


class TechnicianJoinRequestSerializer(serializers.ModelSerializer):
    technician_name = serializers.CharField(source="technician.user.username", read_only=True)
    shop_name = serializers.CharField(source="shop.shop_name", read_only=True)
    owner_username = serializers.CharField(source="shop.user.username", read_only=True)
    skills_summary = serializers.SerializerMethodField()
    experience_years = serializers.IntegerField(source="technician.experience_years", read_only=True)

    class Meta:
        model = TechnicianJoinRequest
        fields = (
            "id",
            "technician",
            "technician_name",
            "shop",
            "shop_name",
            "owner_username",
            "status",
            "skills_summary",
            "experience_years",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "technician", "status", "created_at", "updated_at")

    def get_skills_summary(self, obj) -> list[str]:
        return [sk.name for sk in obj.technician.skills.all()]

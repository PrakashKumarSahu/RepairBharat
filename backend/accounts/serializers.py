from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import (
    CustomUser,
    CustomerProfile,
    TechnicianProfile,
    ShopOwnerProfile,
)


class CustomerProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomerProfile
        exclude = ["id"]


class TechnicianProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = TechnicianProfile
        exclude = ["id"]


class ShopOwnerProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = ShopOwnerProfile
        exclude = ["id"]


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(
        write_only=True,
        required=True,
        validators=[validate_password],
    )

    class Meta:
        model = CustomUser
        fields = (
            "id",
            "username",
            "email",
            "password",
            "phone",
            "address",
            "role",
        )

    def validate_role(self, value):
        valid_roles = [role[0] for role in CustomUser.Roles.choices]
        if value not in valid_roles:
            raise serializers.ValidationError("Invalid role")
        return value

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = CustomUser(**validated_data)
        user.set_password(password)
        user.save()
        return user


class UserSerializer(serializers.ModelSerializer):
    customer_profile = CustomerProfileSerializer(read_only=True)
    technician_profile = TechnicianProfileSerializer(read_only=True)
    shop_owner_profile = ShopOwnerProfileSerializer(read_only=True)

    # Writable optional shop fields for self-service profile updates (PATCH /accounts/profile/)
    shop_name = serializers.CharField(write_only=True, required=False, allow_blank=False)
    shop_address = serializers.CharField(write_only=True, required=False, allow_blank=True)
    gst_number = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=50)

    class Meta:
        model = CustomUser
        fields = (
            "id",
            "username",
            "email",
            "phone",
            "address",
            "role",
            "customer_profile",
            "technician_profile",
            "shop_owner_profile",
            "shop_name",
            "shop_address",
            "gst_number",
        )
        read_only_fields = ("id", "username", "role")

    def update(self, instance, validated_data):
        shop_name = validated_data.pop("shop_name", None)
        shop_address = validated_data.pop("shop_address", None)
        gst_number = validated_data.pop("gst_number", None)

        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()

        if instance.role == CustomUser.Roles.SHOP_OWNER:
            profile, _ = ShopOwnerProfile.objects.get_or_create(
                user=instance,
                defaults={"shop_name": f"{instance.username}'s Shop", "shop_address": ""},
            )
            changed = False
            if shop_name is not None:
                profile.shop_name = shop_name
                changed = True
            if shop_address is not None:
                profile.shop_address = shop_address
                changed = True
            if gst_number is not None:
                profile.gst_number = gst_number
                changed = True
            if changed:
                profile.save()
                # Keep primary single-shop Organization GST in sync when provided
                org = profile.organizations.first()
                if org and gst_number is not None:
                    org.gst_number = gst_number
                    org.save(update_fields=["gst_number"])

        return instance


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(required=True)
    new_password = serializers.CharField(
        required=True,
        validators=[validate_password],
    )

from accounts.models import ShopOwnerProfile
from organizations.models import Organization, Branch
from providers.models import Technician


def bootstrap_user_workspace(user) -> None:
    """
    Idempotently provision starter workspace entities after registration:
    - shop_owner: populates default ShopOwnerProfile names and creates 1 Organization + 1 Branch
    - technician: guarantees canonical providers.Technician profile exists
    """
    if user.role == "shop_owner":
        default_name = f"{user.username}'s Shop"
        shop_profile, _ = ShopOwnerProfile.objects.get_or_create(
            user=user,
            defaults={
                "shop_name": default_name,
                "shop_address": user.address or "Update your address in Shop Settings",
            },
        )
        # Signal may have pre-created blank strings; populate helpful defaults
        updated_fields = []
        if not shop_profile.shop_name:
            shop_profile.shop_name = default_name
            updated_fields.append("shop_name")
        if not shop_profile.shop_address:
            shop_profile.shop_address = user.address or "Update your address in Shop Settings"
            updated_fields.append("shop_address")
        if updated_fields:
            shop_profile.save(update_fields=updated_fields)

        if not Organization.objects.filter(owner=shop_profile).exists():
            org = Organization.objects.create(
                owner=shop_profile,
                name=shop_profile.shop_name,
                gst_number=shop_profile.gst_number or "",
            )
            Branch.objects.create(
                organization=org,
                name=shop_profile.shop_name,
                city="Mumbai",
                address=shop_profile.shop_address,
                phone=user.phone or "",
                specialties="Mobiles, Laptops, Electronics",
                latitude=19.0760,
                longitude=72.8777,
                gst_number=shop_profile.gst_number or "",
            )

    elif user.role == "technician":
        Technician.objects.get_or_create(user=user)

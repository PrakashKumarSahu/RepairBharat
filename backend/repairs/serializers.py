from rest_framework import serializers
from .models import RepairOrder, RepairOrderHistory, RepairReview


class RepairOrderHistorySerializer(serializers.ModelSerializer):
    stage_name = serializers.CharField(source="stage.name", read_only=True)
    stage_code = serializers.CharField(source="stage.code", read_only=True)
    stage_color = serializers.CharField(source="stage.color_hex", read_only=True)
    updated_by_username = serializers.CharField(source="updated_by.username", read_only=True, default="System")

    class Meta:
        model = RepairOrderHistory
        fields = (
            "id",
            "stage_name",
            "stage_code",
            "stage_color",
            "notes",
            "updated_by_username",
            "created_at",
            "updated_at",
        )


class RepairReviewSerializer(serializers.ModelSerializer):
    customer_username = serializers.CharField(source="customer.username", read_only=True)

    class Meta:
        model = RepairReview
        fields = ("id", "rating", "comment", "customer_username", "created_at")
        read_only_fields = ("id", "customer_username", "created_at")

    def validate_rating(self, value):
        if value < 1 or value > 5:
            raise serializers.ValidationError("Rating must be between 1 and 5.")
        return value


class RepairOrderSerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    branch_phone = serializers.CharField(source="branch.phone", read_only=True)
    branch_address = serializers.CharField(source="branch.address", read_only=True)
    customer_username = serializers.CharField(source="customer.username", read_only=True)
    customer_phone = serializers.CharField(source="customer.phone", read_only=True)
    technician_name = serializers.CharField(source="assigned_technician.user.username", read_only=True, default="Not Assigned")

    device_brand = serializers.CharField(source="device.brand", read_only=True)
    device_model = serializers.CharField(source="device.model", read_only=True)
    device_category = serializers.CharField(source="device.category", read_only=True)
    device_serial = serializers.CharField(source="device.serial_number_or_imei", read_only=True)

    status_code = serializers.CharField(source="status.code", read_only=True)
    status_name = serializers.CharField(source="status.name", read_only=True)
    status_color = serializers.CharField(source="status.color_hex", read_only=True)

    history = RepairOrderHistorySerializer(many=True, read_only=True)
    review = RepairReviewSerializer(read_only=True)
    invoice = serializers.SerializerMethodField()

    class Meta:
        model = RepairOrder
        fields = (
            "id",
            "ticket_number",
            "branch",
            "branch_name",
            "branch_phone",
            "branch_address",
            "customer",
            "customer_username",
            "customer_phone",
            "device",
            "device_brand",
            "device_model",
            "device_category",
            "device_serial",
            "assigned_technician",
            "technician_name",
            "issue_reported",
            "diagnostics_notes",
            "status",
            "status_code",
            "status_name",
            "status_color",
            "priority",
            "estimated_cost",
            "advance_paid",
            "device_image",
            "created_at",
            "updated_at",
            "history",
            "review",
            "invoice",
        )
        read_only_fields = ("id", "ticket_number", "created_at", "updated_at")

    def get_invoice(self, obj) -> dict | None:
        inv = getattr(obj, "invoice", None)
        if not inv:
            return None
        return {
            "id": inv.id,
            "invoice_number": inv.invoice_number,
            "grand_total": str(inv.grand_total),
            "payment_status": inv.payment_status,
        }


class PublicRepairOrderTrackSerializer(serializers.ModelSerializer):
    """Sanitized public tracking payload — strips customer PII, IMEI/serial, and pricing."""
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    branch_city = serializers.CharField(source="branch.city", read_only=True)
    branch_address = serializers.CharField(source="branch.address", read_only=True)
    branch_phone = serializers.CharField(source="branch.phone", read_only=True)

    device_brand = serializers.CharField(source="device.brand", read_only=True)
    device_model = serializers.CharField(source="device.model", read_only=True)
    device_category = serializers.CharField(source="device.category", read_only=True)

    status_code = serializers.CharField(source="status.code", read_only=True)
    status_name = serializers.CharField(source="status.name", read_only=True)
    status_color = serializers.CharField(source="status.color_hex", read_only=True)

    history = RepairOrderHistorySerializer(many=True, read_only=True)

    class Meta:
        model = RepairOrder
        fields = (
            "ticket_number",
            "branch_name",
            "branch_city",
            "branch_address",
            "branch_phone",
            "device_brand",
            "device_model",
            "device_category",
            "issue_reported",
            "status_code",
            "status_name",
            "status_color",
            "priority",
            "created_at",
            "updated_at",
            "history",
        )

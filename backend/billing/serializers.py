from rest_framework import serializers
from .models import GSTInvoice


class GSTInvoiceSerializer(serializers.ModelSerializer):
    ticket_number = serializers.SerializerMethodField()
    device = serializers.SerializerMethodField()
    branch_name = serializers.SerializerMethodField()

    class Meta:
        model = GSTInvoice
        fields = "__all__"
        read_only_fields = (
            "id",
            "invoice_number",
            "branch",
            "created_by",
            "cgst",
            "sgst",
            "igst",
            "grand_total",
            "created_at",
        )

    def get_ticket_number(self, obj) -> str:
        return obj.ticket.ticket_number if obj.ticket else "N/A"

    def get_device(self, obj) -> str:
        if obj.ticket and obj.ticket.device:
            return f"{obj.ticket.device.brand} {obj.ticket.device.model}"
        return "Manual Invoice"

    def get_branch_name(self, obj) -> str:
        b = obj.branch or (obj.ticket.branch if obj.ticket else None)
        return b.name if b else ""

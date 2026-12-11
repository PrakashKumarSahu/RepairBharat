from django.urls import path
from .views import (
    GSTInvoiceDetailView,
    GSTInvoiceListCreateView,
    export_invoices_csv,
    mark_paid_view,
)

urlpatterns = [
    path("", GSTInvoiceListCreateView.as_view(), name="invoice-list-create"),
    path("export/", export_invoices_csv, name="invoice-export-csv"),
    path("<int:pk>/", GSTInvoiceDetailView.as_view(), name="invoice-detail"),
    path("<int:pk>/mark-paid/", mark_paid_view, name="invoice-mark-paid"),
]

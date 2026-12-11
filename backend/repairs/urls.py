from django.urls import path
from .views import (
    PublicRepairOrderTrackView,
    RepairOrderDetailView,
    RepairOrderListCreateView,
    cancel_ticket,
    export_tickets_csv,
    review_ticket,
)

urlpatterns = [
    path("", RepairOrderListCreateView.as_view(), name="order-list-create"),
    path("export/", export_tickets_csv, name="order-export-csv"),
    path("<int:pk>/", RepairOrderDetailView.as_view(), name="order-detail"),
    path("<int:pk>/cancel/", cancel_ticket, name="order-cancel"),
    path("<int:pk>/review/", review_ticket, name="order-review"),
    path("public-track/<str:ticket_number>/", PublicRepairOrderTrackView.as_view(), name="public-track"),
]

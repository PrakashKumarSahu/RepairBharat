from django.urls import path
from .views import (
    OrganizationListCreateView,
    OrganizationDetailView,
    BranchListCreateView,
    BranchDetailView,
)

urlpatterns = [
    path("", OrganizationListCreateView.as_view(), name="org-list-create"),
    path("<int:pk>/", OrganizationDetailView.as_view(), name="org-detail"),
    path("branches/", BranchListCreateView.as_view(), name="branch-list-create"),
    path("branches/<int:pk>/", BranchDetailView.as_view(), name="branch-detail"),
]

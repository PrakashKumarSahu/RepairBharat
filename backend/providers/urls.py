from django.urls import path
from .views import (
    JoinRequestActionView,
    JoinRequestListCreateUpdateView,
    ShopOwnerLookupView,
    SkillListCreateView,
    TechnicianDetailView,
    TechnicianListCreateView,
    TechnicianSelfProfileView,
)

urlpatterns = [
    path("skills/", SkillListCreateView.as_view(), name="skill-list-create"),
    path("technicians/", TechnicianListCreateView.as_view(), name="tech-list-create"),
    path("technicians/<int:pk>/", TechnicianDetailView.as_view(), name="tech-detail"),
    path("me/", TechnicianSelfProfileView.as_view(), name="tech-self-profile"),
    path("shops/", ShopOwnerLookupView.as_view(), name="shop-lookup"),
    path("join-requests/", JoinRequestListCreateUpdateView.as_view(), name="join-requests"),
    path("join-requests/<int:pk>/", JoinRequestActionView.as_view(), name="join-request-detail"),
]

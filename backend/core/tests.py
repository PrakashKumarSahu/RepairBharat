from decimal import Decimal
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import CustomUser
from inventory.models import InventoryItem
from organizations.models import Branch
from providers.models import Skill, Technician, TechnicianJoinRequest
from repairs.models import RepairOrder
from workflow.models import WorkflowStage


# Disable rate limits in unit test suite so rapid test calls aren't throttled
NO_THROTTLE_REST = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'DEFAULT_FILTER_BACKENDS': [
        'django_filters.rest_framework.DjangoFilterBackend',
        'rest_framework.filters.SearchFilter',
        'rest_framework.filters.OrderingFilter',
    ],
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 20,
    'DEFAULT_SCHEMA_CLASS': 'drf_spectacular.openapi.AutoSchema',
    'DEFAULT_THROTTLE_CLASSES': [],
}


@override_settings(REST_FRAMEWORK=NO_THROTTLE_REST)
class RepairBharatEndToEndAPITests(APITestCase):
    """End-to-end API, tenant-isolation, billing, and workflow tests."""

    def setUp(self):
        WorkflowStage.objects.get_or_create(code="received", defaults={"name": "Received", "order": 1, "color_hex": "#7c6cff"})
        WorkflowStage.objects.get_or_create(code="diagnosing", defaults={"name": "Diagnosing", "order": 2, "color_hex": "#3b82f6"})
        WorkflowStage.objects.get_or_create(code="in_repair", defaults={"name": "In Repair", "order": 4, "color_hex": "#8b5cf6"})
        WorkflowStage.objects.get_or_create(code="ready", defaults={"name": "Ready", "order": 6, "color_hex": "#10b981"})
        WorkflowStage.objects.get_or_create(code="delivered", defaults={"name": "Delivered", "order": 7, "color_hex": "#059669"})
        WorkflowStage.objects.get_or_create(code="cancelled", defaults={"name": "Cancelled", "order": 8, "color_hex": "#ba1a1a"})

    def _register_and_auth(self, username, role, phone="9876543210"):
        res = self.client.post("/accounts/register/", {
            "username": username,
            "email": f"{username}@example.com",
            "password": "StrongPassword#123",
            "phone": phone,
            "role": role,
        }, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        login_res = self.client.post("/accounts/login/", {
            "username": username,
            "password": "StrongPassword#123",
        }, format="json")
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        token = login_res.data["access"]
        user = CustomUser.objects.get(username=username)
        return user, token

    def _auth(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_shop_owner_auto_bootstrap_and_branch_edit(self):
        owner, owner_tok = self._register_and_auth("owner_alpha", "shop_owner")
        self.assertTrue(owner.shop_owner_profile.shop_name.startswith("owner_alpha"))
        branches = Branch.objects.filter(organization__owner__user=owner)
        self.assertEqual(branches.count(), 1)
        branch = branches.first()

        # Shop owner can update shop profile & branch details
        self._auth(owner_tok)
        prof_res = self.client.patch("/accounts/profile/", {
            "shop_name": "Alpha Mobile Care",
            "gst_number": "27AAAAA1111A1Z1",
            "phone": "9998887776",
        }, format="json")
        self.assertEqual(prof_res.status_code, status.HTTP_200_OK)
        owner.refresh_from_db()
        self.assertEqual(owner.shop_owner_profile.shop_name, "Alpha Mobile Care")

        branch_res = self.client.patch(f"/api/orgs/branches/{branch.id}/", {
            "name": "Alpha Dadar HQ",
            "city": "Mumbai",
            "gst_number": "27AAAAA1111A1Z1",
        }, format="json")
        self.assertEqual(branch_res.status_code, status.HTTP_200_OK)
        branch.refresh_from_db()
        self.assertEqual(branch.name, "Alpha Dadar HQ")

        # Cannot delete sole active branch
        del_res = self.client.delete(f"/api/orgs/branches/{branch.id}/")
        self.assertEqual(del_res.status_code, status.HTTP_403_FORBIDDEN)

    def test_technician_security_prevents_self_approval_and_privilege_escalation(self):
        owner, owner_tok = self._register_and_auth("owner_sec", "shop_owner")
        tech_user, tech_tok = self._register_and_auth("tech_sec", "technician")
        tech = Technician.objects.get(user=tech_user)
        branch = Branch.objects.get(organization__owner__user=owner)

        # Unlinked tech cannot read another shop's inventory
        InventoryItem.objects.create(
            branch=branch, name="OLED Screen", sku="OLED-01",
            category="Display", stock_level=5,
            purchase_price=Decimal("3000.00"), selling_price=Decimal("4500.00"),
        )
        self._auth(tech_tok)
        inv_list = self.client.get("/api/inventory/")
        self.assertEqual(inv_list.status_code, status.HTTP_200_OK)
        self.assertEqual(inv_list.data["count"], 0)

        # Tech submits join request without shop name at signup
        jr_res = self.client.post("/api/providers/join-requests/", {
            "shop": owner.shop_owner_profile.id,
        }, format="json")
        self.assertEqual(jr_res.status_code, status.HTTP_201_CREATED)
        jr_id = jr_res.data["id"]

        # SECURITY: Tech CANNOT self-approve via PUT or PATCH
        put_res = self.client.put(f"/api/providers/join-requests/{jr_id}/", {"status": "approved"}, format="json")
        self.assertEqual(put_res.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        patch_res = self.client.patch(f"/api/providers/join-requests/{jr_id}/", {"status": "approved"}, format="json")
        self.assertEqual(patch_res.status_code, status.HTTP_403_FORBIDDEN)

        # SECURITY: Tech CANNOT self-verify or hijack branch via /technicians/<id>/
        escalate_res = self.client.patch(f"/api/providers/technicians/{tech.id}/", {
            "is_verified": True,
            "branch": branch.id,
        }, format="json")
        self.assertEqual(escalate_res.status_code, status.HTTP_403_FORBIDDEN)

        # Tech CAN update own skills & experience via /api/providers/me/ (is_verified remains False)
        skill = Skill.objects.create(name="Micro Soldering")
        me_res = self.client.patch("/api/providers/me/", {
            "skills": [skill.id],
            "experience_years": 4,
            "is_verified": True,  # ignored because read_only
        }, format="json")
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        tech.refresh_from_db()
        self.assertEqual(tech.experience_years, 4)
        self.assertFalse(tech.is_verified)

        # Shop owner approves join request cleanly -> tech becomes verified + linked
        self._auth(owner_tok)
        approve_res = self.client.patch("/api/providers/join-requests/", {
            "request_id": jr_id,
            "status": "approved",
        }, format="json")
        self.assertEqual(approve_res.status_code, status.HTTP_200_OK)
        tech.refresh_from_db()
        self.assertTrue(tech.is_verified)
        self.assertEqual(tech.shop_id, owner.shop_owner_profile.id)

    def test_booking_assignment_billing_interstate_and_review_flow(self):
        owner, owner_tok = self._register_and_auth("owner_flow", "shop_owner")
        tech_user, tech_tok = self._register_and_auth("tech_flow", "technician")
        cust_user, cust_tok = self._register_and_auth("cust_flow", "customer")
        other_owner, other_tok = self._register_and_auth("other_owner", "shop_owner")

        branch = Branch.objects.get(organization__owner__user=owner)
        branch.gst_number = "27AAAAA1111A1Z1"
        branch.save()

        # Approve technician join request
        self._auth(tech_tok)
        jr = self.client.post("/api/providers/join-requests/", {"shop": owner.shop_owner_profile.id}, format="json").data
        self._auth(owner_tok)
        self.client.patch("/api/providers/join-requests/", {"request_id": jr["id"], "status": "approved"}, format="json")
        tech = Technician.objects.get(user=tech_user)

        part = InventoryItem.objects.create(
            branch=branch, name="Battery 5000mAh", sku="BAT-5K",
            category="Battery", stock_level=3,
            purchase_price=Decimal("600.00"), selling_price=Decimal("1000.00"), gst_rate=Decimal("18.00"),
        )

        # Customer books repair (privileged fields ignored)
        self._auth(cust_tok)
        book_res = self.client.post("/api/repairs/", {
            "branch": branch.id,
            "device_brand": "Samsung",
            "device_model": "Galaxy S23",
            "device_serial": "IMEI-SECRET-12345",
            "issue_reported": "Battery draining fast",
            "priority": "high",
            "estimated_cost": "9999.00",  # should be ignored for customer
        }, format="json")
        self.assertEqual(book_res.status_code, status.HTTP_201_CREATED, book_res.data)
        ticket_id = book_res.data["id"]
        ticket_num = book_res.data["ticket_number"]
        self.assertEqual(book_res.data["estimated_cost"], "0.00")

        # Public tracker strips customer PII & IMEI
        self.client.credentials()
        pub_res = self.client.get(f"/api/repairs/public-track/{ticket_num}/")
        self.assertEqual(pub_res.status_code, status.HTTP_200_OK)
        self.assertNotIn("customer_phone", pub_res.data)
        self.assertNotIn("device_serial", pub_res.data)

        # Shop owner assigns technician & creates interstate invoice (27... vs 29... -> IGST)
        self._auth(owner_tok)
        assign_res = self.client.patch(f"/api/repairs/{ticket_id}/", {
            "assigned_technician": tech.id,
            "status_code": "in_repair",
            "stage_notes": "Assigned to bench",
        }, format="json")
        self.assertEqual(assign_res.status_code, status.HTTP_200_OK)
        self.assertEqual(assign_res.data["technician_name"], "tech_flow")

        # Reject negative spare quantity cleanly without mutating stock
        bad_inv = self.client.post("/api/billing/", {
            "ticket": ticket_id,
            "labor_charges": "500.00",
            "spares_used": [{"id": part.id, "quantity": -2}],
        }, format="json")
        self.assertEqual(bad_inv.status_code, status.HTTP_400_BAD_REQUEST)
        part.refresh_from_db()
        self.assertEqual(part.stock_level, 3)

        # Valid interstate invoice (customer GSTIN starts with 29 != 27)
        inv_res = self.client.post("/api/billing/", {
            "ticket": ticket_id,
            "labor_charges": "500.00",
            "labor_gst_rate": "18.00",
            "spares_used": [{"id": part.id, "quantity": 1}],
            "customer_gstin": "29BBBBB2222B1Z2",
            "billing_address": "Bengaluru",
            "payment_status": "unpaid",
        }, format="json")
        self.assertEqual(inv_res.status_code, status.HTTP_201_CREATED, inv_res.data)
        # Labor 500 + 18% (90) + Part 1000 + 18% (180) = 1770.00; IGST = 270.00
        self.assertEqual(inv_res.data["igst"], "270.00")
        self.assertEqual(inv_res.data["cgst"], "0.00")
        self.assertEqual(inv_res.data["grand_total"], "1770.00")
        part.refresh_from_db()
        self.assertEqual(part.stock_level, 2)

        # Standalone manual invoice stays visible & included in revenue after mark-paid
        self._auth(tech_tok)
        manual_res = self.client.post("/api/billing/", {
            "ticket": None,
            "labor_charges": "200.00",
            "payment_status": "paid",
            "manual_items": {"customer_name": "Walkin", "items": [{"name": "Cable", "price": "100", "qty": 1, "gst_rate": "18"}]},
        }, format="json")
        self.assertEqual(manual_res.status_code, status.HTTP_201_CREATED)
        list_res = self.client.get("/api/billing/")
        self.assertEqual(list_res.data["count"], 2)

        # Mark ticket invoice paid -> moves ticket to delivered
        self._auth(owner_tok)
        paid_res = self.client.post(f"/api/billing/{inv_res.data['id']}/mark-paid/", {"payment_method": "cash"}, format="json")
        self.assertEqual(paid_res.status_code, status.HTTP_200_OK)
        self.assertEqual(paid_res.data["payment_status"], "paid")
        ticket_obj = RepairOrder.objects.get(id=ticket_id)
        self.assertEqual(ticket_obj.status.code, "delivered")

        # Analytics includes both paid invoices (1770 + 354 = 2124)
        kpi_res = self.client.get("/api/analytics/kpis/")
        self.assertEqual(kpi_res.status_code, status.HTTP_200_OK)
        self.assertAlmostEqual(kpi_res.data["total_revenue_paid"], 2124.0, places=2)

        # Customer submits review -> updates branch rating
        self._auth(cust_tok)
        rev_res = self.client.post(f"/api/repairs/{ticket_id}/review/", {"rating": 5, "comment": "Super fast!"}, format="json")
        self.assertEqual(rev_res.status_code, status.HTTP_201_CREATED)
        branch.refresh_from_db()
        self.assertEqual(float(branch.rating), 5.0)

        # Multi-tenant isolation: other_owner sees 0 audit logs from owner_flow
        self._auth(other_tok)
        audit_res = self.client.get("/api/audit-log/")
        self.assertEqual(audit_res.status_code, status.HTTP_200_OK)
        self.assertEqual(audit_res.data["count"], 0)

        # Notifications created with SENT status for customer
        self._auth(cust_tok)
        notif_res = self.client.get("/api/notifications/")
        self.assertEqual(notif_res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(notif_res.data), 1)
        self.assertEqual(notif_res.data[0]["status"], "sent")

    def test_ticket_cancellation_csv_export_and_device_isolation(self):
        owner_a, owner_a_tok = self._register_and_auth("owner_csv_a", "shop_owner")
        owner_b, owner_b_tok = self._register_and_auth("owner_csv_b", "shop_owner")
        cust, cust_tok = self._register_and_auth("cust_csv", "customer")
        branch_a = Branch.objects.get(organization__owner__user=owner_a)

        self._auth(cust_tok)
        book_res = self.client.post("/api/repairs/", {
            "branch": branch_a.id,
            "device_brand": "Apple",
            "device_model": "iPhone 15",
            "issue_reported": "Cracked back glass",
        }, format="json")
        self.assertEqual(book_res.status_code, status.HTTP_201_CREATED)
        ticket_id = book_res.data["id"]

        # Customer cancels before in_repair starts
        cancel_res = self.client.post(f"/api/repairs/{ticket_id}/cancel/", {"reason": "Changed mind"}, format="json")
        self.assertEqual(cancel_res.status_code, status.HTTP_200_OK)
        self.assertEqual(cancel_res.data["status_code"], "cancelled")

        # Multi-tenant isolation: owner_b cannot see owner_a's devices or export owner_a's tickets
        self._auth(owner_b_tok)
        dev_res = self.client.get("/api/devices/")
        self.assertEqual(dev_res.status_code, status.HTTP_200_OK)
        self.assertEqual(dev_res.data["count"], 0)

        # owner_a exports tickets CSV
        self._auth(owner_a_tok)
        csv_res = self.client.get("/api/repairs/export/")
        self.assertEqual(csv_res.status_code, status.HTTP_200_OK)
        self.assertIn("text/csv", csv_res["Content-Type"])
        self.assertIn("Apple iPhone 15", csv_res.content.decode())

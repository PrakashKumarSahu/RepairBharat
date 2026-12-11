import axios from "axios";

const getApiUrl = () => {
    if (import.meta.env.VITE_API_URL) {
        return import.meta.env.VITE_API_URL;
    }
    if (import.meta.env.PROD) {
        return "";
    }
    if (typeof window !== "undefined" && window.location) {
        if (window.location.port === "8001" || window.location.port === "80" || window.location.port === "") {
            return "";
        }
        return `http://${window.location.hostname}:8000`;
    }
    return "http://localhost:8000";
};

export const getStoredToken = () => {
    try {
        const raw = localStorage.getItem("token");
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
};

export const setStoredToken = (access, refresh, expirationMs = 7 * 24 * 60 * 60 * 1000) => {
    const existing = getStoredToken();
    const item = {
        key: access,
        refresh: refresh || existing?.refresh || "",
        expiration: Date.now() + expirationMs,
    };
    localStorage.setItem("token", JSON.stringify(item));
    return item;
};

export const api = axios.create({
    baseURL: getApiUrl(),
});

api.interceptors.request.use((config) => {
    const parsed = getStoredToken();
    if (parsed?.key) {
        config.headers.Authorization = `Bearer ${parsed.key}`;
    }
    return config;
});

let refreshPromise = null;

/**
 * Response interceptor:
 * 1. Transparently unwrap DRF pagination envelopes unless config._keepPagination is set.
 * 2. On HTTP 401, perform single-flight JWT token refresh and retry the request.
 */
api.interceptors.response.use(
    (response) => {
        const d = response.data;
        if (
            !response.config?._keepPagination &&
            d !== null &&
            typeof d === "object" &&
            !Array.isArray(d) &&
            Array.isArray(d.results) &&
            "count" in d
        ) {
            response.data = d.results;
        }
        return response;
    },
    async (error) => {
        const originalRequest = error.config;
        const status = error.response?.status;
        const isAuthRoute =
            originalRequest?.url?.includes("/accounts/login/") ||
            originalRequest?.url?.includes("/api/token/refresh/") ||
            originalRequest?.url?.includes("/accounts/token/refresh/");

        if (status === 401 && !originalRequest?._retry && !isAuthRoute) {
            const stored = getStoredToken();
            if (stored?.refresh) {
                originalRequest._retry = true;
                try {
                    if (!refreshPromise) {
                        refreshPromise = axios
                            .post(`${getApiUrl()}/api/token/refresh/`, { refresh: stored.refresh })
                            .then((res) => {
                                setStoredToken(res.data.access, res.data.refresh || stored.refresh);
                                return res.data.access;
                            })
                            .finally(() => {
                                refreshPromise = null;
                            });
                    }
                    const newAccess = await refreshPromise;
                    originalRequest.headers.Authorization = `Bearer ${newAccess}`;
                    return api(originalRequest);
                } catch {
                    localStorage.removeItem("token");
                    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/track/")) {
                        window.location.href = "/login";
                    }
                }
            }
        }
        return Promise.reject(error);
    }
);

export const fetchPaginated = async (path, params = {}) => {
    const res = await api.get(path, { params, _keepPagination: true });
    return res.data;
};

// ── Auth & Account APIs ──
export const signup = async (data) => {
    try {
        const response = await api.post("/accounts/register/", data);
        if (response.status === 201) {
            return { message: "created", status: 201 };
        }
        return { message: "created", status: response.status };
    } catch (error) {
        if (error.response && error.response.status === 400) {
            return { message: "error", status: 400, data: error.response.data };
        }
        return { message: "Network error", status: 500 };
    }
};

export const signin = async (data) => {
    try {
        const response = await api.post("/accounts/login/", data);
        if (response.status === 200) {
            setStoredToken(response.data.access, response.data.refresh);
            return { status: 200 };
        }
        return { status: response.status };
    } catch {
        return { status: 401 };
    }
};

export const getUserDetails = async (key) => {
    const token = key || getStoredToken()?.key;
    if (!token) return null;
    try {
        const response = await api.get("/accounts/profile/", {
            headers: { Authorization: `Bearer ${token}` },
        });
        return response.data;
    } catch {
        localStorage.removeItem("token");
        return null;
    }
};

export const updateProfile = async (data) => {
    const res = await api.patch("/accounts/profile/", data);
    return res.data;
};

export const changePassword = async (data) => {
    const res = await api.post("/accounts/change-password/", data);
    return res.data;
};

export const fetchCustomers = async () => {
    const response = await api.get("/accounts/customers/");
    return response.data;
};

// ── Organizations / Branches APIs ──
export const fetchBranches = async (filters = {}, userCoords = null) => {
    const params = new URLSearchParams();
    if (filters.city) params.append("city", filters.city);
    if (filters.specialty) params.append("specialty", filters.specialty);
    if (filters.search) params.append("search", filters.search);
    if (filters.all) {
        params.append("all", "true");
        params.append("discover", "true");
    }
    if (userCoords?.lat != null && userCoords?.lng != null) {
        params.append("lat", String(userCoords.lat));
        params.append("lng", String(userCoords.lng));
    }

    const response = await api.get(`/api/orgs/branches/?${params.toString()}`);
    let data = Array.isArray(response.data) ? response.data : [];

    const userLat = userCoords?.lat ?? 19.0760;
    const userLng = userCoords?.lng ?? 72.8777;

    data = data.map((b) => {
        const branchLat = parseFloat(b.latitude) || userLat;
        const branchLng = parseFloat(b.longitude) || userLng;
        const R = 6371;
        const dLat = ((branchLat - userLat) * Math.PI) / 180;
        const dLng = ((branchLng - userLng) * Math.PI) / 180;
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos((userLat * Math.PI) / 180) *
                Math.cos((branchLat * Math.PI) / 180) *
                Math.sin(dLng / 2) *
                Math.sin(dLng / 2);
        const distance = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        return {
            ...b,
            latitude: branchLat,
            longitude: branchLng,
            distance: parseFloat(distance.toFixed(1)),
            rating: parseFloat(b.rating) || 4.5,
            reviews_count: b.reviews_count ?? 0,
        };
    });

    if (filters.repair_type) {
        const needle = filters.repair_type.toLowerCase();
        data = data.filter(
            (b) =>
                (b.specialties || "").toLowerCase().includes(needle) ||
                (b.name || "").toLowerCase().includes(needle)
        );
    }

    data.sort((x, y) => {
        if (x.distance !== y.distance) return x.distance - y.distance;
        return y.rating - x.rating;
    });

    return data;
};

export const createBranch = async (data) => {
    const response = await api.post("/api/orgs/branches/", data);
    return response.data;
};

export const updateBranch = async (branchId, data) => {
    const response = await api.patch(`/api/orgs/branches/${branchId}/`, data);
    return response.data;
};

// ── Repairs (RepairOrders) APIs ──
export const fetchTickets = async (params = {}) => {
    const response = await api.get("/api/repairs/", { params });
    return response.data;
};

export const createTicket = async (data) => {
    const response = await api.post("/api/repairs/", data);
    return response.data;
};

export const updateTicket = async (ticketId, data) => {
    const response = await api.patch(`/api/repairs/${ticketId}/`, data);
    return response.data;
};

export const cancelTicket = async (ticketId, reason = "") => {
    const response = await api.post(`/api/repairs/${ticketId}/cancel/`, { reason });
    return response.data;
};

export const reviewTicket = async (ticketId, data) => {
    const response = await api.post(`/api/repairs/${ticketId}/review/`, data);
    return response.data;
};

// ── Providers (Technicians & Skills) APIs ──
export const fetchTechnicians = async () => {
    const response = await api.get("/api/providers/technicians/");
    return response.data;
};

export const updateTechnician = async (techId, data) => {
    const response = await api.patch(`/api/providers/technicians/${techId}/`, data);
    return response.data;
};

export const fetchMyTechProfile = async () => {
    const response = await api.get("/api/providers/me/");
    return response.data;
};

export const updateMyTechProfile = async (data) => {
    const response = await api.patch("/api/providers/me/", data);
    return response.data;
};

export const fetchSkills = async () => {
    const response = await api.get("/api/providers/skills/");
    return response.data;
};

export const fetchShops = async (search = "") => {
    const response = await api.get("/api/providers/shops/", { params: { search } });
    return response.data;
};

export const fetchJoinRequests = async () => {
    const response = await api.get("/api/providers/join-requests/");
    return response.data;
};

export const createJoinRequest = async (shopId) => {
    const response = await api.post("/api/providers/join-requests/", { shop: shopId });
    return response.data;
};

export const updateJoinRequest = async (requestId, status) => {
    const response = await api.patch("/api/providers/join-requests/", { request_id: requestId, status });
    return response.data;
};

// ── Inventory APIs ──
export const fetchInventory = async (branchId = "") => {
    const response = await api.get("/api/inventory/", {
        params: branchId ? { branch: branchId } : {},
    });
    return response.data;
};

export const addInventoryItem = async (data) => {
    const response = await api.post("/api/inventory/", data);
    return response.data;
};

export const updateInventoryItem = async (itemId, data) => {
    const response = await api.patch(`/api/inventory/${itemId}/`, data);
    return response.data;
};

// ── Billing APIs ──
export const fetchInvoices = async (params = {}) => {
    const response = await api.get("/api/billing/", { params });
    return response.data;
};

export const createInvoice = async (data) => {
    const response = await api.post("/api/billing/", data);
    return response.data;
};

export const markInvoicePaid = async (invoiceId, paymentMethod) => {
    const response = await api.post(`/api/billing/${invoiceId}/mark-paid/`, {
        payment_method: paymentMethod,
    });
    return response.data;
};

// ── Workflow Stages API ──
export const fetchStages = async () => {
    const response = await api.get("/api/workflow/stages/");
    return response.data;
};

// ── Public Tracker API ──
export const fetchPublicTicket = async (ticketNumber) => {
    const response = await api.get(`/api/repairs/public-track/${ticketNumber}/`);
    return response.data;
};

// ── Notifications APIs ──
export const fetchNotifications = async () => {
    const res = await api.get("/api/notifications/");
    return res.data;
};

export const fetchUnreadNotificationCount = async () => {
    const res = await api.get("/api/notifications/unread-count/");
    return res.data.count ?? 0;
};

export const markNotificationsRead = async () => {
    const res = await api.post("/api/notifications/mark-read/");
    return res.data;
};

// ── Analytics APIs (unwrapped arrays for Recharts) ──
export const fetchAnalyticsKPIs = async (branchId = "") => {
    const res = await api.get("/api/analytics/kpis/", {
        params: branchId ? { branch: branchId } : {},
    });
    return res.data;
};

export const fetchRevenueOverTime = async (range = "30d", branchId = "") => {
    const res = await api.get("/api/analytics/revenue/", {
        params: branchId ? { range, branch: branchId } : { range },
    });
    return Array.isArray(res.data?.data) ? res.data.data : [];
};

export const fetchTicketStatusSummary = async (branchId = "") => {
    const res = await api.get("/api/analytics/tickets/status-summary/", {
        params: branchId ? { branch: branchId } : {},
    });
    return Array.isArray(res.data?.data) ? res.data.data : [];
};

export const fetchTechnicianPerformance = async () => {
    const res = await api.get("/api/analytics/technicians/performance/");
    return Array.isArray(res.data?.data) ? res.data.data : [];
};

export const fetchLowStockSummary = async (branchId = "") => {
    const res = await api.get("/api/analytics/inventory/low-stock/", {
        params: branchId ? { branch: branchId } : {},
    });
    return res.data;
};

// ── Audit Log API ──
export const fetchAuditLog = async (params = {}) => {
    return fetchPaginated("/api/audit-log/", params);
};

// ── Customer Device Vault APIs ──
export const fetchDevices = async () => {
    const res = await api.get("/api/devices/");
    return res.data;
};

export const createDevice = async (data) => {
    const res = await api.post("/api/devices/", data);
    return res.data;
};

export const deleteDevice = async (id) => {
    const res = await api.delete(`/api/devices/${id}/`);
    return res.data;
};

// ── CSV Export Helper ──
export const downloadCsv = async (path, filename) => {
    const res = await api.get(path, { responseType: "blob" });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
};

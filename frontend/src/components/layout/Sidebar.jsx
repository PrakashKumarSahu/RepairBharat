import { useNavigate } from "react-router-dom";
import {
    BarChart3,
    ClipboardList,
    Compass,
    Cpu,
    LayoutDashboard,
    LogOut,
    Receipt,
    ShieldCheck,
    Smartphone,
    Wrench,
    X,
} from "lucide-react";
import { useUserContext } from "../../services";

const NAV_CONFIG = {
    customer: [
        { tab: "repairs",   Icon: Wrench,         label: "My Active Repairs" },
        { tab: "workshops", Icon: Compass,        label: "Discover Workshops" },
    ],
    shop_owner: [
        { tab: "erp",       Icon: LayoutDashboard, label: "Master ERP Control" },
        { tab: "inventory", Icon: Cpu,             label: "Spares Inventory" },
        { tab: "billing",   Icon: Receipt,         label: "GST Billing & Invoices" },
        { tab: "analytics", Icon: BarChart3,       label: "Analytics & Reports" },
        { tab: "audit",     Icon: ShieldCheck,     label: "Activity Audit Log" },
    ],
    technician: [
        { tab: "queue",       Icon: ClipboardList, label: "My Active Queue" },
        { tab: "diagnostics", Icon: Wrench,        label: "Diagnostics Bench" },
        { tab: "billing",     Icon: Receipt,       label: "GST Billing & Invoices" },
    ],
};

function ProfileBadge({ user }) {
    return (
        <div className="flex items-center gap-3 p-3 bg-surface rounded-xl border border-outline-variant shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold text-lg">
                {user?.username?.substring(0, 1).toUpperCase()}
            </div>
            <div className="overflow-hidden">
                <p className="font-bold text-sm text-primary truncate">{user?.username}</p>
                <p className="text-[11px] text-on-surface-variant font-semibold truncate uppercase">
                    {user?.role?.replace("_", " ")}
                </p>
            </div>
        </div>
    );
}

function SidebarFooter({ onLogout }) {
    return (
        <div className="border-t border-outline-variant pt-3 space-y-2">
            <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center justify-center gap-2 p-2 bg-surface hover:bg-error-container/20 text-error rounded-lg font-bold transition-all text-xs border border-error/20"
            >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
            </button>
            <p className="text-[10px] text-outline font-semibold text-center">RepairBharat v3.2</p>
        </div>
    );
}

export function Sidebar({ activeTab, onTabChange, mobileOpen, onMobileClose }) {
    const { user, logout } = useUserContext();
    const navigate = useNavigate();

    const tabs = NAV_CONFIG[user?.role] ?? [];

    const handleLogout = () => {
        logout();
        navigate("/login", { replace: true });
    };

    const renderNavLinks = (onClickTab) => (
        <nav className="flex flex-col gap-1">
            {tabs.map(({ tab, Icon, label }) => (
                <button
                    key={tab}
                    type="button"
                    onClick={() => {
                        onTabChange(tab);
                        onClickTab?.();
                    }}
                    className={`flex items-center gap-3 p-3 font-semibold text-sm rounded-lg transition-all ${
                        activeTab === tab
                            ? "bg-primary text-on-primary shadow-sm"
                            : "text-on-surface-variant hover:bg-surface-container"
                    }`}
                >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                </button>
            ))}
            {user?.role === "customer" && (
                <button
                    type="button"
                    onClick={() => {
                        navigate("/devices");
                        onClickTab?.();
                    }}
                    className="flex items-center gap-3 p-3 font-semibold text-sm rounded-lg transition-all text-on-surface-variant hover:bg-surface-container"
                >
                    <Smartphone className="w-4 h-4 shrink-0" />
                    <span>My Registered Devices</span>
                </button>
            )}
        </nav>
    );

    return (
        <>
            <aside className="hidden md:flex flex-col w-64 bg-surface-container-low border-r border-outline-variant p-4 sticky top-12 h-[calc(100vh-48px)] justify-between no-print">
                <div className="space-y-6">
                    <ProfileBadge user={user} />
                    {renderNavLinks()}
                </div>
                <SidebarFooter onLogout={handleLogout} />
            </aside>

            {mobileOpen && (
                <div className="fixed inset-0 z-40 flex md:hidden">
                    <div className="fixed inset-0 bg-black/60" onClick={onMobileClose} />
                    <aside className="relative flex flex-col w-64 bg-surface max-w-xs h-full p-4 z-50 justify-between">
                        <div className="space-y-6">
                            <div className="flex justify-between items-center pb-4 border-b border-outline-variant">
                                <span className="font-bold text-primary">Workstation Menu</span>
                                <button type="button" onClick={onMobileClose} aria-label="Close menu">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            {renderNavLinks(onMobileClose)}
                        </div>
                        <SidebarFooter onLogout={handleLogout} />
                    </aside>
                </div>
            )}
        </>
    );
}

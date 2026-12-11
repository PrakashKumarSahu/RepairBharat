import { useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import {
    AlertTriangle,
    BadgeCheck,
    Check,
    CheckCircle2,
    Download,
    Plus,
    QrCode,
    Receipt,
    Search,
    Store,
    Users,
    Wrench,
    X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { downloadCsv } from '../../services/api';
import { EmptyState } from '../ui/EmptyState';

function fmtDate(val) {
    if (!val) return '';
    try {
        const d = parseISO(val);
        return isValid(d) ? format(d, 'dd MMM yyyy') : '';
    } catch {
        return '';
    }
}

/**
 * ShopErpTab — Master ERP Control tab for ShopOwnerDashboard.
 */
export function ShopErpTab({
    branches = [],
    tickets = [],
    stages = [],
    technicians = [],
    inventory = [],
    joinRequests = [],
    onOpenWalkin,
    onOpenAddBranch,
    onMoveStage,
    onAssignTechnician,
    onManageJoinRequest,
    onToggleVerification,
    onOpenInvoiceForTicket,
    onShowQr,
}) {
    const [selectedBranch, setSelectedBranch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [expandedTicketId, setExpandedTicketId] = useState(null);

    const openTicketsCount = tickets.filter((t) => !['delivered', 'cancelled'].includes(t.status_code)).length;
    const completedTicketsCount = tickets.filter((t) => ['ready', 'delivered'].includes(t.status_code)).length;
    const verifiedTechsCount = technicians.filter((tc) => tc.is_verified).length;
    const lowStockCount = inventory.filter((i) => i.stock_level <= i.low_stock_threshold).length;
    const pendingRequests = joinRequests.filter((r) => r.status === 'pending');

    const filteredTickets = tickets.filter((t) => {
        if (selectedBranch && String(t.branch) !== String(selectedBranch)) return false;
        if (statusFilter && t.status_code !== statusFilter) return false;
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            const hay = `${t.ticket_number} ${t.device_brand} ${t.device_model} ${t.customer_username} ${t.issue_reported}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const handleExportTickets = async () => {
        try {
            await downloadCsv('/api/repairs/export/', 'repairbharat_tickets.csv');
            toast.success('Tickets CSV exported');
        } catch {
            toast.error('CSV export failed');
        }
    };

    return (
        <div className="space-y-6 animate-fadeIn text-left">
            {/* Header & Single-shop card */}
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="space-y-2 flex-1">
                    <h2 className="font-headline-lg text-[26px] font-bold text-primary">Master ERP Control</h2>
                    <p className="text-sm text-on-surface-variant">
                        Manage tickets, technician assignments, approvals, and workshop operations.
                    </p>

                    {branches.length > 0 && (
                        <div className="bg-surface-variant/60 rounded-xl p-4 border border-outline-variant max-w-xl">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-[10px] font-bold text-outline uppercase tracking-wider">Active Shop</p>
                                    <h3 className="font-bold text-on-surface text-base mt-0.5">{branches[0].name}</h3>
                                    <p className="text-xs text-on-surface-variant mt-0.5">
                                        {branches[0].address} · {branches[0].city}
                                    </p>
                                    {branches[0].phone && (
                                        <p className="text-xs text-outline mt-0.5">Contact: {branches[0].phone}</p>
                                    )}
                                </div>
                                <Store className="w-6 h-6 text-primary shrink-0" />
                            </div>
                            {branches.length > 1 && (
                                <p className="text-[11px] font-semibold text-primary mt-2">
                                    +{branches.length - 1} additional branch{branches.length > 2 ? 'es' : ''} active
                                </p>
                            )}
                        </div>
                    )}

                    <button
                        type="button"
                        onClick={onOpenAddBranch}
                        className="text-primary text-xs font-bold inline-flex items-center gap-1 hover:underline pt-1"
                    >
                        <Plus className="w-3.5 h-3.5" />
                        {branches.length === 0 ? 'Set up your shop' : 'Add another branch'}
                    </button>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <button
                        type="button"
                        onClick={handleExportTickets}
                        className="h-11 px-3.5 border border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary rounded-lg font-bold text-xs inline-flex items-center gap-1.5"
                    >
                        <Download className="w-4 h-4" />
                        <span>Export CSV</span>
                    </button>
                    <button
                        type="button"
                        onClick={onOpenWalkin}
                        className="h-11 px-4 bg-primary text-on-primary hover:bg-primary-container rounded-lg font-bold inline-flex items-center gap-1.5 text-sm shadow active:scale-95 transition-all"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Book Walk-in Repair</span>
                    </button>
                </div>
            </div>

            {/* Pending Join Requests */}
            {pendingRequests.length > 0 && (
                <div className="bg-primary/5 p-5 rounded-xl border border-primary/20 shadow-sm space-y-3">
                    <h3 className="font-bold text-sm text-primary flex items-center gap-2">
                        <BadgeCheck className="w-4 h-4" />
                        <span>Pending Technician Join Requests ({pendingRequests.length})</span>
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {pendingRequests.map((req) => (
                            <div
                                key={req.id}
                                className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant flex flex-col justify-between gap-3"
                            >
                                <div>
                                    <h4 className="font-bold text-sm text-on-surface">{req.technician_name}</h4>
                                    <p className="text-[11px] text-outline font-semibold">Experience: {req.experience_years} Years</p>
                                    <div className="flex flex-wrap gap-1 mt-2">
                                        {(req.skills_summary || []).map((sk, idx) => (
                                            <span key={idx} className="bg-secondary/10 text-secondary text-[10px] font-bold px-2 py-0.5 rounded-full">
                                                {sk}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => onManageJoinRequest(req.id, 'approved')}
                                        className="flex-1 h-9 bg-success text-on-success rounded-lg font-bold text-xs flex items-center justify-center gap-1 hover:opacity-90"
                                    >
                                        <Check className="w-3.5 h-3.5" /> Approve &amp; Link
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onManageJoinRequest(req.id, 'rejected')}
                                        className="flex-1 h-9 bg-error text-on-error rounded-lg font-bold text-xs flex items-center justify-center gap-1 hover:opacity-90"
                                    >
                                        <X className="w-3.5 h-3.5" /> Reject
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {branches.length === 0 ? (
                <EmptyState
                    IconComponent={Store}
                    message="Set up your first workshop branch to start managing walk-ins, technicians, inventory, and billing."
                    action={{ label: 'Set Up Your Shop', onClick: onOpenAddBranch }}
                />
            ) : (
                <>
                    {/* KPI Grid */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {[
                            { label: 'Active Workloads', value: openTicketsCount, sub: 'in pipeline', Icon: Wrench, border: 'border-l-primary', color: 'text-primary' },
                            { label: 'Verified Techs', value: verifiedTechsCount, sub: `of ${technicians.length} staff`, Icon: Users, border: 'border-l-secondary', color: 'text-secondary' },
                            { label: 'Jobs Completed', value: completedTicketsCount, sub: 'ready / delivered', Icon: CheckCircle2, border: 'border-l-success', color: 'text-success' },
                            { label: 'Low Stock Alerts', value: lowStockCount, sub: 'below threshold', Icon: AlertTriangle, border: 'border-l-error', color: 'text-error' },
                        ].map(({ label, value, sub, Icon, border, color }) => (
                            <div
                                key={label}
                                className={`bg-surface-container-lowest p-4 rounded-xl border border-outline-variant ${border} border-l-4 shadow-sm flex flex-col justify-between h-24`}
                            >
                                <div className="flex justify-between items-center">
                                    <span className="text-[11px] font-bold text-outline uppercase">{label}</span>
                                    <Icon className={`w-4 h-4 ${color}`} />
                                </div>
                                <p className="text-2xl font-bold text-on-surface">
                                    {value} <span className="text-[11px] font-medium text-outline">{sub}</span>
                                </p>
                            </div>
                        ))}
                    </div>

                    {/* Workloads Table */}
                    <div className="bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden shadow-sm">
                        <div className="p-4 border-b border-outline-variant flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                            <h3 className="font-bold text-base text-primary">Repair Order Workloads</h3>
                            <div className="flex flex-wrap items-center gap-2">
                                <div className="relative">
                                    <Search className="w-3.5 h-3.5 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                        type="search"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        placeholder="Search ticket, device, client..."
                                        className="h-9 pl-8 pr-3 border border-outline-variant rounded-lg text-xs bg-surface outline-none focus:ring-2 focus:ring-primary"
                                    />
                                </div>
                                <select
                                    value={statusFilter}
                                    onChange={(e) => setStatusFilter(e.target.value)}
                                    className="h-9 border border-outline-variant rounded-lg text-xs font-semibold bg-surface px-2 outline-none"
                                >
                                    <option value="">All Stages</option>
                                    {stages.map((st) => (
                                        <option key={st.code} value={st.code}>{st.name}</option>
                                    ))}
                                </select>
                                {branches.length > 1 && (
                                    <select
                                        value={selectedBranch}
                                        onChange={(e) => setSelectedBranch(e.target.value)}
                                        className="h-9 border border-outline-variant rounded-lg text-xs font-semibold bg-surface px-2 outline-none"
                                    >
                                        <option value="">All Branches</option>
                                        {branches.filter((b) => b.is_local_db !== false).map((b) => (
                                            <option key={b.id} value={b.id}>{b.name}</option>
                                        ))}
                                    </select>
                                )}
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-sm">
                                <thead>
                                    <tr className="bg-surface-container-low border-b border-outline-variant font-bold text-outline text-[11px] uppercase">
                                        <th className="p-3">Device / Ticket</th>
                                        <th className="p-3">Issue</th>
                                        <th className="p-3">Milestone Stage</th>
                                        <th className="p-3">Assigned Technician</th>
                                        <th className="p-3">Billing Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-outline-variant">
                                    {filteredTickets.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="p-8 text-center text-on-surface-variant text-xs font-semibold">
                                                No repair orders match your filters.
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredTickets.map((t) => (
                                            <tr key={t.id} className="hover:bg-surface-container-low/40 transition-colors">
                                                <td className="p-3">
                                                    <div className="flex items-start gap-2.5">
                                                        {t.device_image && (
                                                            <img
                                                                src={t.device_image}
                                                                alt="Device"
                                                                className="w-10 h-10 rounded border border-outline-variant object-cover shrink-0"
                                                            />
                                                        )}
                                                        <div>
                                                            <p className="font-bold text-xs text-on-surface">
                                                                {t.device_brand} {t.device_model}
                                                            </p>
                                                            <p className="text-[11px] text-outline">
                                                                {t.customer_username} · <span className="font-mono">{t.ticket_number}</span>
                                                            </p>
                                                            <div className="flex items-center gap-3 mt-1">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setExpandedTicketId(expandedTicketId === t.id ? null : t.id)}
                                                                    className="text-[10px] font-bold text-primary hover:underline"
                                                                >
                                                                    {expandedTicketId === t.id ? 'Hide Logs' : 'View Logs'}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => onShowQr(t)}
                                                                    className="text-[10px] font-bold text-secondary hover:underline inline-flex items-center gap-0.5"
                                                                >
                                                                    <QrCode className="w-3 h-3" /> QR
                                                                </button>
                                                            </div>
                                                            {expandedTicketId === t.id && t.history?.length > 0 && (
                                                                <div className="mt-2 pl-2 border-l-2 border-outline-variant space-y-1.5 text-[11px]">
                                                                    {t.history.map((h, idx) => (
                                                                        <div key={h.id || idx}>
                                                                            <span className="font-bold text-on-surface">{h.stage_name}</span>{' '}
                                                                            <span className="text-[10px] text-outline">({fmtDate(h.created_at)})</span>
                                                                            {h.notes && <p className="text-on-surface-variant">{h.notes}</p>}
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="p-3 text-xs text-on-surface-variant max-w-[200px] truncate">{t.issue_reported}</td>
                                                <td className="p-3">
                                                    <select
                                                        value={t.status_code}
                                                        onChange={(e) => onMoveStage(t.id, e.target.value)}
                                                        className="h-9 border border-outline-variant rounded-lg text-xs font-bold bg-surface px-2 cursor-pointer"
                                                    >
                                                        {stages.map((st) => (
                                                            <option key={st.code} value={st.code}>{st.name}</option>
                                                        ))}
                                                    </select>
                                                </td>
                                                <td className="p-3">
                                                    <select
                                                        value={t.assigned_technician || ''}
                                                        onChange={(e) => onAssignTechnician(t.id, e.target.value)}
                                                        className="h-9 border border-outline-variant rounded-lg text-xs font-bold bg-surface px-2 cursor-pointer w-36"
                                                    >
                                                        <option value="">Unassigned</option>
                                                        {technicians.map((tc) => (
                                                            <option key={tc.id} value={tc.id}>{tc.username}</option>
                                                        ))}
                                                    </select>
                                                </td>
                                                <td className="p-3">
                                                    {!t.invoice && t.status_code !== 'cancelled' ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => onOpenInvoiceForTicket(t)}
                                                            className="px-3 py-1.5 bg-secondary text-on-secondary rounded-lg font-bold text-xs inline-flex items-center gap-1 shadow-sm"
                                                        >
                                                            <Receipt className="w-3.5 h-3.5" /> Invoice
                                                        </button>
                                                    ) : t.invoice ? (
                                                        <span className="text-xs font-mono font-bold text-secondary">
                                                            {t.invoice.invoice_number} ({t.invoice.payment_status})
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs text-outline">Cancelled</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Technician Registry */}
                    {technicians.length > 0 && (
                        <div className="bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden shadow-sm">
                            <div className="p-4 border-b border-outline-variant">
                                <h3 className="font-bold text-sm text-primary">Workshop Technicians Roster</h3>
                            </div>
                            <div className="divide-y divide-outline-variant">
                                {technicians.map((tc) => (
                                    <div key={tc.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                                        <div>
                                            <p className="font-bold text-on-surface">{tc.username}</p>
                                            <p className="text-outline">
                                                {tc.branch_name || 'Main Shop'} · {tc.experience_years} yrs exp
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => onToggleVerification(tc.id, tc.is_verified)}
                                            className={`px-3 py-1 rounded-full font-bold text-[11px] border transition-colors ${
                                                tc.is_verified
                                                    ? 'bg-secondary-container text-on-secondary-container border-secondary/20'
                                                    : 'bg-surface-variant text-on-surface-variant border-outline-variant'
                                            }`}
                                        >
                                            {tc.is_verified ? 'Verified ✓' : 'Verify Staff'}
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

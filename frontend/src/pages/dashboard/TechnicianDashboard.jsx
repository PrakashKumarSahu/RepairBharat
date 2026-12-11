import { useState } from 'react';
import toast from 'react-hot-toast';
import { Banknote, CheckCircle2, ClipboardCheck, Plus, ShieldCheck, Store, Wrench } from 'lucide-react';
import { useUserContext } from '../../services';
import { createInvoice, createTicket, updateTicket } from '../../services/api';
import { useTechnicianData } from '../../hooks/useRepairData';
import { formatRupee } from '../../utils/status';
import { Navbar } from '../../components/layout/Navbar';
import { Sidebar } from '../../components/layout/Sidebar';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { LocationControlPanel } from '../../components/branches/LocationControlPanel';
import { ShopJoinBanner } from '../../components/technicians/ShopJoinBanner';
import { TicketCard } from '../../components/tickets/TicketCard';
import { BillingTab } from '../../components/billing/BillingTab';
import { QrSuccessModal } from '../../components/tickets/QrSuccessModal';
import { StageTransitionModal } from '../../components/tickets/StageTransitionModal';
import { WalkinModal } from '../../components/tickets/WalkinModal';
import { CreateInvoiceModal } from '../../components/billing/CreateInvoiceModal';
import { ManualInvoiceModal } from '../../components/billing/ManualInvoiceModal';
import { InvoicePrintView } from '../../components/billing/InvoicePrintView';

export default function TechnicianDashboard() {
    const { user } = useUserContext();
    const {
        tickets,
        stages,
        invoices,
        joinRequests,
        branches,
        customers,
        technicians,
        inventory,
        isLoading,
        refetchTickets,
        refetchAll,
    } = useTechnicianData();

    const [activeTab, setActiveTab] = useState('queue');
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [expandedTicketId, setExpandedTicketId] = useState(null);

    const [coords, setCoords] = useState({
        lat: 19.0760,
        lng: 72.8777,
        method: 'default',
        info: 'Default Initial Center (Mumbai Hub)',
    });

    // Modals
    const [stageModal, setStageModal] = useState({ open: false, ticketId: null, code: '' });
    const [showWalkinModal, setShowWalkinModal] = useState(false);
    const [activeInvoiceTicket, setActiveInvoiceTicket] = useState(null);
    const [showManualInvoiceModal, setShowManualInvoiceModal] = useState(false);
    const [previewInvoice, setPreviewInvoice] = useState(null);
    const [qrModal, setQrModal] = useState({ open: false, ticketNumber: '', deviceName: '' });

    // Diagnostics form
    const [selectedDiagTicket, setSelectedDiagTicket] = useState(null);
    const [diagNotes, setDiagNotes] = useState('');
    const [repairStatus, setRepairStatus] = useState('diagnosing');

    const techDetails = technicians.find((t) => t.username === user?.username);
    const techActiveRepairs = tickets.filter((t) => !['ready', 'delivered', 'cancelled'].includes(t.status_code));
    const techCompletedRepairs = tickets.filter((t) => ['ready', 'delivered'].includes(t.status_code));

    const getIncentive = (ticket) => {
        const base = 250;
        const priorityBonus = ticket.priority === 'high' ? 100 : ticket.priority === 'medium' ? 50 : 0;
        const commission = parseFloat(ticket.estimated_cost || 0) * 0.1;
        return base + priorityBonus + commission;
    };
    const totalIncentivesEarned = techCompletedRepairs.reduce((acc, t) => acc + getIncentive(t), 0);

    const handleStageSubmit = async (notes) => {
        if (!stageModal.ticketId || !stageModal.code) return;
        try {
            const stageObj = stages.find((s) => s.code === stageModal.code);
            await updateTicket(stageModal.ticketId, {
                status_code: stageModal.code,
                stage_notes: notes || `Repair transitioned to ${stageObj?.name || 'next stage'}`,
            });
            toast.success('Pipeline stage updated!');
            setStageModal({ open: false, ticketId: null, code: '' });
            refetchAll();
        } catch {
            toast.error('Failed to update milestone.');
        }
    };

    const handleDiagnosticsSubmit = async (e) => {
        e.preventDefault();
        if (!selectedDiagTicket) {
            toast.error('Select a repair order first.');
            return;
        }
        try {
            await updateTicket(selectedDiagTicket.id, {
                diagnostics_notes: diagNotes,
                status_code: repairStatus,
                stage_notes: diagNotes || 'Diagnostics updated on workbench',
            });
            toast.success('Diagnostics & stage saved!');
            setSelectedDiagTicket(null);
            setDiagNotes('');
            refetchTickets();
        } catch {
            toast.error('Failed updating diagnostics bench.');
        }
    };

    const handleCreateWalkin = async (data) => {
        try {
            const payload = { ...data, device_serial: data.device_serial || 'N/A' };
            if (techDetails) payload.assigned_technician = techDetails.id;
            const res = await createTicket(payload);
            toast.success('Walk-in repair order created!');
            setShowWalkinModal(false);
            setQrModal({
                open: true,
                ticketNumber: res.ticket_number,
                deviceName: `${res.device_brand || data.device_brand} ${res.device_model || data.device_model}`,
            });
            refetchAll();
        } catch (err) {
            toast.error(err?.response?.data?.detail || 'Failed to register walk-in order.');
        }
    };

    const handleCreateInvoice = async (payload) => {
        try {
            const res = await createInvoice(payload);
            toast.success('GST invoice created!');
            setActiveInvoiceTicket(null);
            setShowManualInvoiceModal(false);
            setPreviewInvoice(res);
            refetchAll();
        } catch (err) {
            toast.error(err?.response?.data?.detail || 'Invoice generation failed.');
        }
    };

    return (
        <div className="bg-background text-on-background min-h-screen flex flex-col font-body-md">
            <Navbar mobileMenuOpen={mobileMenuOpen} onMobileMenuToggle={() => setMobileMenuOpen((p) => !p)} />
            <div className="flex flex-1 pt-12">
                <Sidebar
                    activeTab={activeTab}
                    onTabChange={setActiveTab}
                    mobileOpen={mobileMenuOpen}
                    onMobileClose={() => setMobileMenuOpen(false)}
                />
                <main className="flex-1 p-margin-mobile md:p-margin-desktop overflow-y-auto max-w-5xl mx-auto space-y-5 w-full pb-16">
                    {isLoading ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <SkeletonCard />
                            <SkeletonCard />
                        </div>
                    ) : (
                        <>
                            <LocationControlPanel
                                userLat={coords.lat}
                                userLng={coords.lng}
                                locationMethod={coords.method}
                                locationProviderInfo={coords.info}
                                onLocationChange={setCoords}
                            />

                            {/* Unlinked Technician: single unified onboarding UI */}
                            {!techDetails?.shop ? (
                                <ShopJoinBanner joinRequests={joinRequests} onJoinedOrRequested={refetchAll} />
                            ) : (
                                <>
                                    {activeTab === 'queue' && (
                                        <div className="space-y-6 animate-fadeIn text-left">
                                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                                                <div>
                                                    <h2 className="font-headline-lg text-[26px] font-bold text-primary">
                                                        Workstation Repairs Queue
                                                    </h2>
                                                    <p className="text-sm text-on-surface-variant">
                                                        Active repair jobs assigned to your shop &amp; bench.
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (branches.length === 0) {
                                                            toast.error('No shop branch linked yet.');
                                                            return;
                                                        }
                                                        setShowWalkinModal(true);
                                                    }}
                                                    className="h-11 px-4 bg-primary text-on-primary hover:bg-primary-container rounded-lg font-bold inline-flex items-center gap-1.5 text-sm shadow active:scale-95 transition-all"
                                                >
                                                    <Plus className="w-4 h-4" />
                                                    <span>Book New Repair Job</span>
                                                </button>
                                            </div>

                                            {/* Metrics row */}
                                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                                <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant border-l-4 border-l-secondary shadow-sm">
                                                    <div className="flex justify-between items-center text-[11px] font-bold text-outline uppercase">
                                                        <span>Verification</span>
                                                        <ShieldCheck className="w-4 h-4 text-secondary" />
                                                    </div>
                                                    <span
                                                        className={`inline-block mt-2 px-2 py-0.5 rounded font-bold text-[10px] uppercase ${
                                                            techDetails.is_verified
                                                                ? 'bg-secondary-container text-on-secondary-container'
                                                                : 'bg-amber-50 text-amber-700'
                                                        }`}
                                                    >
                                                        {techDetails.is_verified ? 'Verified Staff' : 'Pending Verification'}
                                                    </span>
                                                </div>

                                                <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant border-l-4 border-l-primary shadow-sm">
                                                    <div className="flex justify-between items-center text-[11px] font-bold text-outline uppercase">
                                                        <span>Workstation</span>
                                                        <Store className="w-4 h-4 text-primary" />
                                                    </div>
                                                    <p className="font-bold text-sm text-on-surface mt-2 truncate">{techDetails.shop_name}</p>
                                                    <p className="text-[10px] text-outline truncate">{techDetails.branch_name}</p>
                                                </div>

                                                <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant border-l-4 border-l-secondary shadow-sm">
                                                    <div className="flex justify-between items-center text-[11px] font-bold text-outline uppercase">
                                                        <span>Completed</span>
                                                        <CheckCircle2 className="w-4 h-4 text-secondary" />
                                                    </div>
                                                    <p className="text-2xl font-bold text-on-surface mt-1">{techCompletedRepairs.length}</p>
                                                </div>

                                                <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant border-l-4 border-l-success shadow-sm">
                                                    <div className="flex justify-between items-center text-[11px] font-bold text-outline uppercase">
                                                        <span>Est. Incentives</span>
                                                        <Banknote className="w-4 h-4 text-success" />
                                                    </div>
                                                    <p className="text-2xl font-bold text-success mt-1">{formatRupee(totalIncentivesEarned)}</p>
                                                </div>
                                            </div>

                                            {techActiveRepairs.length === 0 ? (
                                                <EmptyState
                                                    IconComponent={ClipboardCheck}
                                                    message="No active repair jobs in your queue right now."
                                                />
                                            ) : (
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    {techActiveRepairs.map((t) => (
                                                        <TicketCard
                                                            key={t.id}
                                                            ticket={t}
                                                            stages={stages}
                                                            role="technician"
                                                            expanded={expandedTicketId === t.id}
                                                            onToggleExpand={() =>
                                                                setExpandedTicketId(expandedTicketId === t.id ? null : t.id)
                                                            }
                                                            onStageChange={(ticketId, code) =>
                                                                setStageModal({ open: true, ticketId, code })
                                                            }
                                                            onCreateInvoice={(ticket) => setActiveInvoiceTicket(ticket)}
                                                            onShowQr={(ticket) =>
                                                                setQrModal({
                                                                    open: true,
                                                                    ticketNumber: ticket.ticket_number,
                                                                    deviceName: `${ticket.device_brand} ${ticket.device_model}`,
                                                                })
                                                            }
                                                        />
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {activeTab === 'diagnostics' && (
                                        <div className="space-y-5 animate-fadeIn text-left">
                                            <div>
                                                <h2 className="font-headline-lg text-[26px] font-bold text-primary">Diagnostics Bench</h2>
                                                <p className="text-sm text-on-surface-variant">
                                                    Select a job sheet, log hardware diagnostics, and advance repair stages.
                                                </p>
                                            </div>

                                            <form
                                                onSubmit={handleDiagnosticsSubmit}
                                                className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant shadow-sm space-y-4 max-w-2xl"
                                            >
                                                <div>
                                                    <label className="text-xs font-bold text-outline uppercase block mb-1">
                                                        Select Active Ticket
                                                    </label>
                                                    <select
                                                        value={selectedDiagTicket?.id || ''}
                                                        onChange={(e) => {
                                                            const t = tickets.find((tk) => String(tk.id) === e.target.value) || null;
                                                            setSelectedDiagTicket(t);
                                                            setDiagNotes(t?.diagnostics_notes || '');
                                                            setRepairStatus(t?.status_code || 'diagnosing');
                                                        }}
                                                        className="w-full h-11 border border-outline-variant rounded-lg px-3 bg-surface text-sm"
                                                    >
                                                        <option value="">Choose a ticket...</option>
                                                        {tickets.map((t) => (
                                                            <option key={t.id} value={t.id}>
                                                                {t.ticket_number} — {t.device_brand} {t.device_model} ({t.status_name})
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>

                                                <div>
                                                    <label className="text-xs font-bold text-outline uppercase block mb-1">Target Stage</label>
                                                    <select
                                                        value={repairStatus}
                                                        onChange={(e) => setRepairStatus(e.target.value)}
                                                        className="w-full h-11 border border-outline-variant rounded-lg px-3 bg-surface text-sm"
                                                    >
                                                        {stages.map((st) => (
                                                            <option key={st.code} value={st.code}>{st.name}</option>
                                                        ))}
                                                    </select>
                                                </div>

                                                <div>
                                                    <label className="text-xs font-bold text-outline uppercase block mb-1">
                                                        Technical Diagnostics Notes
                                                    </label>
                                                    <textarea
                                                        rows={4}
                                                        value={diagNotes}
                                                        onChange={(e) => setDiagNotes(e.target.value)}
                                                        placeholder="Record board voltages, part defects, thermal test findings..."
                                                        className="w-full border border-outline-variant rounded-lg p-3 bg-surface text-sm"
                                                    />
                                                </div>

                                                <button
                                                    type="submit"
                                                    className="h-11 px-5 bg-primary text-on-primary rounded-lg font-bold text-sm inline-flex items-center gap-2 shadow"
                                                >
                                                    <Wrench className="w-4 h-4" />
                                                    <span>Save Diagnostic Log</span>
                                                </button>
                                            </form>
                                        </div>
                                    )}

                                    {activeTab === 'billing' && (
                                        <BillingTab
                                            invoices={invoices}
                                            onOpenManualModal={() => setShowManualInvoiceModal(true)}
                                            onPreviewInvoice={(inv) => setPreviewInvoice(inv)}
                                            onInvoicesUpdated={refetchAll}
                                        />
                                    )}
                                </>
                            )}
                        </>
                    )}
                </main>
            </div>

            <StageTransitionModal
                open={stageModal.open}
                onClose={() => setStageModal({ open: false, ticketId: null, code: '' })}
                stageCode={stageModal.code}
                stages={stages}
                onSubmit={handleStageSubmit}
            />
            <WalkinModal
                open={showWalkinModal}
                onClose={() => setShowWalkinModal(false)}
                onSubmit={handleCreateWalkin}
                customers={customers}
                branches={branches}
            />
            <CreateInvoiceModal
                open={!!activeInvoiceTicket}
                onClose={() => setActiveInvoiceTicket(null)}
                activeTicket={activeInvoiceTicket}
                defaultShopGstin={branches[0]?.gst_number || ''}
                inventory={inventory}
                onSubmit={handleCreateInvoice}
            />
            <ManualInvoiceModal
                open={showManualInvoiceModal}
                onClose={() => setShowManualInvoiceModal(false)}
                defaultShopGstin={branches[0]?.gst_number || ''}
                onSubmit={handleCreateInvoice}
            />
            <InvoicePrintView
                open={!!previewInvoice}
                onClose={() => setPreviewInvoice(null)}
                invoice={previewInvoice}
            />
            <QrSuccessModal
                open={qrModal.open}
                onClose={() => setQrModal({ open: false, ticketNumber: '', deviceName: '' })}
                ticketNumber={qrModal.ticketNumber}
                deviceName={qrModal.deviceName}
            />
        </div>
    );
}

import { useState } from 'react';
import toast from 'react-hot-toast';
import {
    addInventoryItem,
    createBranch,
    createInvoice,
    createTicket,
    updateJoinRequest,
    updateTechnician,
    updateTicket,
} from '../../services/api';
import { useShopOwnerData } from '../../hooks/useRepairData';
import { Navbar } from '../../components/layout/Navbar';
import { Sidebar } from '../../components/layout/Sidebar';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { ShopErpTab } from '../../components/shop/ShopErpTab';
import { InventoryTab } from '../../components/inventory/InventoryTab';
import { BillingTab } from '../../components/billing/BillingTab';
import { AnalyticsDashboard } from '../../components/analytics/AnalyticsDashboard';
import { AuditLogTab } from '../../components/analytics/AuditLogTab';
import { QrSuccessModal } from '../../components/tickets/QrSuccessModal';
import { StageTransitionModal } from '../../components/tickets/StageTransitionModal';
import { WalkinModal } from '../../components/tickets/WalkinModal';
import { CreateBranchModal } from '../../components/branches/CreateBranchModal';
import { CreateInvoiceModal } from '../../components/billing/CreateInvoiceModal';
import { ManualInvoiceModal } from '../../components/billing/ManualInvoiceModal';
import { AddInventoryModal } from '../../components/inventory/AddInventoryModal';
import { InvoicePrintView } from '../../components/billing/InvoicePrintView';

export default function ShopOwnerDashboard() {
    const {
        tickets,
        branches,
        stages,
        technicians,
        inventory,
        invoices,
        customers,
        joinRequests,
        isLoading,
        refreshAll,
    } = useShopOwnerData();

    const [activeTab, setActiveTab] = useState('erp');
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    // Stage notes modal
    const [stageModal, setStageModal] = useState({ open: false, ticketId: null, code: '' });

    // Feature modals
    const [showWalkinModal, setShowWalkinModal] = useState(false);
    const [showAddBranchModal, setShowAddBranchModal] = useState(false);
    const [showAddInventory, setShowAddInventory] = useState(false);
    const [showManualInvoiceModal, setShowManualInvoiceModal] = useState(false);

    // Ticket GST invoice modal
    const [activeInvoiceTicket, setActiveInvoiceTicket] = useState(null);

    // Print preview & QR success modals
    const [previewInvoice, setPreviewInvoice] = useState(null);
    const [qrModal, setQrModal] = useState({ open: false, ticketNumber: '', deviceName: '' });

    const defaultShopGstin = branches[0]?.gst_number || '';

    const handleStageSubmit = async (notes) => {
        if (!stageModal.ticketId || !stageModal.code) return;
        try {
            const stageObj = stages.find((s) => s.code === stageModal.code);
            const res = await updateTicket(stageModal.ticketId, {
                status_code: stageModal.code,
                stage_notes: notes || `Repair transitioned to ${stageObj?.name || 'next stage'}`,
            });
            toast.success('Pipeline stage updated!');
            const transitionedToReady = stageModal.code === 'ready';
            setStageModal({ open: false, ticketId: null, code: '' });
            refreshAll();
            if (transitionedToReady && !res.invoice) {
                setActiveInvoiceTicket(res);
            }
        } catch {
            toast.error('Failed to update milestone.');
        }
    };

    const handleAssignTechnician = async (ticketId, techId) => {
        try {
            await updateTicket(ticketId, { assigned_technician: techId === '' ? null : techId });
            toast.success('Technician assigned successfully.');
            refreshAll();
        } catch (err) {
            toast.error(err?.response?.data?.assigned_technician || 'Failed to assign technician.');
        }
    };

    const handleManageJoinRequest = async (requestId, statusValue) => {
        try {
            await updateJoinRequest(requestId, statusValue);
            toast.success(`Join request ${statusValue}!`);
            refreshAll();
        } catch {
            toast.error('Failed to update join request.');
        }
    };

    const handleToggleVerification = async (techId, currentStatus) => {
        try {
            await updateTechnician(techId, { is_verified: !currentStatus });
            toast.success('Technician verification updated.');
            refreshAll();
        } catch {
            toast.error('Failed to update technician verification.');
        }
    };

    const handleCreateBranch = async (data) => {
        try {
            await createBranch(data);
            toast.success('New branch registered!');
            setShowAddBranchModal(false);
            refreshAll();
        } catch {
            toast.error('Branch registration failed.');
        }
    };

    const handleCreateWalkin = async (data) => {
        try {
            const res = await createTicket({ ...data, device_serial: data.device_serial || 'N/A' });
            toast.success('Walk-in repair order created!');
            setShowWalkinModal(false);
            setQrModal({
                open: true,
                ticketNumber: res.ticket_number,
                deviceName: `${res.device_brand || data.device_brand} ${res.device_model || data.device_model}`,
            });
            refreshAll();
        } catch (err) {
            toast.error(err?.response?.data?.detail || 'Failed to register walk-in order.');
        }
    };

    const handleAddInventory = async (data) => {
        try {
            await addInventoryItem(data);
            toast.success('Spare part added to catalog.');
            setShowAddInventory(false);
            refreshAll();
        } catch (err) {
            toast.error(err?.response?.data?.detail || 'Failed registering spare part.');
        }
    };

    const handleCreateTicketInvoice = async (payload) => {
        try {
            const res = await createInvoice(payload);
            toast.success('GST invoice generated!');
            setActiveInvoiceTicket(null);
            setPreviewInvoice(res);
            refreshAll();
        } catch (err) {
            toast.error(err?.response?.data?.detail || 'Invoice generation failed.');
        }
    };

    const handleCreateManualInvoice = async (payload) => {
        try {
            const res = await createInvoice(payload);
            toast.success('Manual GST invoice generated!');
            setShowManualInvoiceModal(false);
            setPreviewInvoice(res);
            refreshAll();
        } catch (err) {
            toast.error(err?.response?.data?.detail || 'Manual invoice failed.');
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
                <main className="flex-1 p-margin-mobile md:p-margin-desktop overflow-y-auto max-w-6xl mx-auto w-full pb-16">
                    {isLoading ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <SkeletonCard />
                            <SkeletonCard />
                            <SkeletonCard />
                            <SkeletonCard />
                        </div>
                    ) : (
                        <>
                            {activeTab === 'erp' && (
                                <ShopErpTab
                                    branches={branches}
                                    tickets={tickets}
                                    stages={stages}
                                    technicians={technicians}
                                    inventory={inventory}
                                    joinRequests={joinRequests}
                                    onOpenWalkin={() => {
                                        if (branches.length === 0) {
                                            toast.error('Set up your shop branch first.');
                                            return;
                                        }
                                        setShowWalkinModal(true);
                                    }}
                                    onOpenAddBranch={() => setShowAddBranchModal(true)}
                                    onMoveStage={(ticketId, code) => setStageModal({ open: true, ticketId, code })}
                                    onAssignTechnician={handleAssignTechnician}
                                    onManageJoinRequest={handleManageJoinRequest}
                                    onToggleVerification={handleToggleVerification}
                                    onOpenInvoiceForTicket={(t) => setActiveInvoiceTicket(t)}
                                    onShowQr={(t) =>
                                        setQrModal({
                                            open: true,
                                            ticketNumber: t.ticket_number,
                                            deviceName: `${t.device_brand} ${t.device_model}`,
                                        })
                                    }
                                />
                            )}

                            {activeTab === 'inventory' && (
                                <InventoryTab
                                    inventory={inventory}
                                    onOpenAddModal={() => setShowAddInventory(true)}
                                    onInventoryUpdated={refreshAll}
                                />
                            )}

                            {activeTab === 'billing' && (
                                <BillingTab
                                    invoices={invoices}
                                    onOpenManualModal={() => setShowManualInvoiceModal(true)}
                                    onPreviewInvoice={(inv) => setPreviewInvoice(inv)}
                                    onInvoicesUpdated={refreshAll}
                                />
                            )}

                            {activeTab === 'analytics' && <AnalyticsDashboard />}

                            {activeTab === 'audit' && <AuditLogTab />}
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
            <CreateBranchModal
                open={showAddBranchModal}
                onClose={() => setShowAddBranchModal(false)}
                onSubmit={handleCreateBranch}
            />
            <CreateInvoiceModal
                open={!!activeInvoiceTicket}
                onClose={() => setActiveInvoiceTicket(null)}
                activeTicket={activeInvoiceTicket}
                defaultShopGstin={defaultShopGstin}
                inventory={inventory}
                onSubmit={handleCreateTicketInvoice}
            />
            <ManualInvoiceModal
                open={showManualInvoiceModal}
                onClose={() => setShowManualInvoiceModal(false)}
                defaultShopGstin={defaultShopGstin}
                onSubmit={handleCreateManualInvoice}
            />
            <AddInventoryModal
                open={showAddInventory}
                onClose={() => setShowAddInventory(false)}
                branches={branches}
                onSubmit={handleAddInventory}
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

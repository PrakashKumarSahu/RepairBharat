import { useState } from 'react';
import toast from 'react-hot-toast';
import { Compass, Wrench } from 'lucide-react';
import { useUserContext } from '../../services';
import { cancelTicket, createTicket, reviewTicket } from '../../services/api';
import { useCustomerData, useDevices } from '../../hooks/useRepairData';
import { Navbar } from '../../components/layout/Navbar';
import { Sidebar } from '../../components/layout/Sidebar';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { LocationControlPanel } from '../../components/branches/LocationControlPanel';
import { WorkshopsExplorerTab } from '../../components/branches/WorkshopsExplorerTab';
import { BookingModal } from '../../components/branches/BookingModal';
import { TicketCard } from '../../components/tickets/TicketCard';
import { ReviewModal } from '../../components/tickets/ReviewModal';
import { QrSuccessModal } from '../../components/tickets/QrSuccessModal';

export default function CustomerDashboard() {
    const { user } = useUserContext();
    const [activeTab, setActiveTab] = useState('repairs');
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [expandedTicketId, setExpandedTicketId] = useState(null);

    const [coords, setCoords] = useState({
        lat: 19.0760,
        lng: 72.8777,
        method: 'default',
        info: 'Default Initial Center (Mumbai Hub)',
    });
    const [repairType, setRepairType] = useState('');

    const { tickets, stages, branches, isLoading, refreshAll } = useCustomerData({
        coords: { lat: coords.lat, lng: coords.lng },
        repairType,
    });
    const { devices } = useDevices();

    const [selectedBranch, setSelectedBranch] = useState(null);
    const [showBookingModal, setShowBookingModal] = useState(false);
    const [reviewTargetTicket, setReviewTargetTicket] = useState(null);
    const [qrModal, setQrModal] = useState({ open: false, ticketNumber: '', deviceName: '' });

    const handleBookRepair = async (values) => {
        if (!selectedBranch) return;
        try {
            const payload = {
                ...values,
                branch: selectedBranch?.id,
                customer: user?.id,
                device_serial: values.device_serial || 'N/A',
            };
            const res = await createTicket(payload);
            toast.success('Repair booking confirmed!');
            setShowBookingModal(false);
            setQrModal({
                open: true,
                ticketNumber: res.ticket_number,
                deviceName: `${res.device_brand || values.device_brand} ${res.device_model || values.device_model}`,
            });
            refreshAll();
            setActiveTab('repairs');
        } catch (err) {
            toast.error(err?.response?.data?.detail || 'Booking failed. Try again.');
        }
    };

    const handleCancelTicket = async (ticket) => {
        if (!window.confirm(`Cancel repair booking ${ticket.ticket_number}?`)) return;
        try {
            await cancelTicket(ticket.id, 'Cancelled by customer');
            toast.success(`Ticket ${ticket.ticket_number} cancelled.`);
            refreshAll();
        } catch (err) {
            toast.error(err?.response?.data?.detail || 'Could not cancel booking.');
        }
    };

    const handleSubmitReview = async (ticket, values) => {
        try {
            await reviewTicket(ticket.id, values);
            toast.success('Thanks for your rating & review!');
            setReviewTargetTicket(null);
            refreshAll();
        } catch (err) {
            toast.error(err?.response?.data?.detail || 'Failed submitting review.');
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
                <main className="flex-1 p-margin-mobile md:p-margin-desktop overflow-y-auto max-w-5xl mx-auto space-y-5 w-full pb-24 md:pb-16">
                    {isLoading ? (
                        <div className="grid grid-cols-1 gap-4">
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
                                showStationSelector
                            />

                            {activeTab === 'repairs' && (
                                <div className="space-y-4 animate-fadeIn text-left">
                                    <div className="flex items-center justify-between flex-wrap gap-2">
                                        <div>
                                            <h2 className="font-headline-lg text-[26px] font-bold text-primary">My Repair Orders</h2>
                                            <p className="text-sm text-on-surface-variant">
                                                Real-time milestones, timelines &amp; QR tracking for your devices.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab('workshops')}
                                            className="h-10 px-4 bg-primary text-on-primary rounded-lg text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
                                        >
                                            <Compass className="w-4 h-4" /> Book New Repair
                                        </button>
                                    </div>

                                    {tickets.length === 0 ? (
                                        <EmptyState
                                            IconComponent={Wrench}
                                            message="No repair orders yet. Find a nearby certified workshop to book your first service."
                                            action={{ label: 'Explore Nearby Workshops', onClick: () => setActiveTab('workshops') }}
                                        />
                                    ) : (
                                        <div className="grid grid-cols-1 gap-4">
                                            {tickets.map((t) => (
                                                <TicketCard
                                                    key={t.id}
                                                    ticket={t}
                                                    stages={stages}
                                                    role="customer"
                                                    expanded={expandedTicketId === t.id}
                                                    onToggleExpand={() =>
                                                        setExpandedTicketId(expandedTicketId === t.id ? null : t.id)
                                                    }
                                                    onShowQr={(ticket) =>
                                                        setQrModal({
                                                            open: true,
                                                            ticketNumber: ticket.ticket_number,
                                                            deviceName: `${ticket.device_brand} ${ticket.device_model}`,
                                                        })
                                                    }
                                                    onCancelTicket={handleCancelTicket}
                                                    onReviewTicket={(ticket) => setReviewTargetTicket(ticket)}
                                                />
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {activeTab === 'workshops' && (
                                <WorkshopsExplorerTab
                                    branches={branches}
                                    selectedBranch={selectedBranch}
                                    onSelectBranch={setSelectedBranch}
                                    onBookBranch={(branch) => {
                                        setSelectedBranch(branch);
                                        setShowBookingModal(true);
                                    }}
                                    repairType={repairType}
                                    onRepairTypeChange={setRepairType}
                                />
                            )}
                        </>
                    )}
                </main>
            </div>

            <BookingModal
                open={showBookingModal && !!selectedBranch}
                onClose={() => setShowBookingModal(false)}
                selectedBranch={selectedBranch}
                savedDevices={devices}
                onSubmit={handleBookRepair}
            />
            <ReviewModal
                open={!!reviewTargetTicket}
                onClose={() => setReviewTargetTicket(null)}
                ticket={reviewTargetTicket}
                onSubmit={handleSubmitReview}
            />
            <QrSuccessModal
                open={qrModal.open}
                onClose={() => setQrModal({ open: false, ticketNumber: '', deviceName: '' })}
                ticketNumber={qrModal.ticketNumber}
                deviceName={qrModal.deviceName}
            />

            {/* Mobile bottom navigation */}
            <nav className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-surface border-t border-outline-variant shadow-[0_-2px_8px_rgba(0,0,0,0.08)] no-print">
                <div className="flex">
                    {[
                        { tab: 'repairs',   Icon: Wrench,  label: 'My Repairs' },
                        { tab: 'workshops', Icon: Compass, label: 'Workshops' },
                    ].map(({ tab, Icon, label }) => {
                        const active = activeTab === tab;
                        return (
                            <button
                                key={tab}
                                type="button"
                                onClick={() => setActiveTab(tab)}
                                className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 transition-colors ${
                                    active ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
                                }`}
                            >
                                {active && <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-primary rounded-full" />}
                                <Icon className="w-5 h-5" />
                                <span className="text-[10px] font-semibold">{label}</span>
                            </button>
                        );
                    })}
                </div>
            </nav>
        </div>
    );
}

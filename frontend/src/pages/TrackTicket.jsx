import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { format, isValid, parseISO } from 'date-fns';
import QRCode from 'react-qr-code';
import {
    AlertTriangle,
    ArrowRight,
    CheckCircle2,
    Clock,
    Info,
    LogIn,
    MapPin,
    Phone,
    ShieldCheck,
    Wrench,
} from 'lucide-react';
import { fetchPublicTicket } from '../services/api';

const STAGE_META = {
    received:         { label: 'Received & Logged',          color: '#3755c3', desc: 'Your device has been checked in at our workstation queue.' },
    diagnosing:       { label: 'Diagnostics Bench',          color: '#d97706', desc: 'Technicians are diagnosing hardware and circuitry.' },
    waiting_approval: { label: 'Awaiting Estimate Approval', color: '#ea580c', desc: 'Estimate is ready and awaiting customer approval.' },
    in_repair:        { label: 'Repair in Progress',         color: '#00288e', desc: 'Active repair and parts replacement are underway.' },
    testing:          { label: 'Quality Testing',            color: '#6f00ba', desc: 'Device is undergoing post-repair diagnostic verification.' },
    ready:            { label: 'Ready for Pickup',           color: '#006d30', desc: 'Service complete! Your device passed quality checks and is ready.' },
    delivered:        { label: 'Delivered & Settled',        color: '#444653', desc: 'Handed over to the customer. Case closed.' },
    cancelled:        { label: 'Cancelled',                  color: '#ba1a1a', desc: 'Repair order was cancelled.' },
};

function safeFormatDate(dateStr) {
    if (!dateStr) return 'N/A';
    try {
        const d = parseISO(dateStr);
        return isValid(d) ? format(d, 'dd MMM yyyy, hh:mm a') : 'N/A';
    } catch {
        return 'N/A';
    }
}

export default function TrackTicket() {
    const { ticketNumber } = useParams();

    const { data: ticket, isPending, isError } = useQuery({
        queryKey: ['public-track', ticketNumber],
        queryFn: () => fetchPublicTicket(ticketNumber),
        enabled: !!ticketNumber,
        refetchInterval: 8_000, // pauses automatically when tab is hidden
        retry: 1,
    });

    if (isPending) {
        return (
            <div className="min-h-screen bg-surface flex flex-col items-center justify-center p-6 text-center">
                <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                <p className="mt-4 font-bold text-sm text-outline animate-pulse">Pinpointing repair telemetry logs...</p>
            </div>
        );
    }

    if (isError || !ticket) {
        return (
            <div className="min-h-screen bg-surface flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto">
                <AlertTriangle className="w-14 h-14 text-error mb-3" />
                <h2 className="text-xl font-bold text-on-surface">Ticket Not Found</h2>
                <p className="text-xs text-outline font-semibold mt-2 leading-relaxed">
                    Ticket &quot;{ticketNumber}&quot; could not be retrieved. Verify your ticket code or contact the workshop.
                </p>
                <div className="pt-6 w-full flex gap-2">
                    <Link
                        to="/login"
                        className="flex-1 h-11 bg-primary text-on-primary rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 shadow"
                    >
                        <LogIn className="w-4 h-4" />
                        <span>Login Portal</span>
                    </Link>
                </div>
            </div>
        );
    }

    const statusInfo = STAGE_META[ticket.status_code] || {
        label: ticket.status_name || ticket.status_code || 'Registered',
        color: ticket.status_color || '#3755c3',
        desc: 'Workstation queue status updated.',
    };
    const trackingUrl = typeof window !== 'undefined' ? `${window.location.origin}/track/${ticket.ticket_number}` : '';

    return (
        <div className="min-h-screen bg-surface text-on-background py-8 px-4 md:px-margin-desktop text-left">
            <div className="max-w-4xl mx-auto space-y-6">
                {/* Header */}
                <div className="flex justify-between items-center border-b border-outline-variant pb-4">
                    <div className="flex items-center gap-2">
                        <Wrench className="w-6 h-6 text-primary" />
                        <h1 className="font-extrabold text-xl text-primary tracking-tight">RepairBharat</h1>
                        <span className="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                            Live Tracker
                        </span>
                    </div>
                    <Link to="/login" className="text-xs font-bold text-primary hover:underline flex items-center gap-1">
                        <span>Portal Login</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Main card + timeline */}
                    <div className="md:col-span-2 space-y-6">
                        <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant shadow-sm space-y-4">
                            <div className="flex justify-between items-start flex-wrap gap-2">
                                <div>
                                    <span className="text-[10px] font-bold text-outline uppercase tracking-wider">
                                        Hardware Repair Order
                                    </span>
                                    <h2 className="text-2xl font-extrabold text-on-surface mt-0.5">
                                        {ticket.device_brand} {ticket.device_model}
                                    </h2>
                                    <p className="text-xs text-outline font-bold mt-1">
                                        Ticket: <span className="font-mono text-primary">{ticket.ticket_number}</span>
                                    </p>
                                </div>
                                <span
                                    style={{
                                        color: statusInfo.color,
                                        borderColor: statusInfo.color,
                                        backgroundColor: `${statusInfo.color}15`,
                                    }}
                                    className="px-3 py-1 rounded-full font-bold text-xs border uppercase tracking-wider flex items-center gap-1.5"
                                >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {statusInfo.label}
                                </span>
                            </div>

                            <div className="bg-surface p-4 rounded-xl border border-outline-variant/60 space-y-1.5">
                                <h3 className="font-bold text-xs text-primary uppercase tracking-wider flex items-center gap-1">
                                    <Info className="w-3.5 h-3.5" /> Issue &amp; Current Stage
                                </h3>
                                <p className="text-sm font-medium text-on-surface">{ticket.issue_reported}</p>
                                <p className="text-xs text-on-surface-variant">{statusInfo.desc}</p>
                            </div>
                        </div>

                        {/* Timeline */}
                        <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant shadow-sm">
                            <h3 className="font-bold text-base text-primary mb-4 flex items-center gap-2">
                                <Clock className="w-4 h-4" /> Service Milestones
                            </h3>
                            <div className="space-y-4">
                                {(ticket.history || []).map((h) => (
                                    <div key={h.id} className="flex gap-3 items-start">
                                        <span
                                            className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                                            style={{ backgroundColor: h.stage_color || '#3755c3' }}
                                        />
                                        <div className="flex-1 bg-surface p-3 rounded-xl border border-outline-variant/50">
                                            <div className="flex justify-between items-center flex-wrap gap-2">
                                                <span className="font-bold text-sm text-on-surface">{h.stage_name}</span>
                                                <span className="text-[11px] text-outline">{safeFormatDate(h.created_at)}</span>
                                            </div>
                                            {h.notes && <p className="text-xs text-on-surface-variant mt-1">{h.notes}</p>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Right sidebar: QR + Shop Details */}
                    <div className="space-y-4">
                        <div className="bg-surface-container-lowest p-5 rounded-2xl border border-outline-variant shadow-sm flex flex-col items-center text-center">
                            <div className="bg-white p-3 rounded-xl border border-outline-variant">
                                <QRCode value={trackingUrl} size={140} level="M" />
                            </div>
                            <p className="text-xs font-semibold text-on-surface-variant mt-3">
                                Scan to open this live tracker on any device
                            </p>
                        </div>

                        <div className="bg-surface-container-lowest p-5 rounded-2xl border border-outline-variant shadow-sm space-y-2.5 text-xs">
                            <h4 className="font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
                                <ShieldCheck className="w-4 h-4" /> Servicing Workshop
                            </h4>
                            <p className="font-bold text-sm text-on-surface">{ticket.branch_name || 'Authorized Workshop'}</p>
                            {ticket.branch_address && (
                                <p className="text-on-surface-variant flex items-start gap-1.5">
                                    <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-outline" />
                                    <span>{ticket.branch_address}{ticket.branch_city ? `, ${ticket.branch_city}` : ''}</span>
                                </p>
                            )}
                            {ticket.branch_phone && (
                                <a
                                    href={`tel:${ticket.branch_phone}`}
                                    className="inline-flex items-center gap-1.5 text-primary font-bold hover:underline pt-1"
                                >
                                    <Phone className="w-3.5 h-3.5" />
                                    {ticket.branch_phone}
                                </a>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

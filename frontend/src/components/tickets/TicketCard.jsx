import { format, isValid, parseISO } from 'date-fns';
import { ChevronDown, ChevronUp, QrCode, Receipt, Star, XCircle } from 'lucide-react';
import { getStatusLabelAndColor, formatRupee } from '../../utils/status';
import { StatusBadge } from '../ui/StatusBadge';

const PRIORITY_STYLES = {
    high:   'bg-red-50 text-red-700',
    medium: 'bg-yellow-50 text-yellow-700',
    low:    'bg-green-50 text-green-700',
};

function safeFormat(dateStr, fmt) {
    if (!dateStr) return '';
    try {
        const d = parseISO(dateStr);
        return isValid(d) ? format(d, fmt) : '';
    } catch {
        return '';
    }
}

/**
 * TicketCard — unified expandable ticket card for Customer, Technician & Shop Owner views.
 */
export function TicketCard({
    ticket,
    stages = [],
    onStageChange,
    onCreateInvoice,
    onShowQr,
    onCancelTicket,
    onReviewTicket,
    expanded,
    onToggleExpand,
    role,
}) {
    const { label: statusLabel, color: statusColor } = getStatusLabelAndColor(ticket.status_code, stages);
    const isShopOrTech = role === 'shop_owner' || role === 'technician';
    const isCustomer = role === 'customer';
    const canInvoice = isShopOrTech && !ticket.invoice && ticket.status_code !== 'cancelled';
    const canCancel = isCustomer && ['received', 'diagnosing', 'waiting_approval'].includes(ticket.status_code);
    const canReview = isCustomer && ['ready', 'delivered'].includes(ticket.status_code) && !ticket.review;

    return (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden shadow-sm">
            {/* Summary Row */}
            <button
                className="w-full text-left p-4 flex items-start justify-between gap-3 hover:bg-surface-container/40 transition-colors"
                onClick={onToggleExpand}
                type="button"
            >
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="font-mono text-xs font-bold text-primary">{ticket.ticket_number}</span>
                        <StatusBadge label={statusLabel} color={statusColor} />
                        {ticket.priority && (
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize ${PRIORITY_STYLES[ticket.priority] ?? ''}`}>
                                {ticket.priority}
                            </span>
                        )}
                        {ticket.review && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-500" /> {ticket.review.rating}/5
                            </span>
                        )}
                    </div>
                    <p className="font-semibold text-sm text-on-surface truncate">
                        {ticket.device_brand} {ticket.device_model}
                    </p>
                    <p className="text-xs text-on-surface-variant truncate">{ticket.issue_reported}</p>
                    {isShopOrTech ? (
                        <p className="text-xs text-outline mt-0.5">
                            {ticket.customer_username}
                            {ticket.customer_phone ? ` · ${ticket.customer_phone}` : ''}
                        </p>
                    ) : (
                        <p className="text-xs text-outline mt-0.5">{ticket.branch_name}</p>
                    )}
                </div>

                <div className="shrink-0 flex flex-col items-end gap-1">
                    <span className="text-[10px] text-outline">{safeFormat(ticket.created_at, 'dd MMM yyyy')}</span>
                    {expanded ? <ChevronUp className="w-4 h-4 text-outline" /> : <ChevronDown className="w-4 h-4 text-outline" />}
                </div>
            </button>

            {/* Expanded Details */}
            {expanded && (
                <div className="border-t border-outline-variant px-4 pb-4 pt-3 space-y-4">
                    <div className="flex flex-wrap gap-4 text-xs text-on-surface-variant">
                        <span>Est: <strong className="text-on-surface">{formatRupee(ticket.estimated_cost)}</strong></span>
                        <span>Advance: <strong className="text-on-surface">{formatRupee(ticket.advance_paid)}</strong></span>
                        {ticket.technician_name && ticket.technician_name !== 'Not Assigned' && (
                            <span>Tech: <strong className="text-on-surface">{ticket.technician_name}</strong></span>
                        )}
                        {ticket.branch_name && (
                            <span>Branch: <strong className="text-on-surface">{ticket.branch_name}</strong></span>
                        )}
                    </div>

                    {ticket.diagnostics_notes && (
                        <div className="bg-surface-container p-3 rounded-lg text-xs text-on-surface border border-outline-variant">
                            <strong className="text-primary block mb-0.5">Technician Diagnostics Note</strong>
                            {ticket.diagnostics_notes}
                        </div>
                    )}

                    {/* Timeline */}
                    {ticket.history?.length > 0 && (
                        <div className="space-y-2">
                            <p className="text-[10px] font-bold text-outline uppercase tracking-wider">Repair Timeline</p>
                            {ticket.history.slice(0, 6).map((h) => (
                                <div key={h.id} className="flex gap-2.5 text-xs">
                                    <span
                                        className="w-2 h-2 rounded-full shrink-0 mt-1.5"
                                        style={{ backgroundColor: h.stage_color || '#3755c3' }}
                                    />
                                    <div>
                                        <span className="font-semibold text-on-surface">{h.stage_name}</span>
                                        {h.notes && <span className="text-on-surface-variant"> — {h.notes}</span>}
                                        <span className="block text-outline text-[10px] mt-0.5">
                                            {safeFormat(h.created_at, 'dd MMM, hh:mm a')}
                                            {h.updated_by_username ? ` by ${h.updated_by_username}` : ''}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Action Bar */}
                    <div className="flex flex-wrap gap-2 pt-1">
                        {onShowQr && (
                            <button
                                type="button"
                                onClick={() => onShowQr(ticket)}
                                className="h-8 px-3 text-xs font-semibold border border-outline-variant text-primary rounded-lg hover:bg-surface-container inline-flex items-center gap-1"
                            >
                                <QrCode className="w-3.5 h-3.5" /> QR Tracker
                            </button>
                        )}
                        {canCancel && onCancelTicket && (
                            <button
                                type="button"
                                onClick={() => onCancelTicket(ticket)}
                                className="h-8 px-3 text-xs font-semibold border border-error/40 text-error rounded-lg hover:bg-error-container/30 inline-flex items-center gap-1"
                            >
                                <XCircle className="w-3.5 h-3.5" /> Cancel Booking
                            </button>
                        )}
                        {canReview && onReviewTicket && (
                            <button
                                type="button"
                                onClick={() => onReviewTicket(ticket)}
                                className="h-8 px-3 text-xs font-semibold bg-amber-500 text-white rounded-lg shadow inline-flex items-center gap-1 hover:bg-amber-600"
                            >
                                <Star className="w-3.5 h-3.5" /> Rate Service
                            </button>
                        )}
                        {isShopOrTech && onStageChange && stages
                            .filter((s) => s.code !== ticket.status_code && !['delivered', 'cancelled'].includes(s.code))
                            .map((s) => (
                                <button
                                    key={s.code}
                                    type="button"
                                    onClick={() => onStageChange(ticket.id, s.code)}
                                    className="h-8 px-3 text-xs font-semibold border border-outline-variant text-on-surface rounded-lg hover:bg-surface-container transition-colors"
                                >
                                    → {s.name}
                                </button>
                            ))}
                        {canInvoice && onCreateInvoice && (
                            <button
                                type="button"
                                onClick={() => onCreateInvoice(ticket)}
                                className="h-8 px-3 text-xs font-semibold bg-secondary text-on-secondary rounded-lg shadow inline-flex items-center gap-1 active:scale-95 transition-all"
                            >
                                <Receipt className="w-3.5 h-3.5" /> Create Invoice
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

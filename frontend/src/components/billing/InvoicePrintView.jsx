import { format, isValid, parseISO } from 'date-fns';
import { Printer, Wrench } from 'lucide-react';
import Modal from '../ui/Modal';
import { formatRupee } from '../../utils/status';

function parseManualPayload(raw) {
    if (!raw) return { customerName: '', customerPhone: '', items: [] };
    try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (Array.isArray(parsed)) {
            return { customerName: '', customerPhone: '', items: parsed };
        }
        if (parsed && typeof parsed === 'object') {
            return {
                customerName: parsed.customer_name || '',
                customerPhone: parsed.customer_phone || '',
                items: Array.isArray(parsed.items) ? parsed.items : [],
            };
        }
    } catch {
        // fallback below
    }
    return { customerName: '', customerPhone: '', items: [] };
}

export function InvoicePrintView({ open, onClose, invoice }) {
    if (!open || !invoice) return null;

    const formatDate = (dateStr) => {
        if (!dateStr) return 'N/A';
        try {
            const d = parseISO(dateStr);
            return isValid(d) ? format(d, 'dd MMMM yyyy') : 'N/A';
        } catch {
            return 'N/A';
        }
    };

    const { customerName, customerPhone, items } = parseManualPayload(invoice.manual_items);
    const hasIgst = parseFloat(invoice.igst || 0) > 0;

    return (
        <Modal open={open} onClose={onClose} title="Invoice Preview" maxWidth="max-w-2xl">
            <div id="invoice-print-area" className="space-y-5 text-sm text-on-surface">
                {/* Header */}
                <div className="flex justify-between items-start border-b border-outline-variant pb-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <Wrench className="w-6 h-6 text-primary" />
                            <h2 className="font-headline-lg text-2xl font-bold text-primary">
                                {invoice.branch_name || 'RepairBharat'}
                            </h2>
                        </div>
                        <p className="text-[11px] text-outline font-semibold mt-1">B2B GST Compliant Tax Invoice</p>
                        {invoice.shop_gstin && (
                            <p className="text-[11px] font-mono text-outline">Shop GSTIN: {invoice.shop_gstin}</p>
                        )}
                    </div>
                    <div className="text-right">
                        <p className="font-bold text-on-surface text-lg">{invoice.invoice_number}</p>
                        <p className="text-[11px] text-outline font-semibold">Date: {formatDate(invoice.created_at)}</p>
                        {invoice.ticket_number && invoice.ticket_number !== 'N/A' && (
                            <p className="text-[11px] text-outline font-mono">Ticket: {invoice.ticket_number}</p>
                        )}
                    </div>
                </div>

                {/* Billing Details */}
                <div className="grid grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1">
                        <span className="font-bold text-outline uppercase tracking-wider block">Bill To</span>
                        {customerName && <p className="font-bold text-on-surface">{customerName}</p>}
                        {customerPhone && <p className="text-on-surface-variant">{customerPhone}</p>}
                        <p className="font-semibold text-on-surface">{invoice.billing_address || 'Walk-in Customer'}</p>
                        {invoice.customer_gstin && (
                            <p className="font-mono text-outline">GSTIN: {invoice.customer_gstin}</p>
                        )}
                    </div>
                    <div className="space-y-1 text-right">
                        <span className="font-bold text-outline uppercase tracking-wider block">Payment</span>
                        <p className="font-semibold text-on-surface uppercase">{invoice.payment_method || 'N/A'}</p>
                        <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                invoice.payment_status === 'paid'
                                    ? 'bg-secondary-container text-on-secondary-container'
                                    : 'bg-error-container text-on-error-container'
                            }`}
                        >
                            {invoice.payment_status || 'Pending'}
                        </span>
                    </div>
                </div>

                {/* Charges Table */}
                <div className="border border-outline-variant rounded-xl overflow-hidden">
                    <table className="w-full text-sm border-collapse">
                        <thead>
                            <tr className="bg-surface-container border-b border-outline-variant font-bold text-outline text-[11px] uppercase">
                                <th className="p-3 text-left">Description</th>
                                <th className="p-3 text-right">Qty</th>
                                <th className="p-3 text-right">Amount (₹)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {parseFloat(invoice.labor_charges || 0) > 0 && (
                                <tr className="border-b border-surface-container">
                                    <td className="p-3 font-semibold">Labour & Service Charges</td>
                                    <td className="p-3 text-right text-outline">1</td>
                                    <td className="p-3 text-right font-medium">{formatRupee(invoice.labor_charges)}</td>
                                </tr>
                            )}
                            {items.map((item, i) => (
                                <tr key={i} className="border-b border-surface-container">
                                    <td className="p-3 font-semibold">
                                        {item.name || 'Spare Part'}
                                        {item.hsn ? <span className="ml-2 text-[10px] text-outline font-mono">HSN {item.hsn}</span> : null}
                                    </td>
                                    <td className="p-3 text-right text-outline">{item.qty || item.quantity || 1}</td>
                                    <td className="p-3 text-right font-medium">
                                        {formatRupee(parseFloat(item.price || 0) * parseInt(item.qty || item.quantity || 1, 10))}
                                    </td>
                                </tr>
                            ))}
                            {hasIgst ? (
                                <tr className="border-b border-surface-container">
                                    <td colSpan={2} className="p-3 text-outline font-semibold">IGST (Inter-State)</td>
                                    <td className="p-3 text-right text-outline font-medium">{formatRupee(invoice.igst)}</td>
                                </tr>
                            ) : (
                                <>
                                    <tr className="border-b border-surface-container">
                                        <td colSpan={2} className="p-3 text-outline font-semibold">CGST</td>
                                        <td className="p-3 text-right text-outline font-medium">{formatRupee(invoice.cgst)}</td>
                                    </tr>
                                    <tr className="border-b border-surface-container">
                                        <td colSpan={2} className="p-3 text-outline font-semibold">SGST</td>
                                        <td className="p-3 text-right text-outline font-medium">{formatRupee(invoice.sgst)}</td>
                                    </tr>
                                </>
                            )}
                            <tr className="bg-primary/5">
                                <td colSpan={2} className="p-3 font-extrabold text-primary text-base">Grand Total</td>
                                <td className="p-3 text-right font-extrabold text-primary text-lg">{formatRupee(invoice.grand_total)}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                {/* Footer Note */}
                <p className="text-[10px] text-outline text-center font-semibold border-t border-outline-variant pt-3">
                    This is a computer-generated GST invoice powered by RepairBharat.
                </p>

                {/* Actions — hidden when printing */}
                <div className="flex gap-3 pt-2 no-print">
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="flex-1 h-11 bg-primary text-on-primary rounded-lg font-bold flex items-center justify-center gap-2 text-sm shadow active:scale-95 transition-transform"
                    >
                        <Printer className="w-4 h-4" />
                        <span>Print Invoice</span>
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-11 px-5 bg-surface border border-outline-variant rounded-lg font-bold text-on-surface text-sm hover:bg-surface-container transition-colors"
                    >
                        Close
                    </button>
                </div>
            </div>
        </Modal>
    );
}

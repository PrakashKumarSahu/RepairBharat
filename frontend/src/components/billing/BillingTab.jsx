import { useCallback, useMemo } from 'react';
import { createColumnHelper } from '@tanstack/react-table';
import { format, isValid, parseISO } from 'date-fns';
import { CheckCircle2, Download, Plus, Printer, Receipt } from 'lucide-react';
import toast from 'react-hot-toast';
import { DataTable } from '../ui/DataTable';
import { downloadCsv, markInvoicePaid } from '../../services/api';
import { formatRupee } from '../../utils/status';

const colHelper = createColumnHelper();

function safeFormatDate(dateStr) {
    if (!dateStr) return '—';
    try {
        const d = parseISO(dateStr);
        return isValid(d) ? format(d, 'dd MMM yyyy') : '—';
    } catch {
        return '—';
    }
}

/**
 * BillingTab — shared GST billing ledger & invoice actions for Shop Owner & Technician dashboards.
 */
export function BillingTab({ invoices = [], onOpenManualModal, onPreviewInvoice, onInvoicesUpdated }) {
    const handleMarkPaid = useCallback(async (inv) => {
        try {
            await markInvoicePaid(inv.id, inv.payment_method || 'upi');
            toast.success(`Invoice ${inv.invoice_number} marked PAID!`);
            onInvoicesUpdated?.();
        } catch (err) {
            toast.error(err?.response?.data?.detail || 'Failed updating invoice status');
        }
    }, [onInvoicesUpdated]);

    const handleExportCsv = async () => {
        try {
            await downloadCsv('/api/billing/export/', 'repairbharat_gst_invoices.csv');
            toast.success('CSV exported');
        } catch {
            toast.error('Export failed');
        }
    };

    const columns = useMemo(
        () => [
            colHelper.accessor('invoice_number', {
                header: 'Invoice #',
                cell: (info) => (
                    <div>
                        <span className="font-mono font-bold text-primary text-xs">{info.getValue()}</span>
                        <span className="block text-[10px] text-outline">{safeFormatDate(info.row.original.created_at)}</span>
                    </div>
                ),
            }),
            colHelper.accessor('ticket_number', {
                header: 'Ticket / Source',
                cell: (info) => (
                    <div>
                        <span className="font-semibold text-xs text-on-surface">{info.getValue()}</span>
                        <span className="block text-[10px] text-outline">{info.row.original.device}</span>
                    </div>
                ),
            }),
            colHelper.accessor('labor_charges', {
                header: 'Labor',
                cell: (info) => <span className="text-xs text-on-surface-variant">{formatRupee(info.getValue())}</span>,
            }),
            colHelper.accessor('grand_total', {
                header: 'Grand Total',
                cell: (info) => <span className="font-extrabold text-primary text-xs">{formatRupee(info.getValue())}</span>,
            }),
            colHelper.accessor('payment_status', {
                header: 'Status',
                cell: (info) => {
                    const paid = info.getValue() === 'paid';
                    return (
                        <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                paid
                                    ? 'bg-secondary-container text-on-secondary-container'
                                    : 'bg-error-container text-on-error-container'
                            }`}
                        >
                            {info.getValue()}
                        </span>
                    );
                },
            }),
            colHelper.display({
                id: 'actions',
                header: 'Actions',
                cell: ({ row }) => {
                    const inv = row.original;
                    return (
                        <div className="flex items-center gap-1.5">
                            {inv.payment_status !== 'paid' && (
                                <button
                                    type="button"
                                    onClick={() => handleMarkPaid(inv)}
                                    className="px-2.5 py-1 bg-success text-on-success rounded-lg text-[11px] font-bold inline-flex items-center gap-1 hover:opacity-90 active:scale-95 transition-all"
                                >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Mark Paid</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => onPreviewInvoice(inv)}
                                className="px-2.5 py-1 bg-primary text-on-primary rounded-lg text-[11px] font-bold inline-flex items-center gap-1 hover:bg-primary-container active:scale-95 transition-all"
                            >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Print PDF</span>
                            </button>
                        </div>
                    );
                },
            }),
        ],
        [onPreviewInvoice, handleMarkPaid]
    );

    return (
        <div className="space-y-4 animate-fadeIn text-left">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="font-headline-lg text-[26px] font-bold text-primary">GST Billing &amp; Invoices</h2>
                    <p className="text-sm text-on-surface-variant">
                        B2B tax compliance ledger with CGST/SGST &amp; inter-state IGST calculation.
                    </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        type="button"
                        onClick={handleExportCsv}
                        className="h-10 px-3.5 border border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary rounded-lg font-bold text-xs inline-flex items-center gap-1.5"
                    >
                        <Download className="w-4 h-4" />
                        <span>Export CSV</span>
                    </button>
                    <button
                        type="button"
                        onClick={onOpenManualModal}
                        className="h-10 px-4 bg-primary text-on-primary hover:bg-primary-container rounded-lg font-bold text-xs inline-flex items-center gap-1.5 shadow active:scale-95 transition-all"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Manual GST Invoice</span>
                    </button>
                </div>
            </div>

            <DataTable
                data={invoices}
                columns={columns}
                searchPlaceholder="Search invoice #, ticket, billing address, GSTIN..."
                emptyMessage="No GST invoices generated yet."
                emptyIcon={Receipt}
            />
        </div>
    );
}

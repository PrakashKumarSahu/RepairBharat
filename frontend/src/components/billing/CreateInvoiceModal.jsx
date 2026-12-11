import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Receipt, ShieldCheck } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { formatRupee } from '../../utils/status';

const schema = z.object({
    labor_charges: z.coerce.number().min(0).default(0),
    shop_gstin: z.string().optional().default(''),
    customer_gstin: z.string().optional().default(''),
    billing_address: z.string().min(2, 'Customer billing address is required'),
    payment_method: z.enum(['upi', 'cash', 'card', 'net_banking']).default('upi'),
    payment_status: z.enum(['unpaid', 'paid']).default('unpaid'),
    spares: z.array(z.number()).default([]),
});

/**
 * CreateInvoiceModal — GST-compliant invoice for a completed repair ticket.
 */
export function CreateInvoiceModal({
    open,
    onClose,
    activeTicket,
    defaultShopGstin = '',
    inventory = [],
    onSubmit,
}) {
    const {
        register,
        control,
        setValue,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting },
    } = useForm({
        resolver: zodResolver(schema),
        defaultValues: {
            labor_charges: 0,
            shop_gstin: defaultShopGstin,
            customer_gstin: '',
            billing_address: '',
            payment_method: 'upi',
            payment_status: 'unpaid',
            spares: [],
        },
    });

    useEffect(() => {
        if (open && activeTicket) {
            reset({
                labor_charges: Number(activeTicket.estimated_cost || 0),
                shop_gstin: defaultShopGstin || '',
                customer_gstin: '',
                billing_address: `${activeTicket.customer_username || 'Client'} (${activeTicket.customer_phone || 'N/A'})`,
                payment_method: 'upi',
                payment_status: 'unpaid',
                spares: [],
            });
        }
    }, [open, activeTicket, defaultShopGstin, reset]);

    const watchedLabor = useWatch({ control, name: 'labor_charges' });
    const selectedSpares = useWatch({ control, name: 'spares' }) || [];
    if (!activeTicket) return null;

    const laborCharges = Number(watchedLabor || 0);
    const spareItems = inventory.filter((i) => selectedSpares.includes(i.id));
    const spareTotal = spareItems.reduce((sum, i) => sum + parseFloat(i.selling_price || 0), 0);
    const spareGst = spareItems.reduce(
        (sum, i) => sum + parseFloat(i.selling_price || 0) * (parseFloat(i.gst_rate || 18) / 100),
        0
    );
    const subtotal = laborCharges + spareTotal;
    const totalGst = laborCharges * 0.18 + spareGst;
    const grandTotal = subtotal + totalGst;

    const toggleSpare = (id, checked) => {
        setValue(
            'spares',
            checked ? [...selectedSpares, id] : selectedSpares.filter((s) => s !== id)
        );
    };

    const onValid = async (values) => {
        await onSubmit({
            ticket: activeTicket.id,
            labor_charges: Number(values.labor_charges).toFixed(2),
            spares_used: (values.spares || []).map((id) => ({ id, quantity: 1 })),
            shop_gstin: values.shop_gstin || defaultShopGstin || '',
            customer_gstin: values.customer_gstin || '',
            billing_address: values.billing_address,
            payment_method: values.payment_method,
            payment_status: values.payment_status,
        });
    };

    const inputCls =
        'w-full h-11 border border-outline-variant rounded-lg text-sm px-3 bg-surface focus:outline-none focus:ring-2 focus:ring-primary';

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={
                <span className="flex items-center gap-2">
                    <Receipt className="w-5 h-5" />
                    <span>Compile GST Invoice</span>
                </span>
            }
        >
            <form onSubmit={handleSubmit(onValid)} className="space-y-4">
                <div>
                    <span className="text-[11px] font-bold text-outline uppercase block mb-0.5">Hardware Particulars</span>
                    <p className="font-bold text-sm text-on-surface">
                        {activeTicket.device_brand} {activeTicket.device_model} ({activeTicket.ticket_number})
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Labor Charges (₹) *</label>
                        <input {...register('labor_charges')} type="number" step="0.01" className={`${inputCls} font-bold text-primary`} />
                    </div>
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Method</label>
                        <select {...register('payment_method')} className={inputCls}>
                            <option value="upi">UPI</option>
                            <option value="cash">Cash</option>
                            <option value="card">Card</option>
                            <option value="net_banking">Net Banking</option>
                        </select>
                    </div>
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Status</label>
                        <select {...register('payment_status')} className={inputCls}>
                            <option value="unpaid">Unpaid</option>
                            <option value="paid">Paid</option>
                        </select>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Shop GSTIN</label>
                        <input {...register('shop_gstin')} placeholder="Optional" className={inputCls} />
                    </div>
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Customer GSTIN</label>
                        <input {...register('customer_gstin')} placeholder="Optional (B2B)" className={inputCls} />
                    </div>
                </div>

                <div>
                    <label className="text-xs font-bold text-outline uppercase">Customer Billing Address *</label>
                    <textarea
                        {...register('billing_address')}
                        rows={2}
                        className="w-full border border-outline-variant rounded-lg text-sm p-3 bg-surface focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    {errors.billing_address && <p className="text-xs text-error mt-1">{errors.billing_address.message}</p>}
                </div>

                {/* Spare selection */}
                <div>
                    <label className="text-xs font-bold text-outline uppercase block mb-1">Spares Consumed</label>
                    <div className="max-h-[120px] overflow-y-auto border border-outline-variant rounded-lg p-2 space-y-1 bg-surface">
                        {inventory.length === 0 ? (
                            <p className="text-xs text-outline text-center py-2">No spares in catalog.</p>
                        ) : (
                            inventory.map((item) => (
                                <label
                                    key={item.id}
                                    className="flex items-center gap-2 text-xs py-1 border-b border-surface-container last:border-b-0 cursor-pointer"
                                >
                                    <input
                                        type="checkbox"
                                        disabled={item.stock_level < 1}
                                        checked={selectedSpares.includes(item.id)}
                                        onChange={(e) => toggleSpare(item.id, e.target.checked)}
                                    />
                                    <span className="flex-1 text-on-surface-variant">
                                        {item.name} (Stock: {item.stock_level})
                                    </span>
                                    <span className="text-primary font-bold">{formatRupee(item.selling_price)}</span>
                                </label>
                            ))
                        )}
                    </div>
                </div>

                <div className="bg-surface-container p-4 rounded-xl border border-outline-variant text-xs font-bold space-y-1.5">
                    <div className="flex justify-between">
                        <span className="text-on-surface-variant font-medium">Subtotal (Labor + Spares):</span>
                        <span>{formatRupee(subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-outline">
                        <span className="font-medium">Estimated GST (CGST+SGST / IGST):</span>
                        <span>{formatRupee(totalGst)}</span>
                    </div>
                    <div className="flex justify-between text-sm text-primary border-t border-outline-variant pt-1.5">
                        <span>Total Payable:</span>
                        <span>{formatRupee(grandTotal)}</span>
                    </div>
                </div>

                <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-11 bg-secondary text-on-secondary rounded-lg font-bold active:scale-95 transition-transform flex items-center justify-center gap-2 text-sm shadow disabled:opacity-50"
                >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{isSubmitting ? 'Compiling...' : 'Register Compliant Invoice'}</span>
                </button>
            </form>
        </Modal>
    );
}

import { useEffect } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Receipt, Trash2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { formatRupee } from '../../utils/status';

const itemSchema = z.object({
    name: z.string().min(1, 'Item name required'),
    hsn: z.string().optional().default('8517'),
    price: z.coerce.number().min(0),
    qty: z.coerce.number().int().min(1),
    gst_rate: z.coerce.number().min(0).max(28),
});

const schema = z.object({
    customer_name: z.string().min(1, 'Customer name required'),
    customer_phone: z.string().optional().default(''),
    billing_address: z.string().min(2, 'Billing address required'),
    shop_gstin: z.string().optional().default(''),
    customer_gstin: z.string().optional().default(''),
    labor_charges: z.coerce.number().min(0).default(0),
    payment_method: z.enum(['upi', 'cash', 'card', 'net_banking']),
    payment_status: z.enum(['paid', 'unpaid']),
    items: z.array(itemSchema).default([]),
});

/**
 * ManualInvoiceModal — standalone B2B GST invoice builder shared across Shop Owner & Technician dashboards.
 */
export function ManualInvoiceModal({ open, onClose, defaultShopGstin = '', onSubmit }) {
    const {
        register,
        control,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting },
    } = useForm({
        resolver: zodResolver(schema),
        defaultValues: {
            customer_name: '',
            customer_phone: '',
            billing_address: '',
            shop_gstin: defaultShopGstin,
            customer_gstin: '',
            labor_charges: 0,
            payment_method: 'upi',
            payment_status: 'paid',
            items: [],
        },
    });

    const { fields, append, remove } = useFieldArray({ control, name: 'items' });

    useEffect(() => {
        if (!open) {
            reset({
                customer_name: '',
                customer_phone: '',
                billing_address: '',
                shop_gstin: defaultShopGstin,
                customer_gstin: '',
                labor_charges: 0,
                payment_method: 'upi',
                payment_status: 'paid',
                items: [],
            });
        }
    }, [open, defaultShopGstin, reset]);

    const laborVal = Number(useWatch({ control, name: 'labor_charges' }) || 0);
    const itemsVal = useWatch({ control, name: 'items' }) || [];

    const sparesSubtotal = itemsVal.reduce(
        (acc, it) => acc + Number(it?.price || 0) * Number(it?.qty || 1),
        0
    );
    const sparesGst = itemsVal.reduce(
        (acc, it) => acc + Number(it?.price || 0) * Number(it?.qty || 1) * (Number(it?.gst_rate ?? 18) / 100),
        0
    );
    const laborGst = laborVal * 0.18;
    const totalGst = laborGst + sparesGst;
    const grandTotal = laborVal + sparesSubtotal + totalGst;

    const handleValid = async (values) => {
        await onSubmit({
            ticket: null,
            labor_charges: Number(values.labor_charges).toFixed(2),
            shop_gstin: values.shop_gstin || '',
            customer_gstin: values.customer_gstin || '',
            billing_address: values.billing_address,
            payment_method: values.payment_method,
            payment_status: values.payment_status,
            manual_items: {
                customer_name: values.customer_name,
                customer_phone: values.customer_phone,
                items: values.items.map((it) => ({
                    name: it.name,
                    hsn: it.hsn || '8517',
                    price: Number(it.price).toFixed(2),
                    qty: Number(it.qty),
                    gst_rate: String(it.gst_rate),
                })),
            },
        });
    };

    const inputCls =
        'w-full border border-outline-variant rounded-lg px-3 py-2 bg-surface text-on-surface text-sm focus:outline-none focus:ring-2 focus:ring-primary';

    return (
        <Modal open={open} onClose={onClose} title="Custom GST Invoice Generator" maxWidth="max-w-2xl">
            <form onSubmit={handleSubmit(handleValid)} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Customer Name *</label>
                        <input {...register('customer_name')} placeholder="Full Name" className={inputCls} />
                        {errors.customer_name && <p className="text-xs text-error mt-1">{errors.customer_name.message}</p>}
                    </div>
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Customer Phone</label>
                        <input {...register('customer_phone')} placeholder="10-digit Phone" className={inputCls} />
                    </div>
                </div>

                <div>
                    <label className="text-xs font-bold text-outline uppercase">Billing Address *</label>
                    <input {...register('billing_address')} placeholder="City, State, India" className={inputCls} />
                    {errors.billing_address && <p className="text-xs text-error mt-1">{errors.billing_address.message}</p>}
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Shop GSTIN</label>
                        <input {...register('shop_gstin')} placeholder="27AAAAA1111A1Z1" className={inputCls} />
                    </div>
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Customer GSTIN (B2B)</label>
                        <input {...register('customer_gstin')} placeholder="Optional" className={inputCls} />
                    </div>
                </div>

                {/* Line Items */}
                <div className="space-y-2">
                    <div className="flex justify-between items-center">
                        <label className="text-xs font-bold text-outline uppercase">Spares / Products</label>
                        <button
                            type="button"
                            onClick={() => append({ name: '', hsn: '8517', price: 0, qty: 1, gst_rate: 18 })}
                            className="px-2.5 py-1 bg-primary/10 text-primary font-bold text-xs rounded-lg flex items-center gap-1 hover:bg-primary/20"
                        >
                            <Plus className="w-3.5 h-3.5" /> Add Item
                        </button>
                    </div>
                    {fields.length === 0 ? (
                        <p className="text-xs text-outline bg-surface p-3 rounded-lg border border-outline-variant text-center">
                            No items added yet (labor-only invoice, or click Add Item).
                        </p>
                    ) : (
                        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                            {fields.map((field, idx) => (
                                <div key={field.id} className="grid grid-cols-12 gap-2 items-center bg-surface p-2 rounded-lg border border-outline-variant">
                                    <input
                                        {...register(`items.${idx}.name`)}
                                        placeholder="Item name"
                                        className="col-span-5 h-9 border border-outline-variant rounded px-2 text-xs bg-surface-container-lowest"
                                    />
                                    <input
                                        {...register(`items.${idx}.price`)}
                                        type="number"
                                        step="0.01"
                                        placeholder="₹ Price"
                                        className="col-span-3 h-9 border border-outline-variant rounded px-2 text-xs bg-surface-container-lowest"
                                    />
                                    <input
                                        {...register(`items.${idx}.qty`)}
                                        type="number"
                                        min="1"
                                        className="col-span-2 h-9 border border-outline-variant rounded px-2 text-xs bg-surface-container-lowest"
                                    />
                                    <select
                                        {...register(`items.${idx}.gst_rate`)}
                                        className="col-span-1 h-9 border border-outline-variant rounded px-1 text-[11px] bg-surface-container-lowest"
                                    >
                                        <option value={0}>0%</option>
                                        <option value={5}>5%</option>
                                        <option value={12}>12%</option>
                                        <option value={18}>18%</option>
                                        <option value={28}>28%</option>
                                    </select>
                                    <button
                                        type="button"
                                        onClick={() => remove(idx)}
                                        className="col-span-1 text-error flex justify-center"
                                        aria-label="Remove item"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Labor Charges (₹)</label>
                        <input {...register('labor_charges')} type="number" step="0.01" className={inputCls} />
                    </div>
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Payment Method</label>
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
                            <option value="paid">Paid</option>
                            <option value="unpaid">Unpaid</option>
                        </select>
                    </div>
                </div>

                {/* Summary */}
                <div className="bg-surface-container p-3 rounded-xl border border-outline-variant text-xs font-semibold space-y-1">
                    <div className="flex justify-between">
                        <span>Subtotal (Labor + Items):</span>
                        <span>{formatRupee(laborVal + sparesSubtotal)}</span>
                    </div>
                    <div className="flex justify-between text-outline">
                        <span>Total GST:</span>
                        <span>{formatRupee(totalGst)}</span>
                    </div>
                    <div className="flex justify-between text-sm text-primary font-extrabold border-t border-outline-variant pt-1">
                        <span>Grand Total:</span>
                        <span>{formatRupee(grandTotal)}</span>
                    </div>
                </div>

                <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-11 bg-primary text-on-primary rounded-lg font-bold text-sm flex items-center justify-center gap-2 shadow disabled:opacity-50"
                >
                    <Receipt className="w-4 h-4" />
                    <span>{isSubmitting ? 'Generating...' : 'Generate GST Invoice'}</span>
                </button>
            </form>
        </Modal>
    );
}

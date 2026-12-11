import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Cpu, X } from 'lucide-react';
import Modal from '../ui/Modal';

const schema = z.object({
    branch: z.string().min(1, 'Please select a branch'),
    category: z.string().min(1),
    name: z.string().min(2, 'Part name is required'),
    sku: z.string().min(2, 'SKU code is required'),
    purchase_price: z.coerce.number().min(0).default(0),
    selling_price: z.coerce.number().min(0.01, 'Selling price is required'),
    stock_level: z.coerce.number().int().min(0).default(10),
    low_stock_threshold: z.coerce.number().int().min(0).default(3),
    hsn_code: z.string().optional().default('8517'),
    gst_rate: z.coerce.number().min(0).max(28).default(18),
    image: z.string().optional().default(''),
});

export function AddInventoryModal({ open, onClose, onSubmit, branches = [] }) {
    const localBranches = branches.filter((b) => b.is_local_db !== false);
    const defaultBranchId = localBranches[0]?.id ? String(localBranches[0].id) : '';

    const {
        register,
        control,
        handleSubmit,
        reset,
        setValue,
        formState: { errors, isSubmitting },
    } = useForm({
        resolver: zodResolver(schema),
        defaultValues: {
            branch: defaultBranchId,
            category: 'Display',
            name: '',
            sku: '',
            purchase_price: 0,
            selling_price: 0,
            stock_level: 10,
            low_stock_threshold: 3,
            hsn_code: '8517',
            gst_rate: 18,
            image: '',
        },
    });

    useEffect(() => {
        if (open) {
            reset({
                branch: defaultBranchId,
                category: 'Display',
                name: '',
                sku: '',
                purchase_price: 0,
                selling_price: 0,
                stock_level: 10,
                low_stock_threshold: 3,
                hsn_code: '8517',
                gst_rate: 18,
                image: '',
            });
        }
    }, [open, defaultBranchId, reset]);

    const previewImg = useWatch({ control, name: 'image' });

    const handleImageChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onloadend = () => setValue('image', String(reader.result || ''));
        reader.readAsDataURL(file);
    };

    const inputCls = (hasErr) =>
        `w-full h-11 border ${hasErr ? 'border-error' : 'border-outline-variant'} rounded-lg text-sm px-3 bg-surface outline-none focus:ring-2 focus:ring-primary`;

    return (
        <Modal open={open} onClose={onClose} title="Register Catalog Spare Part" maxWidth="max-w-lg">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div>
                    <label className="text-xs font-bold text-outline uppercase">Assigned Branch *</label>
                    <select {...register('branch')} className={inputCls(errors.branch)}>
                        <option value="">Select Branch...</option>
                        {localBranches.map((b) => (
                            <option key={b.id} value={String(b.id)}>{b.name}</option>
                        ))}
                    </select>
                    {errors.branch && <p className="text-xs text-error mt-1">{errors.branch.message}</p>}
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Category *</label>
                        <select {...register('category')} className={inputCls(false)}>
                            <option value="Display">Display</option>
                            <option value="Battery">Battery</option>
                            <option value="Camera">Camera</option>
                            <option value="Motherboard">Motherboard</option>
                            <option value="Charging Port">Charging Port</option>
                            <option value="Speaker">Speaker</option>
                            <option value="Other">Other</option>
                        </select>
                    </div>
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Part Name *</label>
                        <input {...register('name')} placeholder="iPhone 14 OLED Display" className={inputCls(errors.name)} />
                        {errors.name && <p className="text-xs text-error mt-1">{errors.name.message}</p>}
                    </div>
                </div>

                <div>
                    <label className="text-xs font-bold text-outline uppercase">SKU / Part Code *</label>
                    <input {...register('sku')} placeholder="APL-IP14-DSP-OLED" className={inputCls(errors.sku)} />
                    {errors.sku && <p className="text-xs text-error mt-1">{errors.sku.message}</p>}
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Purchase Price (₹)</label>
                        <input {...register('purchase_price')} type="number" step="0.01" className={inputCls(false)} />
                    </div>
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Selling Price (₹) *</label>
                        <input {...register('selling_price')} type="number" step="0.01" className={inputCls(errors.selling_price)} />
                        {errors.selling_price && <p className="text-xs text-error mt-1">{errors.selling_price.message}</p>}
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Stock Quantity *</label>
                        <input {...register('stock_level')} type="number" min="0" className={inputCls(false)} />
                    </div>
                    <div>
                        <label className="text-xs font-bold text-outline uppercase">Low Stock Threshold</label>
                        <input {...register('low_stock_threshold')} type="number" min="0" className={inputCls(false)} />
                    </div>
                </div>

                <div>
                    <label className="text-xs font-bold text-outline uppercase block mb-1">Part Image</label>
                    <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageChange}
                        className="w-full text-xs text-outline border border-outline-variant border-dashed rounded-lg p-2 bg-surface cursor-pointer"
                    />
                    {previewImg && (
                        <div className="mt-2 relative w-16 h-16 rounded-lg overflow-hidden border border-outline-variant">
                            <img src={previewImg} alt="Preview" className="w-full h-full object-cover" />
                            <button
                                type="button"
                                onClick={() => setValue('image', '')}
                                className="absolute top-0.5 right-0.5 bg-black/60 text-white rounded-full p-0.5"
                            >
                                <X className="w-3 h-3" />
                            </button>
                        </div>
                    )}
                </div>

                <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-11 bg-primary text-on-primary rounded-lg font-bold active:scale-95 transition-transform flex items-center justify-center gap-2 text-sm shadow disabled:opacity-50"
                >
                    <Cpu className="w-4 h-4" />
                    <span>{isSubmitting ? 'Saving...' : 'Register Catalog Part'}</span>
                </button>
            </form>
        </Modal>
    );
}

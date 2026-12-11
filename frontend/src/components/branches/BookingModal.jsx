import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Calendar, X } from 'lucide-react';
import { Modal } from '../ui/Modal';

const schema = z.object({
    device_category: z.string().min(1),
    priority: z.enum(['low', 'medium', 'high']),
    device_brand: z.string().min(1, 'Device brand is required'),
    device_model: z.string().min(1, 'Device model is required'),
    device_serial: z.string().optional().default(''),
    issue_reported: z.string().min(5, 'Describe the problem (min 5 characters)'),
    device_image: z.string().optional().default(''),
});

/**
 * BookingModal — customer-facing modal to book a repair at a selected workshop branch.
 */
export function BookingModal({ open, onClose, selectedBranch, onSubmit, savedDevices = [] }) {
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
            device_category: 'Smartphone',
            priority: 'medium',
            device_brand: '',
            device_model: '',
            device_serial: '',
            issue_reported: '',
            device_image: '',
        },
    });

    const previewImg = useWatch({ control, name: 'device_image' });

    useEffect(() => {
        if (!open) reset();
    }, [open, reset]);

    const handleImageChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onloadend = () => setValue('device_image', String(reader.result || ''));
        reader.readAsDataURL(file);
    };

    const handlePickSavedDevice = (deviceId) => {
        const dev = savedDevices.find((d) => String(d.id) === String(deviceId));
        if (!dev) return;
        setValue('device_category', dev.category || 'Smartphone');
        setValue('device_brand', dev.brand || '');
        setValue('device_model', dev.model || '');
        setValue('device_serial', dev.serial_number_or_imei || '');
    };

    const inputCls = (hasErr) =>
        `w-full h-11 border ${hasErr ? 'border-error' : 'border-outline-variant'} rounded-lg text-sm bg-surface px-3 outline-none focus:ring-2 focus:ring-primary`;

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={selectedBranch ? `Book Repair at ${selectedBranch.name}` : 'Book Repair'}
            maxWidth="max-w-lg"
        >
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                {savedDevices.length > 0 && (
                    <div className="space-y-1">
                        <label className="text-xs font-bold text-outline uppercase" htmlFor="book-saved-device">
                            Quick-fill from My Devices
                        </label>
                        <select
                            id="book-saved-device"
                            defaultValue=""
                            onChange={(e) => handlePickSavedDevice(e.target.value)}
                            className={inputCls(false)}
                        >
                            <option value="">Enter manually or select saved device...</option>
                            {savedDevices.map((d) => (
                                <option key={d.id} value={d.id}>
                                    {d.brand} {d.model} ({d.category})
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                        <label className="text-xs font-bold text-outline uppercase" htmlFor="book-cat">
                            Device Category
                        </label>
                        <select id="book-cat" {...register('device_category')} className={inputCls(false)}>
                            <option value="Smartphone">Smartphone</option>
                            <option value="Laptop">Laptop</option>
                            <option value="Tablet">Tablet</option>
                            <option value="Smartwatch">Smartwatch</option>
                            <option value="Desktop">Desktop</option>
                            <option value="Other">Other</option>
                        </select>
                    </div>

                    <div className="space-y-1">
                        <label className="text-xs font-bold text-outline uppercase" htmlFor="book-priority">
                            Priority
                        </label>
                        <select id="book-priority" {...register('priority')} className={inputCls(false)}>
                            <option value="low">Standard</option>
                            <option value="medium">Medium</option>
                            <option value="high">High Priority</option>
                        </select>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                        <label className="text-xs font-bold text-outline uppercase" htmlFor="book-brand">
                            Device Brand *
                        </label>
                        <input id="book-brand" {...register('device_brand')} placeholder="Apple, Samsung..." className={inputCls(errors.device_brand)} />
                        {errors.device_brand && <p className="text-xs text-error">{errors.device_brand.message}</p>}
                    </div>

                    <div className="space-y-1">
                        <label className="text-xs font-bold text-outline uppercase" htmlFor="book-model">
                            Device Model *
                        </label>
                        <input id="book-model" {...register('device_model')} placeholder="iPhone 15, Galaxy S24..." className={inputCls(errors.device_model)} />
                        {errors.device_model && <p className="text-xs text-error">{errors.device_model.message}</p>}
                    </div>
                </div>

                <div className="space-y-1">
                    <label className="text-xs font-bold text-outline uppercase" htmlFor="book-serial">
                        Serial / IMEI (optional)
                    </label>
                    <input id="book-serial" {...register('device_serial')} placeholder="Device serial number" className={inputCls(false)} />
                </div>

                <div className="space-y-1">
                    <label className="text-xs font-bold text-outline uppercase" htmlFor="book-issue">
                        Issue Description *
                    </label>
                    <textarea
                        id="book-issue"
                        rows={3}
                        {...register('issue_reported')}
                        placeholder="Describe the problem: cracked screen, not charging, overheating..."
                        className={`w-full border ${errors.issue_reported ? 'border-error' : 'border-outline-variant'} rounded-lg text-sm p-3 bg-surface outline-none focus:ring-2 focus:ring-primary`}
                    />
                    {errors.issue_reported && <p className="text-xs text-error">{errors.issue_reported.message}</p>}
                </div>

                <div className="space-y-1">
                    <label className="text-xs font-bold text-outline uppercase" htmlFor="book-image">
                        Device Photo (optional)
                    </label>
                    <input
                        id="book-image"
                        type="file"
                        accept="image/*"
                        onChange={handleImageChange}
                        className="w-full text-xs text-outline border border-outline-variant border-dashed rounded-lg p-2 bg-surface cursor-pointer file:mr-4 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-bold file:bg-primary/15 file:text-primary"
                    />
                    {previewImg && (
                        <div className="mt-2 relative w-20 h-20 rounded-lg overflow-hidden border border-outline-variant">
                            <img src={previewImg} alt="Preview" className="w-full h-full object-cover" />
                            <button
                                type="button"
                                onClick={() => setValue('device_image', '')}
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
                    className="w-full h-11 bg-primary text-on-primary rounded-lg font-bold active:scale-95 transition-all flex items-center justify-center gap-2 text-sm shadow disabled:opacity-50"
                >
                    <Calendar className="w-4 h-4" />
                    <span>{isSubmitting ? 'Booking...' : 'Submit Repair Booking'}</span>
                </button>
            </form>
        </Modal>
    );
}

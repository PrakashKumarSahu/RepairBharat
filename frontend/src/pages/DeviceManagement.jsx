import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { ArrowLeft, Plus, Smartphone, Trash2 } from 'lucide-react';
import { useDevices } from '../hooks/useRepairData';
import { createDevice, deleteDevice } from '../services/api';
import { Navbar } from '../components/layout/Navbar';
import { SkeletonCard } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';

const DEVICE_CATEGORIES = ['Smartphone', 'Tablet', 'Laptop', 'Desktop', 'Smartwatch', 'Gaming Console', 'Other'];

const deviceSchema = z.object({
    category: z.string().min(1, 'Category required'),
    brand: z.string().min(1, 'Brand is required'),
    model: z.string().min(1, 'Model is required'),
    serial_number_or_imei: z.string().optional().default(''),
});

function AddDeviceModal({ open, onClose, onSubmit }) {
    const {
        register,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting },
    } = useForm({
        resolver: zodResolver(deviceSchema),
        defaultValues: { category: 'Smartphone', brand: '', model: '', serial_number_or_imei: '' },
    });

    const handleValid = async (values) => {
        await onSubmit(values);
        reset();
    };

    const inputCls =
        'w-full border border-outline-variant rounded-lg px-3 py-2 bg-surface text-on-surface text-sm focus:outline-none focus:ring-2 focus:ring-primary';

    return (
        <Modal open={open} onClose={onClose} title="Register Device">
            <form onSubmit={handleSubmit(handleValid)} className="space-y-3">
                <div>
                    <label className="block text-xs font-medium text-on-surface-variant mb-1">Category</label>
                    <select {...register('category')} className={inputCls}>
                        {DEVICE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>{c}</option>
                        ))}
                    </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="block text-xs font-medium text-on-surface-variant mb-1">Brand *</label>
                        <input {...register('brand')} placeholder="Apple, Samsung..." className={inputCls} />
                        {errors.brand && <p className="text-xs text-error mt-1">{errors.brand.message}</p>}
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-on-surface-variant mb-1">Model *</label>
                        <input {...register('model')} placeholder="iPhone 15, Galaxy S24..." className={inputCls} />
                        {errors.model && <p className="text-xs text-error mt-1">{errors.model.message}</p>}
                    </div>
                </div>
                <div>
                    <label className="block text-xs font-medium text-on-surface-variant mb-1">Serial Number or IMEI</label>
                    <input {...register('serial_number_or_imei')} placeholder="Optional 15-digit IMEI or serial" className={inputCls} />
                </div>
                <div className="flex gap-3 pt-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 border border-outline-variant rounded-lg py-2 text-sm text-on-surface-variant hover:bg-surface-variant"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={isSubmitting}
                        className="flex-1 bg-primary text-on-primary rounded-lg py-2 text-sm font-semibold hover:bg-primary/90 disabled:opacity-50"
                    >
                        {isSubmitting ? 'Saving...' : 'Register Device'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}

export default function DeviceManagement() {
    const { devices, isLoading, refreshDevices } = useDevices();
    const [showAdd, setShowAdd] = useState(false);

    const handleAddDevice = async (form) => {
        try {
            await createDevice(form);
            toast.success('Device registered!');
            setShowAdd(false);
            refreshDevices();
        } catch (err) {
            toast.error(err?.response?.data?.detail || 'Failed to register device');
        }
    };

    const handleDeleteDevice = async (id) => {
        if (!window.confirm('Remove this device from your vault?')) return;
        try {
            await deleteDevice(id);
            toast.success('Device removed');
            refreshDevices();
        } catch {
            toast.error('Failed to remove device');
        }
    };

    return (
        <div className="min-h-screen bg-surface">
            <Navbar />
            <div className="max-w-4xl mx-auto px-4 pt-20 pb-12">
                <Link
                    to="/dashboard"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline mb-4"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Dashboard
                </Link>

                <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
                    <div>
                        <h1 className="text-2xl font-bold text-on-surface">My Devices</h1>
                        <p className="text-sm text-on-surface-variant">Registered hardware vault for faster repair bookings</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowAdd(true)}
                        className="flex items-center gap-1.5 px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-semibold hover:bg-primary/90 shadow-sm"
                    >
                        <Plus className="w-4 h-4" />
                        Add Device
                    </button>
                </div>

                {isLoading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <SkeletonCard />
                        <SkeletonCard />
                    </div>
                ) : devices.length === 0 ? (
                    <EmptyState
                        IconComponent={Smartphone}
                        message="No devices registered yet. Add your phone, laptop, or tablet for quicker repair check-in."
                        action={{ label: 'Register First Device', onClick: () => setShowAdd(true) }}
                    />
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {devices.map((d) => (
                            <div key={d.id} className="bg-surface-container-lowest border border-outline-variant rounded-xl p-4 flex flex-col gap-2 shadow-sm">
                                <div className="flex items-start justify-between">
                                    <div>
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                                            {d.category}
                                        </span>
                                        <h3 className="font-bold text-on-surface mt-1.5">{d.brand} {d.model}</h3>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteDevice(d.id)}
                                        className="text-on-surface-variant hover:text-error p-1 transition-colors"
                                        title="Remove device"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                                {d.serial_number_or_imei && (
                                    <p className="text-xs text-on-surface-variant font-mono">Serial / IMEI: {d.serial_number_or_imei}</p>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <AddDeviceModal open={showAdd} onClose={() => setShowAdd(false)} onSubmit={handleAddDevice} />
        </div>
    );
}

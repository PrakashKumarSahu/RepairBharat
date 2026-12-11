import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Building2, KeyRound, UserCheck } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useUserContext } from '../../services';
import {
    changePassword,
    fetchBranches,
    fetchMyTechProfile,
    fetchSkills,
    updateBranch,
    updateMyTechProfile,
    updateProfile,
} from '../../services/api';

const accountSchema = z.object({
    email: z.string().email('Valid email required'),
    phone: z.string().min(10, 'Enter a valid 10-digit phone number').max(20),
    address: z.string().optional().default(''),
});

const shopSchema = z.object({
    name: z.string().min(2, 'Shop name required'),
    city: z.string().min(2, 'City required'),
    address: z.string().min(5, 'Full shop address required'),
    phone: z.string().min(6, 'Contact phone required'),
    specialties: z.string().optional().default(''),
    gst_number: z.string().optional().default(''),
});

const passwordSchema = z.object({
    old_password: z.string().min(1, 'Current password required'),
    new_password: z.string().min(8, 'New password must be at least 8 characters'),
});

const INPUT_CLS =
    'w-full border border-outline-variant rounded-lg px-3 py-2 bg-surface text-on-surface text-sm focus:outline-none focus:ring-2 focus:ring-primary';

function TechSkillsForm({ techProfile, skillsList, onSaved }) {
    const [selectedSkills, setSelectedSkills] = useState(() => techProfile?.skills || []);
    const [expYears, setExpYears] = useState(() => techProfile?.experience_years || 0);

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            await updateMyTechProfile({
                skills: selectedSkills,
                experience_years: Number(expYears) || 0,
            });
            onSaved();
            toast.success('Technician skills updated!');
        } catch {
            toast.error('Failed updating skills.');
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-3">
            <div>
                <label className="text-xs font-bold text-outline uppercase">Years of Experience</label>
                <input
                    type="number"
                    min={0}
                    max={60}
                    value={expYears}
                    onChange={(e) => setExpYears(e.target.value)}
                    className={INPUT_CLS}
                />
            </div>
            <div>
                <label className="text-xs font-bold text-outline uppercase block mb-2">Repair Skills</label>
                <div className="flex flex-wrap gap-2">
                    {skillsList.map((sk) => {
                        const active = selectedSkills.includes(sk.id);
                        return (
                            <button
                                key={sk.id}
                                type="button"
                                onClick={() =>
                                    setSelectedSkills((prev) =>
                                        prev.includes(sk.id) ? prev.filter((id) => id !== sk.id) : [...prev, sk.id]
                                    )
                                }
                                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                                    active
                                        ? 'bg-primary text-on-primary border-primary'
                                        : 'bg-surface border-outline-variant text-on-surface-variant hover:border-primary'
                                }`}
                            >
                                {sk.name}
                            </button>
                        );
                    })}
                </div>
            </div>
            <button type="submit" className="w-full h-10 bg-primary text-on-primary rounded-lg text-sm font-bold">
                Save Skills &amp; Experience
            </button>
        </form>
    );
}

/**
 * ProfileSettingsModal — unified self-service settings for all roles.
 */
export function ProfileSettingsModal({ open, onClose }) {
    const { user, refreshProfile } = useUserContext();
    const qc = useQueryClient();
    const [section, setSection] = useState('account');

    const { data: branches = [] } = useQuery({
        queryKey: ['branches'],
        queryFn: () => fetchBranches({}),
        enabled: open && user?.role === 'shop_owner',
    });

    const { data: techProfile } = useQuery({
        queryKey: ['tech-me'],
        queryFn: fetchMyTechProfile,
        enabled: open && user?.role === 'technician',
    });

    const { data: skillsList = [] } = useQuery({
        queryKey: ['skills'],
        queryFn: fetchSkills,
        enabled: open && user?.role === 'technician',
    });

    const primaryBranch = branches[0] || null;

    const {
        register: regAccount,
        handleSubmit: submitAccount,
        reset: resetAccount,
        formState: { errors: errAccount, isSubmitting: savingAccount },
    } = useForm({
        resolver: zodResolver(accountSchema),
        defaultValues: { email: '', phone: '', address: '' },
    });

    const {
        register: regShop,
        handleSubmit: submitShop,
        reset: resetShop,
        formState: { errors: errShop, isSubmitting: savingShop },
    } = useForm({
        resolver: zodResolver(shopSchema),
        defaultValues: { name: '', city: 'Mumbai', address: '', phone: '', specialties: '', gst_number: '' },
    });

    const {
        register: regPass,
        handleSubmit: submitPass,
        reset: resetPass,
        formState: { errors: errPass, isSubmitting: savingPass },
    } = useForm({
        resolver: zodResolver(passwordSchema),
        defaultValues: { old_password: '', new_password: '' },
    });

    useEffect(() => {
        if (!open || !user) return;
        resetAccount({
            email: user.email || '',
            phone: user.phone || '',
            address: user.address || '',
        });
        if (primaryBranch) {
            resetShop({
                name: primaryBranch.name || '',
                city: primaryBranch.city || 'Mumbai',
                address: primaryBranch.address || '',
                phone: primaryBranch.phone || '',
                specialties: primaryBranch.specialties || '',
                gst_number: primaryBranch.gst_number || user.shop_owner_profile?.gst_number || '',
            });
        }
    }, [open, user, primaryBranch, resetAccount, resetShop]);

    const onSaveAccount = async (values) => {
        try {
            await updateProfile(values);
            await refreshProfile();
            toast.success('Account details updated.');
        } catch {
            toast.error('Could not update account details.');
        }
    };

    const onSaveShop = async (values) => {
        try {
            if (primaryBranch) {
                await updateBranch(primaryBranch.id, values);
            }
            await updateProfile({
                shop_name: values.name,
                shop_address: values.address,
                gst_number: values.gst_number,
                phone: values.phone,
            });
            await refreshProfile();
            qc.invalidateQueries({ queryKey: ['branches'] });
            toast.success('Shop details updated!');
        } catch {
            toast.error('Failed to update shop settings.');
        }
    };

    const onSavePassword = async (values) => {
        try {
            await changePassword(values);
            resetPass();
            toast.success('Password changed successfully.');
        } catch (err) {
            toast.error(err?.response?.data?.detail || 'Password update failed.');
        }
    };

    return (
        <Modal open={open} onClose={onClose} title="Account & Workspace Settings" maxWidth="max-w-xl">
            <div className="space-y-4">
                <div className="flex gap-2 border-b border-outline-variant pb-2 flex-wrap">
                    <button
                        type="button"
                        onClick={() => setSection('account')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                            section === 'account' ? 'bg-primary text-on-primary' : 'bg-surface-container text-on-surface-variant'
                        }`}
                    >
                        <UserCheck className="w-3.5 h-3.5" /> Profile
                    </button>
                    {user?.role === 'shop_owner' && (
                        <button
                            type="button"
                            onClick={() => setSection('shop')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                                section === 'shop' ? 'bg-primary text-on-primary' : 'bg-surface-container text-on-surface-variant'
                            }`}
                        >
                            <Building2 className="w-3.5 h-3.5" /> Shop Details
                        </button>
                    )}
                    {user?.role === 'technician' && (
                        <button
                            type="button"
                            onClick={() => setSection('skills')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                                section === 'skills' ? 'bg-primary text-on-primary' : 'bg-surface-container text-on-surface-variant'
                            }`}
                        >
                            <UserCheck className="w-3.5 h-3.5" /> Skills &amp; Exp
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setSection('password')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                            section === 'password' ? 'bg-primary text-on-primary' : 'bg-surface-container text-on-surface-variant'
                        }`}
                    >
                        <KeyRound className="w-3.5 h-3.5" /> Password
                    </button>
                </div>

                {section === 'account' && (
                    <form onSubmit={submitAccount(onSaveAccount)} className="space-y-3">
                        <div>
                            <label className="text-xs font-bold text-outline uppercase">Email</label>
                            <input {...regAccount('email')} type="email" className={INPUT_CLS} />
                            {errAccount.email && <p className="text-xs text-error mt-1">{errAccount.email.message}</p>}
                        </div>
                        <div>
                            <label className="text-xs font-bold text-outline uppercase">Phone</label>
                            <input {...regAccount('phone')} className={INPUT_CLS} />
                            {errAccount.phone && <p className="text-xs text-error mt-1">{errAccount.phone.message}</p>}
                        </div>
                        <div>
                            <label className="text-xs font-bold text-outline uppercase">Address</label>
                            <textarea {...regAccount('address')} rows={2} className={INPUT_CLS} />
                        </div>
                        <button
                            type="submit"
                            disabled={savingAccount}
                            className="w-full h-10 bg-primary text-on-primary rounded-lg text-sm font-bold disabled:opacity-50"
                        >
                            {savingAccount ? 'Saving...' : 'Save Profile'}
                        </button>
                    </form>
                )}

                {section === 'shop' && user?.role === 'shop_owner' && (
                    <form onSubmit={submitShop(onSaveShop)} className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-xs font-bold text-outline uppercase">Shop Name *</label>
                                <input {...regShop('name')} className={INPUT_CLS} />
                                {errShop.name && <p className="text-xs text-error mt-1">{errShop.name.message}</p>}
                            </div>
                            <div>
                                <label className="text-xs font-bold text-outline uppercase">City *</label>
                                <input {...regShop('city')} className={INPUT_CLS} />
                            </div>
                        </div>
                        <div>
                            <label className="text-xs font-bold text-outline uppercase">Full Shop Address *</label>
                            <textarea {...regShop('address')} rows={2} className={INPUT_CLS} />
                            {errShop.address && <p className="text-xs text-error mt-1">{errShop.address.message}</p>}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-xs font-bold text-outline uppercase">Public Contact Phone *</label>
                                <input {...regShop('phone')} className={INPUT_CLS} />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-outline uppercase">GSTIN Number</label>
                                <input {...regShop('gst_number')} placeholder="27AAAAA1111A1Z1" className={INPUT_CLS} />
                            </div>
                        </div>
                        <div>
                            <label className="text-xs font-bold text-outline uppercase">Specialties (comma-separated)</label>
                            <input {...regShop('specialties')} placeholder="Mobiles, Laptops, Tablets" className={INPUT_CLS} />
                        </div>
                        <button
                            type="submit"
                            disabled={savingShop}
                            className="w-full h-10 bg-primary text-on-primary rounded-lg text-sm font-bold disabled:opacity-50"
                        >
                            {savingShop ? 'Updating...' : 'Save Shop Settings'}
                        </button>
                    </form>
                )}

                {section === 'skills' && user?.role === 'technician' && (
                    <TechSkillsForm
                        key={`${techProfile?.id || 'none'}-${(techProfile?.skills || []).join(',')}`}
                        techProfile={techProfile}
                        skillsList={skillsList}
                        onSaved={() => {
                            qc.invalidateQueries({ queryKey: ['tech-me'] });
                            qc.invalidateQueries({ queryKey: ['technicians'] });
                        }}
                    />
                )}

                {section === 'password' && (
                    <form onSubmit={submitPass(onSavePassword)} className="space-y-3">
                        <div>
                            <label className="text-xs font-bold text-outline uppercase">Current Password</label>
                            <input {...regPass('old_password')} type="password" className={INPUT_CLS} />
                            {errPass.old_password && <p className="text-xs text-error mt-1">{errPass.old_password.message}</p>}
                        </div>
                        <div>
                            <label className="text-xs font-bold text-outline uppercase">New Password</label>
                            <input {...regPass('new_password')} type="password" className={INPUT_CLS} />
                            {errPass.new_password && <p className="text-xs text-error mt-1">{errPass.new_password.message}</p>}
                        </div>
                        <button
                            type="submit"
                            disabled={savingPass}
                            className="w-full h-10 bg-primary text-on-primary rounded-lg text-sm font-bold disabled:opacity-50"
                        >
                            Update Password
                        </button>
                    </form>
                )}
            </div>
        </Modal>
    );
}

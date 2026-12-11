import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { Eye, EyeOff, Lock, Mail, Phone, Store, User, UserCheck, Wrench } from 'lucide-react';
import { signup } from '../services';

const ROLES = [
    { id: 'customer',   label: 'Customer',   Icon: User,   desc: 'Book & track repairs' },
    { id: 'shop_owner', label: 'Shop Owner', Icon: Store,  desc: 'Run your workshop' },
    { id: 'technician', label: 'Technician', Icon: Wrench, desc: 'Join shops & repair' },
];

const signupSchema = z
    .object({
        role: z.enum(['customer', 'shop_owner', 'technician'], { message: 'Please select a role' }),
        username: z.string().min(3, 'At least 3 characters'),
        email: z.string().email('Enter a valid email'),
        phone: z.string().regex(/^\d{10}$/, 'Enter a valid 10 digit phone number'),
        password: z.string().min(8, 'Minimum 8 characters needed'),
        confirmPassword: z.string().min(1, 'Confirm your password'),
    })
    .refine((v) => v.password === v.confirmPassword, {
        message: 'Passwords do not match',
        path: ['confirmPassword'],
    });

export default function Signup() {
    const navigate = useNavigate();
    const [showPass, setShowPass] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);

    const {
        register,
        control,
        handleSubmit,
        setValue,
        setError,
        formState: { errors, isSubmitting },
    } = useForm({
        resolver: zodResolver(signupSchema),
        defaultValues: {
            role: 'customer',
            username: '',
            email: '',
            phone: '',
            password: '',
            confirmPassword: '',
        },
    });

    const selectedRole = useWatch({ control, name: 'role' });

    const onSubmit = async (values) => {
        const payload = {
            role: values.role,
            username: values.username,
            email: values.email,
            phone: values.phone,
            password: values.password,
        };
        try {
            const response = await signup(payload);
            if (response.status === 201) {
                toast.success('Account created successfully!');
                setTimeout(() => navigate('/login'), 800);
            } else if (response.status === 400) {
                const data = response.data || {};
                if (data.username) {
                    setError('username', { message: Array.isArray(data.username) ? data.username[0] : 'Username already exists' });
                }
                if (data.password) {
                    setError('password', { message: Array.isArray(data.password) ? data.password[0] : 'Password too weak' });
                }
                if (!data.username && !data.password) {
                    toast.error('Please verify your registration details.');
                }
            } else {
                toast.error('Registration failed. Please check details.');
            }
        } catch {
            toast.error('Network error during registration');
        }
    };

    const inputCls = (hasErr) =>
        `w-full h-11 pl-10 pr-3 bg-surface-container-lowest border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:outline-none ${
            hasErr ? 'border-error' : 'border-outline-variant'
        }`;

    return (
        <div className="bg-background text-on-background min-h-screen flex flex-col justify-center py-8">
            <main className="flex-grow flex flex-col justify-center px-margin-mobile md:px-margin-desktop max-w-xl mx-auto w-full">
                {/* Brand */}
                <div className="flex flex-col items-center text-center mb-6">
                    <div className="w-14 h-14 bg-primary text-on-primary rounded-2xl flex items-center justify-center shadow-md mb-3">
                        <Wrench className="w-7 h-7" />
                    </div>
                    <h1 className="font-headline-lg text-[28px] text-primary font-bold">RepairBharat</h1>
                    <p className="text-sm text-on-surface-variant font-medium">Join Bharat&apos;s Unified Repair System</p>
                </div>

                <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 shadow-sm">
                    <div className="mb-4 text-center md:text-left">
                        <h2 className="font-headline-lg text-on-surface">Create Account</h2>
                        <p className="text-xs text-on-surface-variant mt-0.5">
                            Shop owners get a workspace ready immediately; technicians can search &amp; join shops anytime after signup.
                        </p>
                    </div>

                    {/* Role picker */}
                    <div className="mb-5">
                        <label className="font-label-md text-on-surface-variant mb-2 block">Choose Role</label>
                        <div className="grid grid-cols-3 gap-2">
                            {ROLES.map(({ id, label, Icon, desc }) => {
                                const active = selectedRole === id;
                                return (
                                    <button
                                        key={id}
                                        type="button"
                                        onClick={() => setValue('role', id, { shouldValidate: true })}
                                        className={`flex flex-col items-center text-center p-3 rounded-xl border transition-all ${
                                            active
                                                ? 'bg-primary text-on-primary border-primary shadow-sm'
                                                : 'bg-surface border-outline-variant text-on-surface-variant hover:border-primary'
                                        }`}
                                    >
                                        <Icon className={`w-5 h-5 mb-1 ${active ? 'text-on-primary' : 'text-primary'}`} />
                                        <span className="text-xs font-bold">{label}</span>
                                        <span className={`text-[10px] mt-0.5 ${active ? 'text-on-primary/80' : 'text-outline'}`}>
                                            {desc}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                        {errors.role && <p className="text-error text-xs mt-1 font-semibold">{errors.role.message}</p>}
                    </div>

                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-xs font-bold text-on-surface-variant block mb-1">Username *</label>
                                <div className="relative flex items-center">
                                    <User className="w-4 h-4 text-outline absolute left-3 pointer-events-none" />
                                    <input {...register('username')} placeholder="rahul_tech" className={inputCls(errors.username)} />
                                </div>
                                {errors.username && <p className="text-error text-xs mt-1">{errors.username.message}</p>}
                            </div>

                            <div>
                                <label className="text-xs font-bold text-on-surface-variant block mb-1">10-Digit Phone *</label>
                                <div className="relative flex items-center">
                                    <Phone className="w-4 h-4 text-outline absolute left-3 pointer-events-none" />
                                    <input {...register('phone')} placeholder="9876543210" className={inputCls(errors.phone)} />
                                </div>
                                {errors.phone && <p className="text-error text-xs mt-1">{errors.phone.message}</p>}
                            </div>
                        </div>

                        <div>
                            <label className="text-xs font-bold text-on-surface-variant block mb-1">Email Address *</label>
                            <div className="relative flex items-center">
                                <Mail className="w-4 h-4 text-outline absolute left-3 pointer-events-none" />
                                <input {...register('email')} type="email" placeholder="you@example.com" className={inputCls(errors.email)} />
                            </div>
                            {errors.email && <p className="text-error text-xs mt-1">{errors.email.message}</p>}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-xs font-bold text-on-surface-variant block mb-1">Password *</label>
                                <div className="relative flex items-center">
                                    <Lock className="w-4 h-4 text-outline absolute left-3 pointer-events-none" />
                                    <input
                                        {...register('password')}
                                        type={showPass ? 'text' : 'password'}
                                        placeholder="Min 8 characters"
                                        className={`${inputCls(errors.password)} pr-10`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPass((p) => !p)}
                                        className="absolute right-3 text-outline"
                                    >
                                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                    </button>
                                </div>
                                {errors.password && <p className="text-error text-xs mt-1">{errors.password.message}</p>}
                            </div>

                            <div>
                                <label className="text-xs font-bold text-on-surface-variant block mb-1">Confirm Password *</label>
                                <div className="relative flex items-center">
                                    <Lock className="w-4 h-4 text-outline absolute left-3 pointer-events-none" />
                                    <input
                                        {...register('confirmPassword')}
                                        type={showConfirm ? 'text' : 'password'}
                                        placeholder="Repeat password"
                                        className={`${inputCls(errors.confirmPassword)} pr-10`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowConfirm((p) => !p)}
                                        className="absolute right-3 text-outline"
                                    >
                                        {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                    </button>
                                </div>
                                {errors.confirmPassword && (
                                    <p className="text-error text-xs mt-1">{errors.confirmPassword.message}</p>
                                )}
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="w-full h-11 bg-primary text-on-primary font-bold rounded-lg shadow-sm hover:bg-primary-container active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                            {isSubmitting ? (
                                <div className="animate-spin rounded-full h-5 w-5 border-2 border-on-primary border-t-transparent" />
                            ) : (
                                <>
                                    <UserCheck className="w-4 h-4" />
                                    <span>Establish Workstation</span>
                                </>
                            )}
                        </button>
                    </form>

                    <div className="mt-4 pt-3 border-t border-outline-variant text-center text-xs text-on-surface-variant">
                        Already registered?{' '}
                        <Link to="/login" className="text-primary font-bold hover:underline">
                            Log in here
                        </Link>
                    </div>
                </div>
            </main>
            <div className="fixed bottom-0 left-0 w-full h-1 bg-primary" />
        </div>
    );
}

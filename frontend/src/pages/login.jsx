import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { ArrowRight, Eye, EyeOff, Lock, User, Wrench } from 'lucide-react';
import { getStoredToken, getUserDetails, signin, useUserContext } from '../services';

const loginSchema = z.object({
    username: z.string().min(1, 'Username is required'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
});

export default function Login() {
    const navigate = useNavigate();
    const { user, setUser } = useUserContext();
    const [showPass, setShowPass] = useState(false);

    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting },
    } = useForm({
        resolver: zodResolver(loginSchema),
        defaultValues: { username: '', password: '' },
    });

    useEffect(() => {
        if (user !== null) {
            navigate('/dashboard', { replace: true });
        }
    }, [user, navigate]);

    const onSubmit = async (values) => {
        try {
            const response = await signin(values);
            if (response.status === 200) {
                const token = getStoredToken()?.key;
                const details = await getUserDetails(token);
                setUser(details);
                toast.success('Successfully logged in!');
                navigate('/dashboard');
            } else {
                toast.error('Invalid credentials or user not found');
            }
        } catch {
            toast.error('Unable to connect to the authentication server');
        }
    };

    return (
        <div className="bg-background text-on-background min-h-screen flex flex-col justify-center">
            <main className="flex-grow flex flex-col justify-center px-margin-mobile md:px-margin-desktop py-xl max-w-md mx-auto w-full">
                {/* Brand Header */}
                <div className="flex flex-col items-center text-center mb-8">
                    <div className="w-16 h-16 bg-primary text-on-primary rounded-2xl flex items-center justify-center shadow-md mb-4">
                        <Wrench className="w-8 h-8" />
                    </div>
                    <h1 className="font-headline-xl text-primary font-bold mb-1">RepairBharat</h1>
                    <p className="font-body-md text-on-surface-variant font-medium">
                        Unified B2B &amp; Customer Repair OS
                    </p>
                </div>

                {/* Card */}
                <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 shadow-sm space-y-5">
                    <div>
                        <h2 className="font-headline-lg text-on-surface">Welcome Back</h2>
                        <p className="text-sm text-on-surface-variant mt-0.5">
                            Sign in — your role workspace loads automatically.
                        </p>
                    </div>

                    <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
                        <div>
                            <label className="font-label-md text-on-surface-variant block mb-1" htmlFor="login-username">
                                Username
                            </label>
                            <div className="relative flex items-center">
                                <User className="w-4 h-4 text-outline absolute left-3 pointer-events-none" />
                                <input
                                    id="login-username"
                                    type="text"
                                    placeholder="Enter username"
                                    {...register('username')}
                                    className={`w-full h-11 pl-10 pr-3 bg-surface border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:outline-none ${
                                        errors.username ? 'border-error' : 'border-outline-variant'
                                    }`}
                                />
                            </div>
                            {errors.username && (
                                <p className="text-error text-xs mt-1 font-semibold">{errors.username.message}</p>
                            )}
                        </div>

                        <div>
                            <label className="font-label-md text-on-surface-variant block mb-1" htmlFor="login-password">
                                Password
                            </label>
                            <div className="relative flex items-center">
                                <Lock className="w-4 h-4 text-outline absolute left-3 pointer-events-none" />
                                <input
                                    id="login-password"
                                    type={showPass ? 'text' : 'password'}
                                    placeholder="••••••••"
                                    {...register('password')}
                                    className={`w-full h-11 pl-10 pr-10 bg-surface border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:outline-none ${
                                        errors.password ? 'border-error' : 'border-outline-variant'
                                    }`}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPass((p) => !p)}
                                    className="absolute right-3 text-outline hover:text-on-surface"
                                    aria-label="Toggle password visibility"
                                >
                                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                            {errors.password && (
                                <p className="text-error text-xs mt-1 font-semibold">{errors.password.message}</p>
                            )}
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
                                    <span>Sign In</span>
                                    <ArrowRight className="w-4 h-4" />
                                </>
                            )}
                        </button>
                    </form>

                    <div className="pt-2 border-t border-outline-variant text-center text-xs text-on-surface-variant">
                        New to RepairBharat?{' '}
                        <Link to="/register" className="text-primary font-bold hover:underline">
                            Create an account
                        </Link>
                    </div>
                </div>
            </main>
            <div className="fixed bottom-0 left-0 w-full h-1 bg-primary" />
        </div>
    );
}

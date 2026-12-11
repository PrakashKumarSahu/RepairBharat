import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, isValid, parseISO } from 'date-fns';
import { Bell, LogOut, Menu, Settings, X } from 'lucide-react';
import { useUserContext } from '../../services';
import {
    fetchNotifications,
    fetchUnreadNotificationCount,
    markNotificationsRead,
} from '../../services/api';
import { ProfileSettingsModal } from './ProfileSettingsModal';

function formatNotifDate(val) {
    if (!val) return '';
    try {
        const d = parseISO(val);
        return isValid(d) ? format(d, 'dd MMM, hh:mm a') : '';
    } catch {
        return '';
    }
}

export function Navbar({ mobileMenuOpen, onMobileMenuToggle }) {
    const { user, logout } = useUserContext();
    const qc = useQueryClient();
    const [bellOpen, setBellOpen] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const bellRef = useRef(null);

    const { data: unreadCount = 0 } = useQuery({
        queryKey: ['unread-notifications'],
        queryFn: fetchUnreadNotificationCount,
        enabled: !!user,
        refetchInterval: 30_000,
    });

    const { data: notifications = [], refetch: refetchNotifications } = useQuery({
        queryKey: ['notifications'],
        queryFn: fetchNotifications,
        enabled: !!user && bellOpen,
    });

    useEffect(() => {
        const handler = (e) => {
            if (bellRef.current && !bellRef.current.contains(e.target)) {
                setBellOpen(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const handleBellClick = () => {
        if (!bellOpen) refetchNotifications();
        setBellOpen((p) => !p);
    };

    const handleMarkAllRead = async () => {
        await markNotificationsRead();
        qc.setQueryData(['unread-notifications'], 0);
        qc.setQueryData(['notifications'], (prev = []) => prev.map((n) => ({ ...n, is_read: true })));
    };

    const roleLabel =
        user?.role === 'shop_owner' ? 'Shop Owner' : user?.role === 'technician' ? 'Technician' : 'Customer';
    const roleColors = {
        shop_owner: 'bg-primary/10 text-primary',
        technician: 'bg-secondary/10 text-secondary',
        customer: 'bg-surface-variant text-on-surface-variant',
    };

    return (
        <>
            <header className="fixed top-0 left-0 right-0 z-40 bg-surface border-b border-outline-variant shadow-sm h-12 flex items-center px-4 gap-3 no-print">
                <button
                    type="button"
                    className="md:hidden text-on-surface"
                    onClick={onMobileMenuToggle}
                    aria-label="Toggle menu"
                >
                    {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                </button>

                <span className="font-bold text-primary text-lg tracking-tight select-none">
                    RepairBharat
                </span>

                <span className="flex-1" />

                {user && (
                    <span className={`hidden sm:inline-flex text-xs font-semibold px-2.5 py-0.5 rounded-full ${roleColors[user.role] || ''}`}>
                        {roleLabel}
                    </span>
                )}

                {user && (
                    <div className="relative" ref={bellRef}>
                        <button
                            type="button"
                            onClick={handleBellClick}
                            className="relative p-1.5 rounded-lg text-on-surface hover:text-primary hover:bg-surface-container transition-colors"
                            aria-label="Notifications"
                        >
                            <Bell className="w-5 h-5" />
                            {unreadCount > 0 && (
                                <span className="absolute -top-0.5 -right-0.5 bg-error text-on-error text-[10px] font-bold rounded-full min-w-[16px] h-4 flex items-center justify-center px-1">
                                    {unreadCount > 9 ? '9+' : unreadCount}
                                </span>
                            )}
                        </button>

                        {bellOpen && (
                            <div className="absolute right-0 top-10 w-80 bg-surface border border-outline-variant rounded-xl shadow-lg z-50 overflow-hidden">
                                <div className="flex items-center justify-between px-4 py-2 border-b border-outline-variant">
                                    <span className="font-semibold text-sm text-on-surface">Notifications</span>
                                    {unreadCount > 0 && (
                                        <button
                                            type="button"
                                            onClick={handleMarkAllRead}
                                            className="text-xs text-primary hover:underline font-medium"
                                        >
                                            Mark all read
                                        </button>
                                    )}
                                </div>
                                <div className="max-h-72 overflow-y-auto divide-y divide-outline-variant">
                                    {notifications.length === 0 ? (
                                        <p className="text-center text-xs text-on-surface-variant py-6">No notifications yet</p>
                                    ) : (
                                        notifications.map((n) => (
                                            <div key={n.id} className={`px-4 py-3 ${n.is_read ? 'opacity-60' : 'bg-primary/5'}`}>
                                                <p className="text-xs font-semibold text-on-surface">{n.title}</p>
                                                <p className="text-xs text-on-surface-variant mt-0.5 line-clamp-2">{n.body}</p>
                                                <p className="text-[10px] text-outline mt-1">{formatNotifDate(n.created_at)}</p>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {user && (
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setSettingsOpen(true)}
                            className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors"
                            aria-label="Account Settings"
                            title="Profile & Shop Settings"
                        >
                            <Settings className="w-4 h-4" />
                            <span className="hidden sm:inline truncate max-w-[110px] font-medium">{user.username}</span>
                        </button>
                        <button
                            type="button"
                            onClick={logout}
                            className="p-1.5 rounded-lg text-on-surface hover:text-error hover:bg-error-container/30 transition-colors"
                            aria-label="Logout"
                            title="Logout"
                        >
                            <LogOut className="w-4 h-4" />
                        </button>
                    </div>
                )}
            </header>

            <ProfileSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        </>
    );
}

export default Navbar;

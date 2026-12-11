import { useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import { CheckCircle2, Clock, Search, Store, UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import { createJoinRequest, fetchShops } from '../../services/api';

function safeDate(val) {
    if (!val) return '';
    try {
        const d = parseISO(val);
        return isValid(d) ? format(d, 'dd MMM yyyy') : '';
    } catch {
        return '';
    }
}

/**
 * ShopJoinBanner — deduplicated Shop Search + Join Request manager for unlinked technicians.
 */
export function ShopJoinBanner({ joinRequests = [], onJoinedOrRequested }) {
    const [searchInput, setSearchInput] = useState('');
    const [results, setResults] = useState([]);
    const [searching, setSearching] = useState(false);

    const handleSearch = async (e) => {
        e.preventDefault();
        if (!searchInput.trim()) {
            toast.error('Enter a shop name, owner username, or Shop ID.');
            return;
        }
        setSearching(true);
        try {
            const list = await fetchShops(searchInput.trim());
            setResults(list);
            if (list.length === 0) toast.error('No registered shops matched your search.');
        } catch {
            toast.error('Shop search failed.');
        } finally {
            setSearching(false);
        }
    };

    const handleRequest = async (shopId) => {
        try {
            await createJoinRequest(shopId);
            toast.success('Join request submitted! Awaiting shop owner approval.');
            onJoinedOrRequested?.();
        } catch (err) {
            toast.error(err?.response?.data?.detail || 'Could not submit join request.');
        }
    };

    return (
        <div className="space-y-5 animate-fadeIn text-left">
            <div className="bg-primary/5 border border-primary/20 rounded-xl p-5 space-y-4">
                <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary text-on-primary flex items-center justify-center shrink-0">
                        <Store className="w-5 h-5" />
                    </div>
                    <div className="flex-1">
                        <h2 className="font-bold text-lg text-primary">Find &amp; Join a Repair Shop</h2>
                        <p className="text-xs text-on-surface-variant mt-0.5">
                            Search for registered workshops by shop name, city/address, or owner username and send a join request.
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSearch} className="flex gap-2">
                    <div className="relative flex-1">
                        <Search className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            placeholder="Search shop name, address, owner, or ID..."
                            className="w-full h-11 pl-9 pr-3 border border-outline-variant rounded-lg text-sm bg-surface-container-lowest focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                    </div>
                    <button
                        type="submit"
                        disabled={searching}
                        className="h-11 px-5 bg-primary text-on-primary rounded-lg font-bold text-sm shadow active:scale-95 transition-all disabled:opacity-50"
                    >
                        {searching ? 'Searching...' : 'Search'}
                    </button>
                </form>

                {results.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        {results.map((shop) => {
                            const existing = joinRequests.find((r) => r.shop === shop.id);
                            const isPending = existing?.status === 'pending';
                            const isApproved = existing?.status === 'approved';
                            const isRejected = existing?.status === 'rejected';
                            return (
                                <div
                                    key={shop.id}
                                    className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant flex flex-col justify-between gap-3 shadow-sm"
                                >
                                    <div>
                                        <h4 className="font-bold text-sm text-primary">{shop.shop_name}</h4>
                                        <p className="text-[11px] text-outline font-semibold">
                                            Owner: {shop.owner_username} · Shop #{shop.id}
                                        </p>
                                        {shop.shop_address && (
                                            <p className="text-xs text-on-surface-variant mt-1">{shop.shop_address}</p>
                                        )}
                                    </div>
                                    <button
                                        type="button"
                                        disabled={isPending || isApproved}
                                        onClick={() => handleRequest(shop.id)}
                                        className={`w-full h-9 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                                            isApproved
                                                ? 'bg-secondary-container text-on-secondary-container cursor-default'
                                                : isPending
                                                    ? 'bg-primary/15 text-primary cursor-not-allowed'
                                                    : 'bg-primary text-on-primary hover:bg-primary-container active:scale-95'
                                        }`}
                                    >
                                        {isApproved ? (
                                            <><CheckCircle2 className="w-3.5 h-3.5" /> Linked</>
                                        ) : isPending ? (
                                            <><Clock className="w-3.5 h-3.5" /> Awaiting Approval</>
                                        ) : (
                                            <><UserPlus className="w-3.5 h-3.5" /> {isRejected ? 'Re-apply to Join' : 'Request to Join'}</>
                                        )}
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Join Requests Ledger */}
            {joinRequests.length > 0 && (
                <div className="bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden shadow-sm">
                    <div className="p-4 border-b border-outline-variant">
                        <h3 className="font-bold text-sm text-primary">Your Shop Join Requests</h3>
                    </div>
                    <div className="divide-y divide-outline-variant">
                        {joinRequests.map((r) => (
                            <div key={r.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                                <div>
                                    <p className="font-bold text-on-surface">{r.shop_name}</p>
                                    <p className="text-outline">
                                        Owner: {r.owner_username} · {safeDate(r.created_at)}
                                    </p>
                                </div>
                                <span
                                    className={`px-2.5 py-0.5 rounded-full font-bold uppercase text-[10px] border ${
                                        r.status === 'approved'
                                            ? 'bg-secondary-container text-on-secondary-container border-secondary/20'
                                            : r.status === 'rejected'
                                                ? 'bg-error-container text-on-error-container border-error/20'
                                                : 'bg-amber-50 text-amber-700 border-amber-200'
                                    }`}
                                >
                                    {r.status}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

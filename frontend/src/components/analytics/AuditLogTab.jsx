import { useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import { Search, ShieldCheck } from 'lucide-react';
import { useAuditLog } from '../../hooks/useRepairData';
import { Pagination } from '../ui/Pagination';
import { SkeletonRow } from '../ui/Skeleton';
import { EmptyState } from '../ui/EmptyState';

function fmtDate(val) {
    if (!val) return '—';
    try {
        const d = parseISO(val);
        return isValid(d) ? format(d, 'dd MMM yyyy, hh:mm a') : '—';
    } catch {
        return '—';
    }
}

/**
 * AuditLogTab — tenant-scoped audit trail viewer for Shop Owners with server-side pagination & search.
 */
export function AuditLogTab() {
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const { data, isPending } = useAuditLog(page, search);

    const rows = data?.results ?? (Array.isArray(data) ? data : []);
    const totalCount = data?.count ?? rows.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / 20));

    return (
        <div className="space-y-4 animate-fadeIn text-left">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="font-headline-lg text-[26px] font-bold text-primary">Activity Audit Log</h2>
                    <p className="text-sm text-on-surface-variant">
                        Immutable security &amp; operational trail scoped to your shop organization.
                    </p>
                </div>

                <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(1);
                        }}
                        placeholder="Filter action, user, resource..."
                        className="w-full h-10 pl-9 pr-3 rounded-lg border border-outline-variant bg-surface-container-lowest text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                </div>
            </div>

            {isPending ? (
                <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-4">
                    <table className="w-full">
                        <tbody>
                            {Array.from({ length: 5 }).map((_, idx) => (
                                <SkeletonRow key={idx} cols={4} />
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : rows.length === 0 ? (
                <EmptyState IconComponent={ShieldCheck} message="No activity logs recorded yet." />
            ) : (
                <div className="bg-surface-container-lowest rounded-xl border border-outline-variant shadow-sm overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-surface-container-low text-outline uppercase font-bold text-[11px] border-b border-outline-variant">
                            <tr>
                                <th className="p-3">Timestamp</th>
                                <th className="p-3">Actor</th>
                                <th className="p-3">Action</th>
                                <th className="p-3">Resource</th>
                                <th className="p-3">IP</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant">
                            {rows.map((log) => (
                                <tr key={log.id} className="hover:bg-surface-container-low/40">
                                    <td className="p-3 text-outline whitespace-nowrap">{fmtDate(log.created_at)}</td>
                                    <td className="p-3 font-semibold text-on-surface">{log.username}</td>
                                    <td className="p-3">
                                        <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-mono font-bold text-[10px]">
                                            {log.action}
                                        </span>
                                    </td>
                                    <td className="p-3 text-on-surface-variant">
                                        {log.resource_type}#{log.resource_id ?? '—'}
                                    </td>
                                    <td className="p-3 font-mono text-outline">{log.ip_address || '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
    );
}

import { useState } from 'react';
import {
    createFilteredRowModel,
    createPaginatedRowModel,
    createSortedRowModel,
    filterFn_includesString,
    globalFilteringFeature,
    rowPaginationFeature,
    rowSortingFeature,
    sortFn_alphanumeric,
    tableFeatures,
    useTable,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react';
import { Pagination } from './Pagination';
import { EmptyState } from './EmptyState';

const DATA_TABLE_FEATURES = tableFeatures({
    globalFilteringFeature,
    rowSortingFeature,
    rowPaginationFeature,
    filteredRowModel: createFilteredRowModel(),
    sortedRowModel: createSortedRowModel(),
    paginatedRowModel: createPaginatedRowModel(),
    filterFns: { includesString: filterFn_includesString },
    sortFns: { alphanumeric: sortFn_alphanumeric },
});

const EMPTY_DATA = [];

/**
 * DataTable — reusable searchable, sortable, client-paginated table backed by @tanstack/react-table v9.
 */
export function DataTable({
    data = EMPTY_DATA,
    columns,
    searchPlaceholder = 'Search...',
    pageSize = 10,
    emptyMessage = 'No records found.',
    emptyIcon,
    headerActions,
}) {
    const [globalFilter, setGlobalFilter] = useState('');
    const [sorting, setSorting] = useState([]);
    const [pagination, setPagination] = useState({ pageIndex: 0, pageSize });

    const table = useTable({
        features: DATA_TABLE_FEATURES,
        columns,
        data: data ?? EMPTY_DATA,
        globalFilterFn: 'includesString',
        state: { globalFilter, sorting, pagination },
        onGlobalFilterChange: (val) => {
            setGlobalFilter(val);
            setPagination((p) => ({ ...p, pageIndex: 0 }));
        },
        onSortingChange: setSorting,
        onPaginationChange: setPagination,
    });

    const rows = table.getRowModel().rows;
    const totalPages = table.getPageCount();

    return (
        <div className="space-y-3">
            {(searchPlaceholder || headerActions) && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="relative flex-1 max-w-sm">
                        <Search className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="search"
                            value={globalFilter}
                            onChange={(e) => table.setGlobalFilter(e.target.value)}
                            placeholder={searchPlaceholder}
                            className="w-full h-10 pl-9 pr-3 rounded-lg border border-outline-variant bg-surface-container-lowest text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                    </div>
                    {headerActions && <div className="flex items-center gap-2 flex-wrap">{headerActions}</div>}
                </div>
            )}

            {rows.length === 0 ? (
                <EmptyState IconComponent={emptyIcon} message={emptyMessage} />
            ) : (
                <div className="bg-surface-container-lowest rounded-xl border border-outline-variant shadow-sm overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                        <thead className="bg-surface-container-low text-outline uppercase font-bold text-[11px] border-b border-outline-variant">
                            {table.getHeaderGroups().map((group) => (
                                <tr key={group.id}>
                                    {group.headers.map((header) => {
                                        const canSort = header.column.getCanSort?.();
                                        const sorted = header.column.getIsSorted?.();
                                        return (
                                            <th
                                                key={header.id}
                                                onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                                                className={`p-3 whitespace-nowrap ${canSort ? 'cursor-pointer select-none hover:text-primary' : ''}`}
                                            >
                                                <div className="inline-flex items-center gap-1">
                                                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                                                    {canSort && (
                                                        sorted === 'asc' ? (
                                                            <ArrowUp className="w-3 h-3 text-primary" />
                                                        ) : sorted === 'desc' ? (
                                                            <ArrowDown className="w-3 h-3 text-primary" />
                                                        ) : (
                                                            <ArrowUpDown className="w-3 h-3 opacity-40" />
                                                        )
                                                    )}
                                                </div>
                                            </th>
                                        );
                                    })}
                                </tr>
                            ))}
                        </thead>
                        <tbody className="divide-y divide-outline-variant">
                            {rows.map((row) => (
                                <tr key={row.id} className="hover:bg-surface-container-low/50 transition-colors">
                                    {row.getAllCells().map((cell) => (
                                        <td key={cell.id} className="p-3 align-middle">
                                            <table.FlexRender cell={cell} />
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <Pagination
                currentPage={pagination.pageIndex + 1}
                totalPages={totalPages}
                onPageChange={(page) => setPagination((p) => ({ ...p, pageIndex: page - 1 }))}
            />
        </div>
    );
}

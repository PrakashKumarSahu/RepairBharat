import { useCallback, useMemo } from 'react';
import { createColumnHelper } from '@tanstack/react-table';
import { AlertTriangle, Cpu, Minus, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { DataTable } from '../ui/DataTable';
import { updateInventoryItem } from '../../services/api';
import { formatRupee } from '../../utils/status';

const colHelper = createColumnHelper();

/**
 * InventoryTab — Shop Owner spare parts inventory catalog with inline quick stock adjust.
 */
export function InventoryTab({ inventory = [], onOpenAddModal, onInventoryUpdated }) {
    const handleAdjustStock = useCallback(async (item, delta) => {
        const nextStock = Math.max(0, Number(item.stock_level || 0) + delta);
        if (nextStock === item.stock_level) return;
        try {
            await updateInventoryItem(item.id, { stock_level: nextStock });
            toast.success(`${item.name}: stock updated to ${nextStock}`);
            onInventoryUpdated?.();
        } catch {
            toast.error('Failed to adjust stock level');
        }
    }, [onInventoryUpdated]);

    const columns = useMemo(
        () => [
            colHelper.accessor('name', {
                header: 'Part / SKU',
                cell: ({ row }) => {
                    const it = row.original;
                    return (
                        <div className="flex items-center gap-2.5">
                            {it.image && (
                                <img
                                    src={it.image}
                                    alt={it.name}
                                    className="w-9 h-9 rounded-lg object-cover border border-outline-variant shrink-0"
                                />
                            )}
                            <div>
                                <p className="font-bold text-xs text-on-surface">{it.name}</p>
                                <p className="text-[10px] font-mono text-outline">{it.sku}</p>
                            </div>
                        </div>
                    );
                },
            }),
            colHelper.accessor('category', {
                header: 'Category',
                cell: (info) => (
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-surface-container text-primary">
                        {info.getValue()}
                    </span>
                ),
            }),
            colHelper.accessor('selling_price', {
                header: 'Selling Price',
                cell: (info) => <span className="font-bold text-xs text-primary">{formatRupee(info.getValue())}</span>,
            }),
            colHelper.accessor('stock_level', {
                header: 'Stock Level',
                cell: ({ row }) => {
                    const it = row.original;
                    const isLow = it.stock_level <= it.low_stock_threshold;
                    return (
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => handleAdjustStock(it, -1)}
                                disabled={it.stock_level <= 0}
                                className="w-7 h-7 rounded-md border border-outline-variant flex items-center justify-center hover:bg-surface-container disabled:opacity-40"
                                aria-label="Decrease stock"
                            >
                                <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className={`font-bold text-xs min-w-[28px] text-center ${isLow ? 'text-error' : 'text-on-surface'}`}>
                                {it.stock_level}
                            </span>
                            <button
                                type="button"
                                onClick={() => handleAdjustStock(it, 1)}
                                className="w-7 h-7 rounded-md border border-outline-variant flex items-center justify-center hover:bg-surface-container"
                                aria-label="Increase stock"
                            >
                                <Plus className="w-3.5 h-3.5" />
                            </button>
                            {isLow && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-error bg-error-container px-2 py-0.5 rounded-full">
                                    <AlertTriangle className="w-3 h-3" /> Low
                                </span>
                            )}
                        </div>
                    );
                },
            }),
        ],
        [handleAdjustStock]
    );

    return (
        <div className="space-y-4 animate-fadeIn text-left">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="font-headline-lg text-[26px] font-bold text-primary">Spares Inventory Catalog</h2>
                    <p className="text-sm text-on-surface-variant">
                        Track part SKUs, HSN/GST rates, and adjust live stock levels inline.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={onOpenAddModal}
                    className="h-10 px-4 bg-primary text-on-primary hover:bg-primary-container rounded-lg font-bold text-xs inline-flex items-center gap-1.5 shadow active:scale-95 transition-all"
                >
                    <Plus className="w-4 h-4" />
                    <span>Add Spare Part</span>
                </button>
            </div>

            <DataTable
                data={inventory}
                columns={columns}
                searchPlaceholder="Search part name, SKU, category..."
                emptyMessage="No spare parts registered yet."
                emptyIcon={Cpu}
            />
        </div>
    );
}

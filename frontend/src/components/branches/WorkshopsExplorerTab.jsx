import { useState } from 'react';
import { Calendar, Compass, MapPin, Navigation, Phone, Radar, Search, ShieldCheck, Star, X } from 'lucide-react';
import { EmptyState } from '../ui/EmptyState';

const CATEGORIES = [
    { code: 'Screen',    label: 'Screen Repair' },
    { code: 'Battery',   label: 'Battery Replacement' },
    { code: 'Soldering', label: 'Motherboard & IC' },
    { code: 'Liquid',    label: 'Water Damage' },
    { code: 'Laptop',    label: 'Laptop Systems' },
    { code: 'Tablet',    label: 'Tablet Workbench' },
];

/**
 * WorkshopsExplorerTab — customer proximity discovery, filtering, contact & booking UI.
 */
export function WorkshopsExplorerTab({
    branches = [],
    selectedBranch,
    onSelectBranch,
    onBookBranch,
    repairType,
    onRepairTypeChange,
}) {
    const [searchQuery, setSearchQuery] = useState('');
    const [visibleLimit, setVisibleLimit] = useState(10);

    const filteredBranches = branches.filter((b) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
            (b.name || '').toLowerCase().includes(q) ||
            (b.address || '').toLowerCase().includes(q) ||
            (b.city || '').toLowerCase().includes(q) ||
            (b.specialties || '').toLowerCase().includes(q)
        );
    });

    return (
        <div className="space-y-6 animate-fadeIn text-left">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="font-headline-lg text-[26px] font-bold text-primary">Nearby Repair Workshops</h2>
                    <p className="text-sm text-on-surface-variant flex items-center gap-1.5 mt-0.5">
                        <Compass className="w-4 h-4 text-secondary" />
                        <span>Sorted by GPS proximity — contact directly or book online.</span>
                    </p>
                </div>

                <div className="relative max-w-sm w-full">
                    <Search className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Search workshop, area, specialty..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-11 pl-10 pr-8 border border-outline-variant rounded-lg text-sm bg-surface-container-lowest focus:ring-2 focus:ring-primary outline-none"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-primary"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    )}
                </div>
            </div>

            {/* Category filter chips */}
            <div className="flex gap-2 overflow-x-auto pb-1">
                <button
                    type="button"
                    onClick={() => {
                        onRepairTypeChange('');
                        setVisibleLimit(10);
                    }}
                    className={`px-4 py-2 rounded-full text-xs font-bold shrink-0 transition-all ${
                        repairType === ''
                            ? 'bg-primary text-on-primary shadow-sm'
                            : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                    }`}
                >
                    All Specialties
                </button>
                {CATEGORIES.map((c) => (
                    <button
                        key={c.code}
                        type="button"
                        onClick={() => {
                            onRepairTypeChange(c.code);
                            setVisibleLimit(10);
                        }}
                        className={`px-4 py-2 rounded-full text-xs font-bold shrink-0 transition-all ${
                            repairType === c.code
                                ? 'bg-primary text-on-primary shadow-sm'
                                : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                        }`}
                    >
                        {c.label}
                    </button>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 space-y-3">
                    <span className="text-xs font-bold text-outline uppercase tracking-wider block">
                        Nearby Workshops ({filteredBranches.length})
                    </span>

                    {filteredBranches.length === 0 ? (
                        <EmptyState
                            IconComponent={MapPin}
                            message="No workshops match your current search or specialty filter."
                            action={{
                                label: 'Reset Filters',
                                onClick: () => {
                                    onRepairTypeChange('');
                                    setSearchQuery('');
                                },
                            }}
                        />
                    ) : (
                        <>
                            {filteredBranches.slice(0, visibleLimit).map((b) => {
                                const isSelected = selectedBranch?.id === b.id;
                                const specs = (b.specialties || '')
                                    .split(',')
                                    .map((s) => s.trim())
                                    .filter(Boolean);

                                return (
                                    <div
                                        key={b.id}
                                        onClick={() => onSelectBranch(b)}
                                        className={`p-5 rounded-xl border transition-all cursor-pointer shadow-sm hover:shadow-md ${
                                            isSelected
                                                ? 'bg-surface-container-low border-primary ring-2 ring-primary/20'
                                                : 'bg-surface-container-lowest border-outline-variant'
                                        }`}
                                    >
                                        <div className="flex justify-between items-start gap-2 flex-wrap">
                                            <div className="flex-1 min-w-[200px]">
                                                <h4 className="font-bold text-base text-on-surface flex items-center gap-1.5">
                                                    <span>{b.name}</span>
                                                    {b.rating >= 4.7 && (
                                                        <ShieldCheck className="w-4 h-4 text-secondary shrink-0" title="Top Rated" />
                                                    )}
                                                </h4>
                                                <p className="text-xs text-on-surface-variant mt-1 flex items-start gap-1">
                                                    <MapPin className="w-3.5 h-3.5 text-outline shrink-0 mt-0.5" />
                                                    <span>{b.address}{b.city ? `, ${b.city}` : ''}</span>
                                                </p>
                                                {specs.length > 0 && (
                                                    <div className="flex gap-1.5 mt-2 flex-wrap">
                                                        {specs.map((spec, idx) => (
                                                            <span
                                                                key={idx}
                                                                className="text-[10px] font-bold px-2 py-0.5 bg-surface-container rounded text-primary uppercase font-mono"
                                                            >
                                                                {spec}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>

                                            <div className="text-right flex flex-col items-end shrink-0 gap-1">
                                                <span className="inline-flex items-center gap-1 bg-secondary/10 px-2 py-0.5 rounded text-secondary font-bold text-xs">
                                                    <Star className="w-3 h-3 fill-secondary" />
                                                    {b.rating}
                                                    <span className="text-[10px] text-outline font-normal">({b.reviews_count})</span>
                                                </span>
                                                <span className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                                                    {b.distance} km
                                                </span>
                                            </div>
                                        </div>

                                        <div className="mt-4 pt-3 border-t border-outline-variant/40 flex justify-between items-center gap-2 flex-wrap">
                                            {b.phone ? (
                                                <a
                                                    href={`tel:${b.phone}`}
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="text-xs text-primary font-bold inline-flex items-center gap-1 hover:underline"
                                                >
                                                    <Phone className="w-3.5 h-3.5" />
                                                    <span>{b.phone}</span>
                                                </a>
                                            ) : (
                                                <span className="text-xs text-outline">Contact via directory</span>
                                            )}

                                            <div className="flex gap-2">
                                                <a
                                                    href={`https://www.google.com/maps/dir/?api=1&destination=${b.latitude},${b.longitude}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="h-8 px-3 rounded-lg border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary text-xs font-bold inline-flex items-center gap-1"
                                                >
                                                    <Navigation className="w-3.5 h-3.5" />
                                                    <span>Route</span>
                                                </a>
                                                {b.is_local_db !== false ? (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onBookBranch(b);
                                                        }}
                                                        className="h-8 px-3 bg-primary text-on-primary hover:bg-primary-container rounded-lg text-xs font-bold inline-flex items-center gap-1 shadow-sm"
                                                    >
                                                        <Calendar className="w-3.5 h-3.5" />
                                                        <span>Book Now</span>
                                                    </button>
                                                ) : (
                                                    <span className="text-[10px] text-outline font-semibold uppercase flex items-center bg-surface-container px-2.5 h-8 rounded-lg">
                                                        Directory
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}

                            {filteredBranches.length > visibleLimit && (
                                <div className="pt-2 text-center">
                                    <button
                                        type="button"
                                        onClick={() => setVisibleLimit((p) => p + 10)}
                                        className="px-5 h-10 bg-surface-container text-primary font-bold rounded-lg text-xs hover:bg-surface-container-high"
                                    >
                                        Load More Workshops
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>

                {/* Desktop Proximity Radar */}
                <div className="lg:col-span-5 sticky top-16 hidden lg:block">
                    <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant shadow-sm flex flex-col items-center text-center">
                        <div className="w-full flex justify-between items-center mb-3">
                            <span className="text-xs font-bold text-outline uppercase tracking-wider flex items-center gap-1">
                                <Radar className="w-4 h-4 text-primary" /> Proximity Sweep
                            </span>
                            <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                                Live GPS
                            </span>
                        </div>

                        <div className="w-[260px] h-[260px] rounded-full border-2 border-outline-variant relative overflow-hidden bg-[#0d1527] shadow-inner flex items-center justify-center">
                            <div className="absolute w-[200px] h-[200px] rounded-full border border-primary/25 pointer-events-none" />
                            <div className="absolute w-[130px] h-[130px] rounded-full border border-primary/35 pointer-events-none" />
                            <div className="absolute w-[65px] h-[65px] rounded-full border border-primary/45 pointer-events-none" />
                            <div className="w-3 h-3 rounded-full bg-secondary shadow-[0_0_12px_#92f5a4] z-10" title="Your Location" />
                            {filteredBranches.slice(0, 8).map((b, i) => {
                                const angle = (i * 137.5 * Math.PI) / 180;
                                const radius = Math.min(110, Math.max(24, b.distance * 10));
                                const x = Math.cos(angle) * radius;
                                const y = Math.sin(angle) * radius;
                                const active = selectedBranch?.id === b.id;
                                return (
                                    <button
                                        key={b.id}
                                        type="button"
                                        onClick={() => onSelectBranch(b)}
                                        title={`${b.name} (${b.distance} km)`}
                                        style={{ transform: `translate(${x}px, ${y}px)` }}
                                        className={`absolute w-3.5 h-3.5 rounded-full transition-transform ${
                                            active
                                                ? 'bg-warning scale-125 ring-4 ring-white/40 z-20'
                                                : b.is_local_db !== false
                                                    ? 'bg-primary-fixed hover:scale-125'
                                                    : 'bg-outline'
                                        }`}
                                    />
                                );
                            })}
                        </div>
                        <p className="text-[11px] text-outline mt-3">
                            Click any pin on the radar to inspect workshop details and book directly.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}

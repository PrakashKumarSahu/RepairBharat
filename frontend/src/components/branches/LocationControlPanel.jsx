import { MapPin, Navigation, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';

const MUMBAI_STATIONS = [
    { label: 'Andheri West, Mumbai', value: '19.1136|72.8697' },
    { label: 'Bandra, Mumbai',       value: '19.0596|72.8295' },
    { label: 'Dadar, Mumbai',        value: '19.0178|72.8478' },
    { label: 'Thane West',           value: '19.2183|72.9781' },
    { label: 'Borivali West',        value: '19.2307|72.8567' },
    { label: 'Kurla, Mumbai',        value: '19.0726|72.8845' },
];

/**
 * LocationControlPanel — shared GPS & city hub switcher for Customer & Technician dashboards.
 */
export function LocationControlPanel({
    userLat,
    userLng,
    locationMethod,
    locationProviderInfo,
    onLocationChange,
    showStationSelector = false,
}) {
    const currentKey = `${Number(userLat).toFixed(4)}|${Number(userLng).toFixed(4)}`;

    const handleAutoFetch = () => {
        if (!navigator.geolocation) {
            toast.error('Geolocation API is not supported by this browser.');
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                onLocationChange({
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                    method: 'device_gps',
                    info: 'W3C Device GPS Telemetry',
                });
                toast.success('GPS coordinates updated!');
            },
            () => toast.error('Location permission blocked or unavailable.'),
            { enableHighAccuracy: true, timeout: 6000 }
        );
    };

    const handleSelectStation = (e) => {
        const val = e.target.value;
        if (!val) return;
        const [latStr, lngStr] = val.split('|');
        const station = MUMBAI_STATIONS.find((s) => s.value === val);
        onLocationChange({
            lat: parseFloat(latStr),
            lng: parseFloat(lngStr),
            method: 'hub_override',
            info: `Selected Hub: ${station?.label || val}`,
        });
        toast.success(`Location pinned to ${station?.label || 'station'}`);
    };

    return (
        <div className="bg-surface-container-lowest border border-outline-variant p-4 rounded-xl shadow-sm space-y-3 text-left animate-fadeIn">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0 text-primary">
                        <MapPin className="w-5 h-5" />
                    </div>
                    <div>
                        <span className="text-[10px] font-extrabold text-outline uppercase tracking-wider block">
                            Active Operating Coordinates
                        </span>
                        <p className="font-bold text-xs text-on-surface flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span className="font-mono text-primary bg-primary/5 px-2 py-0.5 rounded border border-primary/10">
                                Lat: {Number(userLat).toFixed(5)}
                            </span>
                            <span className="font-mono text-primary bg-primary/5 px-2 py-0.5 rounded border border-primary/10">
                                Lng: {Number(userLng).toFixed(5)}
                            </span>
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={handleAutoFetch}
                        className="px-3.5 h-10 bg-primary hover:bg-primary-container text-on-primary rounded-lg font-bold text-xs flex items-center gap-1.5 active:scale-95 transition-all shadow-sm"
                    >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Auto GPS</span>
                    </button>

                    {showStationSelector && (
                        <select
                            value={MUMBAI_STATIONS.some((s) => s.value === currentKey) ? currentKey : ''}
                            onChange={handleSelectStation}
                            className="h-10 px-3 rounded-lg border border-outline-variant bg-surface text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                            aria-label="Select nearby station hub"
                        >
                            <option value="">Quick Pin Station...</option>
                            {MUMBAI_STATIONS.map((s) => (
                                <option key={s.value} value={s.value}>{s.label}</option>
                            ))}
                        </select>
                    )}
                </div>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-outline font-semibold border-t border-outline-variant/50 pt-2">
                <ShieldCheck className="w-3.5 h-3.5 text-secondary shrink-0" />
                <span>
                    Mode: <strong className="text-secondary uppercase">{locationMethod.replace('_', ' ')}</strong> · {locationProviderInfo}
                </span>
            </div>
        </div>
    );
}

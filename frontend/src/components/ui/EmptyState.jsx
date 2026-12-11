import { Inbox } from 'lucide-react';

/**
 * EmptyState — centered empty-list placeholder with icon, message, and optional CTA.
 */
export function EmptyState({ icon = 'inbox', IconComponent, message, cta, action }) {
    const actionEl = cta || (action && (
        <button
            type="button"
            onClick={action.onClick}
            className="px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-semibold hover:bg-primary/90 transition-colors"
        >
            {action.label}
        </button>
    ));

    const IconComp = IconComponent || Inbox;

    return (
        <div className="bg-surface-container-lowest p-8 rounded-xl border border-surface-container text-center shadow-sm">
            {IconComponent || !icon ? (
                <IconComp className="w-12 h-12 text-outline mx-auto mb-3 stroke-[1.5]" />
            ) : (
                <span className="material-symbols-outlined text-[52px] text-outline mb-2 block">{icon}</span>
            )}
            <p className="font-semibold text-on-surface-variant text-sm">{message}</p>
            {actionEl && <div className="mt-4">{actionEl}</div>}
        </div>
    );
}

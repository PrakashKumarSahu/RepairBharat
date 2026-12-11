import { useEffect } from 'react';
import { X } from 'lucide-react';

/**
 * Modal — accessible overlay wrapper with backdrop blur, Escape close & scroll lock.
 */
export function Modal({ open, onClose, title, children, maxWidth = 'max-w-lg' }) {
    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKeyDown);
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKeyDown);
            document.body.style.overflow = prevOverflow;
        };
    }, [open, onClose]);

    if (!open) return null;

    return (
        <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto modal-backdrop"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                className={`bg-surface rounded-xl border border-outline-variant shadow-md p-6 ${maxWidth} w-full relative animate-scaleIn text-left my-8 max-h-[90vh] flex flex-col`}
                onClick={(e) => e.stopPropagation()}
            >
                <div className={`flex justify-between items-center ${title ? 'pb-3 border-b border-outline-variant mb-4' : 'mb-2'} shrink-0`}>
                    {title ? <h3 className="font-bold text-lg text-primary">{title}</h3> : <span />}
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1 rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors"
                        aria-label="Close modal"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="overflow-y-auto flex-1 pr-1">
                    {children}
                </div>
            </div>
        </div>
    );
}

export default Modal;

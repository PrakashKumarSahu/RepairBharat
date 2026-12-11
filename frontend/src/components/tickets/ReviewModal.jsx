import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Star } from 'lucide-react';
import { Modal } from '../ui/Modal';

const schema = z.object({
    rating: z.number().min(1).max(5),
    comment: z.string().optional().default(''),
});

/**
 * ReviewModal — lets customers rate a completed repair order (1–5 stars + feedback).
 */
export function ReviewModal({ open, onClose, ticket, onSubmit }) {
    const {
        register,
        control,
        handleSubmit,
        setValue,
        reset,
        formState: { isSubmitting },
    } = useForm({
        resolver: zodResolver(schema),
        defaultValues: { rating: 5, comment: '' },
    });

    const ratingVal = useWatch({ control, name: 'rating' });

    useEffect(() => {
        if (!open) reset({ rating: 5, comment: '' });
    }, [open, reset]);

    if (!ticket) return null;

    return (
        <Modal open={open} onClose={onClose} title={`Rate Repair · ${ticket.ticket_number}`} maxWidth="max-w-md">
            <form onSubmit={handleSubmit((vals) => onSubmit(ticket, vals))} className="space-y-4">
                <div>
                    <p className="text-sm font-semibold text-on-surface">
                        {ticket.device_brand} {ticket.device_model}
                    </p>
                    <p className="text-xs text-outline">{ticket.branch_name}</p>
                </div>

                <div>
                    <label className="text-xs font-bold text-outline uppercase block mb-2">Your Rating</label>
                    <div className="flex items-center gap-2">
                        {[1, 2, 3, 4, 5].map((star) => (
                            <button
                                key={star}
                                type="button"
                                onClick={() => setValue('rating', star)}
                                className="p-1 rounded-lg hover:bg-surface-container transition-colors"
                                aria-label={`Rate ${star} stars`}
                            >
                                <Star
                                    className={`w-7 h-7 ${
                                        star <= ratingVal ? 'text-amber-500 fill-amber-400' : 'text-outline-variant'
                                    }`}
                                />
                            </button>
                        ))}
                        <span className="text-sm font-bold text-primary ml-2">{ratingVal}/5</span>
                    </div>
                </div>

                <div>
                    <label className="text-xs font-bold text-outline uppercase block mb-1">Review Comment (optional)</label>
                    <textarea
                        {...register('comment')}
                        rows={3}
                        placeholder="Share how the repair quality, pricing, and turnaround felt..."
                        className="w-full border border-outline-variant rounded-lg p-3 text-sm bg-surface focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                </div>

                <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-11 bg-primary text-on-primary rounded-lg font-bold text-sm shadow disabled:opacity-50"
                >
                    {isSubmitting ? 'Submitting...' : 'Submit Review'}
                </button>
            </form>
        </Modal>
    );
}

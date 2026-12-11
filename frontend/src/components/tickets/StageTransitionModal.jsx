import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { CheckCircle2 } from 'lucide-react';
import { Modal } from '../ui/Modal';

/**
 * StageTransitionModal — prompts for optional notes before moving a ticket to a new stage.
 */
export function StageTransitionModal({ open, onClose, stageCode, stages = [], onSubmit }) {
    const stageObj = stages.find((s) => s.code === stageCode);
    const {
        register,
        handleSubmit,
        reset,
        formState: { isSubmitting },
    } = useForm({ defaultValues: { notes: '' } });

    useEffect(() => {
        if (!open) reset({ notes: '' });
    }, [open, reset]);

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={`Transition to: ${stageObj?.name ?? stageCode}`}
        >
            <form onSubmit={handleSubmit((vals) => onSubmit(vals.notes))} className="space-y-4">
                <p className="text-sm text-on-surface-variant font-medium">
                    Add transition notes for this pipeline milestone. These update the live customer timeline.
                </p>

                <div className="space-y-1.5">
                    <label className="font-bold text-xs text-outline uppercase" htmlFor="stage-notes-input">
                        Stage Notes (optional)
                    </label>
                    <textarea
                        id="stage-notes-input"
                        rows={4}
                        {...register('notes')}
                        placeholder={`e.g. Device transitioned to ${stageObj?.name ?? 'next stage'}. Parts inspected.`}
                        className="w-full border border-outline-variant rounded-lg focus:ring-2 focus:ring-primary text-sm p-3 bg-surface outline-none"
                    />
                </div>

                <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-11 bg-primary text-on-primary rounded-lg font-bold active:scale-95 transition-all flex items-center justify-center gap-2 text-sm shadow disabled:opacity-50"
                >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isSubmitting ? 'Updating...' : 'Confirm Stage Transition'}</span>
                </button>
            </form>
        </Modal>
    );
}

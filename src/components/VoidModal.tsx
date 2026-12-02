import React, { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import type { Language } from '../types';
import { t } from '../i18n';

interface VoidModalProps {
  lang: Language;
  title: string;
  onConfirm: (reason: string) => Promise<void>;
  onCancel: () => void;
}

export const VoidModal: React.FC<VoidModalProps> = ({ lang, title, onConfirm, onCancel }) => {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = reason.trim();
    if (cleaned.length < 3) {
      setError('Please enter at least 3 characters explaining why this entry is being voided.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onConfirm(cleaned);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to void entry.');
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{t(lang, 'voidRecord')}</h3>
            <p className="text-sm text-slate-500 mt-0.5">{title}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              {t(lang, 'voidReasonPrompt')}
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Duplicate entry, vendor revised bill, entered in wrong month"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              required
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <p className="text-xs text-slate-500">
            Records are never silently deleted. This entry will stay visible in audit history marked as Void with your name and reason.
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-700 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-50"
            >
              {submitting ? 'Voiding...' : t(lang, 'voidRecord')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

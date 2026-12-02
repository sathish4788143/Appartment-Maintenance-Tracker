import React, { useState } from 'react';
import { Lock, LogOut } from 'lucide-react';
import { useHub } from '../context/HubContext';
import { t } from '../i18n';

export const PinLockOverlay: React.FC = () => {
  const { isPinLocked, unlockWithPin, logout, currentResident, lang } = useHub();
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  if (!isPinLocked) return null;

  const handleDigit = (d: string) => {
    setError(false);
    const next = (pin + d).slice(0, 4);
    setPin(next);
    if (next.length === 4) {
      const ok = unlockWithPin(next);
      if (!ok) {
        setError(true);
        setTimeout(() => setPin(''), 300);
      } else {
        setPin('');
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-xs rounded-3xl bg-white p-6 text-center shadow-2xl">
        <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-800 flex items-center justify-center mx-auto mb-3">
          <Lock className="w-5 h-5" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">{t(lang, 'unlockPin')}</h2>
        <p className="text-xs text-slate-500 mt-1">
          {currentResident?.displayName} · Flat {currentResident?.apartmentId}
        </p>

        <div className="flex items-center justify-center gap-3 my-5">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`w-4 h-4 rounded-full border transition-colors ${
                pin.length > idx
                  ? 'bg-teal-700 border-teal-700'
                  : error
                    ? 'border-rose-500 bg-rose-50'
                    : 'border-slate-300 bg-slate-100'
              }`}
            />
          ))}
        </div>

        {error && <p className="text-xs text-rose-700 mb-3">Incorrect PIN. Try again.</p>}

        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((key, i) => {
            if (!key) return <div key={i} />;
            return (
              <button
                key={key}
                type="button"
                onClick={() => (key === '⌫' ? setPin((p) => p.slice(0, -1)) : handleDigit(key))}
                className="min-h-[52px] rounded-2xl bg-slate-100 text-lg font-semibold text-slate-900 hover:bg-slate-200 active:scale-95 transition tabular-nums"
              >
                {key}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={logout}
          className="mt-5 w-full min-h-[44px] text-xs font-medium text-slate-500 hover:text-slate-800 flex items-center justify-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign out instead</span>
        </button>
      </div>
    </div>
  );
};

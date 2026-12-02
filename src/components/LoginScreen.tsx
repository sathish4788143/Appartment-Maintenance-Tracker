import React, { useState } from 'react';
import { Building2, CheckCircle2, Lock, LogIn, ShieldCheck } from 'lucide-react';
import { useHub } from '../context/HubContext';
import { t } from '../i18n';
import { PWAInstallButton } from './PWAInstallButton';

export const LoginScreen: React.FC = () => {
  const {
    accessState,
    authUser,
    pendingInvite,
    lang,
    setLang,
    loginWithGoogle,
    logout,
    claimMyInvite,
  } = useHub();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSignIn = async () => {
    setBusy(true);
    setError('');
    try {
      await loginWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const handleClaim = async () => {
    setBusy(true);
    setError('');
    try {
      await claimMyInvite();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join building.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <img
            src="/icon.svg"
            alt="Venkatadri Apartments"
            className="w-8 h-8 rounded-lg shrink-0"
          />
          <span className="font-semibold text-slate-900 tracking-tight whitespace-nowrap">
            {t(lang, 'appName')}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'ta' : 'en')}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
          >
            {lang === 'en' ? 'தமிழ்' : 'English'}
          </button>
          <PWAInstallButton lang={lang} compact />
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 sm:px-6 py-6 sm:py-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Architectural Building Visual Panel */}
          <div className="lg:col-span-7 relative rounded-3xl overflow-hidden bg-teal-900 min-h-[260px] lg:min-h-[520px] flex flex-col justify-end">
            <img
              src="/src/assets/images/venkatadri_facade_1796199391139.jpg"
              alt="Venkatadri Apartments residential building in Chennai"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-top"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/15" />
            <div className="relative p-6 sm:p-8 text-white">
              <p className="text-xs font-medium text-teal-200 mb-2">
                Chennai · Flats A1, A2, B1 & B2
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {t(lang, 'appName')}
              </h1>
              <p className="mt-2 text-sm sm:text-base text-slate-200 max-w-lg leading-relaxed">
                Shared maintenance treasury, monthly statements, vendor contacts, service schedules, and transparent approvals for all four apartments.
              </p>
              <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-200">
                <span>INR (₹) Ledger</span>
                <span aria-hidden="true">·</span>
                <span>Offline Ready PWA</span>
                <span aria-hidden="true">·</span>
                <span>Audit-Logged History</span>
              </div>
            </div>
          </div>

          {/* Resident Sign-In / Access Panel */}
          <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="w-11 h-11 rounded-2xl bg-teal-50 text-teal-800 flex items-center justify-center mb-5">
                {accessState === 'unauthorized' ? (
                  <Lock className="w-5 h-5" />
                ) : accessState === 'invite_available' ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <Building2 className="w-5 h-5" />
                )}
              </div>

              {accessState === 'signed_out' && (
                <>
                  <h2 className="text-xl font-bold text-slate-900">Resident Sign-In</h2>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Sign in with your invited Google account to view monthly statements, approve maintenance requests, and download PDF/Excel reports.
                  </p>

                  <button
                    type="button"
                    onClick={handleSignIn}
                    disabled={busy}
                    className="mt-6 w-full min-h-[48px] rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800 active:scale-[0.99] transition flex items-center justify-center gap-2.5 disabled:opacity-60"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{busy ? 'Signing in...' : t(lang, 'signInGoogle')}</span>
                  </button>
                </>
              )}

              {accessState === 'invite_available' && pendingInvite && (
                <>
                  <h2 className="text-xl font-bold text-slate-900">Invitation Ready</h2>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Welcome, <strong className="text-slate-900">{pendingInvite.displayName}</strong>. You have been invited to{' '}
                    <strong className="text-slate-900">Flat {pendingInvite.apartmentId}</strong> as{' '}
                    <strong className="text-slate-900">
                      {pendingInvite.role === 'admin' ? 'Admin / Treasurer' : 'Resident Member'}
                    </strong>.
                  </p>

                  <button
                    type="button"
                    onClick={handleClaim}
                    disabled={busy}
                    className="mt-6 w-full min-h-[48px] rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800 transition flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{busy ? 'Activating...' : `Join Flat ${pendingInvite.apartmentId}`}</span>
                  </button>
                </>
              )}

              {accessState === 'unauthorized' && (
                <>
                  <h2 className="text-xl font-bold text-slate-900">Private to 4 Apartments</h2>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Signed in as <strong className="text-slate-900">{authUser?.email}</strong>, which is not yet on the Venkatadri Apartments resident list.
                  </p>
                  <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                    Please ask your current Treasurer / Admin to add your email under{' '}
                    <strong className="text-slate-900">More → Members & Roles</strong>, then sign in again.
                  </p>
                  <button
                    type="button"
                    onClick={logout}
                    className="mt-6 w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition"
                  >
                    Switch Account / {t(lang, 'signOut')}
                  </button>
                </>
              )}

              {error && (
                <p className="mt-4 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  {error}
                </p>
              )}
            </div>

            <div className="mt-8 pt-5 border-t border-slate-100 text-xs text-slate-500 space-y-1.5">
              <p className="font-medium text-slate-700">Privacy & Accountability</p>
              <p>
                Visible only to verified residents of Flats A1, A2, B1, and B2. Every update is logged with resident name and timestamp.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

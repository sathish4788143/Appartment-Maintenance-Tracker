import React, { useState } from 'react';
import {
  KeyRound,
  RefreshCw,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import { useHub } from '../context/HubContext';
import { APARTMENT_IDS, type ApartmentConfig, type ApartmentId } from '../types';

export const MembersView: React.FC = () => {
  const {
    building,
    authUser,
    currentResident,
    myPrivateContact,
    isAdmin,
    residents,
    invites,
    updateBuilding,
    saveMyPrivateContact,
    inviteMember,
    deleteInvite,
    toggleResidentRole,
    toggleResidentActive,
    syncMemberAccessAllDocs,
    lockWithPin,
  } = useHub();

  // Editable 4 apartments state
  const [aptDraft, setAptDraft] = useState<ApartmentConfig[]>(building?.apartments || []);
  const [savingApts, setSavingApts] = useState(false);

  // My Profile & PIN
  const [myName, setMyName] = useState(currentResident?.displayName || authUser?.displayName || '');
  const [myPhone, setMyPhone] = useState(myPrivateContact?.phone || '');
  const [myPin, setMyPin] = useState(myPrivateContact?.pinCode || '');

  // Invite new member
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invPhone, setInvPhone] = useState('');
  const [invApt, setInvApt] = useState<ApartmentId>('A2');
  const [invRole, setInvRole] = useState<'admin' | 'member'>('member');
  const [invPin, setInvPin] = useState('');

  const handleSaveApartments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aptDraft.length) return;
    setSavingApts(true);
    try {
      await updateBuilding(
        { apartments: aptDraft },
        'Updated apartment resident names and monthly contribution shares'
      );
    } finally {
      setSavingApts(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invEmail.trim() || !invName.trim()) return;
    await inviteMember({
      email: invEmail,
      displayName: invName,
      phone: invPhone,
      apartmentId: invApt,
      role: invRole,
      pinCode: invPin,
    });
    setInvEmail('');
    setInvName('');
    setInvPhone('');
    setInvPin('');
  };

  return (
    <div className="space-y-6">
      {/* My Profile & Optional 4-Digit Quick PIN */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await saveMyPrivateContact(myPhone, myPin, myName);
        }}
        className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">My Resident Profile & Quick PIN</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Signed in as {authUser?.email} · Flat {currentResident?.apartmentId || 'A1'} ·{' '}
              {isAdmin ? 'Admin / Treasurer' : 'Resident Member'}
            </p>
          </div>
          {myPrivateContact?.pinCode?.length === 4 && (
            <button
              type="button"
              onClick={lockWithPin}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <KeyRound className="w-3.5 h-3.5 text-teal-700" />
              <span>Lock Screen with PIN</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Display Name</label>
            <input
              value={myName}
              onChange={(e) => setMyName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Phone Number (Private)</label>
            <input
              value={myPhone}
              onChange={(e) => setMyPhone(e.target.value)}
              placeholder="+91 98400 00000"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">4-Digit Quick Lock PIN (Optional)</label>
            <input
              value={myPin}
              maxLength={4}
              inputMode="numeric"
              onChange={(e) => setMyPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="e.g., 1234"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="min-h-[42px] px-5 rounded-xl bg-teal-700 text-xs sm:text-sm font-semibold text-white hover:bg-teal-800"
          >
            Save My Profile
          </button>
        </div>
      </form>

      {/* 4 Apartments Configuration (Editable Names & Monthly Share) */}
      <form
        onSubmit={handleSaveApartments}
        className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900">4 Apartments (A1, A2, B1, B2)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Apartment names and monthly maintenance shares are editable by the current Admin / Treasurer.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {aptDraft.map((apt, idx) => (
            <div key={apt.id} className="rounded-xl border border-slate-200 p-4 space-y-2.5 bg-slate-50/50">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-teal-900">Flat {apt.id}</span>
                <span className="text-xs text-slate-500">{apt.label}</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Resident / Family Name</label>
                  <input
                    disabled={!isAdmin}
                    value={apt.residentName}
                    onChange={(e) => {
                      const copy = [...aptDraft];
                      copy[idx] = { ...apt, residentName: e.target.value };
                      setAptDraft(copy);
                    }}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Monthly Share (₹)</label>
                  <input
                    disabled={!isAdmin}
                    type="number"
                    min="0"
                    value={apt.monthlyShare}
                    onChange={(e) => {
                      const copy = [...aptDraft];
                      copy[idx] = { ...apt, monthlyShare: Number(e.target.value) || 0 };
                      setAptDraft(copy);
                    }}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono tabular-nums disabled:bg-slate-100"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        {isAdmin && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingApts}
              className="min-h-[42px] px-5 rounded-xl bg-teal-700 text-xs sm:text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {savingApts ? 'Saving...' : 'Save Apartment Details'}
            </button>
          </div>
        )}
      </form>

      {/* Active Residents & Role Handover */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Active Resident Accounts ({residents.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Rotate Treasurer/Admin privileges monthly or revoke access when a tenant moves out.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => syncMemberAccessAllDocs()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-teal-700 text-teal-800 bg-teal-50/70 px-3.5 text-xs font-semibold hover:bg-teal-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sync Access to All Records</span>
            </button>
          )}
        </div>

        <div className="divide-y divide-slate-100">
          {residents.map((res) => (
            <div
              key={res.id}
              className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {res.displayName}{' '}
                  <span className="text-xs font-normal text-slate-500">· Flat {res.apartmentId}</span>
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Role:{' '}
                  <strong className={res.role === 'admin' ? 'text-teal-800' : 'text-slate-700'}>
                    {res.role === 'admin' ? 'Admin / Treasurer' : 'Resident Member'}
                  </strong>{' '}
                  · Status: {res.active ? 'Active' : 'Revoked'}
                </p>
              </div>
              {isAdmin && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleResidentRole(res)}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                  >
                    <Shield className="w-3.5 h-3.5 text-teal-700" />
                    <span>{res.role === 'admin' ? 'Set as Member' : 'Make Treasurer/Admin'}</span>
                  </button>
                  {res.uid !== authUser?.uid && (
                    <button
                      type="button"
                      onClick={() => toggleResidentActive(res)}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-300 text-xs font-medium text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1.5"
                    >
                      {res.active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                      <span>{res.active ? 'Revoke' : 'Restore'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Invite New Resident (Admin Only) */}
      {isAdmin && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-teal-700" />
              <span>Add / Invite Resident to an Apartment</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter the resident's Google email and phone number. Once they open the shared link and tap Sign in with Google, they join their flat automatically.
            </p>
          </div>

          <form onSubmit={handleInvite} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Google Email *</label>
              <input
                required
                type="email"
                value={invEmail}
                onChange={(e) => setInvEmail(e.target.value)}
                placeholder="resident@gmail.com"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Resident Name *</label>
              <input
                required
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                placeholder="e.g., Ramesh Kumar"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Phone Number</label>
              <input
                value={invPhone}
                onChange={(e) => setInvPhone(e.target.value)}
                placeholder="+91 98400 00000"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Apartment</label>
              <select
                value={invApt}
                onChange={(e) => setInvApt(e.target.value as ApartmentId)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
              >
                {APARTMENT_IDS.map((a) => (
                  <option key={a} value={a}>
                    Flat {a}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Role</label>
              <select
                value={invRole}
                onChange={(e) => setInvRole(e.target.value as 'admin' | 'member')}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
              >
                <option value="member">Resident Member</option>
                <option value="admin">Admin / Treasurer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Optional 4-Digit PIN</label>
              <input
                value={invPin}
                maxLength={4}
                inputMode="numeric"
                onChange={(e) => setInvPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Optional"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-sm font-semibold text-white hover:bg-teal-800"
              >
                Create Resident Invite
              </button>
            </div>
          </form>

          {invites.length > 0 && (
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <h3 className="text-xs font-semibold text-slate-600">Invitations ({invites.length})</h3>
              <div className="divide-y divide-slate-100">
                {invites.map((inv) => (
                  <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {inv.displayName} ({inv.email}) · Flat {inv.apartmentId}
                      </p>
                      <p className="text-slate-500">
                        {inv.role} · {inv.claimed ? 'Joined' : 'Waiting for sign-in'}
                        {inv.phone ? ` · ${inv.phone}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteInvite(inv.id)}
                      aria-label="Remove invite"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Ban, Copy, MessageCircle, Phone, Plus, Search } from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useHub } from '../context/HubContext';
import { t } from '../i18n';
import { VoidModal } from '../components/VoidModal';
import type { VendorContact } from '../types';
import { buildWhatsAppUrl, makeSafeId } from '../utils/format';

const CONTACT_CATEGORIES = [
  'Electricity',
  'Water',
  'Lift',
  'CCTV',
  'Staff',
  'Plumbing',
  'Electrical',
  'Emergency',
  'Other',
];

export const ContactsView: React.FC = () => {
  const { authUser, building, isAdmin, lang, contacts, logAudit, showToast } = useHub();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [category, setCategory] = useState('Electricity');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [area, setArea] = useState('');
  const [notes, setNotes] = useState('');
  const [voidTarget, setVoidTarget] = useState<VendorContact | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts
      .filter((c) => c.status === 'active')
      .filter((c) => (catFilter === 'ALL' ? true : c.category === catFilter))
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.role.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.accountNumber.toLowerCase().includes(q) ||
          c.notes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  }, [contacts, catFilter, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !building || !name.trim() || !role.trim()) return;
    const id = makeSafeId('cnt');
    try {
      await setDoc(doc(db, 'vendorContacts', id), {
        name: name.trim().slice(0, 100),
        role: role.trim().slice(0, 80),
        category,
        phone: phone.trim().slice(0, 30),
        whatsapp: (whatsapp.trim() || phone.trim()).slice(0, 30),
        accountNumber: accountNumber.trim().slice(0, 100),
        area: area.trim().slice(0, 100),
        notes: notes.trim().slice(0, 400),
        status: 'active',
        voidReason: '',
        createdByUid: authUser.uid,
        memberUids: building.memberUids,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAudit('ADD_CONTACT', 'Contacts', id, `Added contact "${name.trim()}" (${role.trim()})`);
      showToast('Contact saved');
      setShowAdd(false);
      setName('');
      setRole('');
      setPhone('');
      setWhatsapp('');
      setAccountNumber('');
      setArea('');
      setNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `vendorContacts/${id}`);
    }
  };

  const handleConfirmVoid = async (reason: string) => {
    if (!voidTarget) return;
    try {
      await updateDoc(doc(db, 'vendorContacts', voidTarget.id), {
        status: 'void',
        voidReason: reason,
        updatedAt: serverTimestamp(),
      });
      await logAudit('VOID_CONTACT', 'Contacts', voidTarget.id, `Voided contact "${voidTarget.name}"`, reason);
      showToast('Contact marked as Void');
      setVoidTarget(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `vendorContacts/${voidTarget.id}`);
    }
  };

  const copyAccount = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      showToast(`Copied ${val}`);
    } catch {
      showToast(val);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search vendor, TNEB, Metro Water, consumer no..."
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 text-sm"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700"
          >
            <option value="ALL">All Categories</option>
            {CONTACT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Add Contact</span>
          </button>
        )}
      </div>

      {showAdd && isAdmin && (
        <form onSubmit={handleCreate} className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">Add Vendor or Authority</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Name / Office *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., TANGEDCO / TNEB Section Office"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Role *</label>
              <input
                required
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g., Common EB / Watchman / Plumber"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
              >
                {CONTACT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Phone Number</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98400 12345"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">WhatsApp Number</label>
              <input
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="Defaults to phone"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Account / Consumer / CMC Number
              </label>
              <input
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="e.g., EB SC No: 09-214-012-448"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Area / Branch</label>
              <input
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g., Adyar / Mylapore / Anna Nagar"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Visiting hours, rates, or escalation contact"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm text-slate-700"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
            >
              Save Contact
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
          No contacts found. Add TNEB, Chennai Metro Water, Lift AMC, CCTV technician, Watchman, and Sweeper numbers here.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((c) => {
            const cleanWa = (c.whatsapp || c.phone).replace(/[^\d]/g, '');
            const waNumber = cleanWa.length === 10 ? `91${cleanWa}` : cleanWa;

            return (
              <div key={c.id} className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        {c.category} · {c.role}
                        {c.area ? ` · ${c.area}` : ''}
                      </p>
                      <h3 className="text-base font-semibold text-slate-900 mt-0.5">{c.name}</h3>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setVoidTarget(c)}
                        aria-label="Void contact"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50"
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {c.accountNumber && (
                    <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-slate-800 truncate">{c.accountNumber}</span>
                      <button
                        type="button"
                        onClick={() => copyAccount(c.accountNumber)}
                        className="min-h-[32px] px-2 rounded-lg text-xs font-medium text-teal-700 hover:bg-teal-50 inline-flex items-center gap-1 shrink-0"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </button>
                    </div>
                  )}

                  {c.notes && <p className="text-xs text-slate-600 mt-2.5 leading-relaxed">{c.notes}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                  {c.phone && (
                    <a
                      href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}
                      className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800 transition-colors"
                    >
                      <Phone className="w-4 h-4" />
                      <span className="font-mono">{c.phone}</span>
                    </a>
                  )}
                  {waNumber && (
                    <a
                      href={buildWhatsAppUrl(`Hello ${c.name}, contacting from Venkatadri Apartments, Chennai.`, waNumber)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {voidTarget && (
        <VoidModal
          lang={lang}
          title={`${voidTarget.name} (${voidTarget.role})`}
          onConfirm={handleConfirmVoid}
          onCancel={() => setVoidTarget(null)}
        />
      )}
    </div>
  );
};

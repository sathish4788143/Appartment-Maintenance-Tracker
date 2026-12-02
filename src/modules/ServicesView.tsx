import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Eye,
  History,
  Plus,
  ShieldCheck,
  Upload,
  Wrench,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useHub } from '../context/HubContext';
import { t } from '../i18n';
import { VoidModal } from '../components/VoidModal';
import type { ServiceAsset } from '../types';
import {
  addMonthsISO,
  compressImageToDataUrl,
  daysUntil,
  formatDateDMY,
  formatINR,
  makeSafeId,
  todayISO,
} from '../utils/format';

const ASSET_CATEGORIES = [
  'Water Tank',
  'Lift',
  'CCTV',
  'Entrance Door',
  'EB Panel',
  'Borewell / Motor',
  'Other',
];

export const ServicesView: React.FC = () => {
  const { authUser, building, currentResident, isAdmin, lang, services, logAudit, showToast } =
    useHub();

  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add asset form state
  const [assetName, setAssetName] = useState('');
  const [assetCategory, setAssetCategory] = useState('Water Tank');
  const [assetSpecs, setAssetSpecs] = useState('');
  const [lastServiceDate, setLastServiceDate] = useState(todayISO());
  const [intervalMonths, setIntervalMonths] = useState('6');
  const [nextDueDate, setNextDueDate] = useState(addMonthsISO(todayISO(), 6));
  const [vendor, setVendor] = useState('');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [warrantyPartName, setWarrantyPartName] = useState('');
  const [warrantyPurchaseDate, setWarrantyPurchaseDate] = useState('');
  const [warrantyEndDate, setWarrantyEndDate] = useState('');
  const [warrantyInvoiceUrl, setWarrantyInvoiceUrl] = useState('');

  // Log completed service modal
  const [logModalAsset, setLogModalAsset] = useState<ServiceAsset | null>(null);
  const [logDate, setLogDate] = useState(todayISO());
  const [logVendor, setLogVendor] = useState('');
  const [logCost, setLogCost] = useState('');
  const [logNotes, setLogNotes] = useState('');
  const [logNextDue, setLogNextDue] = useState('');

  // Preview photo/invoice & void
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [voidTarget, setVoidTarget] = useState<ServiceAsset | null>(null);

  const activeServices = useMemo(() => {
    return services
      .filter((s) => s.status === 'active')
      .filter((s) => (categoryFilter === 'ALL' ? true : s.assetCategory === categoryFilter))
      .sort((a, b) => (a.nextDueDate || '9999').localeCompare(b.nextDueDate || '9999'));
  }, [services, categoryFilter]);

  const handleUpload = async (file: File | null, onDone: (u: string) => void) => {
    if (!file) return;
    try {
      const url = await compressImageToDataUrl(file);
      onDone(url);
      showToast('File attached');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !building || !assetName.trim()) return;
    const id = makeSafeId('srv');
    const actorName = currentResident?.displayName || authUser.displayName || 'Treasurer';
    const numericCost = Math.max(0, Number(cost) || 0);
    const interval = Math.max(0, Number(intervalMonths) || 0);

    try {
      await setDoc(doc(db, 'services', id), {
        assetName: assetName.trim().slice(0, 120),
        assetCategory,
        assetSpecs: assetSpecs.trim().slice(0, 400),
        lastServiceDate,
        intervalMonths: interval,
        nextDueDate: nextDueDate || (interval > 0 ? addMonthsISO(lastServiceDate, interval) : ''),
        vendor: vendor.trim().slice(0, 120),
        cost: numericCost,
        notes: notes.trim().slice(0, 600),
        photoUrl,
        warrantyPartName: warrantyPartName.trim().slice(0, 120),
        warrantyPurchaseDate,
        warrantyEndDate,
        warrantyInvoiceUrl,
        history: [
          {
            date: lastServiceDate,
            vendor: vendor.trim().slice(0, 100),
            cost: numericCost,
            notes: notes.trim().slice(0, 200) || 'Initial service record',
            loggedBy: actorName.slice(0, 80),
          },
        ],
        status: 'active',
        voidReason: '',
        createdByUid: authUser.uid,
        memberUids: building.memberUids,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await logAudit('ADD_SERVICE', 'Services', id, `Added service asset "${assetName.trim()}"`);
      showToast('Asset & service schedule saved');
      setShowAddForm(false);
      setAssetName('');
      setAssetSpecs('');
      setVendor('');
      setCost('');
      setNotes('');
      setPhotoUrl('');
      setWarrantyPartName('');
      setWarrantyPurchaseDate('');
      setWarrantyEndDate('');
      setWarrantyInvoiceUrl('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `services/${id}`);
    }
  };

  const handleLogServiceDone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logModalAsset || !authUser) return;
    const actorName = currentResident?.displayName || authUser.displayName || 'Treasurer';
    const numericCost = Math.max(0, Number(logCost) || 0);
    const computedNext =
      logNextDue ||
      (logModalAsset.intervalMonths > 0
        ? addMonthsISO(logDate, logModalAsset.intervalMonths)
        : logModalAsset.nextDueDate);

    const nextHistory = [
      {
        date: logDate,
        vendor: (logVendor.trim() || logModalAsset.vendor).slice(0, 100),
        cost: numericCost,
        notes: logNotes.trim().slice(0, 250) || 'Routine maintenance completed',
        loggedBy: actorName.slice(0, 80),
      },
      ...(logModalAsset.history || []),
    ].slice(0, 25);

    try {
      await updateDoc(doc(db, 'services', logModalAsset.id), {
        lastServiceDate: logDate,
        nextDueDate: computedNext,
        vendor: (logVendor.trim() || logModalAsset.vendor).slice(0, 120),
        cost: numericCost,
        notes: (logNotes.trim() || logModalAsset.notes).slice(0, 600),
        history: nextHistory,
        updatedAt: serverTimestamp(),
      });
      await logAudit(
        'LOG_SERVICE',
        'Services',
        logModalAsset.id,
        `Logged service for ${logModalAsset.assetName} on ${formatDateDMY(logDate)} (${formatINR(numericCost)})`
      );
      showToast('Service logged & next due date updated');
      setLogModalAsset(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `services/${logModalAsset.id}`);
    }
  };

  const handleConfirmVoid = async (reason: string) => {
    if (!voidTarget) return;
    try {
      await updateDoc(doc(db, 'services', voidTarget.id), {
        status: 'void',
        voidReason: reason,
        updatedAt: serverTimestamp(),
      });
      await logAudit('VOID_SERVICE', 'Services', voidTarget.id, `Voided asset "${voidTarget.assetName}"`, reason);
      showToast('Service asset marked as Void');
      setVoidTarget(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `services/${voidTarget.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800"
          >
            <option value="ALL">All Utilities & Assets</option>
            {ASSET_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Add Utility / Asset</span>
          </button>
        )}
      </div>

      {/* Add Asset Form */}
      {showAddForm && isAdmin && (
        <form
          onSubmit={handleCreateAsset}
          className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">Register Building Asset, Schedule & Warranty</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Asset / Utility Name *</label>
              <input
                required
                value={assetName}
                onChange={(e) => setAssetName(e.target.value)}
                placeholder="e.g., CCTV Surveillance System"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Category</label>
              <select
                value={assetCategory}
                onChange={(e) => setAssetCategory(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
              >
                {ASSET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Vendor / AMC Partner</label>
              <input
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                placeholder="e.g., Johnson Lifts / SecureTech"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Asset Specifications (HDD capacity, DVR model, camera count, motor HP, etc.)
              </label>
              <input
                value={assetSpecs}
                onChange={(e) => setAssetSpecs(e.target.value)}
                placeholder="e.g., WD Purple 2TB HDD · Hikvision 8-Ch DVR DS-7208 · 6 IR Cameras (Entrance, Parking, Terrace)"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Last Service Date</label>
              <input
                type="date"
                value={lastServiceDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setLastServiceDate(val);
                  const m = Number(intervalMonths) || 0;
                  if (m > 0 && val) setNextDueDate(addMonthsISO(val, m));
                }}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Service Interval (Months)</label>
              <input
                type="number"
                min="0"
                max="120"
                value={intervalMonths}
                onChange={(e) => {
                  setIntervalMonths(e.target.value);
                  const m = Number(e.target.value) || 0;
                  if (m > 0 && lastServiceDate) setNextDueDate(addMonthsISO(lastServiceDate, m));
                }}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Next Due Date</label>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Last Service Cost (₹)</label>
              <input
                type="number"
                min="0"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="0"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Service Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="AMC details, observations, or reminders"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>

            {/* Warranty Section */}
            <div className="sm:col-span-2 lg:col-span-3 pt-2 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Warranty Tracker (Optional — e.g., CCTV Hard Disk, SMPS Power Supply, Lift Battery)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  value={warrantyPartName}
                  onChange={(e) => setWarrantyPartName(e.target.value)}
                  placeholder="Part Name (e.g., 2TB Surveillance HDD)"
                  className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
                <input
                  type="date"
                  value={warrantyPurchaseDate}
                  onChange={(e) => setWarrantyPurchaseDate(e.target.value)}
                  title="Purchase Date"
                  className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
                <input
                  type="date"
                  value={warrantyEndDate}
                  onChange={(e) => setWarrantyEndDate(e.target.value)}
                  title="Warranty End Date"
                  className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
                <label className="min-h-[44px] rounded-xl border border-dashed border-slate-300 px-3 flex items-center justify-center gap-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-4 h-4 text-teal-700" />
                  <span>{warrantyInvoiceUrl ? 'Invoice Attached' : 'Warranty Invoice'}</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => handleUpload(e.target.files?.[0] || null, setWarrantyInvoiceUrl)}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="min-h-[42px] rounded-xl border border-dashed border-slate-300 px-3.5 inline-flex items-center gap-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Upload className="w-4 h-4 text-teal-700" />
              <span>{photoUrl ? 'Service Photo Attached' : 'Attach Asset / Service Photo'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleUpload(e.target.files?.[0] || null, setPhotoUrl)}
              />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm text-slate-700"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
              >
                Save Asset
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Assets & Service Schedule Cards */}
      {activeServices.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
          No service assets registered yet. Add Water Tank, Lift, CCTV, Entrance Door, EB Panel, and Borewell Motor to track reminders and warranties.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {activeServices.map((s) => {
            const dueDays = daysUntil(s.nextDueDate);
            const warrantyDays = daysUntil(s.warrantyEndDate);

            return (
              <div key={s.id} className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        {s.assetCategory} · Every {s.intervalMonths} mo · {s.vendor || 'Vendor not set'}
                      </p>
                      <h3 className="text-base font-semibold text-slate-900 mt-0.5">{s.assetName}</h3>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-xs font-semibold ${
                          dueDays !== null && dueDays < 0
                            ? 'text-rose-700'
                            : dueDays !== null && dueDays <= 30
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {dueDays === null
                          ? 'No schedule'
                          : dueDays < 0
                            ? `Overdue by ${Math.abs(dueDays)}d`
                            : dueDays <= 30
                              ? `Due in ${dueDays}d`
                              : 'On schedule'}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-slate-600 mt-0.5">
                        Next: {formatDateDMY(s.nextDueDate)}
                      </p>
                    </div>
                  </div>

                  {s.assetSpecs && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">Specs: </span>
                      {s.assetSpecs}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span>
                      Last serviced: <strong className="font-mono text-slate-900">{formatDateDMY(s.lastServiceDate)}</strong>
                    </span>
                    <span>
                      Last cost: <strong className="font-mono text-slate-900">{formatINR(s.cost)}</strong>
                    </span>
                  </div>

                  {s.notes && <p className="text-xs text-slate-600 leading-relaxed">{s.notes}</p>}

                  {/* Warranty Tracker Block */}
                  {s.warrantyPartName && (
                    <div className="rounded-xl bg-teal-50/60 border border-teal-100 px-3.5 py-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-teal-950 inline-flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
                          Warranty: {s.warrantyPartName}
                        </span>
                        <span
                          className={`font-semibold ${
                            warrantyDays !== null && warrantyDays < 0 ? 'text-rose-700' : 'text-teal-800'
                          }`}
                        >
                          {warrantyDays !== null && warrantyDays < 0 ? 'Expired' : 'Active'}
                        </span>
                      </div>
                      <p className="text-teal-900/80 font-mono tabular-nums">
                        Bought {formatDateDMY(s.warrantyPurchaseDate)} · Valid until {formatDateDMY(s.warrantyEndDate)}
                      </p>
                      {s.warrantyInvoiceUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewUrl(s.warrantyInvoiceUrl)}
                          className="text-teal-800 font-medium hover:underline inline-flex items-center gap-1 pt-0.5"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Warranty Invoice</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Compact Service History */}
                  {s.history && s.history.length > 0 && (
                    <div className="pt-2 border-t border-slate-100">
                      <p className="text-xs font-medium text-slate-500 inline-flex items-center gap-1 mb-1.5">
                        <History className="w-3.5 h-3.5" />
                        Recent History ({s.history.length})
                      </p>
                      <div className="space-y-1">
                        {s.history.slice(0, 3).map((h, i) => (
                          <p key={i} className="text-xs text-slate-600 flex items-center justify-between gap-2">
                            <span className="truncate">
                              <span className="font-mono text-slate-800">{formatDateDMY(h.date)}</span> · {h.vendor || 'Service'} — {h.notes}
                            </span>
                            <span className="font-mono tabular-nums text-slate-800 shrink-0">
                              {formatINR(h.cost)}
                            </span>
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Card Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  <div>
                    {s.photoUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewUrl(s.photoUrl)}
                        className="min-h-[38px] text-xs font-medium text-teal-700 hover:underline inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Photo</span>
                      </button>
                    )}
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setLogModalAsset(s);
                          setLogDate(todayISO());
                          setLogVendor(s.vendor);
                          setLogCost(String(s.cost || ''));
                          setLogNotes('');
                          setLogNextDue(
                            s.intervalMonths > 0 ? addMonthsISO(todayISO(), s.intervalMonths) : ''
                          );
                        }}
                        className="min-h-[40px] px-3.5 rounded-xl bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800 inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Log Service Done</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setVoidTarget(s)}
                        className="min-h-[40px] px-2.5 rounded-xl text-xs font-medium text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Void</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* LOG SERVICE DONE MODAL */}
      {logModalAsset && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleLogServiceDone}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Wrench className="w-5 h-5 text-teal-700" />
              <h3 className="text-base font-semibold text-slate-900">
                Log Service: {logModalAsset.assetName}
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Service Date</label>
                <input
                  required
                  type="date"
                  value={logDate}
                  onChange={(e) => {
                    setLogDate(e.target.value);
                    if (logModalAsset.intervalMonths > 0) {
                      setLogNextDue(addMonthsISO(e.target.value, logModalAsset.intervalMonths));
                    }
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Next Due Date</label>
                <input
                  type="date"
                  value={logNextDue}
                  onChange={(e) => setLogNextDue(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Vendor</label>
                <input
                  value={logVendor}
                  onChange={(e) => setLogVendor(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Cost (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={logCost}
                  onChange={(e) => setLogCost(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
              <input
                value={logNotes}
                onChange={(e) => setLogNotes(e.target.value)}
                placeholder="Work performed, parts replaced"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLogModalAsset(null)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm text-slate-700"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
              >
                Save Service Record
              </button>
            </div>
          </form>
        </div>
      )}

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-white p-4 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center">
              <h4 className="text-sm font-semibold text-slate-900">Document Preview</h4>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="min-h-[36px] px-3 rounded-lg border border-slate-300 text-xs font-medium"
              >
                {t(lang, 'close')}
              </button>
            </div>
            {previewUrl.startsWith('data:application/pdf') ? (
              <iframe src={previewUrl} title="Invoice PDF" className="w-full h-[65vh] rounded-xl border" />
            ) : (
              <img
                src={previewUrl}
                alt="Asset document"
                referrerPolicy="no-referrer"
                className="max-h-[70vh] mx-auto rounded-xl object-contain"
              />
            )}
          </div>
        </div>
      )}

      {voidTarget && (
        <VoidModal
          lang={lang}
          title={voidTarget.assetName}
          onConfirm={handleConfirmVoid}
          onCancel={() => setVoidTarget(null)}
        />
      )}
    </div>
  );
};

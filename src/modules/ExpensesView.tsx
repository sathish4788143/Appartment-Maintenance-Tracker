import React, { useMemo, useState } from 'react';
import {
  Ban,
  Eye,
  MessageCircle,
  Plus,
  Receipt,
  Settings2,
  Table2,
  Upload,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useHub } from '../context/HubContext';
import { t } from '../i18n';
import { VoidModal } from '../components/VoidModal';
import type { Expense } from '../types';
import {
  buildWhatsAppUrl,
  compressImageToDataUrl,
  currentMonthKey,
  formatDateDMY,
  formatINR,
  formatMonthKey,
  makeSafeId,
  todayISO,
} from '../utils/format';

export const ExpensesView: React.FC = () => {
  const {
    building,
    authUser,
    currentResident,
    isAdmin,
    lang,
    expenses,
    logAudit,
    updateBuilding,
    showToast,
  } = useHub();

  // Default to latest month that has expenses, or current month
  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentMonthKey()]);
    for (const e of expenses) {
      if (e.monthKey) set.add(e.monthKey);
    }
    return Array.from(set).sort().reverse();
  }, [expenses]);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const activeMonths = Array.from(
      new Set(expenses.filter((e) => e.status === 'active').map((e) => e.monthKey))
    )
      .sort()
      .reverse();
    return activeMonths[0] || currentMonthKey();
  });

  const [viewMode, setViewMode] = useState<'statement' | 'all'>('statement');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [showVoided, setShowVoided] = useState(false);

  // Add expense form
  const [showAddForm, setShowAddForm] = useState(false);
  const [date, setDate] = useState(todayISO());
  const [category, setCategory] = useState(building?.categories[0] || 'Watchman');
  const [description, setDescription] = useState('');
  const [vendor, setVendor] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState('Maintenance Fund');
  const [paymentMode, setPaymentMode] = useState<'UPI' | 'Cash' | 'Bank'>('UPI');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [billPhotoUrl, setBillPhotoUrl] = useState('');

  // Editable categories modal
  const [showCategoryEditor, setShowCategoryEditor] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  // Preview bill & void modal
  const [previewBill, setPreviewBill] = useState<string | null>(null);
  const [voidTarget, setVoidTarget] = useState<Expense | null>(null);

  const statementExpenses = useMemo(() => {
    return expenses
      .filter((e) => (showVoided ? true : e.status === 'active'))
      .filter((e) => (viewMode === 'statement' ? e.monthKey === selectedMonth : true))
      .filter((e) => (categoryFilter === 'ALL' ? true : e.category === categoryFilter))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, selectedMonth, viewMode, categoryFilter, showVoided]);

  const activeTotal = useMemo(
    () => statementExpenses.filter((e) => e.status === 'active').reduce((s, e) => s + e.amount, 0),
    [statementExpenses]
  );
  const perApartment = Math.round(activeTotal / 4);

  const handleBillUpload = async (file: File | null) => {
    if (!file) return;
    try {
      const url = await compressImageToDataUrl(file);
      setBillPhotoUrl(url);
      showToast('Bill/receipt photo attached');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.');
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !building) return;
    const amt = Number(amount);
    if (!description.trim() || !(amt > 0)) return;
    const expId = makeSafeId('exp');
    const mk = date.slice(0, 7) || currentMonthKey();
    const actorName = currentResident?.displayName || authUser.displayName || 'Treasurer';

    try {
      await setDoc(doc(db, 'expenses', expId), {
        date,
        monthKey: mk,
        category,
        description: description.trim().slice(0, 200),
        vendor: vendor.trim().slice(0, 120),
        amount: amt,
        paidBy: paidBy.trim().slice(0, 80) || 'Maintenance Fund',
        paidByApartmentId: '',
        paymentMode,
        reference: reference.trim().slice(0, 100),
        billPhotoUrl,
        notes: notes.trim().slice(0, 500),
        linkedRequestId: '',
        estimatedAmount: 0,
        status: 'active',
        voidReason: '',
        createdByUid: authUser.uid,
        createdByName: actorName.slice(0, 80),
        memberUids: building.memberUids,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await logAudit(
        'ADD_EXPENSE',
        'Expenses',
        expId,
        `Logged ${category} — ${description.trim()} (${formatINR(amt)}) on ${formatDateDMY(date)}`
      );
      showToast('Expense logged');
      setSelectedMonth(mk);
      setShowAddForm(false);
      setDescription('');
      setVendor('');
      setAmount('');
      setReference('');
      setNotes('');
      setBillPhotoUrl('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `expenses/${expId}`);
    }
  };

  const handleConfirmVoid = async (reason: string) => {
    if (!voidTarget) return;
    try {
      await updateDoc(doc(db, 'expenses', voidTarget.id), {
        status: 'void',
        voidReason: reason,
        updatedAt: serverTimestamp(),
      });
      await logAudit(
        'VOID_EXPENSE',
        'Expenses',
        voidTarget.id,
        `Voided expense "${voidTarget.description}" (${formatINR(voidTarget.amount)})`,
        reason
      );
      showToast('Expense marked as Void');
      setVoidTarget(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `expenses/${voidTarget.id}`);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!building) return;
    const clean = newCategoryName.trim().slice(0, 60);
    if (!clean) return;
    if (building.categories.includes(clean)) {
      showToast('Category already exists.');
      return;
    }
    if (building.categories.length >= 25) {
      showToast('Maximum 25 categories allowed.');
      return;
    }
    await updateBuilding(
      { categories: [...building.categories, clean] },
      `Added expense category "${clean}"`
    );
    setNewCategoryName('');
  };

  const handleRemoveCategory = async (cat: string) => {
    if (!building || building.categories.length <= 1) return;
    await updateBuilding(
      { categories: building.categories.filter((c) => c !== cat) },
      `Removed expense category "${cat}"`
    );
  };

  const whatsappStatementText = useMemo(() => {
    const activeLines = statementExpenses.filter((e) => e.status === 'active');
    const title =
      viewMode === 'statement'
        ? `*Venkatadri Apartments — ${formatMonthKey(selectedMonth)} Expense Statement*`
        : `*Venkatadri Apartments — Expense Statement*`;
    const lines = activeLines.map(
      (e, idx) => `${idx + 1}. ${e.description} (${e.category}) — ${formatINR(e.amount)}`
    );
    return [
      title,
      '',
      ...lines,
      '',
      `*Total: ${formatINR(activeTotal)}*`,
      `*Per Apartment (÷ 4): ${formatINR(perApartment)}*`,
    ].join('\n');
  }, [statementExpenses, viewMode, selectedMonth, activeTotal, perApartment]);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('statement')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap ${
                viewMode === 'statement' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t(lang, 'monthlyStatement')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap ${
                viewMode === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              All Months
            </button>
          </div>

          {viewMode === 'statement' && (
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900"
            >
              {availableMonths.map((mk) => (
                <option key={mk} value={mk}>
                  {formatMonthKey(mk)}
                </option>
              ))}
            </select>
          )}

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm text-slate-700"
          >
            <option value="ALL">All Categories</option>
            {(building?.categories || []).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={buildWhatsAppUrl(whatsappStatementText)}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 text-emerald-700" />
            <span>WhatsApp Statement</span>
          </a>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setShowCategoryEditor((v) => !v)}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Settings2 className="w-4 h-4" />
                <span>Categories</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{t(lang, 'addExpense')}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Category Editor */}
      {showCategoryEditor && isAdmin && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Manage Expense Categories</h3>
            <button
              type="button"
              onClick={() => setShowCategoryEditor(false)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Close
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {(building?.categories || []).map((cat) => (
              <div
                key={cat}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800"
              >
                <span>{cat}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveCategory(cat)}
                  aria-label={`Remove ${cat}`}
                  className="text-slate-400 hover:text-rose-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <form onSubmit={handleAddCategory} className="flex gap-2 max-w-md">
            <input
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New category name"
              className="flex-1 min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-xl bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Add
            </button>
          </form>
        </div>
      )}

      {/* Add Expense Form */}
      {showAddForm && isAdmin && (
        <form
          onSubmit={handleAddExpense}
          className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">Record New Expense</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Date *</label>
              <input
                required
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
              >
                {(building?.categories || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Amount (₹) *</label>
              <input
                required
                type="number"
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="5034"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Description *</label>
              <input
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g., Common EB Bill (Nov-26)"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Vendor / Payee</label>
              <input
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                placeholder="e.g., TNEB / Murugan"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Paid By</label>
              <input
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                placeholder="Maintenance Fund or Flat A1"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Payment Mode</label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as 'UPI' | 'Cash' | 'Bank')}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
              >
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Bank">Bank Transfer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Receipt / Reference #</label>
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Optional UPI / Bill ref"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any helpful context for residents"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Bill / Receipt Photo</label>
              <label className="min-h-[44px] w-full rounded-xl border border-dashed border-slate-300 px-3 flex items-center justify-center gap-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-4 h-4 text-teal-700" />
                <span>{billPhotoUrl ? 'Photo Attached (Change)' : 'Attach Bill Photo'}</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => handleBillUpload(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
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
              Save Expense
            </button>
          </div>
        </form>
      )}

      {/* Monthly Statement Table */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Table2 className="w-4 h-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">
              {viewMode === 'statement'
                ? `${formatMonthKey(selectedMonth)} Maintenance Statement`
                : 'All Recorded Expenses'}
            </h2>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showVoided}
              onChange={(e) => setShowVoided(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
            />
            <span>Show voided entries</span>
          </label>
        </div>

        {statementExpenses.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No expenses recorded for this period yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Description & Category</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Vendor / Paid By</th>
                  <th className="py-3 px-4 text-right">Amount (₹)</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {statementExpenses.map((exp) => {
                  const isVoid = exp.status === 'void';
                  return (
                    <tr key={exp.id} className={isVoid ? 'bg-slate-50/80 text-slate-400' : 'hover:bg-slate-50/50'}>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs tabular-nums">
                        {formatDateDMY(exp.date)}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className={`font-medium ${isVoid ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                          {exp.description}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {exp.category}
                          {exp.notes ? ` · ${exp.notes}` : ''}
                        </p>
                        {isVoid && (
                          <p className="text-xs text-rose-700 mt-0.5">Void reason: {exp.voidReason}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 hidden sm:table-cell text-xs text-slate-600">
                        <p>{exp.vendor || '—'}</p>
                        <p className="text-slate-400">
                          {exp.paidBy} · {exp.paymentMode}
                        </p>
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right whitespace-nowrap font-mono font-semibold tabular-nums ${
                          isVoid ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {formatINR(exp.amount)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {exp.billPhotoUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewBill(exp.billPhotoUrl)}
                              title="View Receipt"
                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-teal-700 hover:bg-teal-50"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}
                          {isAdmin && !isVoid && (
                            <button
                              type="button"
                              onClick={() => setVoidTarget(exp)}
                              title="Void Entry"
                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-rose-700 hover:bg-rose-50"
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
                  <td colSpan={3} className="py-3.5 px-4 text-sm text-slate-900">
                    Total ({statementExpenses.filter((e) => e.status === 'active').length} active items)
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-base font-bold text-slate-900 tabular-nums">
                    {formatINR(activeTotal)}
                  </td>
                  <td />
                </tr>
                <tr className="bg-teal-50/70 border-t border-teal-100">
                  <td colSpan={3} className="py-3.5 px-4 text-sm font-semibold text-teal-900">
                    Per-Apartment Share (÷ 4 Apartments)
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-base font-bold text-teal-900 tabular-nums">
                    {formatINR(perApartment)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {previewBill && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => setPreviewBill(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-white p-4 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Receipt className="w-4 h-4 text-teal-700" />
                <span>Bill / Receipt</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewBill(null)}
                className="min-h-[36px] px-3 rounded-lg border border-slate-300 text-xs font-medium"
              >
                {t(lang, 'close')}
              </button>
            </div>
            {previewBill.startsWith('data:application/pdf') ? (
              <iframe src={previewBill} title="Bill PDF" className="w-full h-[65vh] rounded-xl border" />
            ) : (
              <img
                src={previewBill}
                alt="Bill receipt"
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
          title={`${voidTarget.description} (${formatINR(voidTarget.amount)})`}
          onConfirm={handleConfirmVoid}
          onCancel={() => setVoidTarget(null)}
        />
      )}
    </div>
  );
};

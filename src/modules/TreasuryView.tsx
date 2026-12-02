import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  Check,
  HandCoins,
  Plus,
  Settings2,
  Split,
  Wallet,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useHub } from '../context/HubContext';
import { t } from '../i18n';
import { VoidModal } from '../components/VoidModal';
import {
  APARTMENT_IDS,
  type ApartmentId,
  type Contribution,
  type PaymentMode,
  type PersonalAdvance,
} from '../types';
import {
  currentMonthKey,
  formatDateDMY,
  formatINR,
  formatMonthKey,
  makeSafeId,
  todayISO,
} from '../utils/format';

type SubTab = 'monthly' | 'ledger' | 'special' | 'advances';

export const TreasuryView: React.FC = () => {
  const {
    building,
    authUser,
    currentResident,
    isAdmin,
    lang,
    contributions,
    specialCollections,
    advances,
    currentFundBalance,
    ledgerEntries,
    logAudit,
    updateBuilding,
    showToast,
    getApartmentLabel,
  } = useHub();

  const [subTab, setSubTab] = useState<SubTab>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey());
  const [showThresholds, setShowThresholds] = useState(false);

  // Payment modal state
  const [payingItem, setPayingItem] = useState<{
    existing?: Contribution;
    apartmentId: ApartmentId;
    type: 'monthly' | 'special';
    monthKey: string;
    specialCollectionId: string;
    specialTitle: string;
    amount: number;
  } | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayISO());
  const [payMode, setPayMode] = useState<PaymentMode>('UPI');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payStatus, setPayStatus] = useState<'paid' | 'pending'>('paid');

  // Special collection form
  const [showSpecialForm, setShowSpecialForm] = useState(false);
  const [spTitle, setSpTitle] = useState('');
  const [spDesc, setSpDesc] = useState('');
  const [spTotal, setSpTotal] = useState('');
  const [spDue, setSpDue] = useState(todayISO());

  // Personal advance form
  const [showAdvanceForm, setShowAdvanceForm] = useState(false);
  const [advApt, setAdvApt] = useState<ApartmentId>('A1');
  const [advName, setAdvName] = useState('');
  const [advPurpose, setAdvPurpose] = useState('');
  const [advAmount, setAdvAmount] = useState('');
  const [advDate, setAdvDate] = useState(todayISO());

  // Reimburse modal
  const [reimbursing, setReimbursing] = useState<PersonalAdvance | null>(null);
  const [reimbAmt, setReimbAmt] = useState('');
  const [reimbMode, setReimbMode] = useState<PaymentMode>('UPI');
  const [reimbRef, setReimbRef] = useState('');
  const [reimbDate, setReimbDate] = useState(todayISO());

  // Void modal
  const [voidTarget, setVoidTarget] = useState<{
    col: 'contributions' | 'specialCollections' | 'advances';
    id: string;
    label: string;
  } | null>(null);

  // Threshold form state
  const [targetFundInput, setTargetFundInput] = useState(String(building?.targetFundBalance ?? 75000));
  const [minFundInput, setMinFundInput] = useState(String(building?.minFundBalance ?? 25000));
  const [defaultShareInput, setDefaultShareInput] = useState(
    String(building?.defaultMonthlyContribution ?? 6500)
  );
  const [openingInput, setOpeningInput] = useState(String(building?.openingFundBalance ?? 45000));

  const targetFund = building?.targetFundBalance || 75000;
  const minFund = building?.minFundBalance || 25000;
  const targetPct = Math.min(100, Math.max(0, Math.round((currentFundBalance / targetFund) * 100)));
  const isLowBalance = currentFundBalance < minFund;

  const monthlyByApt = useMemo(() => {
    const map: Partial<Record<ApartmentId, Contribution>> = {};
    for (const c of contributions) {
      if (c.type === 'monthly' && c.monthKey === selectedMonth && c.status !== 'void') {
        map[c.apartmentId] = c;
      }
    }
    return map;
  }, [contributions, selectedMonth]);

  const openPayModal = (
    aptId: ApartmentId,
    existing?: Contribution,
    special?: { id: string; title: string; perApt: number }
  ) => {
    const aptCfg = building?.apartments.find((a) => a.id === aptId);
    const defaultAmt = existing
      ? existing.amount
      : special
        ? special.perApt
        : aptCfg?.monthlyShare ?? building?.defaultMonthlyContribution ?? 6500;
    setPayingItem({
      existing,
      apartmentId: aptId,
      type: special ? 'special' : 'monthly',
      monthKey: existing?.monthKey || selectedMonth,
      specialCollectionId: special?.id || existing?.specialCollectionId || '',
      specialTitle: special?.title || existing?.specialTitle || '',
      amount: defaultAmt,
    });
    setPayAmount(String(defaultAmt));
    setPayDate(existing?.paidDate || todayISO());
    setPayMode(existing?.paymentMode || 'UPI');
    setPayRef(existing?.reference || '');
    setPayNotes(existing?.notes || '');
    setPayStatus(existing?.status === 'pending' ? 'paid' : existing?.status === 'paid' ? 'paid' : 'paid');
  };

  const handleSaveContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingItem || !authUser || !building) return;
    const amt = Math.max(0, Number(payAmount) || 0);
    const id = payingItem.existing?.id || makeSafeId('con');
    const actorName = currentResident?.displayName || authUser.displayName || 'Treasurer';

    try {
      if (payingItem.existing) {
        await updateDoc(doc(db, 'contributions', id), {
          amount: amt,
          status: payStatus,
          paidDate: payStatus === 'paid' ? payDate : '',
          paymentMode: payStatus === 'paid' ? payMode : '',
          reference: payRef.trim().slice(0, 100),
          notes: payNotes.trim().slice(0, 500),
          recordedByUid: authUser.uid,
          recordedByName: actorName.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'contributions', id), {
          type: payingItem.type,
          monthKey: payingItem.monthKey,
          specialCollectionId: payingItem.specialCollectionId,
          specialTitle: payingItem.specialTitle.slice(0, 120),
          apartmentId: payingItem.apartmentId,
          amount: amt,
          status: payStatus,
          paidDate: payStatus === 'paid' ? payDate : '',
          paymentMode: payStatus === 'paid' ? payMode : '',
          reference: payRef.trim().slice(0, 100),
          notes: payNotes.trim().slice(0, 500),
          voidReason: '',
          recordedByUid: authUser.uid,
          recordedByName: actorName.slice(0, 80),
          memberUids: building.memberUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await logAudit(
        payStatus === 'paid' ? 'PAYMENT_RECORDED' : 'DUES_UPDATED',
        'Treasury',
        id,
        `${payingItem.apartmentId} ${payingItem.type === 'special' ? payingItem.specialTitle : formatMonthKey(payingItem.monthKey)} ${formatINR(amt)} (${payStatus})`
      );
      showToast(`Saved ${payingItem.apartmentId} contribution`);
      setPayingItem(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `contributions/${id}`);
    }
  };

  const handleGenerateMonthDues = async () => {
    if (!authUser || !building) return;
    const actorName = currentResident?.displayName || authUser.displayName || 'Treasurer';
    let created = 0;
    try {
      for (const apt of building.apartments) {
        if (monthlyByApt[apt.id]) continue;
        const id = makeSafeId(`con_${apt.id}`);
        await setDoc(doc(db, 'contributions', id), {
          type: 'monthly',
          monthKey: selectedMonth,
          specialCollectionId: '',
          specialTitle: '',
          apartmentId: apt.id,
          amount: apt.monthlyShare || building.defaultMonthlyContribution,
          status: 'pending',
          paidDate: '',
          paymentMode: '',
          reference: '',
          notes: '',
          voidReason: '',
          recordedByUid: authUser.uid,
          recordedByName: actorName.slice(0, 80),
          memberUids: building.memberUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        created++;
      }
      if (created > 0) {
        await logAudit(
          'GENERATE_DUES',
          'Treasury',
          selectedMonth,
          `Generated ${formatMonthKey(selectedMonth)} monthly dues for ${created} apartment(s)`
        );
        showToast(`Created pending dues for ${created} apartment(s)`);
      } else {
        showToast('All 4 apartments already have entries for this month.');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'contributions');
    }
  };

  const handleCreateSpecialCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !building) return;
    const total = Number(spTotal);
    if (!spTitle.trim() || !(total > 0)) return;
    const perApt = Math.ceil(total / 4);
    const spId = makeSafeId('sp');
    const actorName = currentResident?.displayName || authUser.displayName || 'Treasurer';

    try {
      await setDoc(doc(db, 'specialCollections', spId), {
        title: spTitle.trim().slice(0, 120),
        description: spDesc.trim().slice(0, 500),
        totalAmount: total,
        perApartmentAmount: perApt,
        dueDate: spDue,
        status: 'active',
        voidReason: '',
        createdByUid: authUser.uid,
        createdByName: actorName.slice(0, 80),
        memberUids: building.memberUids,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const aptId of APARTMENT_IDS) {
        const cId = makeSafeId(`spc_${aptId}`);
        await setDoc(doc(db, 'contributions', cId), {
          type: 'special',
          monthKey: spDue.slice(0, 7) || currentMonthKey(),
          specialCollectionId: spId,
          specialTitle: spTitle.trim().slice(0, 120),
          apartmentId: aptId,
          amount: perApt,
          status: 'pending',
          paidDate: '',
          paymentMode: '',
          reference: '',
          notes: '',
          voidReason: '',
          recordedByUid: authUser.uid,
          recordedByName: actorName.slice(0, 80),
          memberUids: building.memberUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await logAudit(
        'CREATE_SPECIAL',
        'Treasury',
        spId,
        `Created special collection "${spTitle.trim()}" (${formatINR(total)}, ${formatINR(perApt)}/flat)`
      );
      showToast('Special collection split across all 4 apartments');
      setShowSpecialForm(false);
      setSpTitle('');
      setSpDesc('');
      setSpTotal('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `specialCollections/${spId}`);
    }
  };

  const handleCreateAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !building) return;
    const amt = Number(advAmount);
    if (!advPurpose.trim() || !(amt > 0)) return;
    const id = makeSafeId('adv');
    const aptObj = building.apartments.find((a) => a.id === advApt);
    const resName = advName.trim() || aptObj?.residentName || `Flat ${advApt}`;

    try {
      await setDoc(doc(db, 'advances', id), {
        apartmentId: advApt,
        residentName: resName.slice(0, 80),
        purpose: advPurpose.trim().slice(0, 200),
        amount: amt,
        advanceDate: advDate,
        reimbursedAmount: 0,
        status: 'open',
        clearedDate: '',
        paymentMode: '',
        reference: '',
        notes: '',
        voidReason: '',
        createdByUid: authUser.uid,
        memberUids: building.memberUids,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAudit(
        'LOG_ADVANCE',
        'Treasury',
        id,
        `Logged personal advance by ${advApt} (${resName}): ${formatINR(amt)} for ${advPurpose.trim()}`
      );
      showToast('Personal advance recorded');
      setShowAdvanceForm(false);
      setAdvName('');
      setAdvPurpose('');
      setAdvAmount('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `advances/${id}`);
    }
  };

  const handleRecordReimbursement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reimbursing || !authUser) return;
    const addAmt = Number(reimbAmt);
    if (!(addAmt > 0)) return;
    const newTotal = Math.min(reimbursing.amount, reimbursing.reimbursedAmount + addAmt);
    const nextStatus = newTotal >= reimbursing.amount ? 'cleared' : 'partial';

    try {
      await updateDoc(doc(db, 'advances', reimbursing.id), {
        reimbursedAmount: newTotal,
        status: nextStatus,
        clearedDate: nextStatus === 'cleared' ? reimbDate : '',
        paymentMode: reimbMode,
        reference: reimbRef.trim().slice(0, 100),
        updatedAt: serverTimestamp(),
      });
      await logAudit(
        'REIMBURSE_ADVANCE',
        'Treasury',
        reimbursing.id,
        `Reimbursed ${formatINR(addAmt)} to ${reimbursing.apartmentId} (${nextStatus})`
      );
      showToast(nextStatus === 'cleared' ? 'Advance fully cleared!' : 'Partial reimbursement recorded');
      setReimbursing(null);
      setReimbAmt('');
      setReimbRef('');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `advances/${reimbursing.id}`);
    }
  };

  const handleConfirmVoid = async (reason: string) => {
    if (!voidTarget) return;
    try {
      await updateDoc(doc(db, voidTarget.col, voidTarget.id), {
        status: 'void',
        voidReason: reason,
        updatedAt: serverTimestamp(),
      });
      await logAudit('VOID', 'Treasury', voidTarget.id, `Voided ${voidTarget.label}`, reason);
      showToast('Entry marked as Void');
      setVoidTarget(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${voidTarget.col}/${voidTarget.id}`);
    }
  };

  const handleSaveThresholds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!building) return;
    const nextDefault = Math.max(0, Number(defaultShareInput) || 0);
    await updateBuilding(
      {
        targetFundBalance: Math.max(0, Number(targetFundInput) || 0),
        minFundBalance: Math.max(0, Number(minFundInput) || 0),
        defaultMonthlyContribution: nextDefault,
        openingFundBalance: Number(openingInput) || 0,
        apartments: building.apartments.map((a) => ({
          ...a,
          monthlyShare: a.monthlyShare === building.defaultMonthlyContribution ? nextDefault : a.monthlyShare,
        })),
      },
      `Updated fund target (${formatINR(Number(targetFundInput))}), minimum reserve (${formatINR(Number(minFundInput))}), and opening balance`
    );
    setShowThresholds(false);
  };

  return (
    <div className="space-y-6">
      {/* Fund Health Summary Card */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">{t(lang, 'fundBalance')}</p>
            <div className="flex items-baseline gap-3 mt-1">
              <p className="text-3xl font-bold font-mono tabular-nums text-slate-900">
                {formatINR(currentFundBalance)}
              </p>
              {isLowBalance && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Below minimum {formatINR(minFund)}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Opening Balance {formatINR(building?.openingFundBalance ?? 0)} · Target Reserve {formatINR(targetFund)}
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setTargetFundInput(String(building?.targetFundBalance ?? 75000));
                setMinFundInput(String(building?.minFundBalance ?? 25000));
                setDefaultShareInput(String(building?.defaultMonthlyContribution ?? 6500));
                setOpeningInput(String(building?.openingFundBalance ?? 45000));
                setShowThresholds((v) => !v);
              }}
              className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap self-start"
            >
              <Settings2 className="w-4 h-4" />
              <span>Fund Settings</span>
            </button>
          )}
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
            <span>Target Reserve Progress (3-month buffer)</span>
            <span className="font-mono tabular-nums font-medium">{targetPct}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isLowBalance ? 'bg-rose-600' : 'bg-teal-700'
              }`}
              style={{ width: `${targetPct}%` }}
            />
          </div>
        </div>

        {showThresholds && isAdmin && (
          <form onSubmit={handleSaveThresholds} className="mt-5 pt-5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Opening Balance (₹)</label>
              <input
                type="number"
                value={openingInput}
                onChange={(e) => setOpeningInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Target Fund (₹)</label>
              <input
                type="number"
                value={targetFundInput}
                onChange={(e) => setTargetFundInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Low-Balance Alert (₹)</label>
              <input
                type="number"
                value={minFundInput}
                onChange={(e) => setMinFundInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Default Monthly Share (₹)</label>
              <input
                type="number"
                value={defaultShareInput}
                onChange={(e) => setDefaultShareInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowThresholds(false)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 text-xs font-medium text-slate-700"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-teal-700 text-xs font-medium text-white hover:bg-teal-800"
              >
                Save Fund Settings
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
        {(
          [
            { id: 'monthly', label: 'Monthly Dues' },
            { id: 'ledger', label: t(lang, 'fundLedger') },
            { id: 'special', label: t(lang, 'specialCollections') },
            { id: 'advances', label: t(lang, 'personalAdvances') },
          ] as { id: SubTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
              subTab === tab.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: MONTHLY CONTRIBUTIONS */}
      {subTab === 'monthly' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <label htmlFor="treasury-month" className="text-sm font-medium text-slate-700">
                Month
              </label>
              <input
                id="treasury-month"
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900"
              />
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={handleGenerateMonthDues}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-teal-700 text-teal-800 bg-teal-50/70 px-4 py-2 text-xs sm:text-sm font-medium hover:bg-teal-50 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Generate {formatMonthKey(selectedMonth)} Dues</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(building?.apartments || []).map((apt) => {
              const rec = monthlyByApt[apt.id];
              const isPaid = rec?.status === 'paid';
              return (
                <div
                  key={apt.id}
                  className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-semibold text-slate-900">
                        {apt.id} — {apt.residentName}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">{apt.label}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                        {formatINR(rec?.amount ?? apt.monthlyShare)}
                      </p>
                      <p
                        className={`text-xs font-semibold mt-0.5 ${
                          isPaid ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {isPaid ? t(lang, 'paid') : t(lang, 'pending')}
                      </p>
                    </div>
                  </div>

                  {rec && isPaid ? (
                    <div className="text-xs text-slate-600 space-y-1 pt-3 border-t border-slate-100">
                      <p>
                        Paid on <strong className="text-slate-900 font-mono">{formatDateDMY(rec.paidDate)}</strong> · Mode:{' '}
                        <strong className="text-slate-900">{rec.paymentMode || 'UPI'}</strong>
                        {rec.reference ? ` · Ref: ${rec.reference}` : ''}
                      </p>
                      {rec.notes && <p className="text-slate-500">{rec.notes}</p>}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500 pt-3 border-t border-slate-100">
                      {rec ? 'Pending payment confirmation' : 'No payment recorded yet for this month.'}
                    </div>
                  )}

                  {isAdmin && (
                    <div className="flex items-center justify-end gap-2">
                      {rec && (
                        <button
                          type="button"
                          onClick={() =>
                            setVoidTarget({
                              col: 'contributions',
                              id: rec.id,
                              label: `${apt.id} ${formatMonthKey(selectedMonth)} contribution (${formatINR(rec.amount)})`,
                            })
                          }
                          className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Void</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openPayModal(apt.id, rec)}
                        className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                          isPaid
                            ? 'border border-slate-300 text-slate-700 hover:bg-slate-50'
                            : 'bg-teal-700 text-white hover:bg-teal-800'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isPaid ? 'Edit Payment' : 'Mark Paid'}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: FUND LEDGER */}
      {subTab === 'ledger' && (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Complete Credit & Debit Ledger ({ledgerEntries.length} entries)
            </h3>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              Opening: {formatINR(building?.openingFundBalance ?? 0)}
            </span>
          </div>

          {ledgerEntries.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No paid contributions or active expenses yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {ledgerEntries.map((entry) => (
                <div key={entry.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        entry.type === 'credit'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {entry.type === 'credit' ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{entry.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {formatDateDMY(entry.date)} · {entry.mode}
                        {entry.reference ? ` · ${entry.reference}` : ''} · {entry.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-semibold font-mono tabular-nums ${
                        entry.type === 'credit' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {entry.type === 'credit' ? '+' : '-'}
                      {formatINR(entry.amount)}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      Bal {formatINR(entry.runningBalance)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SPECIAL COLLECTIONS */}
      {subTab === 'special' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              Auto-split one-off major expenses equally across A1, A2, B1, and B2.
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowSpecialForm((v) => !v)}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap"
              >
                <Split className="w-4 h-4" />
                <span>New Special Collection</span>
              </button>
            )}
          </div>

          {showSpecialForm && isAdmin && (
            <form
              onSubmit={handleCreateSpecialCollection}
              className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4"
            >
              <h3 className="text-base font-semibold text-slate-900">Create Special Collection</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Title *</label>
                  <input
                    required
                    value={spTitle}
                    onChange={(e) => setSpTitle(e.target.value)}
                    placeholder="e.g., Sump Waterproofing & Repainting"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Total Amount (₹) *</label>
                  <input
                    required
                    type="number"
                    min="1"
                    value={spTotal}
                    onChange={(e) => setSpTotal(e.target.value)}
                    placeholder="24000"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Details / Purpose</label>
                  <input
                    value={spDesc}
                    onChange={(e) => setSpDesc(e.target.value)}
                    placeholder="Optional notes for residents"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={spDue}
                    onChange={(e) => setSpDue(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
                  />
                </div>
              </div>
              {Number(spTotal) > 0 && (
                <p className="text-xs text-teal-800 font-medium">
                  Auto-split: <span className="font-mono tabular-nums">{formatINR(Math.ceil(Number(spTotal) / 4))}</span> per apartment (4 flats)
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSpecialForm(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-300 text-sm text-slate-700"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-4 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
                >
                  Split & Create
                </button>
              </div>
            </form>
          )}

          {specialCollections.filter((s) => s.status !== 'void').length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
              No special collections yet. Use this for heavy one-off repairs or capital works.
            </div>
          ) : (
            <div className="space-y-4">
              {specialCollections
                .filter((s) => s.status !== 'void')
                .map((sp) => {
                  const spContribs = contributions.filter(
                    (c) => c.specialCollectionId === sp.id && c.status !== 'void'
                  );
                  const collected = spContribs
                    .filter((c) => c.status === 'paid')
                    .reduce((sum, c) => sum + c.amount, 0);
                  return (
                    <div key={sp.id} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="text-base font-semibold text-slate-900">{sp.title}</h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Total {formatINR(sp.totalAmount)} · {formatINR(sp.perApartmentAmount)} / flat · Due{' '}
                            {formatDateDMY(sp.dueDate)}
                          </p>
                          {sp.description && <p className="text-sm text-slate-600 mt-1">{sp.description}</p>}
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-semibold font-mono tabular-nums text-teal-800">
                            Collected {formatINR(collected)} / {formatINR(sp.totalAmount)}
                          </p>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() =>
                                setVoidTarget({
                                  col: 'specialCollections',
                                  id: sp.id,
                                  label: `Special Collection "${sp.title}"`,
                                })
                              }
                              className="mt-1 text-xs text-rose-700 hover:underline"
                            >
                              Void collection
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {APARTMENT_IDS.map((aptId) => {
                          const c = spContribs.find((x) => x.apartmentId === aptId);
                          const paid = c?.status === 'paid';
                          return (
                            <div
                              key={aptId}
                              className="rounded-xl border border-slate-200 p-3 flex flex-col justify-between gap-2 bg-slate-50/50"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-sm font-semibold text-slate-900">{aptId}</span>
                                <span
                                  className={`text-xs font-semibold ${
                                    paid ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  {paid ? 'Paid' : 'Pending'}
                                </span>
                              </div>
                              <p className="text-xs font-mono tabular-nums text-slate-600">
                                {formatINR(c?.amount ?? sp.perApartmentAmount)}
                              </p>
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openPayModal(aptId, c, {
                                      id: sp.id,
                                      title: sp.title,
                                      perApt: sp.perApartmentAmount,
                                    })
                                  }
                                  className="min-h-[36px] w-full rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-100"
                                >
                                  {paid ? 'Edit' : 'Record Paid'}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PERSONAL ADVANCES & REIMBURSEMENTS */}
      {subTab === 'advances' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              Track money personally paid out-of-pocket by a resident until reimbursed from the fund.
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowAdvanceForm((v) => !v)}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap"
              >
                <HandCoins className="w-4 h-4" />
                <span>Log Personal Advance</span>
              </button>
            )}
          </div>

          {showAdvanceForm && isAdmin && (
            <form
              onSubmit={handleCreateAdvance}
              className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4"
            >
              <h3 className="text-base font-semibold text-slate-900">Record Personal Advance</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Apartment *</label>
                  <select
                    value={advApt}
                    onChange={(e) => setAdvApt(e.target.value as ApartmentId)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
                  >
                    {APARTMENT_IDS.map((a) => (
                      <option key={a} value={a}>
                        {getApartmentLabel(a)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Resident Name</label>
                  <input
                    value={advName}
                    onChange={(e) => setAdvName(e.target.value)}
                    placeholder="Defaults to flat resident name"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Amount Advanced (₹) *</label>
                  <input
                    required
                    type="number"
                    min="1"
                    value={advAmount}
                    onChange={(e) => setAdvAmount(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Purpose *</label>
                  <input
                    required
                    value={advPurpose}
                    onChange={(e) => setAdvPurpose(e.target.value)}
                    placeholder="e.g., Paid CCTV HDD technician directly via GPay"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Advance Date</label>
                  <input
                    type="date"
                    value={advDate}
                    onChange={(e) => setAdvDate(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdvanceForm(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-300 text-sm text-slate-700"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-4 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
                >
                  Save Advance
                </button>
              </div>
            </form>
          )}

          {advances.filter((a) => a.status !== 'void').length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
              No personal advances recorded.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-2xl bg-white border border-slate-200 overflow-hidden">
              {advances
                .filter((a) => a.status !== 'void')
                .map((adv) => {
                  const balanceDue = Math.max(0, adv.amount - adv.reimbursedAmount);
                  return (
                    <div
                      key={adv.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-slate-900">
                            {adv.apartmentId} · {adv.residentName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDateDMY(adv.advanceDate)}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              adv.status === 'cleared' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {adv.status === 'cleared'
                              ? `Cleared (${formatDateDMY(adv.clearedDate)})`
                              : adv.status === 'partial'
                                ? 'Partially Reimbursed'
                                : 'Reimbursement Pending'}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-slate-900 mt-1">{adv.purpose}</p>
                        <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                          Advanced {formatINR(adv.amount)} · Reimbursed {formatINR(adv.reimbursedAmount)} · Due{' '}
                          {formatINR(balanceDue)}
                          {adv.reference ? ` · Ref: ${adv.reference}` : ''}
                        </p>
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-2 shrink-0">
                          {adv.status !== 'cleared' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReimbursing(adv);
                                setReimbAmt(String(balanceDue));
                                setReimbDate(todayISO());
                                setReimbMode('UPI');
                                setReimbRef('');
                              }}
                              className="min-h-[42px] px-4 rounded-xl bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800"
                            >
                              Record Reimbursement
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setVoidTarget({
                                col: 'advances',
                                id: adv.id,
                                label: `Advance by ${adv.apartmentId} (${formatINR(adv.amount)})`,
                              })
                            }
                            className="min-h-[42px] px-3 rounded-xl text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            Void
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* PAYMENT RECORDING MODAL */}
      {payingItem && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveContribution}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <Wallet className="w-5 h-5 text-teal-700" />
              <h3 className="text-base font-semibold text-slate-900">
                {payingItem.apartmentId} ·{' '}
                {payingItem.type === 'special'
                  ? payingItem.specialTitle
                  : formatMonthKey(payingItem.monthKey)}
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Amount (₹)</label>
                <input
                  required
                  type="number"
                  min="0"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
                <select
                  value={payStatus}
                  onChange={(e) => setPayStatus(e.target.value as 'paid' | 'pending')}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
                >
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                </select>
              </div>
            </div>

            {payStatus === 'paid' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Payment Date</label>
                    <input
                      type="date"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Mode</label>
                    <select
                      value={payMode}
                      onChange={(e) => setPayMode(e.target.value as PaymentMode)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
                    >
                      <option value="UPI">UPI</option>
                      <option value="Bank">Bank Transfer</option>
                      <option value="Cash">Cash</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">UPI / Bank Reference</label>
                  <input
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="e.g., UPI Ref 432198765"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
              <input
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="Optional note"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayingItem(null)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm text-slate-700"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
              >
                {t(lang, 'save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REIMBURSEMENT MODAL */}
      {reimbursing && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleRecordReimbursement}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Reimburse {reimbursing.apartmentId} ({reimbursing.residentName})
            </h3>
            <p className="text-xs text-slate-500">
              {reimbursing.purpose} · Remaining due:{' '}
              <strong className="font-mono">{formatINR(reimbursing.amount - reimbursing.reimbursedAmount)}</strong>
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Amount Paying (₹)</label>
                <input
                  required
                  type="number"
                  min="1"
                  max={reimbursing.amount - reimbursing.reimbursedAmount}
                  value={reimbAmt}
                  onChange={(e) => setReimbAmt(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Mode</label>
                <select
                  value={reimbMode}
                  onChange={(e) => setReimbMode(e.target.value as PaymentMode)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
                >
                  <option value="UPI">UPI</option>
                  <option value="Bank">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
                <input
                  type="date"
                  value={reimbDate}
                  onChange={(e) => setReimbDate(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Reference</label>
                <input
                  value={reimbRef}
                  onChange={(e) => setReimbRef(e.target.value)}
                  placeholder="UPI / Txn Ref"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReimbursing(null)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm text-slate-700"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
              >
                Confirm Reimbursement
              </button>
            </div>
          </form>
        </div>
      )}

      {voidTarget && (
        <VoidModal
          lang={lang}
          title={voidTarget.label}
          onConfirm={handleConfirmVoid}
          onCancel={() => setVoidTarget(null)}
        />
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  FileText,
  MessageSquare,
  Plus,
  Receipt,
  Settings2,
  ThumbsUp,
  Upload,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useHub } from '../context/HubContext';
import { t } from '../i18n';
import { VoidModal } from '../components/VoidModal';
import {
  APARTMENT_IDS,
  type ApartmentId,
  type ExpenseRequest,
  type QuoteItem,
  type RequestVote,
} from '../types';
import {
  compressImageToDataUrl,
  currentMonthKey,
  formatINR,
  formatMonthKey,
  makeSafeId,
  todayISO,
} from '../utils/format';

export const PlanningView: React.FC = () => {
  const {
    building,
    authUser,
    currentResident,
    isAdmin,
    lang,
    expenseRequests,
    logAudit,
    updateBuilding,
    showToast,
  } = useHub();

  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'completed'>('all');
  const [showNewForm, setShowNewForm] = useState(false);
  const [showRulesConfig, setShowRulesConfig] = useState(false);

  // Admin approval rule config
  const [thresholdInput, setThresholdInput] = useState(String(building?.approvalThreshold ?? 2000));
  const [quorumInput, setQuorumInput] = useState(String(building?.approvalQuorum ?? 3));

  // New request form (includes mandatory parts + labour breakdown & multi-quote)
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(building?.categories[0] || 'Miscellaneous');
  const [expectedMonth, setExpectedMonth] = useState(currentMonthKey());
  const [priority, setPriority] = useState<'urgent' | 'can_wait'>('can_wait');
  const [vendor, setVendor] = useState('');
  const [partsEst, setPartsEst] = useState('');
  const [labourEst, setLabourEst] = useState('');
  const [quoteAttachmentName, setQuoteAttachmentName] = useState('');
  const [quoteAttachmentData, setQuoteAttachmentData] = useState('');

  // Add second/comparison quote modal
  const [quoteModalReq, setQuoteModalReq] = useState<ExpenseRequest | null>(null);
  const [qVendor, setQVendor] = useState('');
  const [qParts, setQParts] = useState('');
  const [qLabour, setQLabour] = useState('');
  const [qNotes, setQNotes] = useState('');
  const [qFileName, setQFileName] = useState('');
  const [qFileData, setQFileData] = useState('');

  // Comment input per request
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  // Vote comment draft
  const [voteModal, setVoteModal] = useState<{
    req: ExpenseRequest;
    decision: RequestVote['decision'];
  } | null>(null);
  const [voteComment, setVoteComment] = useState('');

  // Complete / Record Actual payment modal
  const [actualModalReq, setActualModalReq] = useState<ExpenseRequest | null>(null);
  const [actualAmount, setActualAmount] = useState('');
  const [actualDate, setActualDate] = useState(todayISO());
  const [actualVendor, setActualVendor] = useState('');
  const [actualMode, setActualMode] = useState<'UPI' | 'Cash' | 'Bank'>('UPI');
  const [actualPaidBy, setActualPaidBy] = useState('Maintenance Fund');
  const [actualRef, setActualRef] = useState('');
  const [actualBillData, setActualBillData] = useState('');

  // Preview image/PDF modal
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [voidTarget, setVoidTarget] = useState<ExpenseRequest | null>(null);

  const threshold = building?.approvalThreshold ?? 2000;
  const quorum = building?.approvalQuorum ?? 3;
  const myApt: ApartmentId = currentResident?.apartmentId || 'A1';

  const filteredRequests = useMemo(() => {
    return expenseRequests
      .filter((r) => r.status !== 'void')
      .filter((r) => {
        if (filter === 'all') return true;
        return r.status === filter;
      })
      .sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.priority === 'urgent' && b.priority !== 'urgent') return -1;
        return a.expectedMonth.localeCompare(b.expectedMonth);
      });
  }, [expenseRequests, filter]);

  const handleFileUpload = async (
    file: File | null,
    onDone: (name: string, dataUrl: string) => void
  ) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      onDone(file.name, dataUrl);
      showToast(`Attached ${file.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'File upload failed.');
    }
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !building) return;
    const parts = Math.max(0, Number(partsEst) || 0);
    const labour = Math.max(0, Number(labourEst) || 0);
    const total = parts + labour;
    if (!title.trim() || total <= 0) {
      showToast('Enter title and a valid Parts + Labour estimate.');
      return;
    }

    const reqId = makeSafeId('req');
    const needsApproval = total > threshold;
    const actorName = currentResident?.displayName || authUser.displayName || 'Resident';

    const initialQuotes: QuoteItem[] = vendor.trim()
      ? [
          {
            id: makeSafeId('q'),
            vendor: vendor.trim().slice(0, 100),
            partsCost: parts,
            labourCost: labour,
            totalCost: total,
            notes: 'Initial estimate (includes labour/installation)',
            attachmentName: quoteAttachmentName.slice(0, 80),
            attachmentDataUrl: quoteAttachmentData,
          },
        ]
      : [];

    try {
      await setDoc(doc(db, 'expenseRequests', reqId), {
        title: title.trim().slice(0, 150),
        description: description.trim().slice(0, 800),
        category,
        expectedMonth,
        priority,
        partsEstimate: parts,
        labourEstimate: labour,
        estimatedAmount: total,
        vendor: vendor.trim().slice(0, 120),
        quotes: initialQuotes,
        requiresApproval: needsApproval,
        status: needsApproval ? 'pending' : 'approved',
        votes: {},
        comments: [],
        actualAmount: 0,
        actualExpenseId: '',
        variance: 0,
        billPhotoUrl: '',
        voidReason: '',
        createdByUid: authUser.uid,
        createdByName: actorName.slice(0, 80),
        createdByApartment: myApt,
        memberUids: building.memberUids,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await logAudit(
        'CREATE_REQUEST',
        'Approvals',
        reqId,
        `Proposed "${title.trim()}" (${formatINR(total)} = Parts ${formatINR(parts)} + Labour ${formatINR(labour)})`
      );
      showToast(needsApproval ? 'Request submitted for resident approval' : 'Planned expense added (below approval threshold)');
      setShowNewForm(false);
      setTitle('');
      setDescription('');
      setVendor('');
      setPartsEst('');
      setLabourEst('');
      setQuoteAttachmentName('');
      setQuoteAttachmentData('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `expenseRequests/${reqId}`);
    }
  };

  const handleSubmitVote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voteModal || !authUser) return;
    const { req, decision } = voteModal;
    const actorName = currentResident?.displayName || authUser.displayName || 'Resident';

    const nextVotes: Partial<Record<ApartmentId, RequestVote>> = {
      ...req.votes,
      [myApt]: {
        apartmentId: myApt,
        decision,
        comment: voteComment.trim().slice(0, 300),
        voterUid: authUser.uid,
        voterName: actorName.slice(0, 80),
        votedAt: todayISO(),
      },
    };

    const approveCount = Object.values(nextVotes).filter((v) => v?.decision === 'approve').length;
    const deferCount = Object.values(nextVotes).filter((v) => v?.decision === 'defer').length;
    let nextStatus = req.status;
    if (approveCount >= quorum) {
      nextStatus = 'approved';
    } else if (deferCount >= quorum) {
      nextStatus = 'deferred';
    } else {
      nextStatus = 'pending';
    }

    const nextComments = voteComment.trim()
      ? [
          ...req.comments,
          {
            id: makeSafeId('c'),
            authorUid: authUser.uid,
            authorName: actorName.slice(0, 80),
            apartmentId: myApt,
            text: `[${decision.replace('_', ' ')}] ${voteComment.trim()}`.slice(0, 300),
            createdAt: todayISO(),
          },
        ].slice(-30)
      : req.comments;

    try {
      await updateDoc(doc(db, 'expenseRequests', req.id), {
        votes: nextVotes,
        comments: nextComments,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await logAudit(
        'VOTE',
        'Approvals',
        req.id,
        `Flat ${myApt} voted "${decision}" on "${req.title}" (Status: ${nextStatus})`
      );
      showToast(
        nextStatus === 'approved'
          ? `Approved! Quorum (${quorum}/4 flats) reached.`
          : `Vote recorded for Flat ${myApt}`
      );
      setVoteModal(null);
      setVoteComment('');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `expenseRequests/${req.id}`);
    }
  };

  const handleAddComment = async (req: ExpenseRequest) => {
    const txt = (commentInputs[req.id] || '').trim();
    if (!txt || !authUser) return;
    const actorName = currentResident?.displayName || authUser.displayName || 'Resident';
    const nextComments = [
      ...req.comments,
      {
        id: makeSafeId('c'),
        authorUid: authUser.uid,
        authorName: actorName.slice(0, 80),
        apartmentId: myApt,
        text: txt.slice(0, 300),
        createdAt: todayISO(),
      },
    ].slice(-30);

    try {
      await updateDoc(doc(db, 'expenseRequests', req.id), {
        comments: nextComments,
        updatedAt: serverTimestamp(),
      });
      setCommentInputs((p) => ({ ...p, [req.id]: '' }));
      await logAudit('COMMENT', 'Approvals', req.id, `Commented on "${req.title}"`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `expenseRequests/${req.id}`);
    }
  };

  const handleAddQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteModalReq || !authUser) return;
    const p = Math.max(0, Number(qParts) || 0);
    const l = Math.max(0, Number(qLabour) || 0);
    const tot = p + l;
    if (!qVendor.trim() || tot <= 0) return;
    if (quoteModalReq.quotes.length >= 5) {
      showToast('Maximum 5 quotes per request reached.');
      return;
    }

    const nextQuotes: QuoteItem[] = [
      ...quoteModalReq.quotes,
      {
        id: makeSafeId('q'),
        vendor: qVendor.trim().slice(0, 100),
        partsCost: p,
        labourCost: l,
        totalCost: tot,
        notes: qNotes.trim().slice(0, 200),
        attachmentName: qFileName.slice(0, 80),
        attachmentDataUrl: qFileData,
      },
    ];

    try {
      await updateDoc(doc(db, 'expenseRequests', quoteModalReq.id), {
        quotes: nextQuotes,
        updatedAt: serverTimestamp(),
      });
      await logAudit(
        'ADD_QUOTE',
        'Approvals',
        quoteModalReq.id,
        `Added comparison quote from ${qVendor.trim()} (${formatINR(tot)}) to "${quoteModalReq.title}"`
      );
      showToast('Comparison quote added');
      setQuoteModalReq(null);
      setQVendor('');
      setQParts('');
      setQLabour('');
      setQNotes('');
      setQFileName('');
      setQFileData('');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `expenseRequests/${quoteModalReq.id}`);
    }
  };

  const handleRecordActual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actualModalReq || !authUser || !building) return;
    const actual = Number(actualAmount);
    if (!(actual > 0)) return;
    const expId = makeSafeId('exp');
    const variance = actual - actualModalReq.estimatedAmount;
    const actorName = currentResident?.displayName || authUser.displayName || 'Treasurer';

    try {
      // 1. Create actual Expense Log entry
      await setDoc(doc(db, 'expenses', expId), {
        date: actualDate,
        monthKey: actualDate.slice(0, 7) || currentMonthKey(),
        category: actualModalReq.category,
        description: actualModalReq.title.slice(0, 200),
        vendor: (actualVendor.trim() || actualModalReq.vendor).slice(0, 120),
        amount: actual,
        paidBy: actualPaidBy.slice(0, 80),
        paidByApartmentId: '',
        paymentMode: actualMode,
        reference: actualRef.trim().slice(0, 100),
        billPhotoUrl: actualBillData,
        notes: `Completed from planned request. Estimate: ${formatINR(actualModalReq.estimatedAmount)} · Variance: ${variance >= 0 ? '+' : ''}${formatINR(variance)}`,
        linkedRequestId: actualModalReq.id,
        estimatedAmount: actualModalReq.estimatedAmount,
        status: 'active',
        voidReason: '',
        createdByUid: authUser.uid,
        createdByName: actorName.slice(0, 80),
        memberUids: building.memberUids,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 2. Mark request completed with actual & variance
      await updateDoc(doc(db, 'expenseRequests', actualModalReq.id), {
        status: 'completed',
        actualAmount: actual,
        actualExpenseId: expId,
        variance,
        billPhotoUrl: actualBillData,
        updatedAt: serverTimestamp(),
      });

      await logAudit(
        'COMPLETE_REQUEST',
        'Approvals',
        actualModalReq.id,
        `Recorded actual payment ${formatINR(actual)} for "${actualModalReq.title}" (Variance ${variance >= 0 ? '+' : ''}${formatINR(variance)})`
      );
      showToast('Actual payment logged & variance recorded');
      setActualModalReq(null);
      setActualBillData('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `expenseRequests/${actualModalReq.id}`);
    }
  };

  const handleConfirmVoid = async (reason: string) => {
    if (!voidTarget) return;
    try {
      await updateDoc(doc(db, 'expenseRequests', voidTarget.id), {
        status: 'void',
        voidReason: reason,
        updatedAt: serverTimestamp(),
      });
      await logAudit('VOID', 'Approvals', voidTarget.id, `Voided request "${voidTarget.title}"`, reason);
      showToast('Request marked as Void');
      setVoidTarget(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `expenseRequests/${voidTarget.id}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600">
            Expenses above <strong className="font-mono text-slate-900">{formatINR(threshold)}</strong> require{' '}
            <strong className="text-slate-900">{quorum} of 4</strong> apartments to approve. All estimates include parts + labour.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setThresholdInput(String(threshold));
                setQuorumInput(String(quorum));
                setShowRulesConfig((v) => !v);
              }}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Settings2 className="w-4 h-4" />
              <span>Rules</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'newRequest')}</span>
          </button>
        </div>
      </div>

      {/* Admin Threshold & Quorum Config */}
      {showRulesConfig && isAdmin && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await updateBuilding(
              {
                approvalThreshold: Math.max(0, Number(thresholdInput) || 0),
                approvalQuorum: Math.min(4, Math.max(1, Number(quorumInput) || 3)),
              },
              `Updated approval threshold to ${formatINR(Number(thresholdInput))} and quorum to ${quorumInput}/4`
            );
            setShowRulesConfig(false);
          }}
          className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-wrap items-end gap-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Approval Required Above (₹)
            </label>
            <input
              type="number"
              min="0"
              value={thresholdInput}
              onChange={(e) => setThresholdInput(e.target.value)}
              className="min-h-[42px] w-40 rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Apartments Needed (Quorum)
            </label>
            <select
              value={quorumInput}
              onChange={(e) => setQuorumInput(e.target.value)}
              className="min-h-[42px] w-44 rounded-xl border border-slate-300 px-3 text-sm bg-white"
            >
              <option value="2">2 of 4 Apartments</option>
              <option value="3">3 of 4 (Majority)</option>
              <option value="4">4 of 4 (Unanimous)</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setShowRulesConfig(false)}
              className="min-h-[42px] px-4 rounded-xl border border-slate-300 text-xs font-medium text-slate-700"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-xl bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Save Rules
            </button>
          </div>
        </form>
      )}

      {/* New Upcoming Expense Request Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreateRequest}
          className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">Plan Upcoming Expense / Request Approval</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Work / Item Title *</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Replace Lift Emergency Battery & Inverter"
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
                {(building?.categories || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Parts / Material Cost (₹) *</label>
              <input
                required
                type="number"
                min="0"
                value={partsEst}
                onChange={(e) => setPartsEst(e.target.value)}
                placeholder="3500"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Labour / Installation Cost (₹) *
              </label>
              <input
                required
                type="number"
                min="0"
                value={labourEst}
                onChange={(e) => setLabourEst(e.target.value)}
                placeholder="1000"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Total Estimate (Auto)</label>
              <div className="min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3.5 flex items-center justify-between text-sm font-mono font-semibold text-slate-900 tabular-nums">
                <span>{formatINR((Number(partsEst) || 0) + (Number(labourEst) || 0))}</span>
                <span className="text-xs font-sans font-normal text-slate-500">
                  {(Number(partsEst) || 0) + (Number(labourEst) || 0) > threshold
                    ? 'Needs vote'
                    : 'Auto-approved'}
                </span>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Expected Month</label>
              <input
                type="month"
                value={expectedMonth}
                onChange={(e) => setExpectedMonth(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'urgent' | 'can_wait')}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
              >
                <option value="urgent">Urgent</option>
                <option value="can_wait">Can Wait</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Vendor / Technician</label>
              <input
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                placeholder="e.g., Sri Balaji Electricals"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Scope & Notes</label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what needs fixing, warranty terms, or timing"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Attach Quote (Photo/PDF)</label>
              <label className="min-h-[44px] w-full rounded-xl border border-dashed border-slate-300 px-3 flex items-center justify-center gap-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-4 h-4 text-teal-700" />
                <span className="truncate">{quoteAttachmentName || 'Upload photo or PDF'}</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) =>
                    handleFileUpload(e.target.files?.[0] || null, (name, url) => {
                      setQuoteAttachmentName(name);
                      setQuoteAttachmentData(url);
                    })
                  }
                />
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm text-slate-700"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
            >
              Submit Request
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit max-w-full overflow-x-auto">
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'pending', label: 'Pending Vote' },
            { id: 'approved', label: 'Approved' },
            { id: 'completed', label: 'Completed' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              filter === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Request Cards */}
      {filteredRequests.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
          No upcoming expense requests in this view. Any resident can propose an expense with parts + labour estimates.
        </div>
      ) : (
        <div className="space-y-5">
          {filteredRequests.map((req) => {
            const approveCount = Object.values(req.votes || {}).filter((v) => v?.decision === 'approve').length;
            const myVote = req.votes?.[myApt];

            return (
              <div key={req.id} className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mb-1">
                      <span
                        className={`font-semibold ${
                          req.priority === 'urgent' ? 'text-rose-700' : 'text-slate-600'
                        }`}
                      >
                        {req.priority === 'urgent' ? t(lang, 'urgent') : t(lang, 'canWait')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{req.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>Expected {formatMonthKey(req.expectedMonth)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Proposed by {req.createdByApartment} ({req.createdByName})
                      </span>
                    </div>
                    <h3 className="text-lg font-semibold text-slate-900">{req.title}</h3>
                    {req.description && <p className="text-sm text-slate-600 mt-1">{req.description}</p>}
                  </div>

                  <div className="sm:text-right shrink-0">
                    <p className="text-xl font-bold font-mono tabular-nums text-slate-900">
                      {formatINR(req.estimatedAmount)}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      Parts {formatINR(req.partsEstimate)} + Labour {formatINR(req.labourEstimate)}
                    </p>
                    <p
                      className={`text-xs font-semibold mt-1 ${
                        req.status === 'approved' || req.status === 'completed'
                          ? 'text-emerald-700'
                          : req.status === 'deferred'
                            ? 'text-slate-600'
                            : 'text-amber-700'
                      }`}
                    >
                      {req.status === 'pending'
                        ? `Pending Approval (${approveCount}/${quorum} needed)`
                        : req.status === 'approved'
                          ? 'Approved — Ready for Execution'
                          : req.status === 'completed'
                            ? 'Completed & Paid'
                            : 'Deferred'}
                    </p>
                  </div>
                </div>

                {/* Actual vs Estimate Variance Banner when completed */}
                {req.status === 'completed' && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
                      <span className="text-slate-600">Estimate: {formatINR(req.estimatedAmount)}</span>
                      <span className="text-slate-900 font-semibold">Actual: {formatINR(req.actualAmount)}</span>
                      <span
                        className={`font-semibold ${
                          req.variance > 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        Variance: {req.variance > 0 ? '+' : ''}
                        {formatINR(req.variance)}
                      </span>
                    </div>
                    {req.billPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewUrl(req.billPhotoUrl)}
                        className="text-teal-700 font-medium hover:underline inline-flex items-center gap-1"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>View Bill</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Multi-Quote Comparison */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-700">
                      Vendor Quotes ({req.quotes.length})
                    </p>
                    {req.status !== 'completed' && req.quotes.length < 5 && (
                      <button
                        type="button"
                        onClick={() => setQuoteModalReq(req)}
                        className="text-xs font-medium text-teal-700 hover:underline inline-flex items-center gap-1 min-h-[32px]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Comparison Quote</span>
                      </button>
                    )}
                  </div>
                  {req.quotes.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {req.quotes.map((q) => (
                        <div key={q.id} className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 truncate">{q.vendor}</span>
                            <span className="font-mono font-bold text-slate-900 tabular-nums">
                              {formatINR(q.totalCost)}
                            </span>
                          </div>
                          <p className="text-slate-500 font-mono tabular-nums mt-0.5">
                            Parts {formatINR(q.partsCost)} + Labour {formatINR(q.labourCost)}
                          </p>
                          {q.notes && <p className="text-slate-600 mt-1">{q.notes}</p>}
                          {q.attachmentDataUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewUrl(q.attachmentDataUrl)}
                              className="mt-1.5 inline-flex items-center gap-1 text-teal-700 font-medium hover:underline"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span className="truncate max-w-[160px]">{q.attachmentName || 'View Quote'}</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Apartment Votes Row */}
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {APARTMENT_IDS.map((aptId) => {
                      const v = req.votes?.[aptId];
                      return (
                        <div key={aptId} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-900">Flat {aptId}</span>
                            <span
                              className={`font-medium ${
                                v?.decision === 'approve'
                                  ? 'text-emerald-700'
                                  : v?.decision === 'defer'
                                    ? 'text-rose-700'
                                    : v?.decision === 'suggest_alternative'
                                      ? 'text-amber-700'
                                      : 'text-slate-400'
                              }`}
                            >
                              {v?.decision === 'approve'
                                ? 'Approved'
                                : v?.decision === 'defer'
                                  ? 'Defer'
                                  : v?.decision === 'suggest_alternative'
                                    ? 'Alt Suggested'
                                    : 'No vote'}
                            </span>
                          </div>
                          {v?.comment && <p className="text-slate-500 mt-1 truncate">{v.comment}</p>}
                        </div>
                      );
                    })}
                  </div>

                  {/* Voting & Admin Action Buttons */}
                  {req.status !== 'completed' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setVoteModal({ req, decision: 'approve' });
                            setVoteComment(myVote?.comment || '');
                          }}
                          className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                            myVote?.decision === 'approve'
                              ? 'bg-emerald-700 text-white'
                              : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                          }`}
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                          <span>{t(lang, 'approve')} ({myApt})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setVoteModal({ req, decision: 'suggest_alternative' });
                            setVoteComment(myVote?.comment || '');
                          }}
                          className="min-h-[42px] px-3.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs font-medium hover:bg-amber-100"
                        >
                          {t(lang, 'suggestAlt')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setVoteModal({ req, decision: 'defer' });
                            setVoteComment(myVote?.comment || '');
                          }}
                          className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 inline-flex items-center gap-1"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>{t(lang, 'defer')}</span>
                        </button>
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setActualModalReq(req);
                              setActualAmount(String(req.estimatedAmount));
                              setActualVendor(req.vendor);
                              setActualDate(todayISO());
                              setActualPaidBy('Maintenance Fund');
                              setActualRef('');
                              setActualBillData('');
                            }}
                            className="min-h-[42px] px-4 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 inline-flex items-center gap-1.5"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Record Actual Payment</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setVoidTarget(req)}
                            className="min-h-[42px] px-3 rounded-xl text-xs font-medium text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Void</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Discussion Comments */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  {req.comments.length > 0 && (
                    <div className="space-y-2">
                      {req.comments.map((c) => (
                        <div key={c.id} className="text-xs text-slate-700 bg-slate-50 rounded-xl px-3.5 py-2">
                          <span className="font-semibold text-slate-900">
                            {c.apartmentId} · {c.authorName}:
                          </span>{' '}
                          <span>{c.text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {req.status !== 'completed' && (
                    <div className="flex gap-2">
                      <input
                        value={commentInputs[req.id] || ''}
                        onChange={(e) => setCommentInputs((p) => ({ ...p, [req.id]: e.target.value }))}
                        placeholder="Add comment (e.g., I know a cheaper vendor, can wait 2 months)..."
                        className="flex-1 min-h-[42px] rounded-xl border border-slate-300 px-3.5 text-xs sm:text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddComment(req)}
                        className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Post</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VOTE CONFIRM MODAL */}
      {voteModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSubmitVote}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Flat {myApt} Vote: {voteModal.decision.replace('_', ' ')}
            </h3>
            <p className="text-xs text-slate-500">
              {voteModal.req.title} ({formatINR(voteModal.req.estimatedAmount)})
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Comment {voteModal.decision !== 'approve' ? '(recommended)' : '(optional)'}
              </label>
              <textarea
                rows={3}
                value={voteComment}
                onChange={(e) => setVoteComment(e.target.value)}
                placeholder="e.g., Approved, please ensure 1-year warranty invoice is saved"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVoteModal(null)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm text-slate-700"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
              >
                Submit Vote
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD COMPARISON QUOTE MODAL */}
      {quoteModalReq && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleAddQuote}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">Add Comparison Quote</h3>
            <p className="text-xs text-slate-500">{quoteModalReq.title}</p>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Vendor Name *</label>
              <input
                required
                value={qVendor}
                onChange={(e) => setQVendor(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Parts (₹) *</label>
                <input
                  required
                  type="number"
                  min="0"
                  value={qParts}
                  onChange={(e) => setQParts(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Labour (₹) *</label>
                <input
                  required
                  type="number"
                  min="0"
                  value={qLabour}
                  onChange={(e) => setQLabour(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
              <input
                value={qNotes}
                onChange={(e) => setQNotes(e.target.value)}
                placeholder="Warranty, timeline, or terms"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <label className="min-h-[44px] w-full rounded-xl border border-dashed border-slate-300 px-3 flex items-center justify-center gap-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Upload className="w-4 h-4 text-teal-700" />
              <span className="truncate">{qFileName || 'Attach quote photo or PDF'}</span>
              <input
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) =>
                  handleFileUpload(e.target.files?.[0] || null, (n, u) => {
                    setQFileName(n);
                    setQFileData(u);
                  })
                }
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuoteModalReq(null)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm text-slate-700"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
              >
                Save Quote
              </button>
            </div>
          </form>
        </div>
      )}

      {/* RECORD ACTUAL PAYMENT MODAL */}
      {actualModalReq && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleRecordActual}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-base font-semibold text-slate-900">Record Actual Payment</h3>
            <p className="text-xs text-slate-500">
              {actualModalReq.title} · Estimate: <strong className="font-mono">{formatINR(actualModalReq.estimatedAmount)}</strong>
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Actual Amount (₹) *</label>
                <input
                  required
                  type="number"
                  min="1"
                  value={actualAmount}
                  onChange={(e) => setActualAmount(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Payment Date</label>
                <input
                  type="date"
                  value={actualDate}
                  onChange={(e) => setActualDate(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Vendor</label>
                <input
                  value={actualVendor}
                  onChange={(e) => setActualVendor(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Mode</label>
                <select
                  value={actualMode}
                  onChange={(e) => setActualMode(e.target.value as 'UPI' | 'Cash' | 'Bank')}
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
                <label className="block text-xs font-medium text-slate-600 mb-1">Paid By</label>
                <input
                  value={actualPaidBy}
                  onChange={(e) => setActualPaidBy(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Reference</label>
                <input
                  value={actualRef}
                  onChange={(e) => setActualRef(e.target.value)}
                  placeholder="UPI / Bill #"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>
            <label className="min-h-[44px] w-full rounded-xl border border-dashed border-slate-300 px-3 flex items-center justify-center gap-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Upload className="w-4 h-4 text-teal-700" />
              <span>{actualBillData ? 'Bill photo attached (change)' : 'Attach Bill / Receipt Photo'}</span>
              <input
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) =>
                  handleFileUpload(e.target.files?.[0] || null, (_n, u) => setActualBillData(u))
                }
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActualModalReq(null)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm text-slate-700"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
              >
                Save Actual & Log Expense
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ATTACHMENT PREVIEW MODAL */}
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
              <h4 className="text-sm font-semibold text-slate-900">Attached Document</h4>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="min-h-[36px] px-3 rounded-lg border border-slate-300 text-xs font-medium"
              >
                {t(lang, 'close')}
              </button>
            </div>
            {previewUrl.startsWith('data:application/pdf') ? (
              <iframe src={previewUrl} title="PDF Preview" className="w-full h-[65vh] rounded-xl border" />
            ) : (
              <img
                src={previewUrl}
                alt="Attachment preview"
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
          title={voidTarget.title}
          onConfirm={handleConfirmVoid}
          onCancel={() => setVoidTarget(null)}
        />
      )}
    </div>
  );
};

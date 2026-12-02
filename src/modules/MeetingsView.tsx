import React, { useMemo, useState } from 'react';
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  Circle,
  MessageCircle,
  Plus,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useHub } from '../context/HubContext';
import { t } from '../i18n';
import { VoidModal } from '../components/VoidModal';
import {
  APARTMENT_IDS,
  type ApartmentId,
  type MonthlyMeeting,
} from '../types';
import {
  buildWhatsAppUrl,
  currentMonthKey,
  formatDateDMY,
  formatINR,
  formatMonthKey,
  makeSafeId,
  previousMonthKey,
  todayISO,
} from '../utils/format';

export const MeetingsView: React.FC = () => {
  const {
    authUser,
    building,
    currentResident,
    isAdmin,
    lang,
    expenses,
    expenseRequests,
    currentFundBalance,
    meetings,
    logAudit,
    showToast,
  } = useHub();

  const curMonth = currentMonthKey();
  const lastMonth = previousMonthKey(curMonth);

  // Auto-generated monthly agenda metrics
  const autoAgenda = useMemo(() => {
    const activeExp = expenses.filter((e) => e.status === 'active');
    const lastMonthExp = activeExp.filter((e) => e.monthKey === lastMonth);
    const lastMonthTotal = lastMonthExp.reduce((s, e) => s + e.amount, 0);
    const pendingApprovals = expenseRequests.filter((r) => r.status === 'pending' && r.requiresApproval);
    const upcoming = expenseRequests.filter((r) => r.status === 'pending' || r.status === 'approved');
    const upcomingTotal = upcoming.reduce((s, r) => s + r.estimatedAmount, 0);
    return {
      lastMonthKey: lastMonth,
      lastMonthTotal,
      lastMonthPerApt: Math.round(lastMonthTotal / 4),
      fundBalance: currentFundBalance,
      pendingApprovals,
      upcoming,
      upcomingTotal,
    };
  }, [expenses, expenseRequests, currentFundBalance, lastMonth]);

  const [showCreate, setShowCreate] = useState(false);
  const [mDate, setMDate] = useState(todayISO());
  const [mTitle, setMTitle] = useState(`${formatMonthKey(curMonth)} Resident Association Meeting`);
  const [mAttendees, setMAttendees] = useState<string[]>(['A1', 'A2', 'B1', 'B2']);
  const [mNotes, setMNotes] = useState('');

  // Quick add decision / action item states keyed by meeting ID
  const [decisionDraft, setDecisionDraft] = useState<Record<string, string>>({});
  const [actionDraft, setActionDraft] = useState<
    Record<string, { task: string; ownerApartment: ApartmentId; dueDate: string }>
  >({});
  const [voidTarget, setVoidTarget] = useState<MonthlyMeeting | null>(null);

  const activeMeetings = useMemo(
    () =>
      meetings
        .filter((m) => m.status !== 'void')
        .sort((a, b) => b.meetingDate.localeCompare(a.meetingDate)),
    [meetings]
  );

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !building || !mTitle.trim()) return;
    const id = makeSafeId('mtg');
    const actorName = currentResident?.displayName || authUser.displayName || 'Treasurer';

    try {
      await setDoc(doc(db, 'meetings', id), {
        monthKey: mDate.slice(0, 7) || curMonth,
        meetingDate: mDate,
        title: mTitle.trim().slice(0, 150),
        attendees: mAttendees,
        agendaSnapshot: {
          lastMonthKey: autoAgenda.lastMonthKey,
          lastMonthTotal: autoAgenda.lastMonthTotal,
          fundBalance: autoAgenda.fundBalance,
          pendingApprovalsCount: autoAgenda.pendingApprovals.length,
          upcomingTotal: autoAgenda.upcomingTotal,
        },
        notes: mNotes.trim().slice(0, 2000),
        decisions: [],
        actionItems: [],
        status: 'draft',
        voidReason: '',
        createdByUid: authUser.uid,
        createdByName: actorName.slice(0, 80),
        memberUids: building.memberUids,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAudit('CREATE_MEETING', 'Meetings', id, `Created meeting "${mTitle.trim()}"`);
      showToast('Monthly meeting created with live agenda snapshot');
      setShowCreate(false);
      setMNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `meetings/${id}`);
    }
  };

  const handleAddDecision = async (m: MonthlyMeeting) => {
    const txt = (decisionDraft[m.id] || '').trim();
    if (!txt || !authUser) return;
    const next = [
      ...m.decisions,
      {
        id: makeSafeId('dec'),
        text: txt.slice(0, 250),
        decidedBy: currentResident?.displayName || 'Residents',
      },
    ].slice(0, 30);

    try {
      await updateDoc(doc(db, 'meetings', m.id), {
        decisions: next,
        updatedAt: serverTimestamp(),
      });
      setDecisionDraft((p) => ({ ...p, [m.id]: '' }));
      await logAudit('ADD_DECISION', 'Meetings', m.id, `Recorded decision in ${m.title}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `meetings/${m.id}`);
    }
  };

  const handleAddActionItem = async (m: MonthlyMeeting) => {
    const draft = actionDraft[m.id] || { task: '', ownerApartment: 'A1' as ApartmentId, dueDate: todayISO() };
    if (!draft.task.trim() || !building) return;
    const aptObj = building.apartments.find((a) => a.id === draft.ownerApartment);
    const next = [
      ...m.actionItems,
      {
        id: makeSafeId('act'),
        task: draft.task.trim().slice(0, 200),
        ownerApartment: draft.ownerApartment,
        ownerName: aptObj?.residentName || `Flat ${draft.ownerApartment}`,
        dueDate: draft.dueDate || todayISO(),
        status: 'open' as const,
      },
    ].slice(0, 30);

    try {
      await updateDoc(doc(db, 'meetings', m.id), {
        actionItems: next,
        updatedAt: serverTimestamp(),
      });
      setActionDraft((p) => ({
        ...p,
        [m.id]: { task: '', ownerApartment: 'A1', dueDate: todayISO() },
      }));
      await logAudit('ADD_ACTION_ITEM', 'Meetings', m.id, `Assigned action item to Flat ${draft.ownerApartment}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `meetings/${m.id}`);
    }
  };

  const handleToggleAction = async (m: MonthlyMeeting, actId: string) => {
    const next = m.actionItems.map((a) =>
      a.id === actId ? { ...a, status: a.status === 'done' ? ('open' as const) : ('done' as const) } : a
    );
    try {
      await updateDoc(doc(db, 'meetings', m.id), {
        actionItems: next,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `meetings/${m.id}`);
    }
  };

  const handleConfirmVoid = async (reason: string) => {
    if (!voidTarget) return;
    try {
      await updateDoc(doc(db, 'meetings', voidTarget.id), {
        status: 'void',
        voidReason: reason,
        updatedAt: serverTimestamp(),
      });
      await logAudit('VOID_MEETING', 'Meetings', voidTarget.id, `Voided meeting "${voidTarget.title}"`, reason);
      showToast('Meeting marked as Void');
      setVoidTarget(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `meetings/${voidTarget.id}`);
    }
  };

  const buildMeetingWhatsApp = (m: MonthlyMeeting) => {
    return [
      `*Venkatadri Apartments — ${m.title}*`,
      `Date: ${formatDateDMY(m.meetingDate)} | Attended: ${m.attendees.join(', ')}`,
      `Fund Balance: ${formatINR(m.agendaSnapshot.fundBalance)}`,
      `Last Month (${formatMonthKey(m.agendaSnapshot.lastMonthKey)}) Spend: ${formatINR(m.agendaSnapshot.lastMonthTotal)}`,
      m.decisions.length > 0
        ? `\n*Decisions:*\n${m.decisions.map((d, i) => `${i + 1}. ${d.text}`).join('\n')}`
        : '',
      m.actionItems.length > 0
        ? `\n*Action Items:*\n${m.actionItems
            .map((a) => `- [${a.status === 'done' ? 'Done' : 'Open'}] ${a.task} (${a.ownerApartment}, due ${formatDateDMY(a.dueDate)})`)
            .join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
  };

  return (
    <div className="space-y-6">
      {/* Auto-Generated Live Monthly Agenda */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-teal-800">Auto-Generated Agenda · {formatMonthKey(curMonth)}</p>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">Live Monthly Meeting Briefing</h2>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Start Meeting Minutes</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
            <p className="text-xs text-slate-500">1. {formatMonthKey(autoAgenda.lastMonthKey)} Spend</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
              {formatINR(autoAgenda.lastMonthTotal)}
            </p>
            <p className="text-xs text-slate-500 font-mono">{formatINR(autoAgenda.lastMonthPerApt)} / flat</p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
            <p className="text-xs text-slate-500">2. Capital Fund Balance</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
              {formatINR(autoAgenda.fundBalance)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
            <p className="text-xs text-slate-500">3. Pending Approvals</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
              {autoAgenda.pendingApprovals.length}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
            <p className="text-xs text-slate-500">4. Planned Upcoming</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
              {formatINR(autoAgenda.upcomingTotal)}
            </p>
            <p className="text-xs text-slate-500">{autoAgenda.upcoming.length} item(s)</p>
          </div>
        </div>
      </div>

      {/* Create Meeting Form */}
      {showCreate && isAdmin && (
        <form onSubmit={handleCreateMeeting} className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">Record Monthly Meeting</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Meeting Title *</label>
              <input
                required
                value={mTitle}
                onChange={(e) => setMTitle(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Meeting Date</label>
              <input
                type="date"
                value={mDate}
                onChange={(e) => setMDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-600 mb-1.5">Apartments Present</p>
            <div className="flex flex-wrap gap-2">
              {APARTMENT_IDS.map((apt) => {
                const selected = mAttendees.includes(apt);
                return (
                  <button
                    key={apt}
                    type="button"
                    onClick={() =>
                      setMAttendees((prev) =>
                        prev.includes(apt) ? prev.filter((x) => x !== apt) : [...prev, apt]
                      )
                    }
                    className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors ${
                      selected
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    Flat {apt}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Discussion Notes</label>
            <textarea
              rows={3}
              value={mNotes}
              onChange={(e) => setMNotes(e.target.value)}
              placeholder="Summary of topics discussed..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm text-slate-700"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
            >
              Create Meeting Log
            </button>
          </div>
        </form>
      )}

      {/* Meeting Logs List */}
      {activeMeetings.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
          No meeting minutes saved yet. Tap "Start Meeting Minutes" to snapshot the agenda and log decisions & action items.
        </div>
      ) : (
        <div className="space-y-5">
          {activeMeetings.map((m) => {
            const draft = actionDraft[m.id] || {
              task: '',
              ownerApartment: 'A1' as ApartmentId,
              dueDate: todayISO(),
            };
            return (
              <div key={m.id} className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <CalendarDays className="w-3.5 h-3.5 text-teal-700" />
                      <span className="font-mono">{formatDateDMY(m.meetingDate)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Attended: {m.attendees.join(', ') || 'All'}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1">{m.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                      Snapshot: Fund {formatINR(m.agendaSnapshot.fundBalance)} · Last Month{' '}
                      {formatINR(m.agendaSnapshot.lastMonthTotal)} · Upcoming{' '}
                      {formatINR(m.agendaSnapshot.upcomingTotal)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={buildWhatsAppUrl(buildMeetingWhatsApp(m))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <MessageCircle className="w-4 h-4 text-emerald-700" />
                      <span>Share Minutes</span>
                    </a>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setVoidTarget(m)}
                        className="min-h-[40px] px-2.5 rounded-xl text-xs text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Void</span>
                      </button>
                    )}
                  </div>
                </div>

                {m.notes && <p className="text-sm text-slate-700 whitespace-pre-line">{m.notes}</p>}

                {/* Decisions Log */}
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <h4 className="text-xs font-semibold text-slate-700">Decisions Logged ({m.decisions.length})</h4>
                  {m.decisions.length > 0 && (
                    <ul className="space-y-1.5 text-sm text-slate-800 list-disc list-inside">
                      {m.decisions.map((d) => (
                        <li key={d.id}>{d.text}</li>
                      ))}
                    </ul>
                  )}
                  {isAdmin && (
                    <div className="flex gap-2 pt-1">
                      <input
                        value={decisionDraft[m.id] || ''}
                        onChange={(e) => setDecisionDraft((p) => ({ ...p, [m.id]: e.target.value }))}
                        placeholder="Add decision agreed by residents..."
                        className="flex-1 min-h-[42px] rounded-xl border border-slate-300 px-3.5 text-xs sm:text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddDecision(m)}
                        className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>

                {/* Action Items */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <h4 className="text-xs font-semibold text-slate-700">Action Items ({m.actionItems.length})</h4>
                  {m.actionItems.length > 0 && (
                    <div className="divide-y divide-slate-100">
                      {m.actionItems.map((act) => (
                        <div key={act.id} className="py-2 flex items-center justify-between gap-3">
                          <button
                            type="button"
                            disabled={!isAdmin}
                            onClick={() => handleToggleAction(m, act.id)}
                            className="flex items-start gap-2.5 text-left min-h-[40px] py-1"
                          >
                            {act.status === 'done' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                            ) : (
                              <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <p
                                className={`text-sm ${
                                  act.status === 'done' ? 'line-through text-slate-400' : 'text-slate-900'
                                }`}
                              >
                                {act.task}
                              </p>
                              <p className="text-xs text-slate-500">
                                Owner: Flat {act.ownerApartment} ({act.ownerName}) · Due{' '}
                                <span className="font-mono">{formatDateDMY(act.dueDate)}</span>
                              </p>
                            </div>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {isAdmin && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                      <input
                        value={draft.task}
                        onChange={(e) =>
                          setActionDraft((p) => ({ ...p, [m.id]: { ...draft, task: e.target.value } }))
                        }
                        placeholder="New action item..."
                        className="sm:col-span-6 min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs sm:text-sm"
                      />
                      <select
                        value={draft.ownerApartment}
                        onChange={(e) =>
                          setActionDraft((p) => ({
                            ...p,
                            [m.id]: { ...draft, ownerApartment: e.target.value as ApartmentId },
                          }))
                        }
                        className="sm:col-span-2 min-h-[42px] rounded-xl border border-slate-300 px-2.5 text-xs bg-white"
                      >
                        {APARTMENT_IDS.map((a) => (
                          <option key={a} value={a}>
                            Flat {a}
                          </option>
                        ))}
                      </select>
                      <input
                        type="date"
                        value={draft.dueDate}
                        onChange={(e) =>
                          setActionDraft((p) => ({ ...p, [m.id]: { ...draft, dueDate: e.target.value } }))
                        }
                        className="sm:col-span-2 min-h-[42px] rounded-xl border border-slate-300 px-2.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddActionItem(m)}
                        className="sm:col-span-2 min-h-[42px] rounded-xl bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800"
                      >
                        Assign
                      </button>
                    </div>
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
          title={voidTarget.title}
          onConfirm={handleConfirmVoid}
          onCancel={() => setVoidTarget(null)}
        />
      )}
    </div>
  );
};

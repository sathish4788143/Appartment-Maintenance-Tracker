import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckSquare,
  FilePlus2,
  MessageCircle,
  Plus,
  ReceiptIndianRupee,
  RefreshCw,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useHub } from '../context/HubContext';
import { t } from '../i18n';
import { ROTATION_AREAS, type NavTab } from '../types';
import {
  buildWhatsAppUrl,
  currentMonthKey,
  daysUntil,
  formatDateDMY,
  formatINR,
  formatMonthKey,
} from '../utils/format';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const {
    building,
    lang,
    isAdmin,
    currentFundBalance,
    thisMonthExpensesTotal,
    thisMonthPerApartment,
    expenses,
    expenseRequests,
    services,
    contributions,
    rotations,
    notifications,
    getApartmentLabel,
  } = useHub();

  const curMonth = currentMonthKey();
  const activeExpenses = expenses.filter((e) => e.status === 'active');

  // If current month has 0 expenses, also surface latest recorded month for quick context
  const allMonthKeys = Array.from(new Set(activeExpenses.map((e) => e.monthKey))).sort().reverse();
  const latestMonth = thisMonthExpensesTotal > 0 ? curMonth : allMonthKeys[0] || curMonth;
  const displayMonthTotal =
    latestMonth === curMonth
      ? thisMonthExpensesTotal
      : activeExpenses.filter((e) => e.monthKey === latestMonth).reduce((s, e) => s + e.amount, 0);
  const displayPerApartment = Math.round(displayMonthTotal / 4);

  const pendingApprovals = expenseRequests.filter((r) => r.status === 'pending' && r.requiresApproval);
  const upcomingList = expenseRequests.filter((r) => r.status === 'pending' || r.status === 'approved');
  const dueServices = services.filter((s) => {
    if (s.status !== 'active') return false;
    const d = daysUntil(s.nextDueDate);
    return d !== null && d <= 30;
  });

  const targetFund = building?.targetFundBalance || 75000;
  const minFund = building?.minFundBalance || 25000;
  const targetPct = Math.min(100, Math.max(0, Math.round((currentFundBalance / targetFund) * 100)));
  const isLowBalance = currentFundBalance < minFund;

  const currentRotation = rotations.find((r) => r.monthKey === curMonth) || rotations[0];

  const curMonthContribs = contributions.filter((c) => c.type === 'monthly' && c.monthKey === curMonth && c.status !== 'void');
  const paidFlatsCount = curMonthContribs.filter((c) => c.status === 'paid').length;

  const whatsappSummaryText = [
    `*Venkatadri Apartments — Maintenance Summary (${formatMonthKey(latestMonth)})*`,
    `Capital Fund Balance: ${formatINR(currentFundBalance)}${isLowBalance ? ' [LOW BALANCE ALERT]' : ''}`,
    `${formatMonthKey(latestMonth)} Spend: ${formatINR(displayMonthTotal)} (${formatINR(displayPerApartment)} / apartment)`,
    `Pending Approvals: ${pendingApprovals.length}`,
    `Upcoming Planned Expenses: ${upcomingList.length} (${formatINR(upcomingList.reduce((s, r) => s + r.estimatedAmount, 0))})`,
    `Overdue / Due Services (30d): ${dueServices.length}`,
    pendingApprovals.length > 0
      ? `\nNeeds Vote:\n${pendingApprovals.map((r) => `- ${r.title} (${formatINR(r.estimatedAmount)})`).join('\n')}`
      : '',
    dueServices.length > 0
      ? `\nServices Due:\n${dueServices.map((s) => `- ${s.assetName} (${formatDateDMY(s.nextDueDate)})`).join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <div className="space-y-6">
      {/* Low Balance Alert Banner */}
      {isLowBalance && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-rose-900">{t(lang, 'lowFundAlert')}</p>
              <p className="text-xs text-rose-800 mt-0.5">
                Current balance <strong className="font-mono tabular-nums">{formatINR(currentFundBalance)}</strong> is below the minimum reserve of{' '}
                <strong className="font-mono tabular-nums">{formatINR(minFund)}</strong>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('treasury')}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 whitespace-nowrap shrink-0"
          >
            Review Treasury
          </button>
        </div>
      )}

      {/* Primary Hero KPI Anchor + Secondary Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Dominant Focal Anchor: Capital Fund Balance */}
        <div className="lg:col-span-6 rounded-2xl bg-teal-900 text-white p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-teal-200">{t(lang, 'fundBalance')}</p>
              <span className="text-xs text-teal-200">
                Treasurer: {building?.currentTreasurerApartment || 'A1'}
              </span>
            </div>
            <p className="mt-2 text-3xl sm:text-4xl font-bold font-mono tabular-nums tracking-tight">
              {formatINR(currentFundBalance)}
            </p>
            <div className="mt-5">
              <div className="flex items-center justify-between text-xs text-teal-100 mb-1.5">
                <span>{t(lang, 'targetProgress')}</span>
                <span className="font-mono tabular-nums">
                  {targetPct}% of {formatINR(targetFund)}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-teal-950/60 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isLowBalance ? 'bg-amber-400' : 'bg-teal-300'
                  }`}
                  style={{ width: `${targetPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-teal-100">
              {formatMonthKey(curMonth)} Dues: {paidFlatsCount} of 4 flats paid
            </span>
            <button
              type="button"
              onClick={() => onNavigate('treasury')}
              className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold text-white hover:text-teal-200 transition-colors"
            >
              <span>Open Fund Ledger</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 4-Card Summary Grid */}
        <div className="lg:col-span-6 grid grid-cols-2 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => onNavigate('expenses')}
            className="text-left rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 hover:border-teal-700/40 transition-colors flex flex-col justify-between"
          >
            <p className="text-xs text-slate-500">
              {latestMonth === curMonth ? t(lang, 'monthSpend') : `${formatMonthKey(latestMonth)} Spend`}
            </p>
            <div className="mt-3">
              <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
                {formatINR(displayMonthTotal)}
              </p>
              <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                {formatINR(displayPerApartment)} / apartment
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('planning')}
            className="text-left rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 hover:border-teal-700/40 transition-colors flex flex-col justify-between"
          >
            <p className="text-xs text-slate-500">{t(lang, 'pendingApprovals')}</p>
            <div className="mt-3">
              <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
                {pendingApprovals.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {pendingApprovals.length > 0 ? 'Waiting for resident vote' : 'All requests reviewed'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('planning')}
            className="text-left rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 hover:border-teal-700/40 transition-colors flex flex-col justify-between"
          >
            <p className="text-xs text-slate-500">{t(lang, 'upcomingExpenses')}</p>
            <div className="mt-3">
              <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
                {formatINR(upcomingList.reduce((s, r) => s + r.estimatedAmount, 0))}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {upcomingList.length} planned item(s)
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('services')}
            className="text-left rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 hover:border-teal-700/40 transition-colors flex flex-col justify-between"
          >
            <p className="text-xs text-slate-500">{t(lang, 'overdueServices')}</p>
            <div className="mt-3">
              <p
                className={`text-xl sm:text-2xl font-bold font-mono tabular-nums ${
                  dueServices.length > 0 ? 'text-amber-700' : 'text-slate-900'
                }`}
              >
                {dueServices.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {dueServices.length > 0 ? 'Due within 30 days' : 'All utilities up to date'}
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Quick Actions Strip */}
      <div className="flex flex-wrap items-center gap-2.5">
        {isAdmin && (
          <button
            type="button"
            onClick={() => onNavigate('expenses')}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'addExpense')}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onNavigate('planning')}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
        >
          <FilePlus2 className="w-4 h-4 text-teal-700" />
          <span>{t(lang, 'newRequest')}</span>
        </button>
        {isAdmin && (
          <button
            type="button"
            onClick={() => onNavigate('treasury')}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Wallet className="w-4 h-4 text-teal-700" />
            <span>{t(lang, 'recordPayment')}</span>
          </button>
        )}
        <a
          href={buildWhatsAppUrl(whatsappSummaryText)}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
        >
          <MessageCircle className="w-4 h-4 text-emerald-700" />
          <span>{t(lang, 'whatsappSummary')}</span>
        </a>
        {activeExpenses.length === 0 && isAdmin && (
          <button
            type="button"
            onClick={() => onNavigate('seed')}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-teal-300 bg-teal-50 px-4 py-2.5 text-sm font-semibold text-teal-900 hover:bg-teal-100 transition-colors whitespace-nowrap"
          >
            <ReceiptIndianRupee className="w-4 h-4" />
            <span>Load Nov-26 Sample Data</span>
          </button>
        )}
      </div>

      {/* Main Content Split: Alerts & Action Queue + Monthly Rotation / Services */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Notifications & Pending Actions */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">{t(lang, 'notifications')}</h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {notifications.length} active
            </span>
          </div>

          {notifications.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              Everything is on track. No overdue services, low balances, or pending votes right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onNavigate(n.targetTab)}
                  className="w-full text-left py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 rounded-xl px-2 -mx-2 transition-colors min-h-[56px]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          n.severity === 'critical'
                            ? 'text-rose-700'
                            : n.severity === 'warning'
                              ? 'text-amber-700'
                              : 'text-teal-700'
                        }`}
                      >
                        {n.severity === 'critical' ? 'Action Required' : n.severity === 'warning' ? 'Reminder' : 'Notice'}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-sm font-medium text-slate-900 truncate">{n.title}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">{n.detail}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Monthly Responsibility Rotation + Upcoming Approvals */}
        <div className="lg:col-span-5 space-y-6">
          {building?.rotationEnabled && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-teal-700" />
                  <h2 className="text-base font-semibold text-slate-900">
                    {formatMonthKey(currentRotation?.monthKey || curMonth)} Owners
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('rotation')}
                  className="text-xs font-medium text-teal-700 hover:underline min-h-[36px] px-1"
                >
                  View Roster
                </button>
              </div>
              {currentRotation ? (
                <div className="divide-y divide-slate-100 mt-1">
                  {ROTATION_AREAS.map((area) => {
                    const apt = currentRotation.assignments[area.key] || 'A1';
                    return (
                      <div key={area.key} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                        <span className="text-slate-600">{lang === 'ta' ? area.taLabel : area.label}</span>
                        <span className="font-medium text-slate-900">{getApartmentLabel(apt)}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-slate-500 py-5">
                  No monthly roster set yet. Open Rotation to assign areas across A1, A2, B1, and B2.
                </p>
              )}
            </div>
          )}

          {/* Quick Preview: Due Services */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-teal-700" />
                <h2 className="text-base font-semibold text-slate-900">Upcoming Maintenance</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('services')}
                className="text-xs font-medium text-teal-700 hover:underline min-h-[36px] px-1"
              >
                All Assets
              </button>
            </div>
            {services.filter((s) => s.status === 'active').length === 0 ? (
              <p className="text-sm text-slate-500 py-5">
                Track overhead tank cleaning, lift AMC, CCTV HDD warranty, and EB panel service in Services.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 mt-1">
                {services
                  .filter((s) => s.status === 'active')
                  .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
                  .slice(0, 4)
                  .map((s) => {
                    const d = daysUntil(s.nextDueDate);
                    return (
                      <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{s.assetName}</p>
                          <p className="text-xs text-slate-500 truncate">{s.vendor || s.assetCategory}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className={`text-xs font-medium font-mono tabular-nums ${
                              d !== null && d < 0
                                ? 'text-rose-700'
                                : d !== null && d <= 30
                                  ? 'text-amber-700'
                                  : 'text-slate-700'
                            }`}
                          >
                            {formatDateDMY(s.nextDueDate)}
                          </p>
                          <p className="text-xs text-slate-400">
                            {d === null ? '' : d < 0 ? `${Math.abs(d)}d overdue` : `in ${d}d`}
                          </p>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Unused icon safety references */}
      <span className="hidden">
        <CalendarClock />
        <CheckSquare />
      </span>
    </div>
  );
};

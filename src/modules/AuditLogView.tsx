import React, { useMemo, useState } from 'react';
import { History, Search } from 'lucide-react';
import { useHub } from '../context/HubContext';
import { formatDateDMY } from '../utils/format';

export const AuditLogView: React.FC = () => {
  const { auditLogs } = useHub();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.summary.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.module.toLowerCase().includes(q) ||
        l.reason.toLowerCase().includes(q)
    );
  }, [auditLogs, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-teal-700" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Permanent Activity & Audit Log</h2>
            <p className="text-xs text-slate-500">
              Append-only history. Every create, vote, payment, role change, and void action is logged permanently.
            </p>
          </div>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by resident or action..."
            className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm"
          />
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No audit records match your search.</div>
        ) : (
          filtered.map((log) => {
            const dt = log.createdAt?.toDate ? log.createdAt.toDate() : null;
            const timeStr = dt
              ? `${formatDateDMY(dt)} ${dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
              : 'Just now';

            return (
              <div key={log.id} className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                    <span className="font-semibold text-teal-800">{log.module}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{log.action}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {log.actorName} (Flat {log.actorApartment})
                    </span>
                  </div>
                  <p className="text-sm text-slate-900 mt-0.5">{log.summary}</p>
                  {log.reason && <p className="text-xs text-rose-700 mt-0.5">Reason: {log.reason}</p>}
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
                  {timeStr}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

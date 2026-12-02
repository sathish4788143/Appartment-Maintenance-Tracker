import React, { useMemo, useState } from 'react';
import {
  DatabaseBackup,
  FileDown,
  FileSpreadsheet,
  FileText,
  MessageCircle,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { useHub } from '../context/HubContext';
import { t } from '../i18n';
import { APARTMENT_IDS } from '../types';
import {
  buildWhatsAppUrl,
  currentMonthKey,
  formatDateDMY,
  formatINR,
  formatMonthKey,
  todayISO,
  triggerFileDownload,
} from '../utils/format';

type ReportType =
  | 'monthly_statement'
  | 'fund_ledger'
  | 'expenses_category'
  | 'apartment_contributions'
  | 'upcoming_forecast'
  | 'service_history'
  | 'variance';

export const ReportsView: React.FC = () => {
  const {
    building,
    lang,
    expenses,
    contributions,
    specialCollections,
    advances,
    expenseRequests,
    services,
    contacts,
    rotations,
    meetings,
    auditLogs,
    ledgerEntries,
    currentFundBalance,
    showToast,
  } = useHub();

  const [reportType, setReportType] = useState<ReportType>('monthly_statement');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const months = Array.from(
      new Set(expenses.filter((e) => e.status === 'active').map((e) => e.monthKey))
    )
      .sort()
      .reverse();
    return months[0] || currentMonthKey();
  });
  const [fromDate, setFromDate] = useState('2026-01-01');
  const [toDate, setToDate] = useState('2026-12-31');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [apartmentFilter, setApartmentFilter] = useState('ALL');

  const reportPayload = useMemo(() => {
    const activeExpenses = expenses.filter((e) => e.status === 'active');

    if (reportType === 'monthly_statement') {
      const rows = activeExpenses
        .filter((e) => e.monthKey === selectedMonth)
        .filter((e) => (categoryFilter === 'ALL' ? true : e.category === categoryFilter))
        .sort((a, b) => a.date.localeCompare(b.date));
      const total = rows.reduce((s, r) => s + r.amount, 0);
      const perApt = Math.round(total / 4);
      return {
        title: `Monthly Maintenance Statement — ${formatMonthKey(selectedMonth)}`,
        headers: ['Date', 'Category', 'Description', 'Vendor', 'Paid By', 'Amount (INR)'],
        rows: [
          ...rows.map((r) => [
            formatDateDMY(r.date),
            r.category,
            r.description,
            r.vendor || '-',
            r.paidBy,
            formatINR(r.amount),
          ]),
          ['', '', 'TOTAL', '', '', formatINR(total)],
          ['', '', 'PER APARTMENT (÷ 4)', '', '', formatINR(perApt)],
        ],
        summaryText: `Venkatadri Apartments ${formatMonthKey(selectedMonth)} Statement\nTotal: ${formatINR(total)}\nPer Apartment: ${formatINR(perApt)}\nItems: ${rows.length}`,
      };
    }

    if (reportType === 'fund_ledger') {
      const rows = [...ledgerEntries]
        .reverse()
        .filter((l) => (!fromDate || l.date >= fromDate) && (!toDate || l.date <= toDate));
      return {
        title: `Maintenance Capital Fund Ledger (${formatDateDMY(fromDate)} to ${formatDateDMY(toDate)})`,
        headers: ['Date', 'Type', 'Particulars', 'Mode', 'Amount (INR)', 'Running Balance'],
        rows: rows.map((r) => [
          formatDateDMY(r.date),
          r.type === 'credit' ? 'Credit' : 'Debit',
          r.title,
          r.mode,
          `${r.type === 'credit' ? '+' : '-'}${formatINR(r.amount)}`,
          formatINR(r.runningBalance),
        ]),
        summaryText: `Venkatadri Apartments Fund Ledger\nCurrent Balance: ${formatINR(currentFundBalance)}\nEntries: ${rows.length}`,
      };
    }

    if (reportType === 'expenses_category') {
      const filtered = activeExpenses.filter(
        (e) =>
          (!fromDate || e.date >= fromDate) &&
          (!toDate || e.date <= toDate) &&
          (categoryFilter === 'ALL' ? true : e.category === categoryFilter)
      );
      const grouped: Record<string, { count: number; total: number }> = {};
      for (const e of filtered) {
        if (!grouped[e.category]) grouped[e.category] = { count: 0, total: 0 };
        grouped[e.category].count += 1;
        grouped[e.category].total += e.amount;
      }
      const grandTotal = filtered.reduce((s, e) => s + e.amount, 0);
      const entries = Object.entries(grouped).sort((a, b) => b[1].total - a[1].total);
      return {
        title: `Expenses by Category (${formatDateDMY(fromDate)} to ${formatDateDMY(toDate)})`,
        headers: ['Category', 'Entries', 'Total (INR)', 'Per Apartment', '% Share'],
        rows: [
          ...entries.map(([cat, stat]) => [
            cat,
            String(stat.count),
            formatINR(stat.total),
            formatINR(Math.round(stat.total / 4)),
            grandTotal > 0 ? `${Math.round((stat.total / grandTotal) * 100)}%` : '0%',
          ]),
          ['TOTAL', String(filtered.length), formatINR(grandTotal), formatINR(Math.round(grandTotal / 4)), '100%'],
        ],
        summaryText: `Venkatadri Expenses by Category (${formatDateDMY(fromDate)}–${formatDateDMY(toDate)})\nGrand Total: ${formatINR(grandTotal)}`,
      };
    }

    if (reportType === 'apartment_contributions') {
      const rows = contributions
        .filter((c) => c.status !== 'void')
        .filter((c) => (apartmentFilter === 'ALL' ? true : c.apartmentId === apartmentFilter))
        .sort((a, b) => b.monthKey.localeCompare(a.monthKey) || a.apartmentId.localeCompare(b.apartmentId));
      const paidTotal = rows.filter((r) => r.status === 'paid').reduce((s, r) => s + r.amount, 0);
      const pendingTotal = rows.filter((r) => r.status === 'pending').reduce((s, r) => s + r.amount, 0);
      return {
        title: `Per-Apartment Contribution Status`,
        headers: ['Flat', 'Type', 'Month / Title', 'Amount (INR)', 'Status', 'Paid Date', 'Mode / Ref'],
        rows: rows.map((r) => [
          r.apartmentId,
          r.type === 'special' ? 'Special' : 'Monthly',
          r.type === 'special' ? r.specialTitle : formatMonthKey(r.monthKey),
          formatINR(r.amount),
          r.status.toUpperCase(),
          r.paidDate ? formatDateDMY(r.paidDate) : '-',
          [r.paymentMode, r.reference].filter(Boolean).join(' / ') || '-',
        ]),
        summaryText: `Venkatadri Contributions Summary\nCollected: ${formatINR(paidTotal)}\nPending: ${formatINR(pendingTotal)}`,
      };
    }

    if (reportType === 'upcoming_forecast') {
      const rows = expenseRequests
        .filter((r) => r.status === 'pending' || r.status === 'approved')
        .sort((a, b) => a.expectedMonth.localeCompare(b.expectedMonth));
      const estTotal = rows.reduce((s, r) => s + r.estimatedAmount, 0);
      return {
        title: `Upcoming Expense Forecast`,
        headers: ['Expected Month', 'Work / Item', 'Category', 'Priority', 'Status', 'Estimate (INR)'],
        rows: [
          ...rows.map((r) => [
            formatMonthKey(r.expectedMonth),
            r.title,
            r.category,
            r.priority === 'urgent' ? 'Urgent' : 'Can Wait',
            r.status.toUpperCase(),
            formatINR(r.estimatedAmount),
          ]),
          ['', 'TOTAL FORECAST', '', '', '', formatINR(estTotal)],
          ['', 'PER APARTMENT (÷ 4)', '', '', '', formatINR(Math.round(estTotal / 4))],
        ],
        summaryText: `Venkatadri Upcoming Forecast\n${rows.length} planned items totaling ${formatINR(estTotal)} (${formatINR(Math.round(estTotal / 4))}/flat)`,
      };
    }

    if (reportType === 'service_history') {
      const rows = services.filter((s) => s.status === 'active');
      return {
        title: `Utility Service Schedule & Warranty Register`,
        headers: ['Asset', 'Category', 'Last Serviced', 'Next Due', 'Vendor', 'Warranty Ends'],
        rows: rows.map((s) => [
          s.assetName,
          s.assetCategory,
          formatDateDMY(s.lastServiceDate),
          formatDateDMY(s.nextDueDate),
          s.vendor || '-',
          s.warrantyEndDate ? `${s.warrantyPartName} (${formatDateDMY(s.warrantyEndDate)})` : '-',
        ]),
        summaryText: `Venkatadri Service & Warranty Register (${rows.length} assets tracked)`,
      };
    }

    // variance report
    const completed = expenseRequests.filter((r) => r.status === 'completed');
    return {
      title: `Estimate vs Actual Variance Report`,
      headers: ['Item', 'Category', 'Estimate (INR)', 'Actual (INR)', 'Variance (INR)'],
      rows: completed.map((r) => [
        r.title,
        r.category,
        formatINR(r.estimatedAmount),
        formatINR(r.actualAmount),
        `${r.variance > 0 ? '+' : ''}${formatINR(r.variance)}`,
      ]),
      summaryText: `Venkatadri Variance Report (${completed.length} completed requests)`,
    };
  }, [
    reportType,
    selectedMonth,
    fromDate,
    toDate,
    categoryFilter,
    apartmentFilter,
    expenses,
    contributions,
    expenseRequests,
    services,
    ledgerEntries,
    currentFundBalance,
  ]);

  const handleDownloadPDF = () => {
    const docPdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    docPdf.setFontSize(14);
    docPdf.text('Venkatadri Apartments — Maintenance Hub (Chennai)', 40, 42);
    docPdf.setFontSize(11);
    docPdf.text(reportPayload.title, 40, 62);
    docPdf.setFontSize(9);
    docPdf.setTextColor(100);
    docPdf.text(`Generated on ${formatDateDMY(todayISO())} | Currency: INR (Rs.)`, 40, 78);

    // Replace rupee symbol with Rs. for standard PDF font rendering clarity
    const cleanRows = reportPayload.rows.map((r) => r.map((cell) => cell.replace(/₹/g, 'Rs. ')));

    autoTable(docPdf, {
      startY: 94,
      head: [reportPayload.headers],
      body: cleanRows,
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [15, 118, 110] },
    });

    docPdf.save(`Venkatadri_${reportType}_${todayISO()}.pdf`);
    showToast('PDF report downloaded');
  };

  const handleDownloadExcel = () => {
    const sheetData = [reportPayload.headers, ...reportPayload.rows];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    XLSX.writeFile(wb, `Venkatadri_${reportType}_${todayISO()}.xlsx`);
    showToast('Excel report downloaded');
  };

  const handleDownloadCSV = () => {
    const escapeCell = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
    const csvLines = [
      reportPayload.headers.map(escapeCell).join(','),
      ...reportPayload.rows.map((row) => row.map(escapeCell).join(',')),
    ].join('\n');
    const blob = new Blob(['\uFEFF' + csvLines], { type: 'text/csv;charset=utf-8;' });
    triggerFileDownload(blob, `Venkatadri_${reportType}_${todayISO()}.csv`);
    showToast('CSV downloaded');
  };

  const handleExportEverythingBackup = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      building,
      contributions,
      specialCollections,
      advances,
      expenses,
      expenseRequests,
      services,
      contacts,
      rotations,
      meetings,
      auditLogs,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    triggerFileDownload(blob, `Venkatadri_Full_Backup_${todayISO()}.json`);
    showToast('Complete building backup JSON downloaded');
  };

  return (
    <div className="space-y-6">
      {/* Report Selector & Filters */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{t(lang, 'reportsFull')}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Any resident can generate, download (PDF / Excel / CSV), or share statements via WhatsApp anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportEverythingBackup}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap self-start sm:self-auto"
          >
            <DatabaseBackup className="w-4 h-4 text-teal-700" />
            <span>{t(lang, 'exportAll')}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Report Type</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportType)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-medium bg-white"
            >
              <option value="monthly_statement">1. Monthly Statement</option>
              <option value="fund_ledger">2. Maintenance Fund Ledger</option>
              <option value="expenses_category">3. Expenses by Category & Date Range</option>
              <option value="apartment_contributions">4. Per-Apartment Contribution Status</option>
              <option value="upcoming_forecast">5. Upcoming Expense Forecast</option>
              <option value="service_history">6. Service & Warranty History</option>
              <option value="variance">7. Variance (Estimate vs Actual)</option>
            </select>
          </div>

          {reportType === 'monthly_statement' ? (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Month</label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">From Date</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">To Date</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
            </>
          )}

          {(reportType === 'monthly_statement' || reportType === 'expenses_category') && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Category</label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
              >
                <option value="ALL">All Categories</option>
                {(building?.categories || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          {reportType === 'apartment_contributions' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Apartment</label>
              <select
                value={apartmentFilter}
                onChange={(e) => setApartmentFilter(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
              >
                <option value="ALL">All 4 Apartments</option>
                {APARTMENT_IDS.map((a) => (
                  <option key={a} value={a}>
                    Flat {a}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Download & Share Actions */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={handleDownloadPDF}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 text-xs sm:text-sm font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            <span>{t(lang, 'downloadPdf')}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadExcel}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>{t(lang, 'downloadExcel')}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCSV}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <FileDown className="w-4 h-4 text-slate-600" />
            <span>{t(lang, 'downloadCsv')}</span>
          </button>
          <a
            href={buildWhatsAppUrl(reportPayload.summaryText)}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-xs sm:text-sm font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{t(lang, 'shareWhatsApp')}</span>
          </a>
        </div>
      </div>

      {/* Live Preview Table */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">{reportPayload.title}</h3>
        </div>
        {reportPayload.rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No matching records for the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-slate-600 font-semibold">
                  {reportPayload.headers.map((h) => (
                    <th key={h} className="py-3 px-4 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportPayload.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/50">
                    {row.map((cell, ci) => (
                      <td key={ci} className="py-3 px-4 whitespace-nowrap font-mono tabular-nums text-slate-800">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

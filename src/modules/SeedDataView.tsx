import React, { useState } from 'react';
import { CheckCircle2, Database, Sparkles } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useHub } from '../context/HubContext';
import { APARTMENT_IDS, type NavTab } from '../types';
import { formatINR } from '../utils/format';

const NOV_26_ITEMS = [
  {
    id: 'seed_nov26_watchman',
    date: '2026-11-05',
    category: 'Watchman',
    description: 'Watchman salary (Nov-26)',
    vendor: 'Murugan (Watchman)',
    amount: 8000,
    paidBy: 'Maintenance Fund',
    paymentMode: 'Cash' as const,
  },
  {
    id: 'seed_nov26_common_clean',
    date: '2026-11-08',
    category: 'Common area/flat cleaning',
    description: 'Cleaning common area',
    vendor: 'Lakshmi (Sweeper)',
    amount: 900,
    paidBy: 'Maintenance Fund',
    paymentMode: 'Cash' as const,
  },
  {
    id: 'seed_nov26_backyard',
    date: '2026-11-12',
    category: 'Common area/flat cleaning',
    description: 'Backyard cleaning',
    vendor: 'Local cleaning help',
    amount: 150,
    paidBy: 'Maintenance Fund',
    paymentMode: 'Cash' as const,
  },
  {
    id: 'seed_nov26_bonus',
    date: '2026-11-14',
    category: 'Staff bonus',
    description: 'Bonus to sweeper',
    vendor: 'Lakshmi (Sweeper)',
    amount: 1200,
    paidBy: 'Maintenance Fund',
    paymentMode: 'Cash' as const,
  },
  {
    id: 'seed_nov26_eb',
    date: '2026-11-18',
    category: 'EB (electricity)',
    description: 'Common EB bill',
    vendor: 'TANGEDCO / TNEB',
    amount: 5034,
    paidBy: 'Maintenance Fund',
    paymentMode: 'UPI' as const,
  },
  {
    id: 'seed_nov26_cctv_hdd',
    date: '2026-11-22',
    category: 'CCTV maintenance',
    description: 'CCTV hard disk replacement (2TB Surveillance HDD)',
    vendor: 'Chennai SecureTech CCTV',
    amount: 9500,
    paidBy: 'Flat A1 (Personal Advance)',
    paymentMode: 'UPI' as const,
  },
];

export const SeedDataView: React.FC<{ onNavigate: (tab: NavTab) => void }> = ({ onNavigate }) => {
  const { authUser, building, currentResident, isAdmin, logAudit, showToast } = useHub();
  const [includeExtras, setIncludeExtras] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [done, setDone] = useState(false);

  const novTotal = NOV_26_ITEMS.reduce((s, i) => s + i.amount, 0);
  const perApt = Math.round(novTotal / 4);

  const handleSeed = async () => {
    if (!authUser || !building || !isAdmin) return;
    setSeeding(true);
    const actorName = currentResident?.displayName || authUser.displayName || 'Treasurer';
    const memberUids = building.memberUids;

    try {
      // 1. Seed exact Nov-26 statement expenses (Total ₹24,784 · ₹6,196/apt)
      for (const item of NOV_26_ITEMS) {
        await setDoc(doc(db, 'expenses', item.id), {
          date: item.date,
          monthKey: '2026-11',
          category: item.category,
          description: item.description,
          vendor: item.vendor,
          amount: item.amount,
          paidBy: item.paidBy,
          paidByApartmentId: item.paidBy.includes('A1') ? 'A1' : '',
          paymentMode: item.paymentMode,
          reference: `NOV26-${item.id.slice(-4).toUpperCase()}`,
          billPhotoUrl: '',
          notes: 'Sample Nov-26 maintenance statement item',
          linkedRequestId: '',
          estimatedAmount: 0,
          status: 'active',
          voidReason: '',
          createdByUid: authUser.uid,
          createdByName: actorName.slice(0, 80),
          memberUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (includeExtras) {
        // 2. Nov-26 Contributions (3 paid, 1 pending so residents see both states)
        for (let i = 0; i < APARTMENT_IDS.length; i++) {
          const apt = APARTMENT_IDS[i];
          const paid = i < 3;
          await setDoc(doc(db, 'contributions', `seed_con_nov26_${apt}`), {
            type: 'monthly',
            monthKey: '2026-11',
            specialCollectionId: '',
            specialTitle: '',
            apartmentId: apt,
            amount: 6196,
            status: paid ? 'paid' : 'pending',
            paidDate: paid ? `2026-11-0${i + 3}` : '',
            paymentMode: paid ? 'UPI' : '',
            reference: paid ? `UPI26110${i + 3}99` : '',
            notes: 'Nov-26 monthly maintenance share',
            voidReason: '',
            recordedByUid: authUser.uid,
            recordedByName: actorName.slice(0, 80),
            memberUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // 3. Personal advance for the CCTV HDD paid by Flat A1
        await setDoc(doc(db, 'advances', 'seed_adv_cctv'), {
          apartmentId: 'A1',
          residentName: building.apartments[0]?.residentName || 'Flat A1',
          purpose: 'Paid Chennai SecureTech for 2TB CCTV Hard Disk replacement',
          amount: 9500,
          advanceDate: '2026-11-22',
          reimbursedAmount: 0,
          status: 'open',
          clearedDate: '',
          paymentMode: '',
          reference: '',
          notes: 'To be reimbursed once Nov-26 dues are collected',
          voidReason: '',
          createdByUid: authUser.uid,
          memberUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // 4. Upcoming Expense Request awaiting approval (> ₹2,000) with 2 comparison quotes
        await setDoc(doc(db, 'expenseRequests', 'seed_req_tank'), {
          title: 'Overhead & Sump Water Tank Deep Cleaning + Anti-Fungal Coat',
          description: 'Scheduled 6-month mechanized cleaning of overhead tank (10,000L) and underground sump.',
          category: 'Water tank cleaning',
          expectedMonth: '2026-12',
          priority: 'urgent',
          partsEstimate: 1200,
          labourEstimate: 2300,
          estimatedAmount: 3500,
          vendor: 'AquaPure Tank Cleaners Chennai',
          quotes: [
            {
              id: 'q1',
              vendor: 'AquaPure Tank Cleaners Chennai',
              partsCost: 1200,
              labourCost: 2300,
              totalCost: 3500,
              notes: 'Includes food-grade disinfectant & pressure jet wash',
              attachmentName: '',
              attachmentDataUrl: '',
            },
            {
              id: 'q2',
              vendor: 'Sri Velavan Tank Services',
              partsCost: 1000,
              labourCost: 2200,
              totalCost: 3200,
              notes: 'Labour + chlorine wash; available Sunday morning',
              attachmentName: '',
              attachmentDataUrl: '',
            },
          ],
          requiresApproval: true,
          status: 'pending',
          votes: {
            A1: {
              apartmentId: 'A1',
              decision: 'approve',
              comment: 'Looks reasonable, prefer Sunday morning slot',
              voterUid: authUser.uid,
              voterName: actorName.slice(0, 80),
              votedAt: '2026-11-28',
            },
          },
          comments: [
            {
              id: 'c1',
              authorUid: authUser.uid,
              authorName: actorName.slice(0, 80),
              apartmentId: 'A1',
              text: 'Please vote between AquaPure (₹3,500) and Sri Velavan (₹3,200).',
              createdAt: '2026-11-28',
            },
          ],
          actualAmount: 0,
          actualExpenseId: '',
          variance: 0,
          billPhotoUrl: '',
          voidReason: '',
          createdByUid: authUser.uid,
          createdByName: actorName.slice(0, 80),
          createdByApartment: 'A1',
          memberUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // 5. Service & Warranty Assets (CCTV HDD warranty, Water Tank due, Lift AMC)
        const sampleServices = [
          {
            id: 'seed_srv_cctv',
            assetName: 'CCTV Surveillance System',
            assetCategory: 'CCTV',
            assetSpecs: 'WD Purple 2TB Surveillance HDD · Hikvision 8-Ch DVR · 6 IR Cameras (Gate, Stilt, Terrace)',
            lastServiceDate: '2026-11-22',
            intervalMonths: 6,
            nextDueDate: '2027-05-22',
            vendor: 'Chennai SecureTech CCTV',
            cost: 9500,
            notes: 'Replaced failed 1TB drive with 2TB Purple HDD; checked SMPS voltage.',
            warrantyPartName: 'WD Purple 2TB Surveillance Hard Disk',
            warrantyPurchaseDate: '2026-11-22',
            warrantyEndDate: '2029-11-22',
          },
          {
            id: 'seed_srv_tank',
            assetName: 'Overhead Tank & Underground Sump',
            assetCategory: 'Water Tank',
            assetSpecs: '10,000L Overhead Concrete Tank + 12,000L Underground Sump',
            lastServiceDate: '2026-06-10',
            intervalMonths: 6,
            nextDueDate: '2026-12-10',
            vendor: 'AquaPure Tank Cleaners Chennai',
            cost: 3200,
            notes: 'Clean every 6 months before monsoon/summer.',
            warrantyPartName: '',
            warrantyPurchaseDate: '',
            warrantyEndDate: '',
          },
          {
            id: 'seed_srv_lift',
            assetName: '4-Passenger Building Lift',
            assetCategory: 'Lift',
            assetSpecs: 'Johnson 4-Passenger Gearless · ARD Emergency Rescue Battery',
            lastServiceDate: '2026-10-15',
            intervalMonths: 2,
            nextDueDate: '2026-12-15',
            vendor: 'Johnson Lifts Service',
            cost: 4500,
            notes: 'Bi-monthly preventive maintenance; Annual AMC renews in March.',
            warrantyPartName: 'ARD Lift Backup Battery Set',
            warrantyPurchaseDate: '2025-12-20',
            warrantyEndDate: '2026-12-20',
          },
        ];

        for (const s of sampleServices) {
          await setDoc(doc(db, 'services', s.id), {
            ...s,
            photoUrl: '',
            warrantyInvoiceUrl: '',
            history: [
              {
                date: s.lastServiceDate,
                vendor: s.vendor,
                cost: s.cost,
                notes: s.notes,
                loggedBy: actorName.slice(0, 80),
              },
            ],
            status: 'active',
            voidReason: '',
            createdByUid: authUser.uid,
            memberUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // 6. Chennai Vendors & Authorities Contacts
        const sampleContacts = [
          {
            id: 'seed_cnt_tneb',
            name: 'TANGEDCO / TNEB Common Meter',
            role: 'Common Electricity Authority',
            category: 'Electricity',
            phone: '9498794987',
            whatsapp: '9498794987',
            accountNumber: 'EB Service No: 09-214-012-448 (Update with actual)',
            area: 'Chennai',
            notes: 'Minnagam 24x7 TNEB Helpline: 94987 94987',
          },
          {
            id: 'seed_cnt_metro',
            name: 'CMWSSB (Chennai Metro Water)',
            role: 'Water & Sewerage Authority',
            category: 'Water',
            phone: '04445674567',
            whatsapp: '',
            accountNumber: 'CMC No: 13-174-04215-000 (Update with actual)',
            area: 'Chennai',
            notes: '24x7 Metro Water Grievance Helpline',
          },
          {
            id: 'seed_cnt_watchman',
            name: 'Murugan',
            role: 'Building Watchman',
            category: 'Staff',
            phone: '+91 98401 11223',
            whatsapp: '+91 98401 11223',
            accountNumber: '',
            area: 'On-site',
            notes: 'Monthly salary ₹8,000 paid by 5th of every month',
          },
          {
            id: 'seed_cnt_cctv',
            name: 'Karthik — Chennai SecureTech',
            role: 'CCTV Technician',
            category: 'CCTV',
            phone: '+91 98402 44556',
            whatsapp: '+91 98402 44556',
            accountNumber: '',
            area: 'Chennai',
            notes: 'Installed 2TB WD Purple HDD in Nov-26',
          },
        ];

        for (const c of sampleContacts) {
          await setDoc(doc(db, 'vendorContacts', c.id), {
            ...c,
            status: 'active',
            voidReason: '',
            createdByUid: authUser.uid,
            memberUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // 7. Monthly Responsibility Rotation for Dec-2026
        await setDoc(doc(db, 'rotations', 'rot_2026_12'), {
          monthKey: '2026-12',
          assignments: {
            treasurer: 'A1',
            eb: 'A2',
            metroWater: 'B1',
            lift: 'B2',
            door: 'A1',
            cctv: 'A2',
            cleaning: 'B1',
          },
          notes: 'Initial monthly rotation roster for Venkatadri Apartments',
          updatedByUid: authUser.uid,
          updatedByName: actorName.slice(0, 80),
          memberUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await logAudit(
        'SEED_DATA',
        'Seed',
        'nov_2026',
        `Loaded Nov-26 sample statement (${formatINR(novTotal)}, ${formatINR(perApt)}/flat)${includeExtras ? ' + sample schedules & contacts' : ''}`
      );
      setDone(true);
      showToast('Nov-26 statement and sample records loaded!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'seed');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-800 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Seed Sample Data (Nov-26 Statement)</h2>
            <p className="text-sm text-slate-600 mt-0.5">
              One-tap loader to populate the Nov-26 statement for Venkatadri Apartments so all four apartments can preview statements, ledger, approvals, and PDF/Excel reports immediately.
            </p>
          </div>
        </div>

        {/* Exact Nov-26 Preview Table */}
        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">Item</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4 text-right">Amount (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {NOV_26_ITEMS.map((item) => (
                <tr key={item.id}>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{item.description}</td>
                  <td className="py-2.5 px-4 text-xs text-slate-500">{item.category}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(item.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 border-t-2 border-slate-200 font-semibold">
                <td colSpan={2} className="py-2.5 px-4 text-slate-900">
                  Nov-26 Total
                </td>
                <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums text-slate-900">
                  {formatINR(novTotal)}
                </td>
              </tr>
              <tr className="bg-teal-50/70 border-t border-teal-100 font-semibold">
                <td colSpan={2} className="py-2.5 px-4 text-teal-900">
                  Per Apartment Share (÷ 4)
                </td>
                <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums text-teal-900">
                  {formatINR(perApt)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <label className="flex items-start gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3.5 cursor-pointer">
          <input
            type="checkbox"
            checked={includeExtras}
            onChange={(e) => setIncludeExtras(e.target.checked)}
            className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
          />
          <span className="text-xs sm:text-sm text-slate-700">
            Also load companion sample records: Nov-26 contributions (3 paid, 1 pending), Flat A1 CCTV advance, Water Tank cleaning approval request with 2 quotes, CCTV HDD 3-year warranty, TNEB & Metro Water contacts, and Dec-26 rotation roster.
          </span>
        </label>

        {!isAdmin ? (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
            Only an Admin / Treasurer can seed data into the building database.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeed}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              <span>{seeding ? 'Loading Sample Data...' : 'Load Nov-26 Sample Data'}</span>
            </button>

            {done && (
              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className="min-h-[48px] inline-flex items-center gap-2 rounded-xl border border-teal-700 bg-teal-50 px-5 text-sm font-semibold text-teal-900 hover:bg-teal-100"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>View Nov-26 Statement</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

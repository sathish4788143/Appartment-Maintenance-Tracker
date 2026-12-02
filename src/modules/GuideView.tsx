import React from 'react';
import { BookOpen, Cloud, Smartphone } from 'lucide-react';
import { useHub } from '../context/HubContext';
import { PWAInstallButton } from '../components/PWAInstallButton';

export const GuideView: React.FC = () => {
  const { lang } = useHub();

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Resident Quick-Start Guide */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-teal-700" />
            <h2 className="text-lg font-bold text-slate-900">Resident User Guide (Android & iPhone)</h2>
          </div>
          <PWAInstallButton lang={lang} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm text-slate-700 leading-relaxed">
          <div className="space-y-2">
            <h3 className="font-semibold text-slate-900">1. Install on Your Phone Home Screen</h3>
            <p>
              <strong>Android (Chrome):</strong> Open the shared link, tap <strong>Install App</strong> at the top (or Chrome Menu ⋮ → <strong>Add to Home screen</strong>).
            </p>
            <p>
              <strong>iPhone / iPad (Safari):</strong> Open the link in Safari, tap the <strong>Share</strong> icon at the bottom, then tap <strong>Add to Home Screen</strong>.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold text-slate-900">2. Sign In & Language Toggle</h3>
            <p>
              Tap <strong>Sign in with Google</strong> using the Gmail address registered by your Treasurer. You can switch between <strong>English</strong> and <strong>தமிழ்</strong> anytime from the top bar.
            </p>
            <p>
              Optional: Set a 4-digit quick lock PIN under <strong>More → Members & Roles</strong> if you share a family tablet.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold text-slate-900">3. Monthly Workflow for Residents</h3>
            <ul className="list-disc list-inside space-y-1">
              <li>Check <strong>Dashboard</strong> for the capital fund balance, monthly spend, and pending votes.</li>
              <li>Open <strong>Approvals</strong> to vote (Approve / Suggest Alternative / Defer) on any planned work above ₹2,000, compare quotes, and leave comments.</li>
              <li>Open <strong>Expenses</strong> to view the monthly table & per-apartment share, or <strong>Reports</strong> to download PDF/Excel and share on WhatsApp.</li>
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold text-slate-900">4. Treasurer / Admin Responsibilities</h3>
            <ul className="list-disc list-inside space-y-1">
              <li>Generate monthly dues under <strong>Fund</strong> and mark each flat Paid with date, UPI/Bank/Cash mode, and reference number.</li>
              <li>Log bills under <strong>Expenses</strong> with receipt photos. Nothing can be silently deleted — mistakes are marked <strong>Void</strong> with a reason.</li>
              <li>When Treasurer duty rotates, promote the next flat under <strong>Members & Roles</strong>.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Free / Low-Cost Hosting & Backup Setup Steps */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Cloud className="w-5 h-5 text-teal-700" />
          <h2 className="text-lg font-bold text-slate-900">Free / Low-Cost Hosting & Setup Steps</h2>
        </div>

        <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-1.5">
            <h3 className="font-semibold text-slate-900">Cost Summary for a 4-Apartment Building: ₹0 / month</h3>
            <p>
              With only 4 apartments (~10–20 reads/writes per day), this app stays far inside the <strong>Firebase Spark (Free) Plan</strong> limits (50,000 reads/day, 20,000 writes/day, 1 GB storage) and free static PWA hosting.
            </p>
          </div>

          <ol className="space-y-3 list-decimal list-inside">
            <li>
              <strong>Option A — Share directly via AI Studio / Cloud Run URL:</strong> Share the published app link on your Venkatadri Apartments WhatsApp group. Your Firebase Firestore database and hardened <code>firestore.rules</code> are already provisioned and connected.
            </li>
            <li>
              <strong>Option B — Free Static Hosting on Firebase Hosting or Vercel:</strong>
              <div className="mt-1.5 ml-5 font-mono text-xs bg-slate-900 text-slate-100 rounded-xl p-3.5 overflow-x-auto space-y-1">
                <div>npm install</div>
                <div>npm run build</div>
                <div>npx firebase-tools login</div>
                <div>npx firebase-tools deploy --only hosting,firestore:rules</div>
              </div>
              <p className="mt-1.5 ml-5 text-xs text-slate-500">
                Firebase Hosting gives a free HTTPS URL (<code>https://your-project.web.app</code>) required for Android/iOS PWA "Add to Home Screen" and offline Service Worker caching.
              </p>
            </li>
            <li>
              <strong>Authorized Domains:</strong> If you host on a custom domain or Vercel URL, open <em>Firebase Console → Authentication → Settings → Authorized domains</em> and add your hosting domain so Google Sign-In works smoothly.
            </li>
            <li>
              <strong>Optional Phone OTP Login:</strong> Google Sign-In is free and unlimited. If you ever want SMS OTP logins in India, enable <em>Phone</em> under <em>Firebase Console → Authentication → Sign-in method</em> (Firebase includes free daily SMS verifications on Blaze plan; Google Sign-In + optional 4-digit PIN works completely free with zero SMS charges).
            </li>
            <li>
              <strong>Automatic Backups + Export Everything:</strong> Cloud Firestore replicates data across Google Cloud infrastructure automatically. In addition, any resident can click <strong>Reports → Export Everything (Backup)</strong> monthly to save a complete offline JSON archive to Google Drive or WhatsApp.
            </li>
          </ol>
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
          <BookOpen className="w-4 h-4 text-teal-700 shrink-0" />
          <span>
            Offline Tip: Once opened once on your phone, statements, contacts, and schedules remain viewable even in the basement or lift with no signal.
          </span>
        </div>
      </div>
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Database,
  FileBarChart2,
  History,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Phone,
  Receipt,
  Repeat,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PinLockOverlay } from './components/PinLockOverlay';
import { PWAInstallButton } from './components/PWAInstallButton';
import { HubProvider, useHub } from './context/HubContext';
import { t } from './i18n';
import { AuditLogView } from './modules/AuditLogView';
import { ContactsView } from './modules/ContactsView';
import { DashboardView } from './modules/DashboardView';
import { ExpensesView } from './modules/ExpensesView';
import { GuideView } from './modules/GuideView';
import { MeetingsView } from './modules/MeetingsView';
import { MembersView } from './modules/MembersView';
import { MoreView } from './modules/MoreView';
import { PlanningView } from './modules/PlanningView';
import { ReportsView } from './modules/ReportsView';
import { RotationView } from './modules/RotationView';
import { SeedDataView } from './modules/SeedDataView';
import { ServicesView } from './modules/ServicesView';
import { TreasuryView } from './modules/TreasuryView';
import type { NavTab } from './types';

const MORE_TABS: NavTab[] = [
  'more',
  'services',
  'contacts',
  'rotation',
  'meetings',
  'reports',
  'members',
  'seed',
  'audit',
  'guide',
];

const HubShell: React.FC = () => {
  const {
    authLoading,
    accessState,
    currentResident,
    myPrivateContact,
    isAdmin,
    lang,
    setLang,
    lockWithPin,
    logout,
    toastMessage,
    notifications,
    expenseRequests,
    getApartmentLabel,
  } = useHub();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [alertsOpen, setAlertsOpen] = useState(false);

  const pendingApprovalsCount = useMemo(
    () => expenseRequests.filter((r) => r.status === 'pending' && r.requiresApproval).length,
    [expenseRequests],
  );

  const navigate = (tab: NavTab) => {
    setActiveTab(tab);
    setAlertsOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (authLoading || accessState === 'loading') {
    return (
      <div className="min-h-screen bg-[#F7F9F8] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-teal-700 text-white flex items-center justify-center mb-4">
          <Building2 className="w-6 h-6" />
        </div>
        <p className="text-sm font-semibold text-slate-900">{t(lang, 'appName')}</p>
        <p className="text-xs text-slate-500 mt-1">Loading building ledger…</p>
      </div>
    );
  }

  if (accessState !== 'authorized') {
    return (
      <>
        <LoginScreen />
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  const pageTitleMap: Record<NavTab, string> = {
    dashboard: t(lang, 'dashboard'),
    treasury: t(lang, 'treasuryFull'),
    planning: t(lang, 'planningFull'),
    expenses: t(lang, 'expensesFull'),
    services: t(lang, 'servicesFull'),
    contacts: t(lang, 'contactsFull'),
    rotation: t(lang, 'rotationFull'),
    meetings: t(lang, 'meetingsFull'),
    reports: t(lang, 'reportsFull'),
    more: t(lang, 'more'),
    members: t(lang, 'members'),
    seed: t(lang, 'seedData'),
    guide: t(lang, 'guide'),
    audit: t(lang, 'auditLog'),
  };

  const sidebarPrimary: { tab: NavTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { tab: 'dashboard', label: t(lang, 'dashboard'), icon: <LayoutDashboard className="w-4 h-4" /> },
    { tab: 'treasury', label: t(lang, 'treasuryFull'), icon: <Wallet className="w-4 h-4" /> },
    {
      tab: 'planning',
      label: t(lang, 'planning'),
      icon: <ClipboardCheck className="w-4 h-4" />,
      count: pendingApprovalsCount,
    },
    { tab: 'expenses', label: t(lang, 'expenses'), icon: <Receipt className="w-4 h-4" /> },
    { tab: 'services', label: t(lang, 'services'), icon: <Wrench className="w-4 h-4" /> },
    { tab: 'contacts', label: t(lang, 'contacts'), icon: <Phone className="w-4 h-4" /> },
    { tab: 'rotation', label: t(lang, 'rotation'), icon: <Repeat className="w-4 h-4" /> },
    { tab: 'meetings', label: t(lang, 'meetings'), icon: <CalendarClock className="w-4 h-4" /> },
    { tab: 'reports', label: t(lang, 'reports'), icon: <FileBarChart2 className="w-4 h-4" /> },
  ];

  const sidebarAdmin: { tab: NavTab; label: string; icon: React.ReactNode }[] = [
    { tab: 'members', label: t(lang, 'members'), icon: <Users className="w-4 h-4" /> },
    { tab: 'seed', label: t(lang, 'seedData'), icon: <Database className="w-4 h-4" /> },
    { tab: 'audit', label: t(lang, 'auditLog'), icon: <History className="w-4 h-4" /> },
    { tab: 'guide', label: t(lang, 'guide'), icon: <BookOpen className="w-4 h-4" /> },
  ];

  const mobileTabs: { tab: NavTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { tab: 'dashboard', label: t(lang, 'dashboard'), icon: <LayoutDashboard className="w-5 h-5" /> },
    { tab: 'treasury', label: t(lang, 'treasury'), icon: <Wallet className="w-5 h-5" /> },
    {
      tab: 'planning',
      label: t(lang, 'planning'),
      icon: <ClipboardCheck className="w-5 h-5" />,
      count: pendingApprovalsCount,
    },
    { tab: 'expenses', label: t(lang, 'expenses'), icon: <Receipt className="w-5 h-5" /> },
    { tab: 'more', label: t(lang, 'more'), icon: <Menu className="w-5 h-5" /> },
  ];

  const renderActiveView = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardView onNavigate={navigate} />;
      case 'treasury':
        return <TreasuryView />;
      case 'planning':
        return <PlanningView />;
      case 'expenses':
        return <ExpensesView />;
      case 'services':
        return <ServicesView />;
      case 'contacts':
        return <ContactsView />;
      case 'rotation':
        return <RotationView />;
      case 'meetings':
        return <MeetingsView />;
      case 'reports':
        return <ReportsView />;
      case 'more':
        return <MoreView onNavigate={navigate} />;
      case 'members':
        return <MembersView />;
      case 'seed':
        return <SeedDataView onNavigate={navigate} />;
      case 'audit':
        return <AuditLogView />;
      case 'guide':
        return <GuideView />;
      default:
        return <DashboardView onNavigate={navigate} />;
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9F8] text-slate-900 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-4 flex items-center gap-3 border-b border-slate-100 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">{t(lang, 'appName')}</p>
            <p className="text-[11px] text-slate-500 truncate">{t(lang, 'appSubtitle')}</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          <div className="space-y-0.5">
            {sidebarPrimary.map((item) => {
              const active = activeTab === item.tab;
              return (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => navigate(item.tab)}
                  className={`w-full min-h-[42px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-teal-50 text-teal-800 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className={active ? 'text-teal-700' : 'text-slate-400'}>{item.icon}</span>
                  <span className="truncate flex-1 text-left">{item.label}</span>
                  {item.count ? (
                    <span className="text-xs font-bold tabular-nums text-amber-700">
                      {item.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-0.5">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Governance & Setup
            </p>
            {sidebarAdmin.map((item) => {
              const active = activeTab === item.tab;
              return (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => navigate(item.tab)}
                  className={`w-full min-h-[40px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-teal-50 text-teal-800 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className={active ? 'text-teal-700' : 'text-slate-400'}>{item.icon}</span>
                  <span className="truncate flex-1 text-left">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="p-3 border-t border-slate-100 bg-slate-50/70 space-y-2.5 shrink-0">
          <div className="px-1">
            <p className="text-xs font-semibold text-slate-900 truncate">
              {currentResident?.displayName}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {currentResident ? getApartmentLabel(currentResident.apartmentId) : ''} ·{' '}
              {isAdmin ? t(lang, 'adminRole') : t(lang, 'memberRole')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {myPrivateContact?.pinCode && (
              <button
                type="button"
                onClick={lockWithPin}
                title={t(lang, 'lockApp')}
                className="flex-1 min-h-[38px] rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 inline-flex items-center justify-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>PIN</span>
              </button>
            )}
            <button
              type="button"
              onClick={logout}
              className="flex-1 min-h-[38px] rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 inline-flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t(lang, 'signOut')}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Compact Sticky Top Header (h-14 keeps mobile sticky height <= 15% with bottom bar) */}
        <header className="sticky top-0 z-20 h-14 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {pageTitleMap[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton lang={lang} compact />

            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'ta' : 'en')}
              aria-label="Toggle language"
              className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {lang === 'en' ? 'தமிழ்' : 'EN'}
            </button>

            <button
              type="button"
              onClick={() => setAlertsOpen((v) => !v)}
              aria-label={t(lang, 'notifications')}
              className="relative min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 flex items-center justify-center"
            >
              <Bell className="w-4 h-4" />
              {notifications.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {notifications.length}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Notifications Drawer */}
        {alertsOpen && (
          <div className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-[1px] flex justify-end">
            <div className="w-full max-w-sm bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
              <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">
                  {t(lang, 'notifications')} ({notifications.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setAlertsOpen(false)}
                  aria-label="Close notifications"
                  className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {notifications.length === 0 ? (
                  <div className="text-center py-12">
                    <CheckCircle2 className="w-8 h-8 text-teal-600 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-800">All caught up</p>
                    <p className="text-xs text-slate-500 mt-1">
                      No overdue services, pending approvals, or low-fund alerts.
                    </p>
                  </div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => navigate(n.targetTab)}
                      className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                        n.severity === 'critical'
                          ? 'bg-rose-50 border-rose-200 hover:bg-rose-100/70'
                          : n.severity === 'warning'
                            ? 'bg-amber-50 border-amber-200 hover:bg-amber-100/70'
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            n.severity === 'critical'
                              ? 'text-rose-700'
                              : n.severity === 'warning'
                                ? 'text-amber-700'
                                : 'text-teal-700'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                          <p className="text-xs text-slate-600 mt-0.5">{n.detail}</p>
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Main Scrollable Viewport */}
        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-10">
          {renderActiveView()}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (5 tabs, >=44px touch targets) */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {mobileTabs.map((item) => {
            const isActive =
              item.tab === 'more' ? MORE_TABS.includes(activeTab) : activeTab === item.tab;
            return (
              <button
                key={item.tab}
                type="button"
                onClick={() => navigate(item.tab)}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-colors ${
                  isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <span className="relative">
                  {item.icon}
                  {item.count ? (
                    <span className="absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {item.count}
                    </span>
                  ) : null}
                </span>
                <span className={`text-[11px] leading-tight truncate max-w-full px-1 ${isActive ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:max-w-sm z-50 rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-medium shadow-xl flex items-center gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <PinLockOverlay />
      <OfflineIndicator lang={lang} />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <HubProvider>
        <HubShell />
      </HubProvider>
    </ErrorBoundary>
  );
}

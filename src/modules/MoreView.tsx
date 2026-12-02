import React from 'react';
import {
  BookOpen,
  CalendarClock,
  ChevronRight,
  Database,
  FileBarChart2,
  History,
  Languages,
  Lock,
  LogOut,
  Phone,
  Repeat,
  Users,
  Wrench,
} from 'lucide-react';
import { useHub } from '../context/HubContext';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { t } from '../i18n';
import type { NavTab } from '../types';

interface MoreViewProps {
  onNavigate: (tab: NavTab) => void;
}

export const MoreView: React.FC<MoreViewProps> = ({ onNavigate }) => {
  const {
    lang,
    setLang,
    currentResident,
    myPrivateContact,
    isAdmin,
    lockWithPin,
    logout,
    services,
    contacts,
    meetings,
    residents,
    auditLogs,
    building,
    getApartmentLabel,
  } = useHub();

  const activeServicesCount = services.filter((s) => s.status !== 'void').length;
  const activeContactsCount = contacts.filter((c) => c.status !== 'void').length;
  const activeMeetingsCount = meetings.filter((m) => m.status !== 'void').length;

  const operationsItems: {
    tab: NavTab;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
  }[] = [
    {
      tab: 'services',
      title: t(lang, 'servicesFull'),
      subtitle: `${activeServicesCount} utilities & warranties tracked`,
      icon: <Wrench className="w-5 h-5 text-teal-700" />,
    },
    {
      tab: 'contacts',
      title: t(lang, 'contactsFull'),
      subtitle: `${activeContactsCount} vendors, TNEB & Metro Water contacts`,
      icon: <Phone className="w-5 h-5 text-teal-700" />,
    },
    {
      tab: 'rotation',
      title: t(lang, 'rotationFull'),
      subtitle: building?.rotationEnabled
        ? 'Monthly area ownership active'
        : 'Optional toggle — currently paused',
      icon: <Repeat className="w-5 h-5 text-teal-700" />,
    },
    {
      tab: 'meetings',
      title: t(lang, 'meetingsFull'),
      subtitle: `${activeMeetingsCount} recorded agendas, decisions & actions`,
      icon: <CalendarClock className="w-5 h-5 text-teal-700" />,
    },
    {
      tab: 'reports',
      title: t(lang, 'reportsFull'),
      subtitle: 'PDF, Excel, CSV, WhatsApp & full JSON backup',
      icon: <FileBarChart2 className="w-5 h-5 text-teal-700" />,
    },
  ];

  const governanceItems: {
    tab: NavTab;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
  }[] = [
    {
      tab: 'members',
      title: t(lang, 'members'),
      subtitle: `${residents.length} active residents · Flat labels, invites & PIN`,
      icon: <Users className="w-5 h-5 text-slate-700" />,
    },
    {
      tab: 'seed',
      title: t(lang, 'seedData'),
      subtitle: 'Load exact Nov-26 statement (₹24,784 / ₹6,196 per flat)',
      icon: <Database className="w-5 h-5 text-slate-700" />,
    },
    {
      tab: 'audit',
      title: t(lang, 'auditLog'),
      subtitle: `${auditLogs.length} permanent timestamped entries`,
      icon: <History className="w-5 h-5 text-slate-700" />,
    },
    {
      tab: 'guide',
      title: t(lang, 'guide'),
      subtitle: 'Resident quick-start & low-cost hosting checklist',
      icon: <BookOpen className="w-5 h-5 text-slate-700" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Resident Identity Card */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-bold text-slate-900 truncate">
            {currentResident?.displayName || 'Resident'}
          </p>
          <p className="text-xs text-slate-600 mt-0.5 truncate">
            {currentResident ? getApartmentLabel(currentResident.apartmentId) : ''} ·{' '}
            {isAdmin ? t(lang, 'adminRole') : t(lang, 'memberRole')}
          </p>
          {myPrivateContact?.email && (
            <p className="text-xs text-slate-500 mt-0.5 truncate">{myPrivateContact.email}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => onNavigate('members')}
          className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
        >
          Profile & PIN
        </button>
      </section>

      {/* Building Operations */}
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 px-1 mb-2">
          Building Modules
        </h2>
        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100 overflow-hidden">
          {operationsItems.map((item) => (
            <button
              key={item.tab}
              type="button"
              onClick={() => onNavigate(item.tab)}
              className="w-full min-h-[60px] px-4 py-3 flex items-center gap-3.5 text-left hover:bg-slate-50 active:bg-slate-100 transition-colors"
            >
              <div className="w-10 h-10 rounded-xl bg-teal-50 flex items-center justify-center shrink-0">
                {item.icon}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 truncate">{item.title}</p>
                <p className="text-xs text-slate-500 truncate mt-0.5">{item.subtitle}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          ))}
        </div>
      </section>

      {/* Governance & Tools */}
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 px-1 mb-2">
          Governance & Setup
        </h2>
        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100 overflow-hidden">
          {governanceItems.map((item) => (
            <button
              key={item.tab}
              type="button"
              onClick={() => onNavigate(item.tab)}
              className="w-full min-h-[60px] px-4 py-3 flex items-center gap-3.5 text-left hover:bg-slate-50 active:bg-slate-100 transition-colors"
            >
              <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                {item.icon}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 truncate">{item.title}</p>
                <p className="text-xs text-slate-500 truncate mt-0.5">{item.subtitle}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          ))}
        </div>
      </section>

      {/* App & Session Controls */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
            <Languages className="w-4 h-4 text-slate-500" />
            <span>Language / மொழி</span>
          </div>
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                lang === 'en' ? 'bg-teal-700 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLang('ta')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                lang === 'ta' ? 'bg-teal-700 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              தமிழ்
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
          <PWAInstallButton lang={lang} />
          {myPrivateContact?.pinCode && (
            <button
              type="button"
              onClick={lockWithPin}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2"
            >
              <Lock className="w-4 h-4 text-slate-600" />
              <span>{t(lang, 'lockApp')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className="min-h-[44px] px-4 rounded-xl border border-rose-200 bg-rose-50 text-sm font-medium text-rose-700 hover:bg-rose-100 inline-flex items-center gap-2 ml-auto"
          >
            <LogOut className="w-4 h-4" />
            <span>{t(lang, 'signOut')}</span>
          </button>
        </div>
      </section>
    </div>
  );
};

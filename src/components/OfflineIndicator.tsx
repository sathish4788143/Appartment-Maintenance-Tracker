import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { Language } from '../types';
import { t } from '../i18n';

export const OfflineIndicator: React.FC<{ lang: Language }> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-50 flex items-center gap-2.5 rounded-xl bg-amber-900 px-4 py-2.5 text-xs font-medium text-amber-50 shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0 text-amber-300" />
      <span>{t(lang, 'offlineBanner')}</span>
    </div>
  );
};

import React from 'react';
import { Locale, translations } from '../locales';

interface MobileNavProps {
  currentRoute: 'home' | 'convert' | 'pricing' | 'about' | 'codebase' | 'sentry';
  setCurrentRoute: (route: 'home' | 'convert' | 'pricing' | 'about' | 'codebase' | 'sentry') => void;
  language: Locale;
  trackEvent: (eventName: string) => void;
}

export default function MobileNav({ currentRoute, setCurrentRoute, language, trackEvent }: MobileNavProps) {
  const t = translations[language] || translations['fr'];

  return (
    <div className="lg:hidden bg-white dark:bg-[#1A1A19] border-b-2 border-[#141414] dark:border-[#F4F4F3] p-2 overflow-x-auto flex gap-2 font-mono text-[11px] uppercase font-bold shrink-0">
      <button onClick={() => setCurrentRoute('home')} className={`px-3 py-1 cursor-pointer whitespace-nowrap ${currentRoute === 'home' ? 'bg-[#141414] text-white dark:bg-white dark:text-black' : 'text-neutral-600 dark:text-neutral-300'}`}>{t.navbar.landing}</button>
      <button onClick={() => { setCurrentRoute('convert'); trackEvent('upload_started'); }} className={`px-3 py-1 cursor-pointer whitespace-nowrap ${currentRoute === 'convert' ? 'bg-[#141414] text-white dark:bg-white dark:text-black' : 'text-neutral-600 dark:text-neutral-300'}`}>{t.navbar.converter}</button>
      <button onClick={() => setCurrentRoute('pricing')} className={`px-3 py-1 cursor-pointer whitespace-nowrap ${currentRoute === 'pricing' ? 'bg-[#141414] text-white dark:bg-white dark:text-black' : 'text-neutral-600 dark:text-neutral-300'}`}>{t.navbar.pricing}</button>
      <button onClick={() => setCurrentRoute('about')} className={`px-3 py-1 cursor-pointer whitespace-nowrap ${currentRoute === 'about' ? 'bg-[#141414] text-white dark:bg-white dark:text-black' : 'text-neutral-600 dark:text-neutral-300'}`}>{t.navbar.about}</button>
    </div>
  );
}

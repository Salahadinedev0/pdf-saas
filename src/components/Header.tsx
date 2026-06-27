import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { Locale, translations } from '../locales';

interface HeaderProps {
  currentRoute: 'home' | 'convert' | 'pricing' | 'about' | 'codebase' | 'sentry';
  setCurrentRoute: (route: 'home' | 'convert' | 'pricing' | 'about' | 'codebase' | 'sentry') => void;
  language: Locale;
  setLanguage: (lang: Locale) => void;
  darkMode: boolean;
  toggleTheme: () => void;
  trackEvent: (eventName: string) => void;
}

export default function Header({ currentRoute, setCurrentRoute, language, setLanguage, darkMode, toggleTheme, trackEvent }: HeaderProps) {
  const t = translations[language] || translations['fr'];

  return (
    <header className="border-b-2 border-[#141414] dark:border-[#F4F4F3] bg-white dark:bg-[#1A1A19] min-h-[5rem] py-4 sm:py-0 flex flex-col sm:flex-row items-center px-4 md:px-6 justify-between gap-4 shrink-0" id="main_header">
      <div className="flex items-center gap-4">
        <div className="w-10 h-10 bg-[#141414] dark:bg-[#F4F4F3] flex items-center justify-center">
          <span className="text-[#E4E3E0] dark:text-[#141414] font-black text-xl font-display">P</span>
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg md:text-xl font-black tracking-tighter uppercase leading-none text-[#141414] dark:text-[#F4F4F3]">PDF SaaS Converter</h1>
            <span className="text-[8px] font-mono font-bold px-1 py-0.5 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 uppercase tracking-widest animate-pulse">PROD</span>
          </div>
          <p className="text-[9px] font-mono opacity-60 uppercase tracking-[0.1em] mt-0.5">Sovereign Layout Reconstruction</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4">
        <nav className="hidden lg:flex items-center border-l-2 border-[#141414] dark:border-[#F4F4F3] pl-4 gap-1.5 font-mono text-xs uppercase font-bold">
          <button id="route_home" onClick={() => setCurrentRoute('home')} className={`px-3 py-1.5 cursor-pointer hover:underline transition-all ${currentRoute === 'home' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-[#141414]' : 'text-neutral-600 dark:text-neutral-300'}`}>
            {t.navbar.landing}
          </button>
          <button id="route_convert" onClick={() => { setCurrentRoute('convert'); trackEvent('upload_started'); }} className={`px-3 py-1.5 cursor-pointer hover:underline transition-all ${currentRoute === 'convert' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-[#141414]' : 'text-neutral-600 dark:text-neutral-300'}`}>
            {t.navbar.converter}
          </button>
          <button id="route_pricing" onClick={() => setCurrentRoute('pricing')} className={`px-3 py-1.5 cursor-pointer hover:underline transition-all ${currentRoute === 'pricing' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-[#141414]' : 'text-neutral-600 dark:text-neutral-300'}`}>
            {t.navbar.pricing}
          </button>
          <button id="route_about" onClick={() => setCurrentRoute('about')} className={`px-3 py-1.5 cursor-pointer hover:underline transition-all ${currentRoute === 'about' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-[#141414]' : 'text-neutral-600 dark:text-neutral-300'}`}>
            {t.navbar.about}
          </button>
        </nav>

        <div className="flex items-center gap-1 border-2 border-[#141414] dark:border-[#F4F4F3] bg-white dark:bg-[#1A1A19] overflow-hidden p-0.5" id="i18n_selector">
          {(['fr', 'en', 'es', 'de'] as Locale[]).map((loc) => (
            <button key={loc} id={`lang_${loc}`} onClick={() => setLanguage(loc)} className={`px-1.5 py-0.5 text-[10px] font-mono font-black ${language === loc ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-black' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>
              {loc.toUpperCase()}
            </button>
          ))}
        </div>

        <button id="theme_toggle" onClick={toggleTheme} className="w-10 h-10 border-2 border-[#141414] dark:border-[#F4F4F3] bg-white dark:bg-[#1A1A19] flex items-center justify-center hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors cursor-pointer" title="Toggle theme mode">
          {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-neutral-800 dark:text-neutral-200" />}
        </button>
      </div>
    </header>
  );
}

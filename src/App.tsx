import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence } from 'motion/react';
import { createWorker } from 'tesseract.js';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import { NEXT_JS_TEMPLATES } from './templates';
import { ConversionStatus, PDFPageData, ConversionResult, CodeTemplateFile } from './types';
import { translations, Locale } from './locales';

// Components
import Header from './components/Header';
import MobileNav from './components/MobileNav';
import Footer from './components/Footer';
import CookieBanner from './components/CookieBanner';
import GdprModal from './components/GdprModal';
import AbuseModal from './components/AbuseModal';
import PrivacyModal from './components/PrivacyModal';
import TermsModal from './components/TermsModal';
import CompressModal from './components/CompressModal';

// Pages
import HomePage from './pages/HomePage';
import PricingPage from './pages/PricingPage';
import AboutPage from './pages/AboutPage';
import ConvertPage from './pages/ConvertPage';

export default function App() {
  // Detect starting language from URL prefix
  const initialLanguage = (() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      if (path.startsWith('/en')) return 'en';
      if (path.startsWith('/es')) return 'es';
      if (path.startsWith('/de')) return 'de';
      if (path.startsWith('/fr')) return 'fr';
      const stored = localStorage.getItem('saas_preferred_locale') as Locale;
      if (stored && ['fr', 'en', 'es', 'de'].includes(stored)) return stored as Locale;
      const navLang = navigator.language || (navigator as any).userLanguage || '';
      if (navLang.startsWith('en')) return 'en';
      if (navLang.startsWith('es')) return 'es';
      if (navLang.startsWith('de')) return 'de';
    }
    return 'fr';
  })();

  const initialRoute = (() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      const cleanPath = path.replace(/^\/(en|fr|es|de)/, '').replace(/\/$/, '');
      if (cleanPath === '/convert') return 'convert';
      if (cleanPath === '/pricing') return 'pricing';
      if (cleanPath === '/about') return 'about';
      if (cleanPath === '/codebase') return 'codebase';
      if (cleanPath === '/sentry') return 'sentry';
    }
    return 'home';
  })();

  const [currentRoute, setCurrentRoute] = useState<'home' | 'convert' | 'pricing' | 'about' | 'codebase' | 'sentry'>(initialRoute);
  const [language, setLanguage] = useState<Locale>(initialLanguage);
  const [darkMode, setDarkMode] = useState<boolean>(false);

  // Cookie consent
  const [cookieConsent, setCookieConsent] = useState<boolean>(() => {
    try { return localStorage.getItem('pdf_saas_cookie_consent') === 'true'; } catch { return false; }
  });

  // Modal states
  const [showGdprModal, setShowGdprModal] = useState<boolean>(false);
  const [showAbuseModal, setShowAbuseModal] = useState<boolean>(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState<boolean>(false);
  const [showTermsModal, setShowTermsModal] = useState<boolean>(false);

  // GDPR states
  const [gdprLoading, setGdprLoading] = useState<boolean>(false);
  const [gdprMessage, setGdprMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  // Abuse states
  const [abuseJobId, setAbuseJobId] = useState<string>('');
  const [abuseReason, setAbuseReason] = useState<string>('copyright');
  const [abuseComments, setAbuseComments] = useState<string>('');
  const [abuseLoading, setAbuseLoading] = useState<boolean>(false);
  const [abuseMessage, setAbuseMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  // Analytics
  const [analyticsStats, setAnalyticsStats] = useState<any>(null);

  // Compress modal
  const [showCompressModal, setShowCompressModal] = useState<boolean>(false);
  const [compressResult, setCompressResult] = useState<{
    jobId: string; originalSize: number; compressedSize: number; ratio: number; downloadUrl: string; levelApplied: 'light' | 'medium' | 'strong';
  } | null>(null);
  const [compressFile, setCompressFile] = useState<File | null>(null);

  const t = translations[language] || translations['fr'];

  // Cleanup old pseudo-translation flags
  useEffect(() => {
    if (typeof window !== 'undefined') localStorage.removeItem("saas_pseudo_translation");
  }, []);

  // Popstate handler for browser navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const path = window.location.pathname;
      let detectedLang: Locale = language;
      if (path.startsWith('/en')) detectedLang = 'en';
      else if (path.startsWith('/es')) detectedLang = 'es';
      else if (path.startsWith('/de')) detectedLang = 'de';
      else if (path.startsWith('/fr')) detectedLang = 'fr';

      let detectedRoute: typeof currentRoute = 'home';
      const cleanPath = path.replace(/^\/(en|fr|es|de)/, '').replace(/\/$/, '');
      if (cleanPath === '/convert') detectedRoute = 'convert';
      else if (cleanPath === '/pricing') detectedRoute = 'pricing';
      else if (cleanPath === '/about') detectedRoute = 'about';
      else if (cleanPath === '/codebase') detectedRoute = 'codebase';
      else if (cleanPath === '/sentry') detectedRoute = 'sentry';

      if (detectedLang !== language) setLanguage(detectedLang);
      if (detectedRoute !== currentRoute) setCurrentRoute(detectedRoute);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [language, currentRoute]);

  // URL sync
  useEffect(() => {
    if (typeof window === 'undefined') return;
    localStorage.setItem('saas_preferred_locale', language);
    const prefix = `/${language}`;
    let routeSuffix = '';
    if (currentRoute === 'convert') routeSuffix = '/convert';
    else if (currentRoute === 'pricing') routeSuffix = '/pricing';
    else if (currentRoute === 'about') routeSuffix = '/about';
    else if (currentRoute === 'codebase') routeSuffix = '/codebase';
    else if (currentRoute === 'sentry') routeSuffix = '/sentry';
    const targetPath = `${prefix}${routeSuffix}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath + window.location.search);
    }
  }, [language, currentRoute]);

  // SEO hreflang
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const titleMap: Record<Locale, string> = {
      fr: "Convertisseur PDF en Word Haute Fidélité | PDF SaaS",
      en: "High-Fidelity PDF to Word Converter | PDF SaaS",
      es: "Conversor PDF a Word de Alta Fidelidad | PDF SaaS",
      de: "Hochpräziser PDF-zu-Word-Konverter | PDF SaaS"
    };
    document.title = titleMap[language] || titleMap['fr'];
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://pdf-saas.com';
    const pathSuffix = (() => {
      if (currentRoute === 'convert') return '/convert';
      if (currentRoute === 'pricing') return '/pricing';
      if (currentRoute === 'about') return '/about';
      if (currentRoute === 'codebase') return '/codebase';
      if (currentRoute === 'sentry') return '/sentry';
      return '';
    })();
    const existingTags = document.querySelectorAll('link[rel="alternate"], link[rel="canonical"]');
    existingTags.forEach(tag => tag.remove());
    const localesArr: Locale[] = ['fr', 'en', 'es', 'de'];
    localesArr.forEach(loc => {
      const link = document.createElement('link');
      link.rel = 'alternate'; link.hreflang = loc;
      link.href = `${origin}/${loc}${pathSuffix}`;
      document.head.appendChild(link);
    });
    const defaultAlt = document.createElement('link');
    defaultAlt.rel = 'alternate'; defaultAlt.hreflang = 'x-default';
    defaultAlt.href = `${origin}/fr${pathSuffix}`;
    document.head.appendChild(defaultAlt);
    const canonicalLink = document.createElement('link');
    canonicalLink.rel = 'canonical';
    canonicalLink.href = `${origin}/${language}${pathSuffix}`;
    document.head.appendChild(canonicalLink);
  }, [language, currentRoute]);

  // Theme initialization
  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark' || (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      setDarkMode(true); document.documentElement.classList.add('dark');
    } else {
      setDarkMode(false); document.documentElement.classList.remove('dark');
    }
    fetchDashboardData();
  }, []);

  const toggleTheme = () => {
    const nextTheme = !darkMode;
    setDarkMode(nextTheme);
    if (nextTheme) { document.documentElement.classList.add('dark'); localStorage.setItem('theme', 'dark'); }
    else { document.documentElement.classList.remove('dark'); localStorage.setItem('theme', 'light'); }
  };

  const trackEvent = async (eventName: string) => {
    try { await fetch('/api/analytics/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventName }) }); } catch {}
  };

  const fetchDashboardData = async () => {
    try {
      const res = await fetch('/api/analytics/dashboard');
      if (res.ok) { const data = await res.json(); setAnalyticsStats(data.events || null); }
    } catch {}
  };

  const handleAcceptCookies = () => {
    try { localStorage.setItem('pdf_saas_cookie_consent', 'true'); setCookieConsent(true); } catch {}
  };

  const handleGdprDeleteIP = async () => {
    setGdprLoading(true); setGdprMessage(null);
    try {
      const res = await fetch('/api/gdpr/delete-my-ip', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      const data = await res.json();
      if (res.ok) setGdprMessage({ type: 'success', text: data.message || 'Votre historique IP a été purgé avec succès.' });
      else setGdprMessage({ type: 'error', text: data.error || 'Une erreur est survenue lors de la purge.' });
    } catch (err: any) { setGdprMessage({ type: 'error', text: 'Impossible de joindre le serveur : ' + err.message }); }
    finally { setGdprLoading(false); }
  };

  const handleAbuseReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setAbuseLoading(true); setAbuseMessage(null);
    try {
      const res = await fetch('/api/abuse/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobId: abuseJobId || undefined, reason: abuseReason, comments: abuseComments }) });
      const data = await res.json();
      if (res.ok) { setAbuseMessage({ type: 'success', text: data.message || 'Signalement enregistré.' }); setAbuseJobId(''); setAbuseComments(''); }
      else setAbuseMessage({ type: 'error', text: data.error || 'Erreur lors de la soumission.' });
    } catch (err: any) { setAbuseMessage({ type: 'error', text: 'Erreur réseau : ' + err.message }); }
    finally { setAbuseLoading(false); }
  };

  return (
    <div className="min-h-screen bg-[#E4E3E0] dark:bg-[#121211] text-[#141414] dark:text-[#F4F4F3] flex flex-col border-4 md:border-[12px] border-[#141414] dark:border-[#F4F4F3] font-sans selection:bg-[#141414] dark:selection:bg-white selection:text-[#E4E3E0] dark:selection:text-black transition-colors duration-250" id="main_wrapper">
      
      <Header
        currentRoute={currentRoute}
        setCurrentRoute={setCurrentRoute}
        language={language}
        setLanguage={setLanguage}
        darkMode={darkMode}
        toggleTheme={toggleTheme}
        trackEvent={trackEvent}
      />

      <MobileNav
        currentRoute={currentRoute}
        setCurrentRoute={setCurrentRoute}
        language={language}
        trackEvent={trackEvent}
      />

      <main className="max-w-7xl mx-auto w-full px-4 py-8 md:px-8 flex-1 flex flex-col">
        <AnimatePresence mode="wait">
          {currentRoute === 'home' && (
            <HomePage language={language} setCurrentRoute={setCurrentRoute} trackEvent={trackEvent} analyticsStats={analyticsStats} />
          )}
          {currentRoute === 'pricing' && (
            <PricingPage language={language} setCurrentRoute={setCurrentRoute} trackEvent={trackEvent} />
          )}
          {currentRoute === 'about' && (
            <AboutPage language={language} />
          )}
          {currentRoute === 'convert' && (
            <ConvertPage
              language={language}
              trackEvent={trackEvent}
              fetchDashboardData={fetchDashboardData}
              analyticsStats={analyticsStats}
              showCompressModal={showCompressModal}
              setShowCompressModal={setShowCompressModal}
              compressResult={compressResult}
              setCompressResult={setCompressResult}
              compressFile={compressFile}
              setCompressFile={setCompressFile}
            />
          )}
        </AnimatePresence>
      </main>

      <Footer
        setShowGdprModal={setShowGdprModal}
        setShowAbuseModal={setShowAbuseModal}
        setShowPrivacyModal={setShowPrivacyModal}
        setShowTermsModal={setShowTermsModal}
      />

      <CookieBanner cookieConsent={cookieConsent} handleAcceptCookies={handleAcceptCookies} />

      <GdprModal show={showGdprModal} onClose={() => { setShowGdprModal(false); setGdprMessage(null); }} gdprLoading={gdprLoading} gdprMessage={gdprMessage} handleGdprDeleteIP={handleGdprDeleteIP} />
      <AbuseModal show={showAbuseModal} onClose={() => { setShowAbuseModal(false); setAbuseMessage(null); }} abuseJobId={abuseJobId} setAbuseJobId={setAbuseJobId} abuseReason={abuseReason} setAbuseReason={setAbuseReason} abuseComments={abuseComments} setAbuseComments={setAbuseComments} abuseLoading={abuseLoading} abuseMessage={abuseMessage} handleAbuseReportSubmit={handleAbuseReportSubmit} />
      <PrivacyModal show={showPrivacyModal} onClose={() => setShowPrivacyModal(false)} />
      <TermsModal show={showTermsModal} onClose={() => setShowTermsModal(false)} />
      <CompressModal show={showCompressModal} onClose={() => setShowCompressModal(false)} compressResult={compressResult} compressFileName={compressFile?.name} />
    </div>
  );
}

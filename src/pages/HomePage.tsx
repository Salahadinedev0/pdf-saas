import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { Locale, translations } from '../locales';

interface HomePageProps {
  language: Locale;
  setCurrentRoute: (route: 'home' | 'convert' | 'pricing' | 'about' | 'codebase' | 'sentry') => void;
  trackEvent: (eventName: string) => void;
  analyticsStats: any;
}

export default function HomePage({ language, setCurrentRoute, trackEvent, analyticsStats }: HomePageProps) {
  const t = translations[language] || translations['fr'];

  return (
    <motion.div
      key="route_home_view"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      className="space-y-12"
    >
      {/* Hero block */}
      <div className="bg-white dark:bg-[#1A1A19] border-4 border-[#141414] dark:border-[#F4F4F3] p-6 sm:p-8 md:p-12 relative shadow-[8px_8px_0px_0px_rgba(20,20,20,1)] dark:shadow-[8px_8px_0px_0px_rgba(244,244,243,1)]">
        <div className="sm:absolute static top-4 right-4 mb-4 sm:mb-0 bg-amber-400 text-neutral-900 border-2 border-neutral-900 font-mono text-[9px] font-bold uppercase py-1 px-3 inline-flex items-center gap-1.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
          <span className="w-1.5 h-1.5 bg-emerald-600 rounded-full animate-ping"></span>
          ISR Revalidate: 3600s
        </div>

        <div className="max-w-3xl space-y-6">
          <h2 className="text-2xl sm:text-3xl md:text-5xl font-black font-display tracking-tight text-neutral-950 dark:text-white uppercase leading-none">
            {t.landing.heroTitle}
          </h2>
          <p className="text-xs sm:text-sm md:text-base text-neutral-600 dark:text-neutral-300 font-medium leading-relaxed font-mono">
            {t.landing.heroSubtitle}
          </p>
          <div className="flex flex-wrap gap-4 pt-2">
            <button onClick={() => { setCurrentRoute('convert'); trackEvent('upload_started'); }} className="cursor-pointer bg-[#141414] dark:bg-[#F4F4F4] text-white dark:text-black font-display font-black text-xs uppercase tracking-wider py-4 px-8 border-2 border-transparent hover:bg-neutral-800 dark:hover:bg-neutral-200 hover:shadow-[4px_4px_0px_0px_rgba(20,20,20,0.55)] transition-all flex items-center justify-center gap-2 w-full sm:w-auto">
              <span>{t.landing.startConverting}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button onClick={() => setCurrentRoute('pricing')} className="cursor-pointer bg-white dark:bg-transparent text-neutral-900 dark:text-white border-2 border-neutral-900 dark:border-white font-display font-black text-xs uppercase tracking-wider py-4 px-8 hover:bg-[#EBEBE8] dark:hover:bg-neutral-800 transition-colors w-full sm:w-auto">
              {t.landing.viewPricing}
            </button>
          </div>
        </div>
      </div>

      {/* Launch Offer Section */}
      <div className="bg-[#141414] text-white dark:bg-neutral-950 border-4 border-[#141414] dark:border-[#F4F4F3] p-6 sm:p-8 shadow-[6px_6px_0px_0px_rgba(251,191,36,1)] hover:scale-[1.01] transition-all relative overflow-hidden text-left" id="home_launch_offer_card">
        <div className="absolute top-3 right-3 bg-amber-400 text-neutral-950 font-black font-mono text-[9px] uppercase py-0.5 px-2.5 tracking-wider animate-pulse border border-neutral-950">
          {language === 'fr' ? '🌟 ACCÈS GRATUIT PROVISOIRE' : language === 'es' ? '🌟 ACCESO GRATUITO PROVISIONAL' : language === 'de' ? '🌟 TEMPORÄRER KOSTENLOSER ZUGANG' : '🌟 TEMPORARY FREE ACCESS'}
        </div>
        <div className="space-y-4 max-w-4xl">
          <div className="space-y-1">
            <span className="font-mono text-[10px] font-black p-0.5 px-2 bg-amber-400 text-neutral-950 uppercase tracking-widest inline-block border border-neutral-950">
              {language === 'fr' ? '🔥 CAMPAGNE DE LANCEMENT SAAS' : language === 'es' ? '🔥 CAMPAÑA DE LANZAMIENTO SAAS' : language === 'de' ? '🔥 SAAS-LAUNCH-KAMPAGNE' : '🔥 SAAS LAUNCH CAMPAIGN'}
            </span>
            <h3 className="text-xl sm:text-2xl md:text-3xl font-black text-white uppercase font-display tracking-tight pt-1">
              {language === 'fr' ? 'Actuellement Gratuit, Prochainement Payant !' : language === 'es' ? '¡Actuellement Gratis, Próximamente de Pago!' : 'Currently Free, Soon Paid!'}
            </h3>
            <p className="text-xs sm:text-sm text-amber-300 font-mono font-bold leading-normal uppercase">
              {language === 'fr' ? "Profitez de toutes les fonctionnalités premium dès aujourd'hui sans frais" : language === 'es' ? '¡Disfrute de todas las funciones premium hoy mismo sin costo!' : language === 'de' ? 'Nutzen Sie alle Premium-Funktionen heute völlig kostenlos' : 'Enjoy all premium features today for free with zero charges'}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <button onClick={() => { setCurrentRoute('convert'); trackEvent('home_promo_accepted'); }} className="cursor-pointer py-2.5 px-5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-display font-black text-xs uppercase border-2 border-neutral-950 shadow-[3px_3px_0px_0px_#FFF] transition-all flex items-center justify-center gap-1.5">
              <span>{language === 'fr' ? "Activer l'offre de lancement gratuite" : language === 'es' ? 'Activar la oferta de lanzamiento' : 'Kostenloses Einführungsangebot aktivieren'}</span>
              <ArrowRight className="w-3.5 h-3.5 text-neutral-950" />
            </button>
          </div>
        </div>
      </div>

      {/* Architecture diagram block */}
      <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]">
        <h3 className="font-mono font-black text-xs uppercase text-neutral-500 tracking-widest border-b border-dashed border-neutral-200 dark:border-neutral-800 pb-2 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>Architecture de Reconstitution Spatiale</span>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 animate-pulse">● System telemetry online</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-center text-xs font-mono">
          <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-850 flex flex-col justify-between">
            <span className="font-bold text-neutral-900 dark:text-neutral-100">1. PDF INGESTION</span>
            <p className="text-[10px] text-neutral-500 mt-2">DPI Canvas render high fidelity</p>
            <span className="mt-4 text-[9px] bg-neutral-200 dark:bg-neutral-700 p-0.5 rounded text-neutral-700 dark:text-neutral-300">Uploads: {analyticsStats?.upload_started || '184'}</span>
          </div>
          <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-850 flex flex-col justify-between">
            <span className="font-bold text-neutral-900 dark:text-neutral-100">2. CACHE VALIDATION</span>
            <p className="text-[10px] text-neutral-500 mt-2">Check Upstash Redis hash segment</p>
            <span className="mt-4 text-[9px] bg-sky-200 dark:bg-sky-900 dark:text-sky-100 text-sky-850 p-0.5 rounded font-black">REDIS ACCEL</span>
          </div>
          <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-850 flex flex-col justify-between">
            <span className="font-bold text-neutral-900 dark:text-neutral-100">3. CORE PROCESSING</span>
            <p className="text-[10px] text-neutral-500 mt-2">Option A vs Option 1 (Gemini Vision)</p>
            <span className="mt-4 text-[9px] bg-amber-400 text-neutral-900 p-0.5 rounded font-bold uppercase">DUAL FALLBACK</span>
          </div>
          <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-850 flex flex-col justify-between">
            <span className="font-bold text-neutral-900 dark:text-neutral-100">4. XML WRITING</span>
            <p className="text-[10px] text-neutral-500 mt-2">Compilation of DOCX paragraphs</p>
            <span className="mt-4 text-[9px] bg-emerald-200 dark:bg-emerald-900 dark:text-emerald-100 text-emerald-850 p-0.5 rounded">Comp: {analyticsStats?.conversion_completed_docx || '168'}</span>
          </div>
          <div className="p-4 bg-[#141414] dark:bg-[#F4F4F3] text-[#E4E3E0] dark:text-[#141414] border border-neutral-800 flex flex-col justify-between">
            <span className="font-extrabold uppercase text-[10px]">5. EXPORT RATINGS</span>
            <p className="text-[9px] text-neutral-400 dark:text-neutral-600 mt-2">Instant feedback score check</p>
            <span className="mt-4 text-[9px] bg-amber-400 dark:bg-neutral-800 text-neutral-900 dark:text-amber-450 p-0.5 rounded font-bold-extrabold">Avg Score: 4.8 / 5 ★</span>
          </div>
        </div>
      </div>

      {/* Features */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3] space-y-3">
          <span className="text-2xl">📋</span>
          <h4 className="font-mono font-black text-xs uppercase tracking-wider text-neutral-900 dark:text-neutral-100">{t.landing.featureTitle1}</h4>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed font-mono">{t.landing.featureDesc1}</p>
        </div>
        <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3] space-y-3">
          <span className="text-2xl">✨</span>
          <h4 className="font-mono font-black text-xs uppercase tracking-wider text-neutral-900 dark:text-neutral-100">{t.landing.featureTitle2}</h4>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed font-mono">{t.landing.featureDesc2}</p>
        </div>
        <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3] space-y-3">
          <span className="text-2xl">🛡️</span>
          <h4 className="font-mono font-black text-xs uppercase tracking-wider text-neutral-900 dark:text-neutral-100">{t.landing.featureTitle3}</h4>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed font-mono">{t.landing.featureDesc3}</p>
        </div>
      </div>
    </motion.div>
  );
}

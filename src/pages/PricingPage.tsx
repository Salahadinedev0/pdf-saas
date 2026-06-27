import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { Locale, translations } from '../locales';

interface PricingPageProps {
  language: Locale;
  setCurrentRoute: (route: 'home' | 'convert' | 'pricing' | 'about' | 'codebase' | 'sentry') => void;
  trackEvent: (eventName: string) => void;
}

export default function PricingPage({ language, setCurrentRoute, trackEvent }: PricingPageProps) {
  const t = translations[language] || translations['fr'];

  return (
    <motion.div
      key="route_pricing_view"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      className="space-y-12"
    >
      <div className="bg-white dark:bg-[#1A1A19] border-4 border-[#141414] dark:border-[#F4F4F3] p-8 text-center space-y-3 shadow-[6px_6px_0px_0px_#141414] dark:shadow-[6px_6px_0px_0px_#F4F4F3]">
        <div className="bg-amber-400 text-neutral-900 border border-neutral-900 font-mono text-[8px] font-black uppercase tracking-widest py-1 px-3 inline-block">
          SaaS Static Tier // ISR Mode
        </div>
        <h2 className="text-2xl md:text-3xl font-black font-display tracking-tight text-[#141414] dark:text-white uppercase">
          {t.pricing.title}
        </h2>
        <p className="text-xs md:text-sm text-neutral-500 dark:text-neutral-400 max-w-xl mx-auto font-mono">
          {t.pricing.subtitle}
        </p>
      </div>

      {/* Launch Offer Card */}
      <div className="bg-[#141414] text-white dark:bg-neutral-950 border-4 border-[#141414] dark:border-[#F4F4F3] p-8 md:p-12 shadow-[8px_8px_0px_0px_rgba(251,191,36,1)] hover:scale-[1.01] transition-all relative overflow-hidden" id="special_launch_offer_card">
        <div className="absolute top-4 right-4 bg-amber-400 text-neutral-950 font-black font-mono text-[9px] uppercase py-1 px-4 tracking-widest animate-pulse border-2 border-neutral-950">
          {language === 'fr' ? '✨ ACCÈS PREMIUM TOTAL' : language === 'es' ? '✨ ACCESO PREMIUM TOTAL' : language === 'de' ? '✨ VOLLSTÄNDIGER PREMIUM-ZUGRIFF' : '✨ TOTAL PREMIUM ACCESS'}
        </div>
        <div className="max-w-4xl space-y-6">
          <div className="space-y-2 text-left">
            <span className="font-mono text-xs font-black p-1 px-2.5 bg-amber-400 text-neutral-950 uppercase tracking-widest inline-block border border-neutral-950">
              {language === 'fr' ? '🔥 OFFRE EXCLUSIVE DE LANCEMENT' : language === 'es' ? '🔥 OFERTA EXCLUSIVA DE LANZAMIENTO' : language === 'de' ? '🔥 EXKLUSIVES EINFÜHRUNGSANGEBOT' : '🔥 EXCLUSIVE LAUNCH OFFER'}
            </span>
            <h3 className="text-3xl md:text-5xl font-black text-white uppercase font-display tracking-tight leading-none pt-2">
              {language === 'fr' ? 'Actuellement Gratuit, Prochainement Payant !' : language === 'es' ? '¡Actuellement Gratis, Próximamente de Pago!' : 'Currently Free, Soon Paid!'}
            </h3>
          </div>
          <div className="pt-6 text-left">
            <button onClick={() => { setCurrentRoute('convert'); trackEvent('promo_offer_accepted'); }} className="cursor-pointer py-4 px-8 w-full md:w-auto bg-amber-400 hover:bg-amber-300 text-neutral-950 font-display font-black text-xs uppercase border-2 border-neutral-950 shadow-[4px_4px_0px_0px_#FFF] transition-all inline-flex items-center justify-center gap-2">
              <span>{language === 'fr' ? "Profiter de toutes les fonctionnalités dès aujourd'hui" : language === 'es' ? 'Disfrutar de todas las funciones hoy mismo' : language === 'de' ? 'Jetzt alle Funktionen nutzen' : 'Benefit from all features starting today'}</span>
              <ArrowRight className="w-4 h-4 text-neutral-950" />
            </button>
          </div>
        </div>
      </div>

      {/* Comparison Matrix */}
      <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]">
        <h3 className="font-mono font-black text-xs uppercase text-neutral-900 dark:text-white mb-4 border-b pb-2">{t.pricing.comparisonTitle}</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono text-left border-collapse min-w-[550px] sm:min-w-0">
            <thead>
              <tr className="border-b-2 border-neutral-900 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 font-extrabold text-[#141414] dark:text-white">
                <th className="p-3 font-extrabold">{t.pricing.featureColumn}</th>
                <th className="p-3 font-extrabold text-center">{t.pricing.stdColumn}</th>
                <th className="p-3 font-extrabold text-center text-amber-500">{t.pricing.aiColumn}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800 text-neutral-800 dark:text-neutral-350">
              <tr>
                <td className="p-3 font-bold text-neutral-900 dark:text-white">Retain Double-Fiche Page Geometries</td>
                <td className="p-3 text-center text-red-500">❌ (Broken Alignment)</td>
                <td className="p-3 text-center text-emerald-500 font-bold">✔ Perfect layout reconstruction</td>
              </tr>
              <tr>
                <td className="p-3 font-bold text-neutral-900 dark:text-white">Checkable form boxes & blank lines</td>
                <td className="p-3 text-center text-yellow-600">⚠ Unstable unicode boxes</td>
                <td className="p-3 text-center text-emerald-500 font-bold">✔ Full vector checkbox mapping</td>
              </tr>
              <tr>
                <td className="p-3 font-bold text-neutral-900 dark:text-white">Processing engine speeds</td>
                <td className="p-3 text-center text-neutral-600">Local Browser Tesseract (0.6s)</td>
                <td className="p-3 text-center text-amber-500 font-bold">Multi-modal Cloud Reasoning (1.8s)</td>
              </tr>
              <tr>
                <td className="p-3 font-bold text-neutral-900 dark:text-white">Server-side security auditing</td>
                <td className="p-3 text-center text-emerald-500">✔ Full Sentry capture</td>
                <td className="p-3 text-center text-emerald-500 font-bold">✔ Full Sentry capture</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
}

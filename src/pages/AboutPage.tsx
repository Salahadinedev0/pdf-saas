import React from 'react';
import { motion } from 'motion/react';
import { Locale, translations } from '../locales';

interface AboutPageProps {
  language: Locale;
}

export default function AboutPage({ language }: AboutPageProps) {
  const t = translations[language] || translations['fr'];

  return (
    <motion.div
      key="route_about_view"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      className="space-y-8 max-w-4xl mx-auto"
    >
      <div className="bg-white dark:bg-[#1A1A19] border-4 border-[#141414] dark:border-[#F4F4F3] p-8 shadow-[6px_6px_0px_0px_#141414] dark:shadow-[6px_6px_0px_0px_#F4F4F3] text-center space-y-3">
        <div className="bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-black font-mono text-[8px] font-black uppercase py-1 px-3 inline-block">
          SaaS Legal & Stack // ISR Mode
        </div>
        <h2 className="text-2xl md:text-3xl font-black font-display tracking-tight text-[#141414] dark:text-white uppercase">
          {t.about.title}
        </h2>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono">
          {t.about.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-xs font-mono">
        <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3] space-y-3">
          <h3 className="font-bold text-neutral-900 dark:text-white uppercase text-xs border-b pb-1">
            🎯 {t.about.missionTitle}
          </h3>
          <p className="text-neutral-600 dark:text-neutral-400 leading-normal">
            {t.about.missionText}
          </p>
        </div>
        <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3] space-y-3">
          <h3 className="font-bold text-neutral-900 dark:text-white uppercase text-xs border-b pb-1">
            💾 {t.about.techTitle}
          </h3>
          <p className="text-neutral-600 dark:text-neutral-400 leading-normal">
            {t.about.techText}
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3] space-y-3">
        <h3 className="font-mono font-black text-[#141414] dark:text-white uppercase text-xs">{t.about.privacyTitle}</h3>
        <p className="text-xs font-mono text-neutral-500 dark:text-neutral-400 leading-relaxed">
          {t.about.privacyText}
        </p>
      </div>
    </motion.div>
  );
}

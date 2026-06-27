import React from 'react';

interface FooterProps {
  setShowGdprModal: (v: boolean) => void;
  setShowAbuseModal: (v: boolean) => void;
  setShowPrivacyModal: (v: boolean) => void;
  setShowTermsModal: (v: boolean) => void;
}

export default function Footer({ setShowGdprModal, setShowAbuseModal, setShowPrivacyModal, setShowTermsModal }: FooterProps) {
  return (
    <footer className="border-t-4 border-[#141414] dark:border-white bg-[#F4F4F3] dark:bg-[#1A1A19] mt-16 py-12 px-6 md:px-12 text-[#141414] dark:text-[#F4F4F3] font-mono text-xs uppercase" id="main_footer">
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8 mb-8 text-left">
        <div className="space-y-3">
          <h4 className="font-extrabold text-[13px] tracking-wider uppercase border-b border-[#141414] dark:border-white pb-1.5">PDF SaaS Converter</h4>
          <p className="text-[11px] text-neutral-600 dark:text-neutral-400 normal-case leading-relaxed">
            La solution souveraine de conversion de PDF et d'OCR de production dotée du meilleur moteur d'analyse spatiale. Securité de production active.
          </p>
        </div>
        <div className="space-y-3">
          <h4 className="font-extrabold text-[13px] tracking-wider uppercase border-b border-[#141414] dark:border-white pb-1.5">Sécurité & Conformité</h4>
          <div className="flex flex-col gap-2 text-[11px]">
            <button onClick={() => setShowGdprModal(true)} className="hover:underline text-left cursor-pointer uppercase font-bold text-neutral-600 dark:text-neutral-400">✓ Purge RGPD (Droit à l'oubli)</button>
            <button onClick={() => setShowAbuseModal(true)} className="hover:underline text-left cursor-pointer uppercase font-bold text-neutral-600 dark:text-neutral-400">🚨 Signaler un abus (DMCA)</button>
            <button onClick={() => setShowPrivacyModal(true)} className="hover:underline text-left cursor-pointer uppercase font-bold text-neutral-600 dark:text-neutral-400">🔒 Confidentialité (Privacy)</button>
            <button onClick={() => setShowTermsModal(true)} className="hover:underline text-left cursor-pointer uppercase font-bold text-neutral-600 dark:text-neutral-400">⚖ Conditions d'Utilisation</button>
          </div>
        </div>
      </div>
      <div className="border-t border-neutral-300 dark:border-neutral-700 pt-6 text-center text-[10px] text-neutral-500 tracking-widest flex flex-col md:flex-row items-center justify-between gap-4">
        <p>© 2026 PDF SaaS Converter. Tous droits réservés.</p>
        <div className="flex gap-4">
          <span className="text-neutral-400 dark:text-neutral-600">SOC-2 COMPLIANT</span>
          <span className="text-neutral-400 dark:text-neutral-600">GDPR PROTECTED</span>
        </div>
      </div>
    </footer>
  );
}

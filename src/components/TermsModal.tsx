import React from 'react';
import { HelpCircle } from 'lucide-react';

interface TermsModalProps {
  show: boolean;
  onClose: () => void;
}

export default function TermsModal({ show, onClose }: TermsModalProps) {
  if (!show) return null;

  return (
    <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 font-mono text-xs uppercase" id="terms_modal">
      <div className="bg-white dark:bg-[#1A1A19] border-4 border-[#141414] dark:border-[#F4F4F3] w-full max-w-lg p-6 shadow-[8px_8px_0px_0px_#141414] dark:shadow-[8px_8px_0px_0px_#F4F4F3]">
        <div className="flex items-center justify-between border-b-2 border-[#141414] dark:border-[#F4F4F3] pb-3 mb-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-neutral-900 dark:text-white" />
            <h3 className="font-extrabold text-sm text-neutral-950 dark:text-white">Conditions d'Utilisation</h3>
          </div>
          <button onClick={onClose} className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white font-extrabold cursor-pointer border-2 border-transparent hover:border-[#141414] px-1">[X]</button>
        </div>

        <div className="space-y-4 max-h-96 overflow-y-auto normal-case pr-2 leading-relaxed text-[11.5px] text-neutral-700 dark:text-neutral-300">
          <h4 className="font-extrabold font-mono uppercase text-xs text-neutral-900 dark:text-white">1. Acceptation des Termes</h4>
          <p>En téléversant un document de conversion, vous convenez de ne pas soumettre de documents maliciels contenant du code exécutable ou du scripting malintentionné sous peine de ban IP instantané de 24 heures et de signalement aux infrastructures de protection.</p>

          <h4 className="font-extrabold font-mono uppercase text-xs text-neutral-900 dark:text-white">2. Soumission & Abus</h4>
          <p>Il est formellement interdit de tenter de contourner les protections par injection SQL, traversée de répertoires, ou usage détourné des interfaces.</p>
        </div>

        <div className="flex items-center justify-end pt-4 border-t-2 border-[#141414] dark:border-[#F4F4F3]">
          <button onClick={onClose} className="bg-[#141414] text-white dark:bg-white dark:text-[#141414] font-bold px-6 py-2 uppercase border-2 border-black cursor-pointer">Fermer</button>
        </div>
      </div>
    </div>
  );
}

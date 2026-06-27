import React from 'react';
import { Trash2 } from 'lucide-react';

interface GdprModalProps {
  show: boolean;
  onClose: () => void;
  gdprLoading: boolean;
  gdprMessage: { type: 'success' | 'error'; text: string } | null;
  handleGdprDeleteIP: () => void;
}

export default function GdprModal({ show, onClose, gdprLoading, gdprMessage, handleGdprDeleteIP }: GdprModalProps) {
  if (!show) return null;

  return (
    <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 font-mono text-xs uppercase" id="gdpr_modal">
      <div className="bg-white dark:bg-[#1A1A19] border-4 border-[#141414] dark:border-[#F4F4F3] w-full max-w-lg p-6 shadow-[8px_8px_0px_0px_#141414] dark:shadow-[8px_8px_0px_0px_#F4F4F3]">
        <div className="flex items-center justify-between border-b-2 border-[#141414] dark:border-[#F4F4F3] pb-3 mb-4">
          <div className="flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-neutral-900 dark:text-[#F4F4F3]" />
            <h3 className="font-extrabold text-sm text-neutral-950 dark:text-white">Droit à l'oubli - Purge RGPD</h3>
          </div>
          <button onClick={onClose} className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white font-extrabold cursor-pointer border-2 border-transparent hover:border-[#141414] px-1">[X]</button>
        </div>

        <div className="space-y-4">
          <p className="text-[11px] leading-relaxed text-neutral-700 dark:text-neutral-300 normal-case">
            Conformément au <b>Règlement Général sur la Protection des Données (RGPD)</b>, vous disposez d'un droit absolu de suppression de toutes vos informations de nos bases.
          </p>
          
          <div className="bg-amber-50 dark:bg-amber-950/20 border-2 border-amber-500 p-3 text-[11px] normal-case text-amber-900 dark:text-amber-200">
            ⚠️ Cette action supprimera définitivement de nos serveurs tous les fichiers importés, les documents convertis, et purgera toutes les traces de votre adresse IP de la base de données de journalisation.
          </div>

          {gdprMessage && (
            <div className={`p-3 border-2 font-bold text-[11px] ${gdprMessage.type === 'success' ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-600 text-emerald-800 dark:text-emerald-300' : 'bg-rose-50 dark:bg-rose-950/30 border-rose-600 text-rose-800 dark:text-rose-300'}`}>
              {gdprMessage.text}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t-2 border-[#141414] dark:border-[#F4F4F3]">
            <button onClick={onClose} className="bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 text-neutral-800 dark:text-neutral-200 border-2 border-neutral-300 px-4 py-2 uppercase font-bold cursor-pointer">Annuler</button>
            <button onClick={handleGdprDeleteIP} disabled={gdprLoading} className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-4 py-2 uppercase border-2 border-black flex items-center gap-2 cursor-pointer disabled:opacity-50 font-mono">
              {gdprLoading ? "Suppression..." : "Purger mes Données IP"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

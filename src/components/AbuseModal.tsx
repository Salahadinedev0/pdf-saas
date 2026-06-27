import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface AbuseModalProps {
  show: boolean;
  onClose: () => void;
  abuseJobId: string;
  setAbuseJobId: (v: string) => void;
  abuseReason: string;
  setAbuseReason: (v: string) => void;
  abuseComments: string;
  setAbuseComments: (v: string) => void;
  abuseLoading: boolean;
  abuseMessage: { type: 'success' | 'error'; text: string } | null;
  handleAbuseReportSubmit: (e: React.FormEvent) => void;
}

export default function AbuseModal({ show, onClose, abuseJobId, setAbuseJobId, abuseReason, setAbuseReason, abuseComments, setAbuseComments, abuseLoading, abuseMessage, handleAbuseReportSubmit }: AbuseModalProps) {
  if (!show) return null;

  return (
    <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 font-mono text-xs uppercase" id="abuse_modal">
      <form onSubmit={handleAbuseReportSubmit} className="bg-white dark:bg-[#1A1A19] border-4 border-[#141414] dark:border-[#F4F4F3] w-full max-w-lg p-6 shadow-[8px_8px_0px_0px_#141414] dark:shadow-[8px_8px_0px_0px_#F4F4F3]">
        <div className="flex items-center justify-between border-b-2 border-[#141414] dark:border-[#F4F4F3] pb-3 mb-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-600" />
            <h3 className="font-extrabold text-sm text-neutral-950 dark:text-white">Signaler un abus / DMCA</h3>
          </div>
          <button type="button" onClick={onClose} className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white font-extrabold cursor-pointer border-2 border-transparent hover:border-[#141414] px-1">[X]</button>
        </div>

        <div className="space-y-4">
          {abuseMessage && (
            <div className={`p-3 border-2 font-bold text-[11px] ${abuseMessage.type === 'success' ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-600 text-emerald-800 dark:text-emerald-300' : 'bg-rose-50 dark:bg-rose-950/30 border-rose-600 text-rose-800 dark:text-rose-300'}`}>
              {abuseMessage.text}
            </div>
          )}

          <div className="space-y-2 text-left">
            <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300">Identifiant Unique du Job (Optionnel)</label>
            <input type="text" value={abuseJobId} onChange={(e) => setAbuseJobId(e.target.value)} placeholder="Ex: c8ee717b-23eb-462a-89a3-5c0a1a8fcf14" className="w-full bg-white dark:bg-neutral-900 border-2 border-[#141414] dark:border-[#F4F4F3] p-2 text-xs normal-case focus:outline-none" />
          </div>

          <div className="space-y-2 text-left">
            <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300">Motif du Signalement</label>
            <select value={abuseReason} onChange={(e) => setAbuseReason(e.target.value)} className="w-full bg-white dark:bg-neutral-950 border-2 border-[#141414] dark:border-[#F4F4F3] p-2 text-xs focus:outline-none uppercase font-bold">
              <option value="copyright">Violation de droits d'auteur (DMCA)</option>
              <option value="malware">Malware / Code Injecté Suspect</option>
              <option value="privacy">Données Privées Exposées</option>
              <option value="abuse">Contenu Inapproprié / Haineux</option>
              <option value="other">Autre Abus de Ressources</option>
            </select>
          </div>

          <div className="space-y-2 text-left">
            <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300">Description détaillée de l'abus</label>
            <textarea required rows={4} value={abuseComments} onChange={(e) => setAbuseComments(e.target.value)} maxLength={1000} placeholder="Veuillez décrire le problème précisément..." className="w-full bg-white dark:bg-neutral-900 border-2 border-[#141414] dark:border-[#F4F4F3] p-2 text-xs normal-case focus:outline-none" />
            <div className="text-[10px] text-neutral-400 font-mono text-right font-bold">MAX: 1000 CR.</div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t-2 border-[#141414] dark:border-[#F4F4F3]">
            <button type="button" onClick={onClose} className="bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 text-neutral-800 dark:text-neutral-200 border-2 border-neutral-300 px-4 py-2 uppercase font-bold cursor-pointer">Annuler</button>
            <button type="submit" disabled={abuseLoading} className="bg-[#141414] hover:bg-neutral-850 dark:bg-[#F4F4F3] dark:hover:bg-white text-white dark:text-neutral-950 font-bold px-4 py-2 uppercase border-2 border-black cursor-pointer disabled:opacity-50">
              {abuseLoading ? "Envoi..." : "Envoyer"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

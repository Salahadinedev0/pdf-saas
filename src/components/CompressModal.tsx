import React from 'react';
import { Minimize2, Download, Eye } from 'lucide-react';

interface CompressResult {
  jobId: string;
  originalSize: number;
  compressedSize: number;
  ratio: number;
  downloadUrl: string;
  levelApplied: 'light' | 'medium' | 'strong';
}

interface CompressModalProps {
  show: boolean;
  onClose: () => void;
  compressResult: CompressResult | null;
  compressFileName?: string;
}

export default function CompressModal({ show, onClose, compressResult, compressFileName }: CompressModalProps) {
  if (!show || !compressResult) return null;

  return (
    <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 z-50 font-mono text-xs uppercase overflow-y-auto" id="compress_preview_modal">
      <div className="bg-white dark:bg-[#1A1A19] border-4 border-[#141414] dark:border-[#F4F4F3] w-full max-w-2xl my-auto p-4 sm:p-6 shadow-[6px_6px_0px_0px_#141414] sm:shadow-[8px_8px_0px_0px_#141414] dark:shadow-[6px_6px_0px_0px_#F4F4F3] sm:dark:shadow-[8px_8px_0px_0px_#F4F4F3] text-center relative">
        
        <div className="flex items-center justify-between border-b-2 border-[#141414] dark:border-[#F4F4F3] pb-3 mb-4">
          <div className="flex items-center gap-2">
            <Minimize2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <h3 className="font-extrabold text-xs sm:text-sm text-neutral-950 dark:text-white text-left truncate">Aperçu & Comparatif de Compression PDF</h3>
          </div>
          <button onClick={onClose} className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white font-extrabold cursor-pointer border-2 border-transparent hover:border-[#141414] px-1 shrink-0" id="btn_close_compress_modal">[X]</button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center mb-6">
          <div className="p-3 bg-neutral-50 dark:bg-neutral-900 border-2 border-neutral-300 dark:border-neutral-700">
            <div className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider">Taille d'Origine</div>
            <div className="text-xs sm:text-sm md:text-base font-black text-neutral-800 dark:text-neutral-300 mt-1">
              {(compressResult.originalSize / (1024 * 1024)).toFixed(2)} MB
            </div>
          </div>
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border-2 border-emerald-600">
            <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold uppercase tracking-wider">Taille Optimisée</div>
            <div className="text-xs sm:text-sm md:text-base font-black text-emerald-600 dark:text-emerald-300 mt-1">
              {(compressResult.compressedSize / (1024 * 1024)).toFixed(2)} MB
            </div>
          </div>
          <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border-2 border-amber-500">
            <div className="text-[10px] text-amber-700 dark:text-amber-400 font-bold uppercase tracking-wider">Réduction</div>
            <div className="text-xs sm:text-sm md:text-base font-black text-amber-600 dark:text-neutral-300 mt-1">
              -{compressResult.ratio}%
            </div>
          </div>
        </div>

        <h4 className="text-[10px] font-black text-[#141414] dark:text-stone-300 mb-2 border-b pb-1 text-left uppercase">
          Aperçu de la Première Page du document
        </h4>
        
        <div className="bg-neutral-100 dark:bg-neutral-900 border-2 border-neutral-300 dark:border-neutral-700 p-2 sm:p-4 mb-6 flex flex-col items-center justify-center min-h-[160px] sm:min-h-[220px]">
          <div className="relative max-w-full">
            <img 
              src={`/api/jobs/${compressResult.jobId}/preview`} 
              alt="Aperçu première page" 
              referrerPolicy="no-referrer"
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              className="max-h-48 sm:max-h-64 md:max-h-80 w-auto max-w-full object-contain shadow-md mx-auto select-none"
              onError={(e) => {
                (e.target as HTMLImageElement).src = "https://placehold.co/400x500/eaeae9/141414?text=Aperçu+Non+Disponible";
              }}
            />
          </div>
          <p className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-3 font-semibold">
            Pour télécharger le PDF optimisé réel et complet ({(compressResult.compressedSize / (1024 * 1024)).toFixed(2)} MB), utilisez le bouton vert ci-dessous.
          </p>
          <a href={compressResult.downloadUrl} target="_blank" rel="noreferrer" className="mt-2 text-[10px] text-emerald-600 dark:text-emerald-400 hover:underline font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer" title="Consulter le document PDF dans un nouvel onglet">
            <Eye className="w-3.5 h-3.5" />
            Ouvrir l'intégralité du PDF dans un nouvel onglet
          </a>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-4 border-t-2 border-[#141414] dark:border-[#F4F4F3]">
          <button onClick={onClose} className="w-full sm:w-auto bg-neutral-100 dark:bg-neutral-800 dark:text-white hover:bg-neutral-200 text-[#141414] font-bold px-6 py-3 uppercase border-2 border-black cursor-pointer">
            Fermer l'Aperçu
          </button>
          <a id="btn_modal_download" href={compressResult.downloadUrl} download={`compressed_${compressFileName}`} className="w-full sm:w-auto bg-emerald-600 text-white font-bold px-8 py-3 uppercase border-2 border-black cursor-pointer hover:bg-emerald-700 flex items-center justify-center gap-2 shadow-[2px_2px_0px_0px_#141414]">
            <Download className="w-4 h-4" />
            Télécharger le PDF optimisé
          </a>
        </div>
      </div>
    </div>
  );
}

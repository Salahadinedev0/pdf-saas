import React from 'react';
import { Shield } from 'lucide-react';

interface CookieBannerProps {
  cookieConsent: boolean;
  handleAcceptCookies: () => void;
}

export default function CookieBanner({ cookieConsent, handleAcceptCookies }: CookieBannerProps) {
  if (cookieConsent) return null;

  return (
    <div className="fixed bottom-6 right-6 left-6 md:left-auto md:max-w-md bg-white dark:bg-[#1A1A19] border-4 border-[#141414] dark:border-[#F4F4F3] p-5 shadow-[6px_6px_0px_0px_#141414] dark:shadow-[6px_6px_0px_0px_#F4F4F3] z-50 animate-bounce" id="cookie_banner">
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-neutral-900 dark:text-stone-100" />
          <h4 className="font-mono font-extrabold text-xs uppercase text-[#141414] dark:text-[#F4F4F3]">Respect de votre vie privée</h4>
        </div>
        <p className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 leading-relaxed uppercase">
          Nous utilisons des cookies techniques nécessaires au fonctionnement et à l'analyse de sécurité de l'application (Sentry & Rate Limiting). Aucun cookie publicitaire.
        </p>
        <div className="flex gap-2.5 pt-1">
          <button onClick={handleAcceptCookies} className="flex-1 bg-[#141414] hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-[#141414] font-mono text-[10px] uppercase font-bold py-2 px-3 border-2 border-black cursor-pointer text-center">
            Tout Accepter
          </button>
          <button onClick={handleAcceptCookies} className="flex-1 bg-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800 border-2 border-[#141414] dark:border-[#F4F4F3] text-neutral-700 dark:text-neutral-300 font-mono text-[10px] uppercase py-2 px-3 cursor-pointer text-center">
            Refuser
          </button>
        </div>
      </div>
    </div>
  );
}

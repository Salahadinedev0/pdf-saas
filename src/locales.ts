import en from "./messages/en.json";
import fr from "./messages/fr.json";
import es from "./messages/es.json";
import de from "./messages/de.json";

export type Locale = 'en' | 'fr' | 'es' | 'de';

export interface TranslationDictionary {
  navbar: {
    landing: string;
    converter: string;
    pricing: string;
    about: string;
    nextjsCode: string;
    diagnostics: string;
  };
  landing: {
    heroTitle: string;
    heroSubtitle: string;
    startConverting: string;
    viewPricing: string;
    whyChooseUs: string;
    featureTitle1: string;
    featureDesc1: string;
    featureTitle2: string;
    featureDesc2: string;
    featureTitle3: string;
    featureDesc3: string;
    trustTitle: string;
    trustSubtitle: string;
  };
  converter: {
    title: string;
    subtitle: string;
    dropzoneTitle: string;
    dropzoneSubtitle: string;
    methodTitle: string;
    option1Title: string;
    option1Desc: string;
    option1Footer: string;
    option1Badge: string;
    option1TrialNote: string;
    option2Title: string;
    option2Desc: string;
    option2Footer: string;
    languagesTitle: string;
    languagesLabel: string;
    layoutRetention: string;
    layoutStructured: string;
    layoutFluid: string;
    layoutText: string;
    btnConvert: string;
    btnConverting: string;
    btnOcr: string;
    btnFormatting: string;
    btnCompleted: string;
    logsTitle: string;
    previewTitle: string;
    resultsTitle: string;
    btnDownload: string;
    languageDetected: string;
  };
  pricing: {
    title: string;
    subtitle: string;
    freeTitle: string;
    freePrice: string;
    freeDesc: string;
    freeFeatures: string[];
    proTitle: string;
    proPrice: string;
    proDesc: string;
    proFeatures: string[];
    entTitle: string;
    entPrice: string;
    entDesc: string;
    entFeatures: string[];
    ctaFree: string;
    ctaPro: string;
    ctaEnt: string;
    comparisonTitle: string;
    featureColumn: string;
    stdColumn: string;
    aiColumn: string;
  };
  about: {
    title: string;
    subtitle: string;
    missionTitle: string;
    missionText: string;
    techTitle: string;
    techText: string;
    privacyTitle: string;
    privacyText: string;
  };
  feedback: {
    title: string;
    subtitle: string;
    thankYou: string;
    starsLabel: string;
    placeholder: string;
    submit: string;
  };
}

// Map the raw JSON chunks to the exact record
export const rawTranslations: Record<Locale, TranslationDictionary> = {
  en: en as TranslationDictionary,
  fr: fr as TranslationDictionary,
  es: es as TranslationDictionary,
  de: de as TranslationDictionary,
};

// Compute dynamic translations
export const translations: Record<Locale, TranslationDictionary> = {
  en: en as TranslationDictionary,
  fr: fr as TranslationDictionary,
  es: es as TranslationDictionary,
  de: de as TranslationDictionary,
};

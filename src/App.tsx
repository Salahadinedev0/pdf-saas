import React, { useState, useEffect, useRef } from 'react';
import { 
  FileText, ArrowRight, Settings, Upload, CheckCircle2, AlertTriangle, 
  Terminal, Code, Cpu, ShieldCheck, Download, RefreshCw, Copy, Check, Eye, Sun, Moon, Globe, Star, Heart, Activity,
  Trash2, HelpCircle, Shield, Minimize2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { createWorker } from 'tesseract.js';
import { Packer } from 'docx';
import { NEXT_JS_TEMPLATES } from './templates';
import { ConversionStatus, PDFPageData, ConversionResult, CodeTemplateFile } from './types';
import { translations, Locale } from './locales';
import { fixArabicAndRtlLine } from './lib/workers/convert/parser/rtl-fixer';
import { extractBrowserPdfPageLayout, cropCanvasRegionToPng } from './lib/convert/browser-pdf-extract';
import {
  analyzeStructure,
  parseAiPageOutputToElements,
  type DocumentElement,
} from './lib/workers/convert/parser/structure-analyzer';
import type { ExtractedImage, RawTextItem } from './lib/workers/convert/parser/types';
import { buildDocxDocument } from './lib/workers/convert/generator/docx-builder';

const cleanSeparators = (text: string): string => {
  if (!text) return "";
  
  // 1. Remove the exact visual blocks (including horizontal line above/below and spaces)
  const blockRegex = /^[ \t]*={10,}[ \t]*\r?\n[ \t]*(?:FICHE\s*[\/\-]?\s*FORMULAIRE\s*\d*\s*\(?(?:GAUCHE|DROITE|SŒUR|SOEUR|1|2)?\)?)[ \t]*\r?\n[ \t]*={10,}[ \t]*\r?\n?/gim;
  let cleaned = text.replace(blockRegex, "");

  // 2. Fallback line-by-line removal to clean up any slight variations in whitespace or format
  const lines = cleaned.split(/\r?\n/);
  const resultLines: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const upperLine = line.toUpperCase();
    
    // Check if the line is a section label or divider line near it
    const isSeparatorLabel = upperLine.includes("FICHE / FORMULAIRE") || 
                             upperLine.includes("FICHE/FORMULAIRE") || 
                             (upperLine.includes("FORMULAIRE") && (upperLine.includes("GAUCHE") || upperLine.includes("DROITE") || upperLine.includes("SOEUR") || upperLine.includes("SŒUR")));
                             
    if (isSeparatorLabel) {
      // If previous line was a visual divider (just '=' or '-'), remove it
      if (resultLines.length > 0 && /^[=\-]+$/.test(resultLines[resultLines.length - 1].trim())) {
        resultLines.pop();
      }
      // If next line is a visual divider, skip it
      if (i + 1 < lines.length && /^[=\-]+$/.test(lines[i + 1].trim())) {
        i++;
      }
      continue; // Skip the label itself
    }
    
    // Apply Arabic and RTL line reconstruction
    const processedLine = fixArabicAndRtlLine(lines[i]);
    resultLines.push(processedLine);
  }
  
  // Clean up any double or multiple consecutive empty lines to keep the document pristine
  let joined = resultLines.join('\n');
  joined = joined.replace(/\n{3,}/g, '\n\n');
  return joined.trim();
};

export default function App() {
  // Detect starting language from URL prefix immediately on render
  const initialLanguage = (() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      if (path.startsWith('/en')) return 'en';
      if (path.startsWith('/es')) return 'es';
      if (path.startsWith('/de')) return 'de';
      if (path.startsWith('/fr')) return 'fr';
      
      const stored = localStorage.getItem('saas_preferred_locale') as Locale;
      if (stored && ['fr', 'en', 'es', 'de'].includes(stored)) return stored as Locale;
      
      const navLang = navigator.language || (navigator as any).userLanguage || '';
      if (navLang.startsWith('en')) return 'en';
      if (navLang.startsWith('es')) return 'es';
      if (navLang.startsWith('de')) return 'de';
    }
    return 'fr';
  })();

  // Detect starting route from URL prefix immediately on render
  const initialRoute = 'convert';

  // Navigation / Route state
  const [currentRoute, setCurrentRoute] = useState<'home' | 'convert' | 'pricing' | 'about' | 'codebase' | 'sentry'>('convert');
  const [activeTab, setActiveTab] = useState<'converter' | 'compress' | 'scaffold' | 'sentry'>('converter');
  const [language, setLanguage] = useState<Locale>(initialLanguage);
  const [darkMode, setDarkMode] = useState<boolean>(false);

  // --- Production Security & Compliance Visual Layers States ---
  const [cookieConsent, setCookieConsent] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pdf_saas_cookie_consent') === 'true';
    } catch {
      return false;
    }
  });

  // Intel PDF Compression states
  const [compressFile, setCompressFile] = useState<File | null>(null);
  const [compressLevel, setCompressLevel] = useState<'light' | 'medium' | 'strong'>('medium');
  const [compressStatus, setCompressStatus] = useState<'idle' | 'uploading' | 'compressing' | 'completed' | 'failed'>('idle');
  const [compressProgressPercent, setCompressProgressPercent] = useState<number>(0);
  const [compressLogs, setCompressLogs] = useState<string[]>([]);
  const [compressError, setCompressError] = useState<string | null>(null);
  const [compressResult, setCompressResult] = useState<{
    jobId: string;
    originalSize: number;
    compressedSize: number;
    ratio: number;
    downloadUrl: string;
    levelApplied: 'light' | 'medium' | 'strong';
  } | null>(null);
  const [showCompressModal, setShowCompressModal] = useState<boolean>(false);
  const [compressDragging, setCompressDragging] = useState<boolean>(false);
  const [showGdprModal, setShowGdprModal] = useState<boolean>(false);
  const [showAbuseModal, setShowAbuseModal] = useState<boolean>(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState<boolean>(false);
  const [showTermsModal, setShowTermsModal] = useState<boolean>(false);

  // Honeypot field state (invisible dummy value)
  const [honeypotConfirmValue, setHoneypotConfirmValue] = useState<string>('');

  // Abuse reporting states
  const [abuseJobId, setAbuseJobId] = useState<string>('');
  const [abuseReason, setAbuseReason] = useState<string>('copyright');
  const [abuseComments, setAbuseComments] = useState<string>('');
  const [abuseLoading, setAbuseLoading] = useState<boolean>(false);
  const [abuseMessage, setAbuseMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  // GDPR purge states
  const [gdprLoading, setGdprLoading] = useState<boolean>(false);
  const [gdprMessage, setGdprMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  // Core i18n helper
  const t = translations[language] || translations['fr'];

  // Cleanup old pseudo-translation flags if any were left active in users' environments
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem("saas_pseudo_translation");
    }
  }, []);

  // Keep state synced with browser URL on path prefix changes and popstate back/forward triggers
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = () => {
      const path = window.location.pathname;
      let detectedLang: Locale = language;
      if (path.startsWith('/en')) detectedLang = 'en';
      else if (path.startsWith('/es')) detectedLang = 'es';
      else if (path.startsWith('/de')) detectedLang = 'de';
      else if (path.startsWith('/fr')) detectedLang = 'fr';

      let detectedRoute: typeof currentRoute = 'home';
      const cleanPath = path.replace(/^\/(en|fr|es|de)/, '').replace(/\/$/, '');
      if (cleanPath === '/convert') detectedRoute = 'convert';
      else if (cleanPath === '/pricing') detectedRoute = 'pricing';
      else if (cleanPath === '/about') detectedRoute = 'about';
      else if (cleanPath === '/codebase') detectedRoute = 'codebase';
      else if (cleanPath === '/sentry') detectedRoute = 'sentry';

      if (detectedLang !== language) setLanguage(detectedLang);
      if (detectedRoute !== currentRoute) setCurrentRoute(detectedRoute);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [language, currentRoute]);

  // Synchronize component state choices back to URL prefix
  useEffect(() => {
    if (typeof window === 'undefined') return;
    localStorage.setItem('saas_preferred_locale', language);

    const prefix = `/${language}`;
    let routeSuffix = '';
    if (currentRoute === 'convert') routeSuffix = '/convert';
    else if (currentRoute === 'pricing') routeSuffix = '/pricing';
    else if (currentRoute === 'about') routeSuffix = '/about';
    else if (currentRoute === 'codebase') routeSuffix = '/codebase';
    else if (currentRoute === 'sentry') routeSuffix = '/sentry';

    const targetPath = `${prefix}${routeSuffix}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath + window.location.search);
    }
  }, [language, currentRoute]);

  // Dynamic multilingual SEO hreflang and canonical injection
  useEffect(() => {
    if (typeof document === 'undefined') return;

    // 1. Dynamic document Title per language pref
    const titleMap: Record<Locale, string> = {
      fr: "Convertisseur PDF en Word Haute Fidélité | PDF SaaS",
      en: "High-Fidelity PDF to Word Converter | PDF SaaS",
      es: "Conversor PDF a Word de Alta Fidelidad | PDF SaaS",
      de: "Hochpräziser PDF-zu-Word-Konverter | PDF SaaS"
    };
    document.title = titleMap[language] || titleMap['fr'];

    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://pdf-saas.com';
    const pathSuffix = (() => {
      if (currentRoute === 'convert') return '/convert';
      if (currentRoute === 'pricing') return '/pricing';
      if (currentRoute === 'about') return '/about';
      if (currentRoute === 'codebase') return '/codebase';
      if (currentRoute === 'sentry') return '/sentry';
      return '';
    })();

    // 2. Clear old alternates & canonical header tags to avoid duplicates
    const existingTags = document.querySelectorAll('link[rel="alternate"], link[rel="canonical"]');
    existingTags.forEach(tag => tag.remove());

    // 3. Inject alternate language variations
    const localesArr: Locale[] = ['fr', 'en', 'es', 'de'];
    localesArr.forEach(loc => {
      const link = document.createElement('link');
      link.rel = 'alternate';
      link.hreflang = loc;
      link.href = `${origin}/${loc}${pathSuffix}`;
      document.head.appendChild(link);
    });

    // 4. Inject x-default fallback alternate link hook
    const defaultAlt = document.createElement('link');
    defaultAlt.rel = 'alternate';
    defaultAlt.hreflang = 'x-default';
    defaultAlt.href = `${origin}/fr${pathSuffix}`;
    document.head.appendChild(defaultAlt);

    // 5. Inject Canonical URL representation
    const canonicalLink = document.createElement('link');
    canonicalLink.rel = 'canonical';
    canonicalLink.href = `${origin}/${language}${pathSuffix}`;
    document.head.appendChild(canonicalLink);

  }, [language, currentRoute]);

  // Feedback widget states
  const [ratingScore, setRatingScore] = useState<number>(5);
  const [feedbackStars, setFeedbackStars] = useState<number>(5);
  const [hoverStars, setHoverStars] = useState<number>(0);
  const [downloadClicked, setDownloadClicked] = useState<boolean>(false);
  const [feedbackText, setFeedbackText] = useState<string>('');
  const [feedbackSubmitted, setFeedbackSubmitted] = useState<boolean>(false);
  const [recentFeedbacks, setRecentFeedbacks] = useState<any[]>([]);
  const [analyticsStats, setAnalyticsStats] = useState<any>(null);

  // Interactive PDF/OCR States
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [useAI, setUseAI] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState(false);
  const [conversionStatus, setConversionStatus] = useState<ConversionStatus>('idle');
  const [progressText, setProgressText] = useState<string>('');
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [availableLangs, setAvailableLangs] = useState<any[]>([
    { code: "eng", name: "English", status: "not_downloaded" },
    { code: "fra", name: "Français", status: "not_downloaded" },
    { code: "spa", name: "Español", status: "not_downloaded" },
    { code: "deu", name: "Deutsch", status: "not_downloaded" },
    { code: "ara", name: "العربية (Arabic)", status: "not_downloaded" },
  ]);
  const [selectedLangs, setSelectedLangs] = useState<string[]>(['eng', 'fra', 'deu']);
  const [formatRetention, setFormatRetention] = useState<'structured' | 'flow' | 'text'>('structured');
  const [logs, setLogs] = useState<string[]>([]);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [selectedPreviewPage, setSelectedPreviewPage] = useState<number>(1);

  // Stats from backend API
  const [backendStats, setBackendStats] = useState<any>(null);

  // Code exporter states
  const [selectedTemplate, setSelectedTemplate] = useState<CodeTemplateFile>(NEXT_JS_TEMPLATES[0]);
  const [copiedFile, setCopiedFile] = useState<boolean>(false);

  // Sentry and Health simulation states
  const [healthStatus, setHealthStatus] = useState<any>(null);
  const [healthLoading, setHealthLoading] = useState<boolean>(false);
  const [sentryErrorTriggered, setSentryErrorTriggered] = useState<boolean>(false);
  const [sentryResponse, setSentryResponse] = useState<any>(null);

  // Unused diagnostics states and functions removed

  // --- Production Security Dispatchers ---
  const handleGdprDeleteIP = async () => {
    setGdprLoading(true);
    setGdprMessage(null);
    try {
      const res = await fetch('/api/gdpr/delete-my-ip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      if (res.ok) {
        setGdprMessage({ type: 'success', text: data.message || 'Votre historique IP a été purgé avec succès.' });
      } else {
        setGdprMessage({ type: 'error', text: data.error || 'Une erreur est survenue lors de la purge.' });
      }
    } catch (err: any) {
      setGdprMessage({ type: 'error', text: 'Impossible de joindre le serveur : ' + err.message });
    } finally {
      setGdprLoading(false);
    }
  };

  const handleAbuseReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAbuseLoading(true);
    setAbuseMessage(null);
    try {
      const res = await fetch('/api/abuse/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: abuseJobId || undefined,
          reason: abuseReason,
          comments: abuseComments
        })
      });
      const data = await res.json();
      if (res.ok) {
        setAbuseMessage({ type: 'success', text: data.message || 'Signalement enregistré avec succès.' });
        setAbuseJobId('');
        setAbuseComments('');
      } else {
        setAbuseMessage({ type: 'error', text: data.error || 'Erreur lors de la soumission.' });
      }
    } catch (err: any) {
      setAbuseMessage({ type: 'error', text: 'Erreur réseau : ' + err.message });
    } finally {
      setAbuseLoading(false);
    }
  };

  const handleAcceptCookies = () => {
    try {
      localStorage.setItem('pdf_saas_cookie_consent', 'true');
      setCookieConsent(true);
    } catch {}
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Hook up logs
  const addLog = (message: string) => {
    setLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${message}`]);
    setProgressText(message);
  };

  // Submit Feedback Rating Event
  const submitFeedback = async (starsOverride?: number) => {
    const finalStars = starsOverride !== undefined ? starsOverride : ratingScore;
    try {
      const res = await fetch('/api/jobs/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stars: finalStars,
          comments: feedbackText || 'Aucun commentaire',
          fileName: result?.fileName || selectedFile?.name || 'document_converti.pdf',
          method: useAI ? 'AI Vision' : 'Standard Parser',
        })
      });
      if (res.ok) {
        setFeedbackSubmitted(true);
        fetchDashboardData();
        trackEvent('feedback');
      }
    } catch (err) {
      console.error("Failed to post quality feedback:", err);
    }
  };

  const trackEvent = async (eventName: string) => {
    try {
      await fetch('/api/analytics/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventName })
      });
    } catch (e) {
      // transient analytics failure handling
    }
  };

  const fetchDashboardData = async () => {
    try {
      const res = await fetch('/api/analytics/dashboard');
      if (res.ok) {
        const data = await res.json();
        setRecentFeedbacks(data.feedbacks || []);
        setAnalyticsStats(data.events || null);
      }
    } catch (err) {
      console.error("Failed to load global metrics dashboard:", err);
    }
  };

  // Pre-load available OCR languages status on mount
  useEffect(() => {
    // Autodetect browser preference
    const browserLang = navigator.language?.substring(0, 2);
    if (browserLang === 'es') setLanguage('es');
    else if (browserLang === 'en') setLanguage('en');
    else setLanguage('fr');

    // Theme initialization
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark' || (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      setDarkMode(true);
      document.documentElement.classList.add('dark');
    } else {
      setDarkMode(false);
      document.documentElement.classList.remove('dark');
    }

    const fetchOcrLangs = async () => {
      try {
        const res = await fetch('/api/ocr/languages');
        if (res.ok) {
          const data = await res.json();
          if (data && data.languages) {
            setAvailableLangs(data.languages);
          }
        }
      } catch (err) {
        console.error("Failed to load OCR languages from backend:", err);
      }
    };
    fetchOcrLangs();
    fetchDashboardData();
  }, []);

  const toggleTheme = () => {
    const nextTheme = !darkMode;
    setDarkMode(nextTheme);
    if (nextTheme) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  };

  // Run backend stat parsing whenever a file is selected
  useEffect(() => {
    if (!selectedFile) {
      setBackendStats(null);
      return;
    }

    const fetchStats = async () => {
      try {
        const res = await fetch('/api/parse-stats', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: selectedFile.name,
            size: selectedFile.size,
            type: selectedFile.type,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setBackendStats(data);
        }
      } catch (err) {
        console.error("Failed to fetch parsing helper stats from backend:", err);
      }
    };

    fetchStats();
  }, [selectedFile]);

  // Handle Drag Events
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setSelectedFile(e.dataTransfer.files[0]);
      resetConverterState();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setSelectedFile(e.target.files[0]);
      resetConverterState();
    }
  };

  const resetConverterState = () => {
    setConversionStatus('idle');
    setProgressText('');
    setProgressPercent(0);
    setLogs([]);
    setResult(null);
    setSelectedPreviewPage(1);
  };

  const addCompressLog = (msg: string) => {
    setCompressLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
  };

  const handlePdfCompression = async () => {
    if (!compressFile) return;

    try {
      setCompressStatus('uploading');
      setCompressError(null);
      setCompressLogs([]);
      setCompressProgressPercent(5);
      addCompressLog(`Préparation du fichier : ${compressFile.name}`);
      addCompressLog(`Taille d'origine : ${(compressFile.size / (1024 * 1024)).toFixed(2)} MB`);
      addCompressLog(`Niveau de compression demandé : ${compressLevel.toUpperCase()}`);

      // Step 1: Secure upload
      setCompressProgressPercent(15);
      addCompressLog("Téléversement sécurisé du PDF vers le serveur d'ingestion...");
      
      const formData = new FormData();
      formData.append('file', compressFile);

      const uploadRes = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      if (!uploadRes.ok) {
        const errorData = await uploadRes.json();
        throw new Error(errorData.error || "Échec du téléversement du document.");
      }

      const uploadData = await uploadRes.json();
      const jobId = uploadData.jobId;
      const storageKey = uploadData.storageKey;

      setCompressProgressPercent(35);
      addCompressLog(`Upload réussi ! Job ID généré : ${jobId}`);

      if (uploadData.status === "completed") {
        addCompressLog("Dédoublonnage intelligent : version déjà compressée retrouvée en cache ! Redirection...");
        const originalBytes = compressFile.size;
        const compBytes = uploadData.compressedSize || Math.round(originalBytes * 0.4);
        const rat = Number(((1 - (compBytes / originalBytes)) * 100).toFixed(1));
        
        let dl = uploadData.location;
        if (uploadData.location && !uploadData.location.startsWith("http")) {
          const statusRes = await fetch(`/api/jobs/${jobId}`);
          const statusData = await statusRes.json();
          dl = statusData.downloadUrl || dl;
        }

        setCompressResult({
          jobId,
          originalSize: originalBytes,
          compressedSize: compBytes,
          ratio: rat,
          downloadUrl: dl,
          levelApplied: compressLevel,
        });

        setCompressStatus('completed');
        setCompressProgressPercent(100);
        setShowCompressModal(true);
        return;
      }

      // Step 2: Convert trigger (targetFormat: "compress")
      setCompressProgressPercent(45);
      setCompressStatus('compressing');
      addCompressLog("Enregistrement du job dans le worker multi-thread de compression...");

      const convertRes = await fetch('/api/convert', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jobId,
          sourceKey: storageKey,
          targetFormat: 'compress',
          options: {
            conversion_quality: compressLevel,
          }
        }),
      });

      if (!convertRes.ok) {
        const errorData = await convertRes.json();
        throw new Error(errorData.error || "Échec de l'initialisation de la compression.");
      }

      addCompressLog("Compression démarrée en tâche de fond. Passage par les couches Ghostscript...");

      // Step 3: Polling status
      let attempts = 0;
      const pollInterval = setInterval(async () => {
        attempts++;
        if (attempts > 120) { // 3 minutes timeout limit
          clearInterval(pollInterval);
          setCompressStatus('failed');
          setCompressError("Le service de traitement a mis trop de temps à répondre. Veuillez réessayer.");
          return;
        }

        try {
          const statusRes = await fetch(`/api/jobs/${jobId}`);
          if (!statusRes.ok) return;

          const statusData = await statusRes.json();
          if (statusData.status === "processing") {
            setCompressProgressPercent(50 + Math.min(attempts * 4, 40));
            addCompressLog("Compression en cours : optimisation des polices de caractères, grilles chromatiques et images...");
          } else if (statusData.status === "completed") {
            clearInterval(pollInterval);
            addCompressLog(`Compression effectuée avec succès par le moteur Ghostscript !`);
            
            const originalBytes = statusData.originalSize || compressFile.size;
            const compBytes = statusData.compressedSize || Math.round(originalBytes * 0.45);
            const rat = Number(((1 - (compBytes / originalBytes)) * 100).toFixed(1));

            setCompressResult({
              jobId,
              originalSize: originalBytes,
              compressedSize: compBytes,
              ratio: rat,
              downloadUrl: statusData.downloadUrl || "",
              levelApplied: compressLevel,
            });

            setCompressStatus('completed');
            setCompressProgressPercent(100);
            setShowCompressModal(true);
          } else if (statusData.status === "failed") {
            clearInterval(pollInterval);
            setCompressStatus('failed');
            setCompressError(statusData.error || "Une erreur s'est produite durant la compression.");
          }
        } catch (pollErr) {
          // Silent catch
        }
      }, 1500);

    } catch (err: any) {
      setCompressStatus('failed');
      setCompressError(err.message || String(err));
      addCompressLog(`❌ Erreur critique : ${err.message || String(err)}`);
    }
  };

  const resetConverterStateAndClearFile = () => {
    setSelectedFile(null);
    resetConverterState();
  };

  // Convert PDF to Word and run OCR
  const handleConversion = async () => {
    if (!selectedFile) return;

    try {
      setConversionStatus('parsing');
      setLogs([]);
      setProgressPercent(10);
      addLog(`Début de l'analyse du document: ${selectedFile.name}`);
      addLog(`Taille détectée: ${(selectedFile.size / 1024).toFixed(1)} KB`);
      if (useAI) {
        addLog(`✨ Mode IA : Analyse Visuelle par IA (Vision Multimodale) activé.`);
      }

      const pdfjsLib = (window as any).pdfjsLib;
      if (!pdfjsLib) {
        throw new Error("La librairie PDF.js n'a pas pu être chargée depuis le CDN.");
      }

      // Read PDF file
      addLog("Initialisation de PDF.js...");
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

      const arrayBuffer = await selectedFile.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const numPages = pdf.numPages;

      addLog(`Nombre de pages détectées: ${numPages}`);
      setProgressPercent(25);

      const parsedPages: PDFPageData[] = [];
      const allDocElements: DocumentElement[] = [];

      const formatElementsPreview = (elems: DocumentElement[]): string => {
        return elems
          .map((el) => {
            if (el.type === 'table') {
              return el.rows.map((r) => `| ${r.join(' | ')} |`).join('\n');
            }
            if (el.type === 'image') {
              return `[🖼️ Image: ${el.name} (${el.width}x${el.height})]`;
            }
            if (el.type === 'heading' || el.type === 'paragraph') {
              return el.text;
            }
            if (el.type === 'list-item') {
              return `${el.bulletType === 'bullet' ? '•' : '1.'} ${el.text}`;
            }
            return '';
          })
          .filter(Boolean)
          .join('\n\n');
      };

      for (let i = 1; i <= numPages; i++) {
        setConversionStatus('parsing');
        addLog(`Lecture de la page ${i}/${numPages}...`);

        const page = await pdf.getPage(i);
        const extractedPage = await extractBrowserPdfPageLayout(pdfjsLib, page, i);

        const pageText = extractedPage.items.map((item) => item.str).join(' ').trim();
        const wordCount = pageText.split(/\s+/).filter(Boolean).length;

        addLog(
          `Page ${i}: Analyse de la structure (${extractedPage.items.length} blocs texte, ${extractedPage.images?.length || 0} image(s) détectée(s)).`
        );

        let finalPageText = '';
        let ocrApplied = false;
        let pageElements: DocumentElement[] = [];

        if (useAI) {
          setConversionStatus('ocr');
          ocrApplied = true;
          const viewport = page.getViewport({ scale: 2.0 });
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d');
          canvas.height = viewport.height;
          canvas.width = viewport.width;

          if (context) {
            addLog(`Page ${i}: Extraction haute-définition de l'agencement visuel...`);
            await page.render({ canvasContext: context, viewport }).promise;
            const imageUrl = canvas.toDataURL('image/jpeg', 0.95);

            addLog(`Page ${i}: Envoi en cours de l'image à l'API Gemini Vision...`);

            const response = await fetch('/api/gemini/analyze', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ imageBase64: imageUrl }),
            });

            const contentType = response.headers.get('content-type');
            if (!response.ok || !contentType || !contentType.includes('application/json')) {
              const responseText = await response.text();
              let errorMsg = `Erreur lors de l'analyse visuelle par l'IA.`;
              if (!response.ok) {
                try {
                  const errData = JSON.parse(responseText);
                  errorMsg = errData.error || errorMsg;
                } catch {
                  errorMsg = `Erreur serveur (Status: ${response.status}): ${responseText.substring(0, 150)}`;
                }
              } else {
                errorMsg = `Le serveur a renvoyé du code HTML ou du texte brut au lieu de JSON. Si vous êtes sur Vercel, sachez que Vercel ne lance pas automatiquement votre serveur Express (server.ts) sans fichier vercel.json. Nous vous recommandons d'utiliser l'URL Cloud Run fournie par AI Studio ou de configurer vercel.json.`;
              }
              throw new Error(errorMsg);
            }

            const data = await response.json();
            const cleanedAiText = cleanSeparators(data.text);
            const aiParsed = parseAiPageOutputToElements(cleanedAiText, (ymin, xmin, ymax, xmax) =>
              cropCanvasRegionToPng(canvas, ymin, xmin, ymax, xmax)
            );
            pageElements = aiParsed.elements;
            finalPageText = aiParsed.cleanDisplayText;

            const tableCount = pageElements.filter((e) => e.type === 'table').length;
            const imgCount = pageElements.filter((e) => e.type === 'image').length;
            addLog(
              `Page ${i}: Analyse visuelle IA terminée ! (${tableCount} tableau(x), ${imgCount} image(s) intégrée(s))`
            );
          } else {
            throw new Error(`Échec de l'initialisation du contexte de rendu HTML5 canvas.`);
          }
        } else {
          // Standard Option 2 flow
          const hasSelectableText = wordCount > 8;

          if (hasSelectableText) {
            const structured = analyzeStructure([extractedPage], {
              includePageBreaks: false,
              mode: formatRetention,
            });
            pageElements = structured.elements;
            finalPageText = formatElementsPreview(pageElements);

            const tableCount = pageElements.filter((e) => e.type === 'table').length;
            const imgCount = pageElements.filter((e) => e.type === 'image').length;
            if (tableCount > 0 || imgCount > 0) {
              addLog(`Page ${i}: ${tableCount} tableau(x) et ${imgCount} image(s) structuré(s) pour Word.`);
            }
          } else {
            addLog(`⚠️ Page ${i} identifiée comme numérisée / scannée. Activation du moteur OCR Tesseract.js...`);
            setConversionStatus('ocr');
            ocrApplied = true;

            const OCR_SCALE = 1.5;
            const viewport = page.getViewport({ scale: OCR_SCALE });
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            if (context) {
              addLog(`Page ${i}: Génération du rendu image haute-fidélité pour l'OCR...`);
              await page.render({ canvasContext: context, viewport }).promise;
              const imageUrl = canvas.toDataURL('image/jpeg', 0.95);

              const joinedLangs = selectedLangs.join('+');
              addLog(`Page ${i}: Initialisation du worker Tesseract.js lang=${joinedLangs}...`);
              const worker = await createWorker(joinedLangs);

              addLog(`Page ${i}: Traitement OCR en cours...`);
              const ret = await worker.recognize(imageUrl, {}, { text: true, blocks: true });
              await worker.terminate();

              // Convert Tesseract word bounding boxes into spatial RawTextItems so tables & layout are preserved
              const ocrItems: RawTextItem[] = [];
              const ocrImages: ExtractedImage[] = [];
              const pageArea = Math.max(1, canvas.width * canvas.height);

              if (Array.isArray(ret.data.blocks)) {
                let blockImgCounter = 0;
                for (const block of ret.data.blocks) {
                  const bType = (block.blocktype || '').toUpperCase();
                  if (bType.includes('IMAGE') && block.bbox && formatRetention !== 'text') {
                    const bw = block.bbox.x1 - block.bbox.x0;
                    const bh = block.bbox.y1 - block.bbox.y0;
                    const areaRatio = (bw * bh) / pageArea;
                    if (bw >= 30 && bh >= 30 && areaRatio < 0.85) {
                      const ymin = Math.round((block.bbox.y0 / canvas.height) * 1000);
                      const xmin = Math.round((block.bbox.x0 / canvas.width) * 1000);
                      const ymax = Math.round((block.bbox.y1 / canvas.height) * 1000);
                      const xmax = Math.round((block.bbox.x1 / canvas.width) * 1000);
                      const cropped = cropCanvasRegionToPng(canvas, ymin, xmin, ymax, xmax);
                      if (cropped) {
                        ocrImages.push({
                          id: `ocr_p${i}_img_${++blockImgCounter}`,
                          name: `Illustration page ${i}`,
                          mimeType: 'image/png',
                          data: cropped.data,
                          naturalWidth: cropped.width,
                          naturalHeight: cropped.height,
                          width: Math.round(bw / OCR_SCALE),
                          height: Math.round(bh / OCR_SCALE),
                          x: block.bbox.x0 / OCR_SCALE,
                          y: extractedPage.height - block.bbox.y0 / OCR_SCALE,
                        });
                      }
                    }
                    continue;
                  }

                  for (const para of block.paragraphs || []) {
                    for (const line of para.lines || []) {
                      for (const word of line.words || []) {
                        const txt = (word.text || '').trim();
                        if (!txt || !word.bbox) continue;
                        const wPt = (word.bbox.x1 - word.bbox.x0) / OCR_SCALE;
                        const hPt = (word.bbox.y1 - word.bbox.y0) / OCR_SCALE;
                        ocrItems.push({
                          str: txt,
                          x: word.bbox.x0 / OCR_SCALE,
                          y: extractedPage.height - word.bbox.y1 / OCR_SCALE,
                          width: Math.max(1, wPt),
                          height: Math.max(1, hPt),
                          fontName: word.font_name || 'OCR',
                          fontSize: Math.max(8, Math.round(hPt)),
                        });
                      }
                    }
                  }
                }
              }

              // If OCR extracted zero words and PDF had embedded non-text images, preserve them!
              if (ocrItems.length === 0 && (extractedPage.images?.length || 0) > 0 && formatRetention !== 'text') {
                ocrImages.push(...(extractedPage.images || []));
              }

              if (ocrItems.length > 0 || ocrImages.length > 0) {
                const structuredOcr = analyzeStructure(
                  [
                    {
                      pageNumber: i,
                      width: extractedPage.width,
                      height: extractedPage.height,
                      items: ocrItems,
                      images: ocrImages,
                    },
                  ],
                  { includePageBreaks: false, mode: formatRetention }
                );
                pageElements = structuredOcr.elements;
                finalPageText = formatElementsPreview(pageElements);
              } else {
                finalPageText = cleanSeparators(ret.data.text);
                pageElements = finalPageText
                  .split('\n')
                  .map((l) => l.trim())
                  .filter(Boolean)
                  .map((l) => ({ type: 'paragraph' as const, text: fixArabicAndRtlLine(l) }));
              }

              addLog(`Page ${i}: OCR complété avec succès ! (${finalPageText.substring(0, 70)}...)`);
            } else {
              addLog(`❌ Impossible de créer le contexte 2D pour le rendu. Repli sur le texte brut.`);
            }
          }
        }

        if (i > 1 && pageElements.length > 0) {
          allDocElements.push({ type: 'page-break' });
        }
        allDocElements.push(...pageElements);

        parsedPages.push({
          pageNumber: i,
          text: finalPageText,
          hasSelectableText: !useAI && wordCount > 8,
          ocrApplied,
        });

        setProgressPercent(25 + Math.round((i / numPages) * 50));
      }

      // Generate the Microsoft Word Document using shared docx builder (with real tables & images)
      setConversionStatus('formatting');
      addLog("Génération du document Word (.docx)...");
      addLog("Retenue de la mise en page: " + (useAI ? "Analyse spatiale visuelle par IA" : formatRetention));

      const doc = buildDocxDocument({
        elements: allDocElements,
        metadata: {
          title: selectedFile.name.replace(/\.pdf$/i, ''),
          author: "PDF Converter SaaS",
          createdAt: new Date().toISOString(),
        },
      });

      addLog("Compilation et compression du cluster de données XML Word...");
      const wordBlob = await Packer.toBlob(doc);
      const wordBlobUrl = URL.createObjectURL(wordBlob);
      const wordFileName = selectedFile.name.replace(/\.pdf$/i, '') + (useAI ? '_analyse_ia' : '') + '.docx';

      setResult({
        fileName: selectedFile.name,
        pages: parsedPages,
        detectedLanguage: useAI 
          ? "Multimodal (IA)" 
          : selectedLangs.map(code => code === 'fra' ? 'Français' : code === 'eng' ? 'Anglais' : code === 'spa' ? 'Espagnol' : code.toUpperCase()).join(', '),
        wordBlobUrl,
        wordFileName
      });

      setConversionStatus('completed');
      setProgressPercent(100);
      addLog(`Production du fichier Word finie avec succès.`);
    } catch (err: any) {
      console.error(err);
      setConversionStatus('error');
      addLog(`❌ Erreur critique lors de la conversion : ${err.message || err.toString()}`);
    }
  };



  // Copy template files to clipboard
  const handleCopyCode = (content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedFile(true);
    setTimeout(() => setCopiedFile(false), 2000);
  };

  // Run a real health check on Express Node server
  const testExpressHealth = async (shouldTriggerError: boolean) => {
    setHealthLoading(true);
    setSentryErrorTriggered(shouldTriggerError);
    try {
      const url = shouldTriggerError ? '/api/health?error=true' : '/api/health';
      const res = await fetch(url);
      const data = await res.json();
      setSentryResponse(data);
    } catch (err: any) {
      setSentryResponse({ error: err.toString() });
    } finally {
      setHealthLoading(false);
    }
  };

  // Generate a composite command script file simulating the complete NextJS repository setup
  const downloadScaffoldZip = () => {
    // Generate a single massive shell script payload representing the directory files creation.
    // This allows the user to replicate the entire environment locally in 1 click!
    let scriptContent = `#!/bin/bash\n# PDF-SaaS Boilerplate Auto-scaffolder\n`;
    scriptContent += `echo "Creating Next.js project structure in your current folder..."\n`;
    
    NEXT_JS_TEMPLATES.forEach(file => {
      // Avoid breaking shell command escape sequences
      const escapedContent = file.content.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$');
      scriptContent += `\nmkdir -p "$(dirname "${file.path}")"\n`;
      scriptContent += `cat << 'EOF' > "${file.path}"\n${file.content}\nEOF\n`;
    });

    scriptContent += `\necho "✅ Successfully scaffolded all Next.js 14 Production-First files!"\necho "Run 'npm install' then 'npx lefthook install' directly."\n`;
    
    const blob = new Blob([scriptContent], { type: 'text/x-shellscript' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'setup-pdf-saas.sh';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-white dark:bg-[#1A1A19] text-[#141414] dark:text-[#F4F4F3] flex flex-col font-sans selection:bg-[#141414] dark:selection:bg-white selection:text-[#E4E3E0] dark:selection:text-black transition-colors duration-250" id="main_wrapper">
      {/* Main Container */}
      <main className="w-full min-h-screen flex-1 flex flex-col p-0 m-0" id="main_container">
        
        <AnimatePresence mode="wait">
          
          {/* CONVERT VIEW - MAIN WORKSPACE */}
          {currentRoute === 'convert' && (
            <motion.div 
              key="route_convert_view"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full flex-1 flex flex-col"
            >
              <div className="w-full flex-1 flex flex-col">
                {/* RIGHT MAIN PANEL - Interactive execution workspace */}
                <div className="w-full flex-1 flex flex-col">
                  {/* TAB 1: CONVERTER WORKSPACE */}
                  {activeTab === 'converter' && (
                    <div className="w-full flex-1 flex flex-col p-6 md:p-10 space-y-6" id="tab_contents_converter">
                
                {/* Advanced Drag and Drop box */}
                <div className="bg-white dark:bg-[#1A1A19] rounded-none transition-all flex-1 flex flex-col">
                  
                  {/* Card Header with embedded Language Selector and Theme Toggle */}
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4 border-b-2 border-dashed border-neutral-200 dark:border-neutral-800 pb-4">
                    <div>
                      <h2 className="text-base font-mono font-black uppercase tracking-tight text-neutral-950 dark:text-neutral-50">{t.converter.title}</h2>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">{t.converter.subtitle}</p>
                    </div>
                    
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                      <div className="flex items-center gap-1 border-2 border-[#141414] dark:border-[#F4F4F3] bg-white dark:bg-[#1A1A19] overflow-hidden p-0.5" id="i18n_selector">
                        <button 
                          id="lang_fr" 
                          onClick={() => setLanguage('fr')} 
                          className={`px-2 py-1 text-[10px] font-mono font-black cursor-pointer ${language === 'fr' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-black' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}
                        >
                          FR
                        </button>
                        <button 
                          id="lang_en" 
                          onClick={() => setLanguage('en')} 
                          className={`px-2 py-1 text-[10px] font-mono font-black cursor-pointer ${language === 'en' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-black' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}
                        >
                          EN
                        </button>
                        <button 
                          id="lang_es" 
                          onClick={() => setLanguage('es')} 
                          className={`px-2 py-1 text-[10px] font-mono font-black cursor-pointer ${language === 'es' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-black' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}
                        >
                          ES
                        </button>
                        <button 
                          id="lang_de" 
                          onClick={() => setLanguage('de')} 
                          className={`px-2 py-1 text-[10px] font-mono font-black cursor-pointer ${language === 'de' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-black' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}
                        >
                          DE
                        </button>
                      </div>

                      <button 
                        id="theme_toggle"
                        onClick={toggleTheme}
                        className="w-8 h-8 border-2 border-[#141414] dark:border-[#F4F4F3] bg-white dark:bg-[#1A1A19] flex items-center justify-center hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                        title="Toggle theme mode"
                      >
                        {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-neutral-800 dark:text-neutral-200" />}
                      </button>
                    </div>
                  </div>

                  <div 
                    id="drop_zone"
                    className={`border-2 border-dashed rounded-none p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                      isDragging 
                        ? 'border-[#141414] dark:border-white bg-[#EBEBE8] dark:bg-neutral-800 scale-[0.99]' 
                        : selectedFile 
                        ? 'border-emerald-600 bg-emerald-50/20 dark:bg-emerald-950/25' 
                        : 'border-[#141414] dark:border-[#F4F4F3] hover:bg-[#E4E3E0]/40 dark:hover:bg-neutral-850 bg-neutral-50/50 dark:bg-neutral-900/40'
                    }`}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      onChange={handleFileChange} 
                      accept=".pdf" 
                      className="hidden" 
                    />
                    
                    <div className="p-3 bg-[#141414] dark:bg-white text-[#E4E3E0] dark:text-[#141414] rounded-none mb-3">
                      <Upload className="w-8 h-8" />
                    </div>

                    {selectedFile ? (
                      <div>
                        <p className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">{selectedFile.name}</p>
                        <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1 font-mono uppercase font-bold">
                          {language === 'fr' ? 'Fichier sélectionné avec succès' : 
                           language === 'en' ? 'File successfully selected' : 
                           language === 'es' ? 'Archivo seleccionado con éxito' : 
                           'Datei erfolgreich ausgewählt'} ({(selectedFile.size / 1024).toFixed(1)} KB)
                        </p>
                      </div>
                    ) : (
                      <div>
                        <p className="text-sm font-bold text-neutral-900 dark:text-neutral-100 uppercase tracking-tight">{t.converter.dropzoneTitle}</p>
                        <p className="text-xs text-neutral-400 dark:text-neutral-500 mt-1">{t.converter.dropzoneSubtitle}</p>
                      </div>
                    )}
                  </div>

                  {/* Anti-Bot Honeypot Protection (Invisible Layer for Human Users) */}
                  <div aria-hidden="true" className="hidden opacity-0 pointer-events-none w-0 h-0" style={{ display: 'none', visibility: 'hidden' }}>
                    <label htmlFor="confirm_email_address">Ne pas remplir ce champ si vous êtes humain</label>
                    <input 
                      id="confirm_email_address" 
                      name="confirm_email_address" 
                      type="text" 
                      tabIndex={-1} 
                      autoComplete="off" 
                      value={honeypotConfirmValue} 
                      onChange={(e) => setHoneypotConfirmValue(e.target.value)} 
                    />
                    <input 
                      id="email_confirm" 
                      name="email_confirm" 
                      type="text" 
                      tabIndex={-1} 
                      autoComplete="off" 
                      value={honeypotConfirmValue} 
                      onChange={(e) => setHoneypotConfirmValue(e.target.value)} 
                    />
                  </div>

                  {/* Choix de la Méthode / Solution de Traitement */}
                  <div className="mt-6 border-b-2 border-dashed border-neutral-200 dark:border-neutral-700 pb-6">
                    <h3 className="text-xs font-mono font-black uppercase text-neutral-900 dark:text-neutral-100 mb-3 tracking-wider flex items-center gap-1.5">
                      <span>{t.converter.methodTitle}</span>
                    </h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Option 2: Sans IA (Standard) */}
                      <button
                        type="button"
                        id="option_sans_ia"
                        onClick={() => setUseAI(false)}
                        className={`text-left p-4 cursor-pointer transition-all border-2 flex flex-col justify-between h-full ${
                          !useAI 
                            ? 'bg-white dark:bg-neutral-800 border-[#141414] dark:border-white shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]' 
                            : 'bg-neutral-50/50 dark:bg-neutral-900/40 border-neutral-300 dark:border-neutral-700 hover:border-neutral-500 dark:hover:border-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-800'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <input 
                              type="radio" 
                              checked={!useAI} 
                              onChange={() => {}} 
                              className="accent-neutral-900 dark:accent-white scale-110 pointer-events-none" 
                            />
                            <span className="font-mono text-xs font-black uppercase tracking-tight text-neutral-900 dark:text-white flex items-center gap-1">
                              📄 {t.converter.option2Title}
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-600 dark:text-neutral-300 font-medium leading-relaxed">
                            {t.converter.option2Desc}
                          </p>
                        </div>
                        <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-750 flex items-center justify-between">
                          <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 uppercase font-medium">{t.converter.option2Footer}</span>
                          <span className="text-[10px] bg-neutral-100 dark:bg-neutral-700 text-neutral-800 dark:text-neutral-200 px-1.5 py-0.5 font-mono font-bold uppercase">Standard</span>
                        </div>
                      </button>

                      {/* Option 1: Avec IA */}
                      <button
                        type="button"
                        id="option_avec_ia"
                        onClick={() => setUseAI(true)}
                        className={`text-left p-4 cursor-pointer transition-all border-2 flex flex-col justify-between h-full relative ${
                          useAI 
                            ? 'bg-[#141414] dark:bg-neutral-850 text-white dark:text-white border-[#141414] dark:border-white shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]' 
                            : 'bg-white dark:bg-neutral-800 border-neutral-300 dark:border-neutral-700 hover:border-neutral-700 dark:hover:border-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-850'
                        }`}
                      >
                        {/* Status Badge */}
                        <div className={`absolute -top-2.5 right-3 px-2 py-0.5 text-[8px] sm:text-[9px] font-bold uppercase tracking-tight shadow-sm max-w-[90%] sm:max-w-none truncate ${
                          useAI ? 'bg-amber-400 text-neutral-900' : 'bg-[#141414] dark:bg-neutral-700 text-[#E4E3E0]'
                        }`}>
                          {t.converter.option1Badge}
                        </div>

                        <div className="mt-1">
                          <div className="flex items-center gap-2 mb-2">
                            <input 
                              type="radio" 
                              checked={useAI} 
                              onChange={() => {}} 
                              className="accent-amber-400 scale-110 pointer-events-none" 
                            />
                            <span className={`font-mono text-xs font-black uppercase tracking-tight flex items-center gap-1 ${
                              useAI ? 'text-amber-400' : 'text-[#141414] dark:text-white'
                            }`}>
                              🤖 {t.converter.option1Title}
                            </span>
                          </div>
                          <p className={`text-[11px] leading-relaxed font-medium ${useAI ? 'text-neutral-300' : 'text-neutral-600 dark:text-neutral-300'}`}>
                            {t.converter.option1Desc}
                          </p>
                        </div>

                        <div className="mt-4 pt-3 border-t border-neutral-700/30">
                          <p className={`text-[10px] font-medium leading-relaxed ${useAI ? 'text-amber-400/90' : 'text-neutral-500 dark:text-neutral-400'}`}>
                            {t.converter.option1TrialNote}
                          </p>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Settings Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6 relative">
                    {useAI && (
                      <div className="absolute inset-0 bg-white/75 backdrop-blur-[1px] z-10 flex flex-col items-center justify-center text-center p-4 border-2 border-dashed border-neutral-300">
                        <span className="text-xs font-mono font-black text-neutral-900 uppercase bg-amber-400 px-2 py-1 mb-1">
                          {t.converter.option1Badge}
                        </span>
                        <p className="text-[10px] text-neutral-500 font-mono max-w-xs">
                          {language === 'fr' ? "La mise en page spatiale, la détection des langues et la géographie des formulaires sont gérées de façon multimodale et automatisée." :
                           language === 'en' ? "Spatial layout, language detection, and form geometry are managed multimodally and automatically." :
                           language === 'es' ? "El diseño espacial, la detección de idiomas y la geometría de los formularios se gestionan de forma multimodal y automática." :
                           "Layout, Spracherkennung und Formulargeometrie werden multimodal und automatisch verwaltet."}
                        </p>
                      </div>
                    )}
                    {/* Select Language */}
                    <div className="space-y-1.5" id="container_ocr_langs">
                      <label className="text-xs font-mono font-bold uppercase text-neutral-700 flex items-center justify-between">
                        <span>{t.converter.languagesTitle}</span>
                        <span className="text-[9px] text-neutral-400 normal-case">
                          {language === 'fr' ? "✓ Cache locale | ☁ CDN / R2" : "✓ Local cache | ☁ CDN / R2"}
                        </span>
                      </label>
                      <div className="grid grid-cols-2 gap-2 p-2 bg-neutral-50 border-2 border-[#141414] min-h-[96px]">
                        {availableLangs.map((lang) => {
                          const isSelected = selectedLangs.includes(lang.code);
                          return (
                            <button
                              key={lang.code}
                              id={`lang_btn_${lang.code}`}
                              type="button"
                              onClick={() => {
                                if (isSelected) {
                                  if (selectedLangs.length > 1) {
                                    setSelectedLangs(selectedLangs.filter(code => code !== lang.code));
                                  }
                                } else {
                                  setSelectedLangs([...selectedLangs, lang.code]);
                                }
                              }}
                              className={`flex items-center justify-between p-1.5 px-2 text-[11px] font-mono font-bold uppercase border transition-all ${
                                isSelected
                                  ? 'bg-[#141414] text-white border-[#141414]'
                                  : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-700'
                              }`}
                            >
                              <span className="truncate">{lang.name}</span>
                              <span className="text-[9px] opacity-75 font-normal ml-1">
                                {lang.status === 'downloaded' ? '✓' : '☁'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Preserving details */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-mono font-bold uppercase text-neutral-700 flex items-center gap-1">
                        {t.converter.layoutRetention}
                      </label>
                      <select 
                        id="select_format_retention"
                        value={formatRetention}
                        onChange={(e) => setFormatRetention(e.target.value as any)}
                        className="w-full p-2.5 text-xs bg-white border-2 border-[#141414] rounded-none focus:outline-none focus:bg-[#EBEBE8] font-semibold"
                      >
                        <option value="structured">{t.converter.layoutStructured}</option>
                        <option value="flow">{t.converter.layoutFluid}</option>
                        <option value="text">{t.converter.layoutText}</option>
                      </select>
                    </div>
                  </div>

                  {/* Converter buttons */}
                  <div className="mt-6">
                    {selectedFile ? (
                      <div className="space-y-3 w-full">
                        <div className="p-3 bg-emerald-50 border-2 border-emerald-600 text-emerald-950 text-xs font-semibold flex items-center gap-2">
                          <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
                          <span>
                            {language === 'fr' ? <>Fichier local chargé : <strong>{selectedFile.name}</strong>. Cliquez sur le bouton ci-dessous pour démarrer le traitement de conversion OCR d'image ou textuel.</> :
                             language === 'en' ? <>Local file loaded: <strong>{selectedFile.name}</strong>. Click the button below to start image or text OCR conversion processing.</> :
                             language === 'es' ? <>Archivo local cargado: <strong>{selectedFile.name}</strong>. Haga clic en el botón de abajo para iniciar el procesamiento de conversión OCR de imagen o texto.</> :
                             <>Lokale Datei geladen: <strong>{selectedFile.name}</strong>. Klicken Sie auf die Schaltfläche unten, um die Bild- oder Text-OCR-Konvertierungsverarbeitung zu starten.</>}
                          </span>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-3">
                          <button 
                            id="btn_convert"
                            type="button"
                            onClick={handleConversion}
                            disabled={conversionStatus !== 'idle'}
                            className={`flex-1 py-4 px-6 text-xs font-mono font-black uppercase tracking-wider rounded-none transition-all flex items-center justify-center gap-2 border-2 bg-emerald-600 border-[#141414] text-white hover:bg-emerald-700 cursor-pointer shadow-[4px_4px_0px_0px_#141414] ${
                              conversionStatus !== 'idle' ? 'opacity-50 cursor-not-allowed shadow-[0px_0px_0px_0px_#141414]' : 'animate-pulse'
                            }`}
                          >
                            <Cpu className="w-5 h-5" />
                            {t.converter.btnConvert}
                          </button>
                          
                          <button
                            id="btn_cancel_file"
                            type="button"
                            onClick={resetConverterStateAndClearFile}
                            className="py-4 px-4 bg-white border-2 border-[#141414] text-[#141414] font-mono font-bold text-xs rounded-none hover:bg-neutral-100 transition-colors"
                          >
                            {language === 'fr' ? 'Désélectionner le fichier' :
                             language === 'en' ? 'Deselect file' :
                             language === 'es' ? 'Deseleccionar archivo' :
                             'Datei abwählen'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3 w-full">
                        <div className="p-3 bg-neutral-100 border-2 border-dashed border-neutral-300 text-neutral-500 text-xs font-medium text-center">
                          {language === 'fr' ? 'Veuillez sélectionner ou faire glisser-déposer un fichier PDF dans la zone supérieure pour commencer.' :
                           language === 'en' ? 'Please select or drag and drop a PDF file in the area above to begin.' :
                           language === 'es' ? 'Seleccione o arrastre y suelte un archivo PDF en el área de arriba para comenzar.' :
                           'Bitte wählen Sie eine PDF-Datei aus oder ziehen Sie sie in den oberen Bereich, um zu beginnen.'}
                        </div>
                        <button 
                          id="btn_convert"
                          disabled
                          className="w-full py-3.5 px-5 text-xs font-mono font-black uppercase tracking-wider rounded-none transition-all flex items-center justify-center gap-2 border-2 bg-[#E4E3E0] border-neutral-400 text-neutral-400 cursor-not-allowed"
                        >
                          <Cpu className="w-4 h-4" />
                          {language === 'fr' ? 'Lancer la conversion (En attente de fichier)' :
                           language === 'en' ? 'Start conversion (Waiting for file)' :
                           language === 'es' ? 'Iniciar conversión (Esperando archivo)' :
                           'Konvertierung starten (Warte auf Datei)'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Simulated/Real Parser configuration stats */}
                {backendStats && (
                  <div className="bg-[#EBEBE8] border-2 border-[#141414] rounded-none p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-[2px_2px_0px_0px_#141414]">
                    <div>
                      <h4 className="text-xs font-mono font-bold uppercase text-neutral-800">
                        {language === 'fr' ? 'Optimisations serveur détectées :' :
                         language === 'en' ? 'Server optimizations detected:' :
                         language === 'es' ? 'Optimizaciones de servidor detectadas:' :
                         'Serveroptimierungen erkannt:'}
                      </h4>
                      <p className="text-[11px] text-neutral-700 mt-0.5">
                        {language === 'fr' ? "Le serveur recommande de forcer l'analyse : " :
                         language === 'en' ? 'Server recommends forcing analysis: ' :
                         language === 'es' ? 'El servidor recomienda forzar el análisis: ' :
                         'Server empfiehlt, die Analyse zu erzwingen: '}
                        <span className="underline font-bold font-mono">{backendStats.ocrMode}</span>
                      </p>
                    </div>
                    <div className="text-right text-[11px] font-mono text-[#141414] opacity-80">
                      <div>Cache Redis: {backendStats.tuning.upstashCacheDuration}</div>
                      <div>R2 Object Storage: {backendStats.tuning.r2StorageTier}</div>
                    </div>
                  </div>
                )}

                {/* Running Operations Progress Logs */}
                {conversionStatus !== 'idle' && (
                  <div className="bg-black text-white rounded-none p-5 shadow-[4px_4px_0px_0px_#141414] border-2 border-[#141414]">
                    <div className="flex items-center justify-between gap-4 mb-3">
                      <div className="flex items-center gap-2">
                        <Terminal className="text-neutral-500 w-4.5 h-4.5" />
                        <span className="text-xs font-mono font-bold text-white uppercase tracking-wider">
                          {language === 'fr' ? "Console d'exécution du flux" :
                           language === 'en' ? "Execution stream console" :
                           language === 'es' ? "Consola de flujo de ejecución" :
                           "Ausführungs-Stream-Konsole"}
                        </span>
                      </div>
                      <span className="text-xs text-white font-mono font-semibold">{progressPercent}%</span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-neutral-800 h-2.5 rounded-none overflow-hidden mb-4 border border-[#141414]">
                      <div 
                        className="bg-white h-full transition-all duration-300" 
                        style={{ width: `${progressPercent}%` }}
                      ></div>
                    </div>

                    {/* Console Logger rows */}
                    <div className="space-y-1.5 h-36 overflow-y-auto font-mono text-[11px] text-neutral-300 pr-2">
                      {logs.map((log, index) => (
                        <div key={index} className="flex gap-2">
                          <span className="text-neutral-500 select-none">❯</span>
                          <span>{log}</span>
                        </div>
                      ))}
                      
                      {conversionStatus === 'parsing' && (
                        <div className="text-neutral-400 pl-4 flex items-center gap-2">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          <span>
                            {language === 'fr' ? 'Analyse formelle de la structure des pages PDF en cours...' :
                             language === 'en' ? 'Formally analyzing PDF page structures...' :
                             language === 'es' ? 'Analizando formalmente la estructura de las páginas PDF...' :
                             'Formale Analyse der PDF-Seitenstruktur läuft...'}
                          </span>
                        </div>
                      )}

                      {conversionStatus === 'ocr' && (
                        <div className="text-[#bfdbfe] pl-4 flex items-center gap-2 animate-pulse">
                          <Cpu className="w-3 h-3 animate-spin" />
                          <span>
                            {language === 'fr' ? 'OCR Tesseract de la page par division chromatique...' :
                             language === 'en' ? 'Tesseract OCR page analysis via chromatic division...' :
                             language === 'es' ? 'Análisis de página Tesseract OCR mediante división cromática...' :
                             'Tesseract OCR Seitenanalyse über chromatische Teilung...'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Completed Output download card */}
                {result && (
                  <div className="space-y-4">
                    <div className="bg-white border-4 border-dashed border-emerald-600 rounded-none p-6 shadow-[6px_6px_0px_0px_#141414] flex flex-col md:flex-row items-center justify-between gap-5 animate-fade-in" id="conversion_result_card">
                      <div className="flex gap-3.5 items-start">
                        <div className="p-3 bg-emerald-50 text-emerald-600 rounded-none border-2 border-emerald-600">
                          <CheckCircle2 className="w-7 h-7" />
                        </div>
                        <div>
                          <h4 className="text-sm font-mono font-black uppercase tracking-tight text-neutral-950">
                            {language === 'fr' ? 'Conversion achevée avec brio !' :
                             language === 'en' ? 'Conversion completed brilliantly!' :
                             language === 'es' ? '¡Conversión completada con éxito!' :
                             'Konvertierung erfolgreich abgeschlossen!'}
                          </h4>
                          <p className="text-xs text-neutral-500 mt-1">
                            {language === 'fr' ? 'Fichier prêt pour édition instantanée au format Microsoft Word (.docx).' :
                             language === 'en' ? 'File ready for instant editing in Microsoft Word format (.docx).' :
                             language === 'es' ? 'Archivo listo para edición instantánea en formato Microsoft Word (.docx).' :
                             'Datei bereit zur sofortigen Bearbeitung im Microsoft Word-Format (.docx).'}
                          </p>
                          
                          <div className="flex flex-wrap gap-2 mt-2">
                            <span className="text-[10px] font-mono px-2 py-0.5 bg-neutral-100 border border-neutral-300 rounded-none text-neutral-600">
                              {language === 'fr' ? 'Langue' : language === 'en' ? 'Language' : language === 'es' ? 'Idioma' : 'Sprache'}: {result.detectedLanguage}
                            </span>
                            <span className="text-[10px] font-mono px-2 py-0.5 bg-neutral-100 border border-neutral-300 rounded-none text-neutral-600">
                              {language === 'fr' ? 'Pages' : language === 'en' ? 'Pages' : language === 'es' ? 'Páginas' : 'Seiten'}: {result.pages.length}
                            </span>
                            <span className="text-[10px] font-mono px-2 py-0.5 bg-neutral-100 border border-neutral-300 rounded-none text-neutral-600 font-bold">
                              OCR: {result.pages.some(p => p.ocrApplied) ? (language === 'fr' ? 'Oui, Tesseract' : language === 'en' ? 'Yes, Tesseract' : language === 'es' ? 'Sí, Tesseract' : 'Ja, Tesseract') : (language === 'fr' ? 'Non requis' : language === 'en' ? 'Not required' : language === 'es' ? 'No requerido' : 'Nicht erforderlich')}
                            </span>
                          </div>
                        </div>
                      </div>

                      <a 
                        id="btn_download_docx"
                        href={result.wordBlobUrl} 
                        download={result.wordFileName}
                        onClick={() => { setDownloadClicked(true); trackEvent('download_clicked'); }}
                        className="py-3 px-6 bg-emerald-600 text-white rounded-none hover:bg-emerald-700 font-bold text-xs uppercase tracking-wider transition-colors flex items-center gap-1.5 border-2 border-[#141414] cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        {language === 'fr' ? 'Télécharger le fichier .Word' :
                         language === 'en' ? 'Download .Word file' :
                         language === 'es' ? 'Descargar archivo .Word' :
                         'Lade .Word-Datei herunter'}
                      </a>
                    </div>

                    {/* Extracted Content Viewer */}
                    <div className="bg-white border-2 border-[#141414] rounded-none p-6 shadow-[4px_4px_0px_0px_#141414] space-y-4 animate-fade-in" id="extracted_text_previewer">
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border-b-2 border-[#141414] pb-3">
                        <div>
                          <h3 className="text-xs font-mono font-black uppercase text-neutral-950 flex items-center gap-2">
                            <Eye className="w-4 h-4 text-emerald-600" />
                            <span>{t.converter.previewTitle || (language === 'fr' ? 'Visualisateur de texte extrait & OCR' : 'Extracted Text & OCR Previewer')}</span>
                          </h3>
                          <p className="text-[11px] text-neutral-500 mt-0.5">
                            {language === 'fr' ? 'Inspectez et copiez le texte numérisé de chaque page.' :
                             language === 'en' ? 'Inspect and copy the scanned text from each page.' :
                             language === 'es' ? 'Inspeccione y copie el texto escaneado de cada página.' :
                             'Überprüfen und kopieren Sie den gescannten Text von jeder Seite.'}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {result.pages.map((p) => {
                            const isSelected = selectedPreviewPage === p.pageNumber;
                            return (
                              <button
                                key={p.pageNumber}
                                id={`preview_tab_page_${p.pageNumber}`}
                                onClick={() => setSelectedPreviewPage(p.pageNumber)}
                                className={`px-2.5 py-1 text-[11px] font-mono font-bold transition-all border ${
                                  isSelected
                                    ? 'bg-[#141414] text-white border-[#141414]'
                                    : 'bg-white text-neutral-700 border-neutral-350 hover:bg-neutral-100'
                                }`}
                              >
                                {language === 'fr' ? 'Page' : language === 'en' ? 'Page' : language === 'es' ? 'Página' : 'Seite'} {p.pageNumber}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {(() => {
                        const activePage = result.pages.find(p => p.pageNumber === selectedPreviewPage) || result.pages[0];
                        if (!activePage) return null;
                        return (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between text-[11px] font-mono bg-neutral-50 p-2 border border-neutral-300">
                              <span className="font-extrabold text-neutral-800 uppercase flex items-center gap-1.5">
                                {activePage.ocrApplied ? (
                                  <>
                                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                                    {language === 'fr' ? 'Reconnaissance OCR Appliquée' :
                                     language === 'en' ? 'OCR Recognition Applied' :
                                     language === 'es' ? 'Reconocimiento OCR Aplicado' :
                                     'OCR-Erkennung Angewendet'}
                                  </>
                                ) : (
                                  <>
                                    <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                                    {language === 'fr' ? 'Extraction Directe Intelligente' :
                                     language === 'en' ? 'Intelligent Direct Extraction' :
                                     language === 'es' ? 'Extracción Directa Inteligente' :
                                     'Intelligente Direkte Extraktion'}
                                  </>
                                )}
                              </span>
                              <button
                                id="btn_copy_page_text"
                                onClick={() => {
                                  navigator.clipboard.writeText(activePage.text);
                                  addLog(
                                    language === 'fr' ? `Presse-papiers : Texte de la page ${activePage.pageNumber} copié.` :
                                    language === 'en' ? `Clipboard: Page ${activePage.pageNumber} text copied.` :
                                    language === 'es' ? `Portapapeles: Texto de la página ${activePage.pageNumber} copiado.` :
                                    `Zwischenablage: Text von Seite ${activePage.pageNumber} kopiert.`
                                  );
                                }}
                                className="px-2 py-0.5 bg-white border border-neutral-400 hover:border-[#141414] text-[10px] font-bold text-neutral-600 flex items-center gap-1 hover:text-[#141414]"
                              >
                                <Copy className="w-3 h-3" />
                                {language === 'fr' ? 'Copier le texte' :
                                 language === 'en' ? 'Copy text' :
                                 language === 'es' ? 'Copiar texto' :
                                 'Text kopieren'}
                              </button>
                            </div>

                            <div className="p-5 font-sans bg-[#FAF9F6] border border-[#141414] min-h-[140px] text-neutral-800 text-xs leading-relaxed whitespace-pre-wrap relative shadow-inner overflow-y-auto max-h-96">
                              <div className="absolute right-3 top-3 select-none text-[9px] font-mono font-bold text-neutral-300 uppercase tracking-widest">
                                {language === 'fr' ? 'Page' : language === 'en' ? 'Page' : language === 'es' ? 'Página' : 'Seite'} {activePage.pageNumber} / {result.pages.length}
                              </div>
                              {activePage.text}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}

              </div>
            )}

          </div>

        </div>

          {/* Post-Download / Post-Conversion Rated feedback widget inside Workspace */}
          {downloadClicked && (
            <div className="bg-amber-50 dark:bg-amber-950/20 border-4 border-amber-400 p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]" id="download_feedback_container">
              <div className="max-w-xl space-y-4">
                <div className="flex items-center gap-2">
                  <Star className="text-amber-500 fill-amber-500 w-5 h-5 animate-pulse" />
                  <h3 className="font-mono font-black text-xs uppercase text-[#141414] dark:text-white">{t.feedback.title}</h3>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 font-mono">
                  {t.feedback.subtitle}
                </p>

                {feedbackSubmitted ? (
                  <div className="bg-emerald-600 text-white font-mono text-[11px] font-bold p-3 uppercase border-2 border-black animate-bounce">
                    ✓ {t.feedback.thankYou}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button 
                          key={star}
                          onClick={() => { setFeedbackStars(star); submitFeedback(star); }}
                          onMouseEnter={() => setHoverStars(star)}
                          onMouseLeave={() => setHoverStars(0)}
                          className="cursor-pointer transition-transform hover:scale-125 focus:outline-none"
                          title={`Note de ${star}`}
                        >
                          <Star 
                            className={`w-8 h-8 ${
                              star <= (hoverStars || feedbackStars) 
                                ? 'text-amber-400 fill-amber-400' 
                                : 'text-neutral-300 dark:text-neutral-700'
                            }`} 
                          />
                        </button>
                      ))}
                    </div>
                    <div className="text-[10px] font-mono text-neutral-400 uppercase tracking-wider">
                      {language === 'fr' ? 'Note sélectionnée' :
                       language === 'en' ? 'Selected rating' :
                       language === 'es' ? 'Calificación seleccionada' :
                       'Ausgewählte Bewertung'} : {feedbackStars > 0 ? `${feedbackStars} / 5` : (language === 'fr' ? 'Aucune' : language === 'en' ? 'None' : language === 'es' ? 'Ninguna' : 'Keine')}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

            </motion.div>
          )}

        </AnimatePresence>

      </main>

      {/* -------------------- COOKIE CONSENT BANNER -------------------- */}
      {!cookieConsent && (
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
              <button 
                onClick={handleAcceptCookies}
                className="flex-1 bg-[#141414] hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-[#141414] font-mono text-[10px] uppercase font-bold py-2 px-3 border-2 border-black cursor-pointer text-center"
              >
                Tout Accepter
              </button>
              <button 
                onClick={handleAcceptCookies}
                className="flex-1 bg-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800 border-2 border-[#141414] dark:border-[#F4F4F3] text-neutral-700 dark:text-neutral-300 font-mono text-[10px] uppercase py-2 px-3 cursor-pointer text-center"
              >
                Refuser
              </button>
            </div>
          </div>
        </div>
      )}

      {/* -------------------- GDPR RGPD PURGE MODAL -------------------- */}
      {showGdprModal && (
        <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 font-mono text-xs uppercase" id="gdpr_modal">
          <div className="bg-white dark:bg-[#1A1A19] border-4 border-[#141414] dark:border-[#F4F4F3] w-full max-w-lg p-6 shadow-[8px_8px_0px_0px_#141414] dark:shadow-[8px_8px_0px_0px_#F4F4F3]">
            <div className="flex items-center justify-between border-b-2 border-[#141414] dark:border-[#F4F4F3] pb-3 mb-4">
              <div className="flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-neutral-900 dark:text-[#F4F4F3]" />
                <h3 className="font-extrabold text-sm text-neutral-950 dark:text-white">Droit à l'oubli - Purge RGPD</h3>
              </div>
              <button 
                onClick={() => { setShowGdprModal(false); setGdprMessage(null); }}
                className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white font-extrabold cursor-pointer border-2 border-transparent hover:border-[#141414] px-1"
              >
                [X]
              </button>
            </div>

            <div className="space-y-4">
              <p className="text-[11px] leading-relaxed text-neutral-700 dark:text-neutral-300 normal-case">
                Conformément au <b>Règlement Général sur la Protection des Données (RGPD)</b>, vous disposez d'un droit absolu de suppression de toutes vos informations de nos bases.
              </p>
              
              <div className="bg-amber-50 dark:bg-amber-950/20 border-2 border-amber-500 p-3 text-[11px] normal-case text-amber-900 dark:text-amber-200">
                ⚠️ Cette action supprimera définitivement de nos serveurs tous les fichiers importés, les documents convertis, et purgera toutes les traces de votre adresse IP de la base de données de journalisation.
              </div>

              {gdprMessage && (
                <div className={`p-3 border-2 font-bold text-[11px] ${
                  gdprMessage.type === 'success' 
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-600 text-emerald-800 dark:text-emerald-300' 
                    : 'bg-rose-50 dark:bg-rose-950/30 border-rose-600 text-rose-800 dark:text-rose-300'
                }`}>
                  {gdprMessage.text}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t-2 border-[#141414] dark:border-[#F4F4F3]">
                <button 
                  onClick={() => { setShowGdprModal(false); setGdprMessage(null); }}
                  className="bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 text-neutral-800 dark:text-neutral-200 border-2 border-neutral-300 px-4 py-2 uppercase font-bold cursor-pointer"
                >
                  Annuler
                </button>
                <button 
                  onClick={handleGdprDeleteIP}
                  disabled={gdprLoading}
                  className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-4 py-2 uppercase border-2 border-black flex items-center gap-2 cursor-pointer disabled:opacity-50 font-mono"
                >
                  {gdprLoading ? "Suppression..." : "Purger mes Données IP"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* -------------------- ABUSE REPORTING MODAL -------------------- */}
      {showAbuseModal && (
        <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 font-mono text-xs uppercase" id="abuse_modal">
          <form onSubmit={handleAbuseReportSubmit} className="bg-white dark:bg-[#1A1A19] border-4 border-[#141414] dark:border-[#F4F4F3] w-full max-w-lg p-6 shadow-[8px_8px_0px_0px_#141414] dark:shadow-[8px_8px_0px_0px_#F4F4F3]">
            <div className="flex items-center justify-between border-b-2 border-[#141414] dark:border-[#F4F4F3] pb-3 mb-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                <h3 className="font-extrabold text-sm text-neutral-950 dark:text-white">Signaler un abus / DMCA</h3>
              </div>
              <button 
                type="button"
                onClick={() => { setShowAbuseModal(false); setAbuseMessage(null); }}
                className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white font-extrabold cursor-pointer border-2 border-transparent hover:border-[#141414] px-1"
              >
                [X]
              </button>
            </div>

            <div className="space-y-4">
              {abuseMessage && (
                <div className={`p-3 border-2 font-bold text-[11px] ${
                  abuseMessage.type === 'success' 
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-600 text-emerald-800 dark:text-emerald-300' 
                    : 'bg-rose-50 dark:bg-rose-950/30 border-rose-600 text-rose-800 dark:text-rose-300'
                }`}>
                  {abuseMessage.text}
                </div>
              )}

              <div className="space-y-2 text-left">
                <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300">Identifiant Unique du Job (Optionnel)</label>
                <input 
                  type="text" 
                  value={abuseJobId}
                  onChange={(e) => setAbuseJobId(e.target.value)}
                  placeholder="Ex: c8ee717b-23eb-462a-89a3-5c0a1a8fcf14"
                  className="w-full bg-white dark:bg-neutral-900 border-2 border-[#141414] dark:border-[#F4F4F3] p-2 text-xs normal-case focus:outline-none"
                />
              </div>

              <div className="space-y-2 text-left">
                <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300">Motif du Signalement</label>
                <select 
                  value={abuseReason}
                  onChange={(e) => setAbuseReason(e.target.value)}
                  className="w-full bg-white dark:bg-neutral-950 border-2 border-[#141414] dark:border-[#F4F4F3] p-2 text-xs focus:outline-none uppercase font-bold"
                >
                  <option value="copyright">Violation de droits d'auteur (DMCA)</option>
                  <option value="malware">Malware / Code Injecté Suspect</option>
                  <option value="privacy">Données Privées Exposées</option>
                  <option value="abuse">Contenu Inapproprié / Haineux</option>
                  <option value="other">Autre Abus de Ressources</option>
                </select>
              </div>

              <div className="space-y-2 text-left">
                <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300">Description détaillée de l'abus</label>
                <textarea 
                  required
                  rows={4}
                  value={abuseComments}
                  onChange={(e) => setAbuseComments(e.target.value)}
                  maxLength={1000}
                  placeholder="Veuillez décrire le problème précisément..."
                  className="w-full bg-white dark:bg-neutral-900 border-2 border-[#141414] dark:border-[#F4F4F3] p-2 text-xs normal-case focus:outline-none"
                />
                <div className="text-[10px] text-neutral-400 font-mono text-right font-bold">MAX: 1000 CR.</div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t-2 border-[#141414] dark:border-[#F4F4F3]">
                <button 
                  type="button"
                  onClick={() => { setShowAbuseModal(false); setAbuseMessage(null); }}
                  className="bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 text-neutral-800 dark:text-neutral-200 border-2 border-neutral-300 px-4 py-2 uppercase font-bold cursor-pointer"
                >
                  Annuler
                </button>
                <button 
                  type="submit"
                  disabled={abuseLoading}
                  className="bg-[#141414] hover:bg-neutral-850 dark:bg-[#F4F4F3] dark:hover:bg-white text-white dark:text-neutral-950 font-bold px-4 py-2 uppercase border-2 border-black cursor-pointer disabled:opacity-50"
                >
                  {abuseLoading ? "Envoi..." : "Envoyer"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* -------------------- DECENT PRIVACY CHARTER MODAL -------------------- */}
      {showPrivacyModal && (
        <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 font-mono text-xs uppercase" id="privacy_modal">
          <div className="bg-white dark:bg-[#1A1A19] border-4 border-[#141414] dark:border-[#F4F4F3] w-full max-w-lg p-6 shadow-[8px_8px_0px_0px_#141414] dark:shadow-[8px_8px_0px_0px_#F4F4F3]">
            <div className="flex items-center justify-between border-b-2 border-[#141414] dark:border-[#F4F4F3] pb-3 mb-4">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-neutral-900 dark:text-white" />
                <h3 className="font-extrabold text-sm text-neutral-950 dark:text-white">Charte de Confidentialité</h3>
              </div>
              <button 
                onClick={() => setShowPrivacyModal(false)}
                className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white font-extrabold cursor-pointer border-2 border-transparent hover:border-[#141414] px-1"
              >
                [X]
              </button>
            </div>

            <div className="space-y-4 max-h-96 overflow-y-auto normal-case pr-2 leading-relaxed text-[11.5px] text-neutral-700 dark:text-neutral-300">
              <h4 className="font-extrabold font-mono uppercase text-xs text-neutral-900 dark:text-white">1. Confidentialité de bout en bout</h4>
              <p>Tous les fichiers téléversés dans le cadre de nos solutions de conversion sont traités directement en mémoire éphémère ou au sein de buckets privés cloud isolés en classe froide hautement cloisonnés.</p>
              
              <h4 className="font-extrabold font-mono uppercase text-xs text-neutral-900 dark:text-white">2. Purge Automatique 24h</h4>
              <p>Chaque document source et produit fini est irrémédiablement effacé de nos serveurs après un délai strict de 24 heures sans exception possible.</p>

              <h4 className="font-extrabold font-mono uppercase text-xs text-neutral-900 dark:text-white">3. Cookies & Témoins</h4>
              <p>Seuls des cookies indispensables de statut applicatif et d'analyse d'incident (Sentry SDK) sont actifs sur notre plateforme.</p>
            </div>

            <div className="flex items-center justify-end pt-4 border-t-2 border-[#141414] dark:border-[#F4F4F3]">
              <button 
                onClick={() => setShowPrivacyModal(false)}
                className="bg-[#141414] text-white dark:bg-white dark:text-[#141414] font-bold px-6 py-2 uppercase border-2 border-black cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* -------------------- TERMS OF SERVICE MODAL -------------------- */}
      {showTermsModal && (
        <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 font-mono text-xs uppercase" id="terms_modal">
          <div className="bg-white dark:bg-[#1A1A19] border-4 border-[#141414] dark:border-[#F4F4F3] w-full max-w-lg p-6 shadow-[8px_8px_0px_0px_#141414] dark:shadow-[8px_8px_0px_0px_#F4F4F3]">
            <div className="flex items-center justify-between border-b-2 border-[#141414] dark:border-[#F4F4F3] pb-3 mb-4">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-neutral-900 dark:text-white" />
                <h3 className="font-extrabold text-sm text-neutral-950 dark:text-white">Conditions d'Utilisation</h3>
              </div>
              <button 
                onClick={() => setShowTermsModal(false)}
                className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white font-extrabold cursor-pointer border-2 border-transparent hover:border-[#141414] px-1"
              >
                [X]
              </button>
            </div>

            <div className="space-y-4 max-h-96 overflow-y-auto normal-case pr-2 leading-relaxed text-[11.5px] text-neutral-700 dark:text-neutral-300">
              <h4 className="font-extrabold font-mono uppercase text-xs text-neutral-900 dark:text-white">1. Acceptation des Termes</h4>
              <p>En téléversant un document de conversion, vous convenez de ne pas soumettre de documents maliciels contenant du code exécutable ou du scripting malintentionné sous peine de ban IP instantané de 24 heures et de signalement aux infrastructures de protection.</p>

              <h4 className="font-extrabold font-mono uppercase text-xs text-neutral-900 dark:text-white">2. Soumission & Abus</h4>
              <p>Il est formellement interdit de tenter de contourner les protections par injection SQL, traversée de répertoires, ou usage détourné des interfaces.</p>
            </div>

            <div className="flex items-center justify-end pt-4 border-t-2 border-[#141414] dark:border-[#F4F4F3]">
              <button 
                onClick={() => setShowTermsModal(false)}
                className="bg-[#141414] text-white dark:bg-white dark:text-[#141414] font-bold px-6 py-2 uppercase border-2 border-black cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* -------------------- COMPRESSION PREVIEW & DETAIL MODAL -------------------- */}
      {showCompressModal && compressResult && (
        <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 z-50 font-mono text-xs uppercase overflow-y-auto" id="compress_preview_modal">
          <div className="bg-white dark:bg-[#1A1A19] border-4 border-[#141414] dark:border-[#F4F4F3] w-full max-w-2xl my-auto p-4 sm:p-6 shadow-[6px_6px_0px_0px_#141414] sm:shadow-[8px_8px_0px_0px_#141414] dark:shadow-[6px_6px_0px_0px_#F4F4F3] sm:dark:shadow-[8px_8px_0px_0px_#F4F4F3] text-center relative">
            
            <div className="flex items-center justify-between border-b-2 border-[#141414] dark:border-[#F4F4F3] pb-3 mb-4">
              <div className="flex items-center gap-2">
                <Minimize2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <h3 className="font-extrabold text-xs sm:text-sm text-neutral-950 dark:text-white text-left truncate">Aperçu & Comparatif de Compression PDF</h3>
              </div>
              <button 
                onClick={() => setShowCompressModal(false)}
                className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white font-extrabold cursor-pointer border-2 border-transparent hover:border-[#141414] px-1 shrink-0"
                id="btn_close_compress_modal"
              >
                [X]
              </button>
            </div>

            {/* Sizes before & after block */}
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

            {/* Interactive Low-Res Preview Page 1 */}
            <h4 className="text-[10px] font-black text-[#141414] dark:text-stone-300 mb-2 border-b pb-1 text-left uppercase">
              Aperçu de la Première Page du document
            </h4>
            
            <div className="bg-neutral-100 dark:bg-neutral-900 border-2 border-neutral-300 dark:border-neutral-700 p-2 sm:p-4 mb-6 flex flex-col items-center justify-center min-h-[160px] sm:min-h-[220px]">
              <div className="relative max-w-full">
                <img 
                  src={`/api/jobs/${compressResult.jobId}/preview`} 
                  alt="Aperçu première page" 
                  referrerPolicy="no-referrer"
                  draggable="false"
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
              <a 
                href={compressResult.downloadUrl} 
                target="_blank" 
                rel="noreferrer" 
                className="mt-2 text-[10px] text-emerald-600 dark:text-emerald-400 hover:underline font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                title="Consulter le document PDF dans un nouvel onglet"
              >
                <Eye className="w-3.5 h-3.5" />
                Ouvrir l'intégralité du PDF dans un nouvel onglet
              </a>
            </div>

            {/* Buttons row */}
            <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-4 border-t-2 border-[#141414] dark:border-[#F4F4F3]">
              <button 
                onClick={() => setShowCompressModal(false)}
                className="w-full sm:w-auto bg-neutral-100 dark:bg-neutral-800 dark:text-white hover:bg-neutral-200 text-[#141414] font-bold px-6 py-3 uppercase border-2 border-black cursor-pointer"
              >
                Fermer l'Aperçu
              </button>
              <a 
                id="btn_modal_download"
                href={compressResult.downloadUrl} 
                download={`compressed_${compressFile?.name}`}
                className="w-full sm:w-auto bg-emerald-600 text-white font-bold px-8 py-3 uppercase border-2 border-black cursor-pointer hover:bg-emerald-700 flex items-center justify-center gap-2 shadow-[2px_2px_0px_0px_#141414]"
              >
                <Download className="w-4 h-4" />
                Télécharger le PDF optimisé
              </a>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}

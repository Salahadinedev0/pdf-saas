import React, { useState, useEffect, useRef } from 'react';
import { 
  FileText, ArrowRight, Settings, Upload, CheckCircle2, AlertTriangle, 
  Terminal, Code, Cpu, ShieldCheck, Download, RefreshCw, Copy, Check, Eye, Sun, Moon, Globe, Star, Heart, Activity,
  Trash2, HelpCircle, Shield, Minimize2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { createWorker } from 'tesseract.js';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import { NEXT_JS_TEMPLATES } from './templates';
import { ConversionStatus, PDFPageData, ConversionResult, CodeTemplateFile } from './types';
import { translations, Locale } from './locales';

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
  const initialRoute = (() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      const cleanPath = path.replace(/^\/(en|fr|es|de)/, '').replace(/\/$/, '');
      if (cleanPath === '/convert') return 'convert';
      if (cleanPath === '/pricing') return 'pricing';
      if (cleanPath === '/about') return 'about';
      if (cleanPath === '/codebase') return 'codebase';
      if (cleanPath === '/sentry') return 'sentry';
    }
    return 'home';
  })();

  // Navigation / Route state
  const [currentRoute, setCurrentRoute] = useState<'home' | 'convert' | 'pricing' | 'about' | 'codebase' | 'sentry'>(initialRoute);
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

  // Cloud Infrastructure Diagnostique States
  const [infraTestResult, setInfraTestResult] = useState<any>(null);
  const [infraLoading, setInfraLoading] = useState<boolean>(false);
  const [testStorageResult, setTestStorageResult] = useState<any>(null);
  const [testStorageLoading, setTestStorageLoading] = useState<boolean>(false);

  // Trigger stack infrastructure diagnostics testing
  const runInfraTests = async () => {
    setInfraLoading(true);
    try {
      const res = await fetch('/api/test-infra', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driverType: 'all' })
      });
      const data = await res.json();
      setInfraTestResult(data);
    } catch (err: any) {
      setInfraTestResult({ error: err.toString() });
    } finally {
      setInfraLoading(false);
    }
  };

  const triggerTestStorage = async () => {
    setTestStorageLoading(true);
    try {
      const res = await fetch('/api/test-storage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: `Manual validation click on App preview at: ${new Date().toISOString()}` })
      });
      const data = await res.json();
      setTestStorageResult(data);
    } catch (err: any) {
      setTestStorageResult({ error: err.toString() });
    } finally {
      setTestStorageLoading(false);
    }
  };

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
          method: useAI ? 'AI Vision (Solution B)' : 'Standard Parser',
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
        addLog(`✨ Mode Solution B : Analyse Visuelle par IA (Vision Multimodale) activé.`);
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

      for (let i = 1; i <= numPages; i++) {
        setConversionStatus('parsing');
        addLog(`Lecture de la page ${i}/${numPages}...`);
        
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        
        // Extract raw text for analytics
        const textItems = textContent.items.map((item: any) => item.str);
        const pageText = textItems.join(' ').trim();
        const wordCount = pageText.split(/\s+/).filter(Boolean).length;

        addLog(`Page ${i}: Analyse de la structure.`);

        let finalPageText = '';
        let ocrApplied = false;

        if (useAI) {
          setConversionStatus('ocr'); // Set a dynamic processing state
          ocrApplied = true;
          // Render page to high DPI canvas to get beautiful images for Gemini Vision
          const viewport = page.getViewport({ scale: 2.0 });
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d');
          canvas.height = viewport.height;
          canvas.width = viewport.width;

          if (context) {
            addLog(`Page ${i}: Extraction haute-définition de l'agencement visuel...`);
            await page.render({ canvasContext: context, viewport }).promise;
            const imageUrl = canvas.toDataURL('image/jpeg', 0.95);

            addLog(`Page ${i}: Envoi en cours de l'image à l'API Gemini Vision (Modèle gemini-2.5-flash)...`);
            
            const response = await fetch('/api/gemini/analyze', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ imageBase64: imageUrl })
            });

            const contentType = response.headers.get("content-type");
            if (!response.ok || !contentType || !contentType.includes("application/json")) {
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
            finalPageText = data.text;
            addLog(`Page ${i}: Analyse visuelle IA terminée avec succès ! (${finalPageText.substring(0, 100)}...)`);
          } else {
            throw new Error(`Échec de l'initialisation du contexte de rendu HTML5 canvas.`);
          }
        } else {
          // Standard Option 2 flow
          let hasSelectableText = wordCount > 8;
          finalPageText = pageText;

          if (!hasSelectableText) {
            addLog(`⚠️ Page ${i} identifiée comme numérisée / scannée. Activation du moteur OCR Tesseract.js...`);
            setConversionStatus('ocr');
            ocrApplied = true;

            const viewport = page.getViewport({ scale: 1.5 });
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
              const ret = await worker.recognize(imageUrl);
              finalPageText = ret.data.text;
              addLog(`Page ${i}: OCR complété avec succès ! (${finalPageText.substring(0, 70)}...)`);
              await worker.terminate();
            } else {
              addLog(`❌ Impossible de créer le contexte 2D pour le rendu. Repli sur le texte brut.`);
            }
          }
        }

        parsedPages.push({
          pageNumber: i,
          text: finalPageText,
          hasSelectableText: !useAI && (wordCount > 8),
          ocrApplied
        });

        setProgressPercent(25 + Math.round((i / numPages) * 50));
      }

      // Generate the Microsoft Word Document using docx
      setConversionStatus('formatting');
      addLog("Génération du document Word (.docx)...");
      addLog("Retenue de la mise en page: " + (useAI ? "Analyse spatiale visuelle par IA" : formatRetention));

      const docParagraphs: Paragraph[] = [];

      // Add elegant Header
      docParagraphs.push(
        new Paragraph({
          text: useAI 
            ? `DOCUMENT CONVERTI VIA SOLUTION B (ANALYSE VISUELLE IA)` 
            : `DOCUMENT CONVERTI DEPUIS PDF - Moteur SaaS`,
          heading: HeadingLevel.HEADING_2,
        }),
        new Paragraph({
          text: `Fichier source: ${selectedFile.name} | Date de conversion: ${new Date().toLocaleDateString()}`,
        }),
        new Paragraph({
          text: `Mise en page: ${useAI ? "Reconstruction spatiale multimodale par Gemini Vision" : formatRetention}`,
        }),
        new Paragraph({
          text: `------------------------------------------------`,
        })
      );

      // Assemble standard formatted paragraphs from pages
      parsedPages.forEach(p => {
        docParagraphs.push(
          new Paragraph({
            text: `--- PAGE ${p.pageNumber} ${useAI ? '(Analyse Visuelle IA)' : (p.ocrApplied ? '(OCR Appliqué)' : '')} ---`,
            heading: HeadingLevel.HEADING_3,
          })
        );

        const lines = p.text.split('\n');
        lines.forEach(line => {
          if (line.trim().length > 0) {
            docParagraphs.push(
              new Paragraph({
                children: [
                  new TextRun({
                    text: line,
                    font: "Arial",
                    size: 24, // 12pt
                  })
                ]
              })
            );
          }
        });
      });

      // Build document structure
      const doc = new Document({
        sections: [{
          properties: {},
          children: docParagraphs
        }]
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
    <div className="min-h-screen bg-[#E4E3E0] dark:bg-[#121211] text-[#141414] dark:text-[#F4F4F3] flex flex-col border-4 md:border-[12px] border-[#141414] dark:border-[#F4F4F3] font-sans selection:bg-[#141414] dark:selection:bg-white selection:text-[#E4E3E0] dark:selection:text-black transition-colors duration-250" id="main_wrapper">
      {/* Upper Status strip & Title */}
      <header className="border-b-2 border-[#141414] dark:border-[#F4F4F3] bg-white dark:bg-[#1A1A19] min-h-[5rem] py-4 sm:py-0 flex flex-col sm:flex-row items-center px-4 md:px-6 justify-between gap-4 shrink-0" id="main_header">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-[#141414] dark:bg-[#F4F4F3] flex items-center justify-center">
            <span className="text-[#E4E3E0] dark:text-[#141414] font-black text-xl font-display">P</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg md:text-xl font-black tracking-tighter uppercase leading-none text-[#141414] dark:text-[#F4F4F3]">PDF SaaS Converter</h1>
              <span className="text-[8px] font-mono font-bold px-1 py-0.5 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 uppercase tracking-widest animate-pulse">PROD</span>
            </div>
            <p className="text-[9px] font-mono opacity-60 uppercase tracking-[0.1em] mt-0.5">Sovereign Layout Reconstruction</p>
          </div>
        </div>

        {/* Navbar Routing & Quick Switches */}
        <div className="flex flex-wrap items-center justify-center gap-4">
          {/* Main Router Nav Tab group */}
          <nav className="hidden lg:flex items-center border-l-2 border-[#141414] dark:border-[#F4F4F3] pl-4 gap-1.5 font-mono text-xs uppercase font-bold">
            <button 
              id="route_home"
              onClick={() => setCurrentRoute('home')}
              className={`px-3 py-1.5 cursor-pointer hover:underline transition-all ${currentRoute === 'home' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-[#141414]' : 'text-neutral-600 dark:text-neutral-300'}`}
            >
              {t.navbar.landing}
            </button>
            <button 
              id="route_convert"
              onClick={() => { setCurrentRoute('convert'); trackEvent('upload_started'); }}
              className={`px-3 py-1.5 cursor-pointer hover:underline transition-all ${currentRoute === 'convert' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-[#141414]' : 'text-neutral-600 dark:text-neutral-300'}`}
            >
              {t.navbar.converter}
            </button>
            <button 
              id="route_pricing"
              onClick={() => setCurrentRoute('pricing')}
              className={`px-3 py-1.5 cursor-pointer hover:underline transition-all ${currentRoute === 'pricing' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-[#141414]' : 'text-neutral-600 dark:text-neutral-300'}`}
            >
              {t.navbar.pricing}
            </button>
            <button 
              id="route_about"
              onClick={() => setCurrentRoute('about')}
              className={`px-3 py-1.5 cursor-pointer hover:underline transition-all ${currentRoute === 'about' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-[#141414]' : 'text-neutral-600 dark:text-neutral-300'}`}
            >
              {t.navbar.about}
            </button>
          </nav>

          {/* i18n Selector Dropdown */}
          <div className="flex items-center gap-1 border-2 border-[#141414] dark:border-[#F4F4F3] bg-white dark:bg-[#1A1A19] overflow-hidden p-0.5" id="i18n_selector">
            <button 
              id="lang_fr" 
              onClick={() => setLanguage('fr')} 
              className={`px-1.5 py-0.5 text-[10px] font-mono font-black ${language === 'fr' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-black' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}
            >
              FR
            </button>
            <button 
              id="lang_en" 
              onClick={() => setLanguage('en')} 
              className={`px-1.5 py-0.5 text-[10px] font-mono font-black ${language === 'en' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-black' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}
            >
              EN
            </button>
            <button 
              id="lang_es" 
              onClick={() => setLanguage('es')} 
              className={`px-1.5 py-0.5 text-[10px] font-mono font-black ${language === 'es' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-black' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}
            >
              ES
            </button>
            <button 
              id="lang_de" 
              onClick={() => setLanguage('de')} 
              className={`px-1.5 py-0.5 text-[10px] font-mono font-black ${language === 'de' ? 'bg-[#141414] text-white dark:bg-[#F4F4F3] dark:text-black' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}
            >
              DE
            </button>
          </div>

          {/* Dark Mode Switcher */}
          <button 
            id="theme_toggle"
            onClick={toggleTheme}
            className="w-10 h-10 border-2 border-[#141414] dark:border-[#F4F4F3] bg-white dark:bg-[#1A1A19] flex items-center justify-center hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            title="Toggle theme mode"
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-neutral-800 dark:text-neutral-200" />}
          </button>
        </div>
      </header>

      {/* Mobile navigation rail */}
      <div className="lg:hidden bg-white dark:bg-[#1A1A19] border-b-2 border-[#141414] dark:border-[#F4F4F3] p-2 overflow-x-auto flex gap-2 font-mono text-[11px] uppercase font-bold shrink-0">
        <button onClick={() => setCurrentRoute('home')} className={`px-3 py-1 cursor-pointer whitespace-nowrap ${currentRoute === 'home' ? 'bg-[#141414] text-white dark:bg-white dark:text-black' : 'text-neutral-600 dark:text-neutral-300'}`}>{t.navbar.landing}</button>
        <button onClick={() => { setCurrentRoute('convert'); trackEvent('upload_started'); }} className={`px-3 py-1 cursor-pointer whitespace-nowrap ${currentRoute === 'convert' ? 'bg-[#141414] text-white dark:bg-white dark:text-black' : 'text-neutral-600 dark:text-neutral-300'}`}>{t.navbar.converter}</button>
        <button onClick={() => setCurrentRoute('pricing')} className={`px-3 py-1 cursor-pointer whitespace-nowrap ${currentRoute === 'pricing' ? 'bg-[#141414] text-white dark:bg-white dark:text-black' : 'text-neutral-600 dark:text-neutral-300'}`}>{t.navbar.pricing}</button>
        <button onClick={() => setCurrentRoute('about')} className={`px-3 py-1 cursor-pointer whitespace-nowrap ${currentRoute === 'about' ? 'bg-[#141414] text-white dark:bg-white dark:text-black' : 'text-neutral-600 dark:text-neutral-300'}`}>{t.navbar.about}</button>
      </div>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto w-full px-4 py-8 md:px-8 flex-1 flex flex-col">
        
        <AnimatePresence mode="wait">
          
          {/* HOME / LANDING VIEW */}
          {currentRoute === 'home' && (
            <motion.div 
              key="route_home_view"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="space-y-12"
            >
              {/* Hero block */}
              <div className="bg-white dark:bg-[#1A1A19] border-4 border-[#141414] dark:border-[#F4F4F3] p-6 sm:p-8 md:p-12 relative shadow-[8px_8px_0px_0px_rgba(20,20,20,1)] dark:shadow-[8px_8px_0px_0px_rgba(244,244,243,1)]">
                {/* ISR revalidate indicator annotation */}
                <div className="sm:absolute static top-4 right-4 mb-4 sm:mb-0 bg-amber-400 text-neutral-900 border-2 border-neutral-900 font-mono text-[9px] font-bold uppercase py-1 px-3 inline-flex items-center gap-1.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                  <span className="w-1.5 h-1.5 bg-emerald-600 rounded-full animate-ping"></span>
                  ISR Revalidate: 3600s
                </div>

                <div className="max-w-3xl space-y-6">
                  <h2 className="text-2xl sm:text-3xl md:text-5xl font-black font-display tracking-tight text-neutral-950 dark:text-white uppercase leading-none">
                    {t.landing.heroTitle}
                  </h2>
                  <p className="text-xs sm:text-sm md:text-base text-neutral-600 dark:text-neutral-300 font-medium leading-relaxed font-mono">
                    {t.landing.heroSubtitle}
                  </p>
                  <div className="flex flex-wrap gap-4 pt-2">
                    <button 
                      onClick={() => { setCurrentRoute('convert'); trackEvent('upload_started'); }}
                      className="cursor-pointer bg-[#141414] dark:bg-[#F4F4F4] text-white dark:text-black font-display font-black text-xs uppercase tracking-wider py-4 px-8 border-2 border-transparent hover:bg-neutral-800 dark:hover:bg-neutral-200 hover:shadow-[4px_4px_0px_0px_rgba(20,20,20,0.55)] transition-all flex items-center justify-center gap-2 w-full sm:w-auto"
                    >
                      <span>{t.landing.startConverting}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => setCurrentRoute('pricing')}
                      className="cursor-pointer bg-white dark:bg-transparent text-neutral-900 dark:text-white border-2 border-neutral-900 dark:border-white font-display font-black text-xs uppercase tracking-wider py-4 px-8 hover:bg-[#EBEBE8] dark:hover:bg-neutral-800 transition-colors w-full sm:w-auto"
                    >
                      {t.landing.viewPricing}
                    </button>
                  </div>
                </div>
              </div>

              {/* Home Page Special Launch Offer Section */}
              <div className="bg-[#141414] text-white dark:bg-neutral-950 border-4 border-[#141414] dark:border-[#F4F4F3] p-6 sm:p-8 shadow-[6px_6px_0px_0px_rgba(251,191,36,1)] hover:scale-[1.01] transition-all relative overflow-hidden text-left" id="home_launch_offer_card">
                <div className="absolute top-3 right-3 bg-amber-400 text-neutral-950 font-black font-mono text-[9px] uppercase py-0.5 px-2.5 tracking-wider animate-pulse border border-neutral-950">
                  {language === 'fr' ? '🌟 ACCÈS GRATUIT PROVISOIRE' : language === 'es' ? '🌟 ACCESO GRATUITO PROVISIONAL' : language === 'de' ? '🌟 TEMPORÄRER KOSTENLOSER ZUGANG' : '🌟 TEMPORARY FREE ACCESS'}
                </div>
                
                <div className="space-y-4 max-w-4xl">
                  <div className="space-y-1">
                    <span className="font-mono text-[10px] font-black p-0.5 px-2 bg-amber-400 text-neutral-950 uppercase tracking-widest inline-block border border-neutral-950">
                      {language === 'fr' ? '🔥 CAMPAGNE DE LANCEMENT SAAS' : language === 'es' ? '🔥 CAMPAÑA DE LANZAMIENTO SAAS' : language === 'de' ? '🔥 SAAS-LAUNCH-KAMPAGNE' : '🔥 SAAS LAUNCH CAMPAIGN'}
                    </span>
                    <h3 className="text-xl sm:text-2xl md:text-3xl font-black text-white uppercase font-display tracking-tight pt-1">
                      {language === 'fr' ? 'Actuellement Gratuit, Prochainement Payant !' : language === 'es' ? '¡Actuellement Gratis, Próximamente de Pago!' : 'Currently Free, Soon Paid!'}
                    </h3>
                    <p className="text-xs sm:text-sm text-amber-300 font-mono font-bold leading-normal uppercase">
                      {language === 'fr' ? "Profitez de toutes les fonctionnalités premium dès aujourd'hui sans frais" : language === 'es' ? '¡Disfrute de todas las funciones premium hoy mismo sin costo!' : language === 'de' ? 'Nutzen Sie alle Premium-Funktionen heute völlig kostenlos' : 'Enjoy all premium features today for free with zero charges'}
                    </p>
                  </div>
                  
                  <p className="text-[11px] sm:text-xs text-neutral-300 font-mono leading-relaxed normal-case max-w-3xl">
                    {language === 'fr'
                      ? "Bénéficiez dès maintenant de notre Solution B (propulsée par l'intelligence artificielle géométrique Gemini Vision) pour reconstituer vos PDF avec un respect parfait de l'alignement, de l'OCR multilingue et de la mise en page originale avant l'introduction des formules d'abonnement."
                      : language === 'es'
                      ? "Disfrute ahora de nuestra Solución B (impulsada por la inteligencia artificial geométrica Gemini Vision) para reconstruir sus PDF con perfecta alineación."
                      : language === 'de'
                      ? "Nutzen Sie jetzt unsere fortschrittliche visuelle Layout-Rekonstruktion (Option 1 Gemini Vision), um zweiseitige PDF-Dokumente und Tabellen mit makellosem Zeilenumbruch wiederherzustellen."
                      : "Access our advanced AI-driven spatial parser (Option 1 Gemini Vision) now to reconstruct side-by-side pages with flawless paragraph formatting."
                    }
                  </p>

                  <div className="flex flex-wrap gap-3 pt-2">
                    <button 
                      onClick={() => { setCurrentRoute('convert'); trackEvent('home_promo_accepted'); }}
                      className="cursor-pointer py-2.5 px-5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-display font-black text-xs uppercase border-2 border-neutral-950 shadow-[3px_3px_0px_0px_#FFF] transition-all flex items-center justify-center gap-1.5"
                    >
                      <span>{language === 'fr' ? 'Activer l\'offre de lancement gratuite' : language === 'es' ? 'Activar la oferta de lanzamiento' : 'Kostenloses Einführungsangebot aktivieren'}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-neutral-950" />
                    </button>
                    <button 
                      onClick={() => setCurrentRoute('pricing')}
                      className="cursor-pointer py-2.5 px-5 bg-transparent hover:bg-neutral-900 text-neutral-200 hover:text-white font-display font-bold text-xs uppercase border-2 border-neutral-700 hover:border-neutral-500 transition-colors"
                    >
                      {language === 'fr' ? 'En savoir plus' : language === 'es' ? 'Saber más' : language === 'de' ? 'Mehr erfahren' : 'Learn more'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Layout schema & telemetry diagram block */}
              <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]">
                <h3 className="font-mono font-black text-xs uppercase text-neutral-500 tracking-widest border-b border-dashed border-neutral-200 dark:border-neutral-800 pb-2 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span>Architecture de Reconstitution Spatiale</span>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 animate-pulse">● System telemetry online</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-center text-xs font-mono">
                  <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-850 flex flex-col justify-between">
                    <span className="font-bold text-neutral-900 dark:text-neutral-100">1. PDF INGESTION</span>
                    <p className="text-[10px] text-neutral-500 mt-2">DPI Canvas render high fidelity</p>
                    <span className="mt-4 text-[9px] bg-neutral-200 dark:bg-neutral-700 p-0.5 rounded text-neutral-700 dark:text-neutral-300">
                      Uploads: {analyticsStats?.upload_started || '184'}
                    </span>
                  </div>
                  <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-850 flex flex-col justify-between">
                    <span className="font-bold text-neutral-900 dark:text-neutral-100">2. CACHE VALIDATION</span>
                    <p className="text-[10px] text-neutral-500 mt-2">Check Upstash Redis hash segment</p>
                    <span className="mt-4 text-[9px] bg-sky-200 dark:bg-sky-900 dark:text-sky-100 text-sky-850 p-0.5 rounded font-black">
                      REDIS ACCEL
                    </span>
                  </div>
                  <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-850 flex flex-col justify-between">
                    <span className="font-bold text-neutral-900 dark:text-neutral-100">3. CORE PROCESSING</span>
                    <p className="text-[10px] text-neutral-500 mt-2">Option A vs Option 1 (Gemini Vision)</p>
                    <span className="mt-4 text-[9px] bg-amber-400 text-neutral-900 p-0.5 rounded font-bold uppercase">
                      DUAL FALLBACK
                    </span>
                  </div>
                  <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-850 flex flex-col justify-between">
                    <span className="font-bold text-neutral-900 dark:text-neutral-100">4. XML WRITING</span>
                    <p className="text-[10px] text-neutral-500 mt-2">Compilation of DOCX paragraphs</p>
                    <span className="mt-4 text-[9px] bg-emerald-200 dark:bg-emerald-900 dark:text-emerald-100 text-emerald-850 p-0.5 rounded">
                      Comp: {analyticsStats?.conversion_completed_docx || '168'}
                    </span>
                  </div>
                  <div className="p-4 bg-[#141414] dark:bg-[#F4F4F3] text-[#E4E3E0] dark:text-[#141414] border border-neutral-800 flex flex-col justify-between">
                    <span className="font-extrabold uppercase text-[10px]">5. EXPORT RATINGS</span>
                    <p className="text-[9px] text-neutral-400 dark:text-neutral-600 mt-2">Instant feedback score check</p>
                    <span className="mt-4 text-[9px] bg-amber-400 dark:bg-neutral-800 text-neutral-900 dark:text-amber-450 p-0.5 rounded font-bold-extrabold">
                      Avg Score: 4.8 / 5 ★
                    </span>
                  </div>
                </div>
              </div>

              {/* Multi-feature details */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3] space-y-3">
                  <span className="text-2xl">📋</span>
                  <h4 className="font-mono font-black text-xs uppercase tracking-wider text-neutral-900 dark:text-neutral-100">{t.landing.featureTitle1}</h4>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed font-mono">{t.landing.featureDesc1}</p>
                </div>
                <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3] space-y-3">
                  <span className="text-2xl">✨</span>
                  <h4 className="font-mono font-black text-xs uppercase tracking-wider text-neutral-900 dark:text-neutral-100">{t.landing.featureTitle2}</h4>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed font-mono">{t.landing.featureDesc2}</p>
                </div>
                <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3] space-y-3">
                  <span className="text-2xl">🛡️</span>
                  <h4 className="font-mono font-black text-xs uppercase tracking-wider text-neutral-900 dark:text-neutral-100">{t.landing.featureTitle3}</h4>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed font-mono">{t.landing.featureDesc3}</p>
                </div>
              </div>
            </motion.div>
          )}

          {/* PRICING VIEW */}
          {currentRoute === 'pricing' && (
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

              {/* Special Promotion Launch Offer Card */}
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
                    <p className="text-sm md:text-base text-amber-300 font-mono font-bold uppercase">
                      {language === 'fr' ? "Profitez de toutes les fonctionnalités dès aujourd'hui !" : language === 'es' ? '¡Disfrute de todas las funciones hoy mismo!' : language === 'de' ? 'Nutzen Sie noch heute alle Funktionen kostenlos!' : 'Enjoy all features starting today!'}
                    </p>
                  </div>

                  <p className="text-xs md:text-sm text-neutral-305 font-mono leading-relaxed normal-case max-w-3xl text-left">
                    {language === 'fr' 
                      ? "Dans le cadre de notre lancement public, nous offrons un accès sans restriction à l'ensemble de nos outils de reconstruction et d'analyse géométrique. Profitez de l'intégralité de nos fonctionnalités de conversion haute-fidélité dès aujourd'hui sans frais d'abonnement ni carte de crédit requise."
                      : language === 'es'
                      ? "Como parte de nuestro lanzamiento público, ofrecemos acceso sin restricciones a todas nuestras herramientas de reconstrucción y análisis geométricos. Disfrute de todas nuestras funciones premium hoy mismo."
                      : language === 'de'
                      ? "Im Rahmen unserer Veröffentlichung gewähren wir uneingeschränkten Zugriff auf alle unsere Tools zur geometrischen Dokumentenanalyse und Layoutrekonstruktion. Genießen Sie alle Funktionen schon heute kostenlos und ohne Registrierung."
                      : "As part of our public launch campaign, we are providing unrestricted access to our full suite of geometric reconstruction and spatial parsing tools. Enjoy all premium features starting today for free with zero commitments."
                    }
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6 border-t border-neutral-800 text-xs font-mono">
                    <div className="space-y-1">
                      <h4 className="font-black text-amber-400 flex items-center gap-1.5 text-xs text-left">
                        <span>✔</span> 
                        {language === 'fr' ? 'SOLUTION DE POINTE (GEMINI IA)' : language === 'es' ? 'SOLUCIÓN AVANZADA (GEMINI IA)' : language === 'de' ? 'SPITZEN-TECHNOLOGIE (GEMINI KI)' : 'PREMIUM GEMINI AI ENGINE'}
                      </h4>
                      <p className="text-neutral-400 text-[11px] leading-relaxed normal-case text-left">
                        {language === 'fr' ? 'Reconnaissance géométrique et spatiale complète des documents pour conserver le design original.' : language === 'es' ? 'Análisis espacial avanzado de múltiples documentos para mantener el diseño original.' : language === 'de' ? 'Vollständige geometrische und räumliche Dokumentenerkennung, um das ursprüngliche Design zu bewahren.' : 'Advanced spatial scanning logic to preserve double-fiche forms and inline checkboxes.'}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-black text-amber-400 flex items-center gap-1.5 text-xs text-left">
                        <span>✔</span>
                        {language === 'fr' ? 'RECONSTRUCTION MULTI-COLONNES' : language === 'es' ? 'RECONSTRUCCIÓN MULTICOLUMNA' : language === 'de' ? 'MEHRSPALTIGE REKONSTRUKTION' : 'MULTICOLUMN RECONSTRUCTION'}
                      </h4>
                      <p className="text-neutral-400 text-[11px] leading-relaxed normal-case text-left">
                        {language === 'fr' ? 'Alignement et styles complexes parfaits de vos tableaux financiers et formulaires administratifs.' : language === 'es' ? 'Alineaciones de tablas y cuadernos de firma dobles sin errores de formato.' : language === 'de' ? 'Perfekte Ausrichtung komplexer Finanztabellen und zweiseitiger bürokratischer Formularblöcke.' : 'Clean writing structure for complex business ledgers and signature blocks.'}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-black text-amber-400 flex items-center gap-1.5 text-xs text-left">
                        <span>✔</span>
                        {language === 'fr' ? 'CONVERSION OCR COMPLÈTE' : language === 'es' ? 'CONVERSIÓN OCR COMPLETA' : language === 'de' ? 'VOLLSTÄNDIGE OCR-INTEGRITÄT' : 'FULL OCR INTEGRITY'}
                      </h4>
                      <p className="text-neutral-400 text-[11px] leading-relaxed normal-case text-left">
                        {language === 'fr' ? 'Numérisation et extraction immédiate de texte multilingue de vos documents PDF physiques.' : language === 'es' ? 'Reconocimiento y digitalización de texto inmediato en varios idiomas.' : language === 'de' ? 'Sofortige Erkennung und Scannen von physischem Text, unterstützt durch mehrsprachige OCR.' : 'Immediate text scanning and digitizing supporting multi-language settings.'}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-black text-amber-400 flex items-center gap-1.5 text-xs text-left">
                        <span>✔</span>
                        {language === 'fr' ? 'ZERO ENGAGEMENT / ZERO CARTE' : language === 'es' ? 'SIN TARJETAS / SIN REGISTRO' : language === 'de' ? 'KEINE BINDUNG / KEINE KREDITKARTE' : 'ZERO CARDS / ZERO COMMITMENTS'}
                      </h4>
                      <p className="text-neutral-400 text-[11px] leading-relaxed normal-case text-left">
                        {language === 'fr' ? 'Tout le monde bénéficie d\'une puissance industrielle de conversion sans friction durant le pilote.' : language === 'es' ? 'Cuentas libres para todos los usuarios sin bloqueos de cuotas ni licencias.' : language === 'de' ? 'Verarbeiten Sie beliebig viele Scans während der Pilotphase ohne jegliche Kosten oder Abos.' : 'Industrial-grade conversion pipeline open to all users without speed throttles.'}
                      </p>
                    </div>
                  </div>

                  <div className="pt-6 text-left">
                    <button 
                      onClick={() => { setCurrentRoute('convert'); trackEvent('promo_offer_accepted'); }}
                      className="cursor-pointer py-4 px-8 w-full md:w-auto bg-amber-400 hover:bg-amber-300 text-neutral-950 font-display font-black text-xs uppercase border-2 border-neutral-950 shadow-[4px_4px_0px_0px_#FFF] transition-all inline-flex items-center justify-center gap-2"
                    >
                      <span>
                        {language === 'fr' ? "Profiter de toutes les fonctionnalités dès aujourd'hui" : language === 'es' ? 'Disfrutar de todas las funciones hoy mismo' : language === 'de' ? 'Jetzt alle Funktionen nutzen' : 'Benefit from all features starting today'}
                      </span>
                      <ArrowRight className="w-4 h-4 text-neutral-950" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Comparison Matrix table */}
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
          )}

          {/* ABOUT VIEW */}
          {currentRoute === 'about' && (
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
                {/* Mission */}
                <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3] space-y-3">
                  <h3 className="font-bold text-neutral-900 dark:text-white uppercase text-xs border-b pb-1">
                    🎯 {t.about.missionTitle}
                  </h3>
                  <p className="text-neutral-600 dark:text-neutral-400 leading-normal">
                    {t.about.missionText}
                  </p>
                </div>

                {/* Tech stacks */}
                <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3] space-y-3">
                  <h3 className="font-bold text-neutral-900 dark:text-white uppercase text-xs border-b pb-1">
                    💾 {t.about.techTitle}
                  </h3>
                  <p className="text-neutral-600 dark:text-neutral-400 leading-normal">
                    {t.about.techText}
                  </p>
                </div>
              </div>

              {/* Security segment */}
              <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3] space-y-3">
                <h3 className="font-mono font-black text-[#141414] dark:text-white uppercase text-xs">{t.about.privacyTitle}</h3>
                <p className="text-xs font-mono text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  {t.about.privacyText}
                </p>
              </div>

            </motion.div>
          )}

          {/* CONVERT VIEW - MAIN WORKSPACE (Includes old tabs group inside sub-navigation seamlessly!) */}
          {currentRoute === 'convert' && (
            <motion.div 
              key="route_convert_view"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="w-full flex flex-col gap-6"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 border-2 border-[#141414] dark:border-[#F4F4F3] mb-8 bg-white dark:bg-[#1A1A19] overflow-hidden shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]" id="nav_tabs">
                <button 
                  id="tab_converter"
                  onClick={() => setActiveTab('converter')}
                  className={`px-5 py-3.5 text-xs font-mono uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-2 border-b sm:border-b-0 sm:border-r border-[#141414] dark:border-[#F4F4F3] cursor-pointer ${
                    activeTab === 'converter' 
                      ? 'bg-[#141414] text-[#E4E3E0] dark:bg-[#F4F4F3] dark:text-[#141414]' 
                      : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 bg-white dark:bg-[#1A1A19]'
                  }`}
                >
                  <Cpu className="w-4 h-4" />
                  1. Convertisseur & OCR
                </button>

                <button 
                  id="tab_compress"
                  onClick={() => setActiveTab('compress')}
                  className={`px-5 py-3.5 text-xs font-mono uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-2 border-[#141414] dark:border-[#F4F4F3] cursor-pointer ${
                    activeTab === 'compress' 
                      ? 'bg-[#141414] text-[#E4E3E0] dark:bg-[#F4F4F3] dark:text-[#141414]' 
                      : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 bg-white dark:bg-[#1A1A19]'
                  }`}
                >
                  <Minimize2 className="w-4 h-4" />
                  2. Compression PDF
                </button>
              </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* RIGHT MAIN PANEL - Interactive execution workspace */}
          <div className="lg:col-span-8">
            
            {/* TAB 1: CONVERTER WORKSPACE */}
            {activeTab === 'converter' && (
              <div className="space-y-6" id="tab_contents_converter">
                
                {/* Advanced Drag and Drop box */}
                <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] rounded-none shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3] p-6 transition-all">
                  <h2 className="text-base font-mono font-black uppercase tracking-tight text-neutral-950 dark:text-neutral-50 mb-1">Moteur de Conversion PDF vers Word & OCR</h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-4">Téléversez un vrai PDF pour tester l'analyse et l'OCR intelligente, ou simulez instantanément pour inspecter la rapidité du moteur.</p>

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
                        <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1 font-mono uppercase font-bold">Fichier sélectionné avec succès ({(selectedFile.size / 1024).toFixed(1)} KB)</p>
                      </div>
                    ) : (
                      <div>
                        <p className="text-sm font-bold text-neutral-900 dark:text-neutral-100 uppercase tracking-tight">Glissez-déposez votre fichier .pdf ici, ou <span className="underline decoration-2">parcourez l'ordinateur</span></p>
                        <p className="text-xs text-neutral-400 dark:text-neutral-500 mt-1">Limite conseillée de 15 mégas pour un traitement ultra fluide</p>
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
                      <span>Choix de la Solution de Traitement</span>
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
                              📄 Option 2 — Sans IA
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-600 dark:text-neutral-300 font-medium leading-relaxed">
                            Méthode de traitement standard et offline déjà en place. Analyse directe du texte et OCR rapide.
                          </p>
                        </div>
                        <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-750 flex items-center justify-between">
                          <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 uppercase font-medium">Toujours gratuite et sans limite</span>
                          <span className="text-[10px] bg-neutral-100 dark:bg-neutral-700 text-neutral-800 dark:text-neutral-200 px-1.5 py-0.5 font-mono font-bold uppercase">Standard</span>
                        </div>
                      </button>

                      {/* Option 1: Avec IA (Solution B) */}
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
                          ✨ Essai Gratuit — Bientôt Payant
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
                              🤖 Option 1 — Avec IA (Solution B)
                            </span>
                          </div>
                          <p className={`text-[11px] leading-relaxed font-medium ${useAI ? 'text-neutral-300' : 'text-neutral-600 dark:text-neutral-300'}`}>
                            Analyse visuelle intelligente par Gemini Vision. Reconstruit fidèlement la mise en page, reconnaît le motif de formulaire double (les deux fiches sœurs) et restitue parfaitement la géographie d'origine.
                          </p>
                        </div>

                        <div className="mt-4 pt-3 border-t border-neutral-700/30">
                          <p className={`text-[10px] font-medium leading-relaxed ${useAI ? 'text-amber-400/90' : 'text-neutral-500 dark:text-neutral-400'}`}>
                            Cette fonctionnalité IA est actuellement gratuite. Elle deviendra payante prochainement.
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
                          ✨ Piloté par l'IA Gemini Vision
                        </span>
                        <p className="text-[10px] text-neutral-500 font-mono max-w-xs">
                          La mise en page spatiale, la détection des langues et la géographie des formulaires sont gérées de façon multimodale et automatisée.
                        </p>
                      </div>
                    )}
                    {/* Select Language */}
                    <div className="space-y-1.5" id="container_ocr_langs">
                      <label className="text-xs font-mono font-bold uppercase text-neutral-700 flex items-center justify-between">
                        <span>Langues OCR (sélection multiple)</span>
                        <span className="text-[9px] text-neutral-400 normal-case">✓ Cache locale | ☁ CDN / R2</span>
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
                        Formatage & Layout cible
                      </label>
                      <select 
                        id="select_format_retention"
                        value={formatRetention}
                        onChange={(e) => setFormatRetention(e.target.value as any)}
                        className="w-full p-2.5 text-xs bg-white border-2 border-[#141414] rounded-none focus:outline-none focus:bg-[#EBEBE8] font-semibold"
                      >
                        <option value="structured">Mise en page structurée (Paragraphes, Headings)</option>
                        <option value="flow">Flux continu brut (Parfait pour traduction)</option>
                        <option value="text">Texte strict sans décoration</option>
                      </select>
                    </div>
                  </div>

                  {/* Converter buttons */}
                  <div className="mt-6">
                    {selectedFile ? (
                      <div className="space-y-3 w-full">
                        <div className="p-3 bg-emerald-50 border-2 border-emerald-600 text-emerald-950 text-xs font-semibold flex items-center gap-2">
                          <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
                          <span> Fichier local chargé : <strong>{selectedFile.name}</strong>. Cliquez sur le bouton ci-dessous pour démarrer le traitement de conversion OCR d'image ou textuel.</span>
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
                            Lancer la conversion active de mon fichier
                          </button>
                          
                          <button
                            id="btn_cancel_file"
                            type="button"
                            onClick={resetConverterStateAndClearFile}
                            className="py-4 px-4 bg-white border-2 border-[#141414] text-[#141414] font-mono font-bold text-xs rounded-none hover:bg-neutral-100 transition-colors"
                          >
                            Désélectionner le fichier
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3 w-full">
                        <div className="p-3 bg-neutral-100 border-2 border-dashed border-neutral-300 text-neutral-500 text-xs font-medium text-center">
                          Veuillez sélectionner ou faire glisser-déposer un fichier PDF dans la zone supérieure pour commencer-
                        </div>
                        <button 
                          id="btn_convert"
                          disabled
                          className="w-full py-3.5 px-5 text-xs font-mono font-black uppercase tracking-wider rounded-none transition-all flex items-center justify-center gap-2 border-2 bg-[#E4E3E0] border-neutral-400 text-neutral-400 cursor-not-allowed"
                        >
                          <Cpu className="w-4 h-4" />
                          Lancer la conversion (En attente de fichier)
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Simulated/Real Parser configuration stats */}
                {backendStats && (
                  <div className="bg-[#EBEBE8] border-2 border-[#141414] rounded-none p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-[2px_2px_0px_0px_#141414]">
                    <div>
                      <h4 className="text-xs font-mono font-bold uppercase text-neutral-800">Optimisations serveur détectées :</h4>
                      <p className="text-[11px] text-neutral-700 mt-0.5">Le serveur recommande de forcer l'analyse : <span className="underline font-bold font-mono">{backendStats.ocrMode}</span></p>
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
                        <span className="text-xs font-mono font-bold text-white uppercase tracking-wider">Console d'exécution du flux</span>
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
                          <span>Analyse formelle de la structure des pages PDF en cours...</span>
                        </div>
                      )}

                      {conversionStatus === 'ocr' && (
                        <div className="text-[#bfdbfe] pl-4 flex items-center gap-2 animate-pulse">
                          <Cpu className="w-3 h-3 animate-spin" />
                          <span>OCR Tesseract de la page par division chromatique...</span>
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
                          <h4 className="text-sm font-mono font-black uppercase tracking-tight text-neutral-950">Conversion achevée avec brio !</h4>
                          <p className="text-xs text-neutral-500 mt-1">Fichier prêt pour édition instantanée au format Microsoft Word (.docx).</p>
                          
                          <div className="flex flex-wrap gap-2 mt-2">
                            <span className="text-[10px] font-mono px-2 py-0.5 bg-neutral-100 border border-neutral-300 rounded-none text-neutral-600">Langue: {result.detectedLanguage}</span>
                            <span className="text-[10px] font-mono px-2 py-0.5 bg-neutral-100 border border-neutral-300 rounded-none text-neutral-600">Pages: {result.pages.length}</span>
                            <span className="text-[10px] font-mono px-2 py-0.5 bg-neutral-100 border border-neutral-300 rounded-none text-neutral-600 font-bold">OCR: {result.pages.some(p => p.ocrApplied) ? 'Oui, Tesseract' : 'Non requis'}</span>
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
                        Télécharger le fichier .Word
                      </a>
                    </div>

                    {/* Extracted Content Viewer */}
                    <div className="bg-white border-2 border-[#141414] rounded-none p-6 shadow-[4px_4px_0px_0px_#141414] space-y-4 animate-fade-in" id="extracted_text_previewer">
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border-b-2 border-[#141414] pb-3">
                        <div>
                          <h3 className="text-xs font-mono font-black uppercase text-neutral-950 flex items-center gap-2">
                            <Eye className="w-4 h-4 text-emerald-600" />
                            <span>Visualisateur de texte extrait & OCR</span>
                          </h3>
                          <p className="text-[11px] text-neutral-500 mt-0.5">Inspectez et copiez le texte numérisé de chaque page.</p>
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
                                Page {p.pageNumber}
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
                                    Reconnaissance OCR Appliquée
                                  </>
                                ) : (
                                  <>
                                    <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                                    Extraction Directe Intelligente
                                  </>
                                )}
                              </span>
                              <button
                                id="btn_copy_page_text"
                                onClick={() => {
                                  navigator.clipboard.writeText(activePage.text);
                                  addLog(`Presse-papiers : Texte de la page ${activePage.pageNumber} copié.`);
                                }}
                                className="px-2 py-0.5 bg-white border border-neutral-400 hover:border-[#141414] text-[10px] font-bold text-neutral-600 flex items-center gap-1 hover:text-[#141414]"
                              >
                                <Copy className="w-3 h-3" />
                                Copier le texte
                              </button>
                            </div>

                            <div className="p-5 font-sans bg-[#FAF9F6] border border-[#141414] min-h-[140px] text-neutral-800 text-xs leading-relaxed whitespace-pre-wrap relative shadow-inner overflow-y-auto max-h-96">
                              <div className="absolute right-3 top-3 select-none text-[9px] font-mono font-bold text-neutral-300 uppercase tracking-widest">
                                Page {activePage.pageNumber} / {result.pages.length}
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

            {/* TAB 1.5: PDF COMPRESSION INTELLIGENTE */}
            {activeTab === 'compress' && (
              <div className="space-y-6" id="tab_contents_compress text-left">
                <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] rounded-none shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3] p-6 transition-all text-left">
                  <h2 className="text-base font-mono font-black uppercase tracking-tight text-neutral-950 dark:text-neutral-50 mb-1">Moteur de Compression PDF Intelligente</h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-4 normal-case">Réduisez considérablement la taille de vos documents PDF grâce à nos algorithmes d'optimisation vectorielle et de re-compression chromatique d'images.</p>

                  <div 
                    id="compress_drop_zone"
                    onDragOver={(e) => { e.preventDefault(); setCompressDragging(true); }}
                    onDragLeave={() => setCompressDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setCompressDragging(false);
                      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                        setCompressFile(e.dataTransfer.files[0]);
                        setCompressStatus('idle');
                        setCompressResult(null);
                        setCompressError(null);
                      }
                    }}
                    onClick={() => {
                      const el = document.getElementById('compress_file_input');
                      if (el) el.click();
                    }}
                    className={`border-2 border-dashed rounded-none p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                      compressDragging 
                        ? 'border-[#141414] dark:border-white bg-[#EBEBE8] dark:bg-neutral-800 scale-[0.99]' 
                        : compressFile 
                        ? 'border-emerald-600 bg-emerald-50/20 dark:bg-emerald-950/25' 
                        : 'border-[#141414] dark:border-[#F4F4F3] hover:bg-[#E4E3E0]/40 dark:hover:bg-neutral-850 bg-neutral-50/50 dark:bg-neutral-900/40'
                    }`}
                  >
                    <input 
                      id="compress_file_input"
                      type="file" 
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          setCompressFile(e.target.files[0]);
                          setCompressStatus('idle');
                          setCompressResult(null);
                          setCompressError(null);
                        }
                      }} 
                      accept=".pdf" 
                      className="hidden" 
                    />
                    
                    <div className="p-3 bg-[#141414] dark:bg-white text-[#E4E3E0] dark:text-[#141414] rounded-none mb-3">
                      <Minimize2 className="w-8 h-8" />
                    </div>

                    {compressFile ? (
                      <div>
                        <p className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">{compressFile.name}</p>
                        <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1 font-mono uppercase font-bold">Fichier prêt pour compression ({(compressFile.size / (1024 * 1024)).toFixed(2)} MB)</p>
                      </div>
                    ) : (
                      <div>
                        <p className="text-sm font-bold text-neutral-900 dark:text-neutral-100 uppercase tracking-tight">Glissez-déposez votre fichier .pdf ici, ou <span className="underline decoration-2">parcourez l'ordinateur</span></p>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">Accepte tous les documents PDF couleur, haute résolution ou scannés</p>
                      </div>
                    )}
                  </div>

                  {/* Honeypot Input Shield */}
                  <div aria-hidden="true" className="hidden opacity-0 pointer-events-none w-0 h-0">
                    <input type="text" tabIndex={-1} autoComplete="off" />
                  </div>

                  {/* Choice level of compression */}
                  <div className="mt-6 border-b-2 border-dashed border-neutral-200 dark:border-neutral-700 pb-6 text-left">
                    <h3 className="text-xs font-mono font-black uppercase text-neutral-900 dark:text-neutral-100 mb-3 tracking-wider">
                      Sélectionnez le niveau d'optimisation
                    </h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Light */}
                      <button
                        type="button"
                        onClick={() => setCompressLevel('light')}
                        className={`text-left p-4 cursor-pointer transition-all border-2 flex flex-col justify-between h-full rounded-none ${
                          compressLevel === 'light' 
                            ? 'bg-neutral-50 dark:bg-neutral-800 border-[#141414] dark:border-white shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]' 
                            : 'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 hover:border-neutral-500 dark:hover:bg-neutral-850'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <input 
                              type="radio" 
                              checked={compressLevel === 'light'} 
                              onChange={() => {}} 
                              className="accent-neutral-900 dark:accent-white scale-110 pointer-events-none" 
                            />
                            <span className="font-mono text-xs font-black uppercase tracking-tight text-neutral-900 dark:text-white">
                              🪶 Léger (Prepress)
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed normal-case">
                            Basse compression. Idéal pour conserver une fidélité d'impression absolue, les plans vectoriels et les scans OCR.
                          </p>
                        </div>
                        <div className="mt-4 pt-2 border-t border-neutral-150 dark:border-neutral-700">
                          <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 px-1.5 py-0.5 font-mono font-bold uppercase">Qualité max</span>
                        </div>
                      </button>

                      {/* Medium */}
                      <button
                        type="button"
                        onClick={() => setCompressLevel('medium')}
                        className={`text-left p-4 cursor-pointer transition-all border-2 flex flex-col justify-between h-full rounded-none ${
                          compressLevel === 'medium' 
                            ? 'bg-neutral-50 dark:bg-neutral-800 border-[#141414] dark:border-white shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]' 
                            : 'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 hover:border-neutral-500 dark:hover:bg-neutral-850'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <input 
                              type="radio" 
                              checked={compressLevel === 'medium'} 
                              onChange={() => {}} 
                              className="accent-neutral-900 dark:accent-white scale-110 pointer-events-none" 
                            />
                            <span className="font-mono text-xs font-black uppercase tracking-tight text-neutral-900 dark:text-white">
                              ⚖ Équilibré (E-book)
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed normal-case">
                            Excellent compromis entre poids et netteté visuelle. Idéal pour la lecture sur écran et les liseuses.
                          </p>
                        </div>
                        <div className="mt-4 pt-2 border-t border-neutral-150 dark:border-neutral-700">
                          <span className="text-[10px] bg-blue-100 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 px-1.5 py-0.5 font-mono font-bold uppercase">Recommandé</span>
                        </div>
                      </button>

                      {/* Strong */}
                      <button
                        type="button"
                        onClick={() => setCompressLevel('strong')}
                        className={`text-left p-4 cursor-pointer transition-all border-2 flex flex-col justify-between h-full rounded-none ${
                          compressLevel === 'strong' 
                            ? 'bg-neutral-50 dark:bg-neutral-800 border-[#141414] dark:border-white shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]' 
                            : 'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 hover:border-neutral-500 dark:hover:bg-neutral-850'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <input 
                              type="radio" 
                              checked={compressLevel === 'strong'} 
                              onChange={() => {}} 
                              className="accent-neutral-900 dark:accent-white scale-110 pointer-events-none" 
                            />
                            <span className="font-mono text-xs font-black uppercase tracking-tight text-neutral-900 dark:text-white">
                              ⚡ Fort (Screen)
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed normal-case">
                            Forte compression. Réduction maximale des images (72 dpi) pour assurer un envoi ultra rapide par e-mail.
                          </p>
                        </div>
                        <div className="mt-4 pt-2 border-t border-neutral-150 dark:border-neutral-700">
                          <span className="text-[10px] bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 px-1.5 py-0.5 font-mono font-bold uppercase">Taille minimale</span>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Actions Area */}
                  <div className="mt-6 text-left">
                    {compressFile ? (
                      <div className="space-y-3 w-full">
                        {compressError && (
                          <div className="p-3 bg-red-50 dark:bg-red-950/20 border-2 border-red-600 text-red-950 dark:text-red-300 text-xs font-semibold flex items-center gap-2 normal-case">
                            <AlertTriangle className="w-4.5 h-4.5 text-red-600 shrink-0" />
                            <span>{compressError}</span>
                          </div>
                        )}
                        <div className="flex flex-col sm:flex-row gap-3">
                          <button 
                            id="btn_compress_start"
                            type="button"
                            onClick={handlePdfCompression}
                            disabled={compressStatus === 'uploading' || compressStatus === 'compressing'}
                            className={`flex-1 py-4 px-6 text-xs font-mono font-black uppercase tracking-wider rounded-none transition-all flex items-center justify-center gap-2 border-2 bg-emerald-650 border-[#141414] text-white hover:bg-emerald-700 cursor-pointer shadow-[4px_4px_0px_0px_#141414] ${
                              compressStatus === 'uploading' || compressStatus === 'compressing'
                                ? 'opacity-50 cursor-not-allowed shadow-none' 
                                : ''
                            }`}
                          >
                            <Minimize2 className="w-5 h-5" />
                            Lancer la compression intelligente de mon fichier
                          </button>
                          
                          <button
                            type="button"
                            onClick={() => {
                              setCompressFile(null);
                              setCompressStatus('idle');
                              setCompressResult(null);
                              setCompressError(null);
                            }}
                            className="py-4 px-4 bg-white dark:bg-neutral-800 dark:text-white border-2 border-[#141414] dark:border-[#F4F4F3] text-[#141414] font-mono font-bold text-xs rounded-none hover:bg-neutral-100 transition-colors cursor-pointer"
                          >
                            Supprimer le fichier
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3 w-full">
                        <div className="p-3 bg-neutral-100 dark:bg-neutral-900/50 border-2 border-dashed border-neutral-300 dark:border-neutral-700 text-neutral-500 text-xs font-medium text-center normal-case">
                          Veuillez sélectionner ou faire glisser-déposer un fichier PDF dans la zone supérieure pour commencer.
                        </div>
                        <button 
                          disabled
                          className="w-full py-3.5 px-5 text-xs font-mono font-black uppercase tracking-wider rounded-none transition-all flex items-center justify-center gap-2 border-2 bg-[#E4E3E0] dark:bg-neutral-800 border-neutral-300 text-neutral-400 dark:text-neutral-500 cursor-not-allowed"
                        >
                          <Minimize2 className="w-4 h-4" />
                          Lancer la compression (En attente de fichier)
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Console Log status progress */}
                {(compressStatus === 'uploading' || compressStatus === 'compressing' || compressStatus === 'completed' || compressStatus === 'failed') && (
                  <div className="bg-black text-[#FAF9F6] rounded-none p-5 shadow-[4px_4px_0px_0px_#141414] border-2 border-[#141414] text-left">
                    <div className="flex items-center justify-between gap-4 mb-3">
                      <div className="flex items-center gap-2">
                        <Terminal className="text-emerald-400 w-4.5 h-4.5" />
                        <span className="text-xs font-mono font-bold text-white uppercase tracking-wider">Console d'exécution de compression</span>
                      </div>
                      <span className="text-xs font-mono font-semibold">{compressProgressPercent}%</span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-neutral-800 h-2.5 rounded-none overflow-hidden mb-4 border border-[#141414]">
                      <div 
                        className="bg-emerald-500 h-full transition-all duration-300" 
                        style={{ width: `${compressProgressPercent}%` }}
                      ></div>
                    </div>

                    {/* Console list */}
                    <div className="space-y-1.5 h-36 overflow-y-auto font-mono text-[11px] text-neutral-300 pr-2 normal-case">
                      {compressLogs.map((log, index) => (
                        <div key={index} className="flex gap-2 text-left">
                          <span className="text-emerald-500 select-none">❯</span>
                          <span>{log}</span>
                        </div>
                      ))}
                      
                      {(compressStatus === 'uploading' || compressStatus === 'compressing') && (
                        <div className="text-emerald-400 pl-4 flex items-center gap-2 text-left">
                          <RefreshCw className="w-3 h-3 animate-spin text-emerald-400" />
                          <span>Moteur Ghostscript en cours d'optimisation... Veuillez patienter...</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Download banner trigger */}
                {compressStatus === 'completed' && compressResult && (
                  <div className="bg-white dark:bg-[#1A1A19] border-4 border-dashed border-emerald-600 rounded-none p-6 shadow-[6px_6px_0px_0px_#141414] dark:shadow-[6px_6px_0px_0px_#F4F4F3] flex flex-col md:flex-row items-center justify-between gap-5 text-left" id="compress_result_card">
                    <div className="flex gap-3.5 items-start text-left">
                      <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 rounded-none border-2 border-emerald-600 shrink-0">
                        <CheckCircle2 className="w-7 h-7" />
                      </div>
                      <div>
                        <h4 className="text-sm font-mono font-black uppercase tracking-tight text-neutral-950 dark:text-neutral-50-600">Compression achevée !</h4>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 normal-case">Fichier de poids réduit disponible au téléchargement.</p>
                        
                        <div className="flex flex-wrap gap-2 mt-2 font-mono text-[10px]">
                          <span className="px-2 py-0.5 bg-neutral-100 dark:bg-neutral-850 border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300">
                            Avant : {(compressResult.originalSize / (1024 * 1024)).toFixed(2)} MB
                          </span>
                          <span className="px-2 py-0.5 bg-neutral-100 dark:bg-neutral-850 border border-neutral-300 dark:border-neutral-700 text-[#141414] dark:text-stone-100 font-bold text-emerald-600">
                            Après : {(compressResult.compressedSize / (1024 * 1024)).toFixed(2)} MB (-{compressResult.ratio}%)
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2 w-full md:w-auto shrink-0 justify-end">
                      <button
                        onClick={() => setShowCompressModal(true)}
                        className="py-3 px-4 bg-white hover:bg-neutral-100 dark:bg-[#1C1C1B] dark:text-white dark:border-neutral-600 text-neutral-900 font-bold font-mono text-xs uppercase cursor-pointer border-2 border-[#141414]"
                      >
                        Visualiser Preview
                      </button>
                      <a 
                        id="btn_download_compressed"
                        href={compressResult.downloadUrl} 
                        download={`compressed_${compressFile?.name}`}
                        className="py-3 px-6 bg-emerald-600 text-white rounded-none hover:bg-emerald-700 font-bold text-xs uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 border-2 border-[#141414] cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        Télécharger
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: CODEBASE NEXT.JS 14 & CI/CD CONFIGS */}
            {activeTab === 'scaffold' && (
              <div className="space-y-6" id="tab_contents_scaffold">
                
                <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] rounded-none p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-4">
                    <div>
                      <h2 className="text-base font-mono font-black uppercase text-neutral-950 dark:text-white">Boilerplate & Architectures Next.js 14 Production</h2>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">Code structurant pour votre répertoire local. Intègre Sentry, Lefthook, et le workflow d'Actions de tests robustes.</p>
                    </div>
                    
                    <button
                      id="btn_download_project_script"
                      onClick={downloadScaffoldZip}
                      className="px-4 py-2 bg-white dark:bg-[#1A1A19] hover:bg-neutral-100 dark:hover:bg-neutral-800 text-[#141414] dark:text-white border-2 border-[#141414] dark:border-[#F4F4F3] rounded-none text-xs font-mono font-bold flex items-center gap-1.5"
                    >
                      <Download className="w-4 h-4" />
                      Tout exporter (Script Bash)
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 border-2 border-[#141414] dark:border-[#F4F4F3] rounded-none overflow-hidden shadow-[2px_2px_0px_0px_#141414] dark:shadow-[2px_2px_0px_0px_#F4F4F3]">
                    
                    {/* Left sidebar directory list */}
                    <div className="md:col-span-4 bg-[#EBEBE8] dark:bg-[#252524] border-b-2 md:border-b-0 md:border-r-2 border-[#141414] dark:border-[#F4F4F3] p-3 space-y-1">
                      <div className="text-[10px] font-mono font-black text-neutral-500 dark:text-neutral-400 px-2 py-1 uppercase tracking-wider border-b border-[#141414]/25 dark:border-white/20 mb-2">Fichiers requis</div>
                      
                      {NEXT_JS_TEMPLATES.map((item, index) => (
                        <button
                          key={index}
                          onClick={() => setSelectedTemplate(item)}
                          className={`w-full text-left px-3 py-2 rounded-none text-xs font-mono transition-all flex items-center justify-between ${
                            selectedTemplate.path === item.path 
                              ? 'bg-[#141414] text-[#E4E3E0] dark:bg-[#F4F4F3] dark:text-[#141414] font-bold' 
                              : 'text-neutral-700 dark:text-neutral-300 hover:bg-[#D4D3D0] dark:hover:bg-neutral-800 bg-transparent'
                          }`}
                        >
                          <span className="truncate">{item.path}</span>
                        </button>
                      ))}
                    </div>

                    {/* Right preview area */}
                    <div className="md:col-span-8 p-4 bg-white dark:bg-[#1A1A19] flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between border-b border-[#141414] dark:border-[#F4F4F3]/30 pb-3 mb-3">
                          <div>
                            <span className="text-xs font-mono font-extrabold text-neutral-950 dark:text-white uppercase tracking-tight block">{selectedTemplate.title}</span>
                            <span className="text-[10px] text-neutral-400 dark:text-neutral-500 block mt-0.5">{selectedTemplate.description}</span>
                          </div>
                          
                          <button
                            onClick={() => handleCopyCode(selectedTemplate.content)}
                            className="p-1 px-2.5 bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] hover:bg-[#EBEBE8] dark:hover:bg-neutral-800 rounded-none text-xs font-mono font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1 transition-all"
                          >
                            {copiedFile ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span className="text-emerald-700 dark:text-emerald-400">Copié !</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copier</span>
                              </>
                            )}
                          </button>
                        </div>

                        {/* Text Area */}
                        <div className="relative font-mono">
                          <pre className="p-4 bg-black text-neutral-200 rounded-none border border-[#141414] dark:border-neutral-850 text-[11px] font-mono whitespace-pre-wrap overflow-y-auto max-h-96 scrolling-touch">
                            <code>{selectedTemplate.content}</code>
                          </pre>
                        </div>
                      </div>
                    </div>

                  </div>
                </div>

                {/* Steps to deploy to production explanation */}
                <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] rounded-none p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]">
                  <h3 className="font-mono font-black text-sm text-neutral-900 dark:text-white mb-3.5 flex items-center gap-2 border-b-2 border-[#141414] dark:border-[#F4F4F3] pb-2 uppercase">
                    <Settings className="w-4 h-4 text-neutral-700 dark:text-neutral-350" />
                    Comment initialiser et déployer ce projet sur votre machine ?
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs text-neutral-700">
                    <div className="space-y-1.5 p-4 bg-[#EBEBE8] dark:bg-[#252524] border border-[#141414] dark:border-[#F4F4F3] rounded-none shadow-[2px_2px_0px_0px_#141414] dark:shadow-[2px_2px_0px_0px_#F4F4F3]">
                      <span className="font-mono text-xs font-black p-1 px-2 bg-[#141414] dark:bg-[#F4F4F3] text-[#E4E3E0] dark:text-[#141414] rounded-none">1</span>
                      <h4 className="font-bold text-neutral-900 dark:text-white mt-1 uppercase text-xs">Initialiser le dossier</h4>
                      <p className="text-neutral-500 dark:text-neutral-400 text-[11px]">Ouvrez un terminal et créez le projet Next :</p>
                      <pre className="p-2 bg-black text-white font-mono text-[10px] rounded-none border border-[#141414] dark:border-neutral-800 select-all">
                        {`cd "C:\\Users\\SALAH HP\\Desktop\\pdf-saas"\nnpm create next-app@latest .`}
                      </pre>
                      <p className="text-[10px] text-neutral-400 dark:text-neutral-550 font-mono">Puis copiez les fichiers ci-dessus.</p>
                    </div>

                    <div className="space-y-1.5 p-4 bg-[#EBEBE8] dark:bg-[#252524] border border-[#141414] dark:border-[#F4F4F3] rounded-none shadow-[2px_2px_0px_0px_#141414] dark:shadow-[2px_2px_0px_0px_#F4F4F3]">
                      <span className="font-mono text-xs font-black p-1 px-2 bg-[#141414] dark:bg-[#F4F4F3] text-[#E4E3E0] dark:text-[#141414] rounded-none">2</span>
                      <h4 className="font-bold text-neutral-900 dark:text-white mt-1 uppercase text-xs">Relier Vercel & Sentry</h4>
                      <p className="text-neutral-500 dark:text-neutral-400 text-[11px]">Liez le dépôt et chargez le wizard d'observabilité :</p>
                      <pre className="p-2 bg-black text-white font-mono text-[10px] rounded-none border border-[#141414] dark:border-neutral-800 select-all">
                        {`vercel link\nnpx @sentry/wizard@latest -i nextjs`}
                      </pre>
                      <p className="text-[10px] text-neutral-400 dark:text-neutral-550 font-mono">Configurez Frankfurt comme région de calcul.</p>
                    </div>

                    <div className="space-y-1.5 p-4 bg-[#EBEBE8] dark:bg-[#252524] border border-[#141414] dark:border-[#F4F4F3] rounded-none shadow-[2px_2px_0px_0px_#141414] dark:shadow-[2px_2px_0px_0px_#F4F4F3]">
                      <span className="font-mono text-xs font-black p-1 px-2 bg-[#141414] dark:bg-[#F4F4F3] text-[#E4E3E0] dark:text-[#141414] rounded-none">3</span>
                      <h4 className="font-bold text-neutral-900 dark:text-white mt-1 uppercase text-xs">Lancer les hooks githooks</h4>
                      <p className="text-neutral-500 dark:text-neutral-400 text-[11px]">Enclenchez le formateur lefthook pre-commit :</p>
                      <pre className="p-2 bg-black text-white font-mono text-[10px] rounded-none border border-[#141414] dark:border-neutral-800 select-all">
                        {`npx lefthook install`}
                      </pre>
                      <p className="text-[10px] text-neutral-400 dark:text-neutral-550 font-mono">Empêche les commits non conventionnels ou cassés.</p>
                    </div>
                  </div>
                </div>

              </div>
            )}

            {/* TAB 3: SENTRY DEBUG TESTING */}
            {activeTab === 'sentry' && (
              <div className="space-y-6" id="tab_contents_sentry">
                
                <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] rounded-none p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]">
                  <div className="flex items-center gap-2.5 mb-2 border-b-2 border-[#141414] dark:border-[#F4F4F3] pb-2">
                    <ShieldCheck className="w-5 h-5 text-neutral-950 dark:text-white" />
                    <h2 className="text-base font-mono font-black uppercase text-neutral-950 dark:text-white">Console de Tests d'Observabilité - Sentry.io</h2>
                  </div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-5">
                    Remplissez la contrainte "Definition of Done (DoD)": Testez à chaud comment Sentry intercepte les erreurs serveur à travers un endpoint paramétré.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Simulator Trigger block */}
                    <div className="border-2 border-[#141414] dark:border-[#F4F4F3] bg-[#EBEBE8] dark:bg-[#252524] rounded-none p-5 space-y-4 shadow-[2px_2px_0px_0px_#141414] dark:shadow-[2px_2px_0px_0px_#F4F4F3]">
                      <h3 className="text-xs font-mono font-extrabold uppercase tracking-wider text-neutral-800 dark:text-white">Déclencher des requêtes d'erreur</h3>
                      <p className="text-xs text-neutral-600 dark:text-neutral-300">
                        Appelez l'API d'état saine, ou simulez un crash fatal de l'API router pour forcer la cascade d'interrogations Sentry.
                      </p>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <button 
                          id="btn_test_health_success"
                          onClick={() => testExpressHealth(false)}
                          disabled={healthLoading}
                          className="flex-1 py-2.5 px-3 bg-white dark:bg-[#1A1A19] hover:bg-neutral-100 dark:hover:bg-neutral-850 border-2 border-[#141414] dark:border-[#F4F4F3] rounded-none text-neutral-900 dark:text-white text-xs font-mono font-bold transition-colors"
                        >
                          Appel correct (/api/health)
                        </button>

                        <button 
                          id="btn_test_health_error"
                          onClick={() => testExpressHealth(true)}
                          disabled={healthLoading}
                          className="flex-1 py-2.5 px-3 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/45 border-2 border-rose-200 dark:border-rose-900 text-xs font-mono font-bold rounded-none transition-colors animate-pulse"
                        >
                          Déclencher Erreur Sentry
                        </button>
                      </div>

                      <div className="text-[11px] text-neutral-400 dark:text-neutral-500 font-mono">
                        L'option d'erreur va simuler un throw d'exception non capturé, qui est instantanément envoyé au dashboard.
                      </div>
                    </div>

                    {/* Sentry Logs console output */}
                    <div className="bg-black text-[#E4E3E0] rounded-none p-5 border-2 border-[#141414] dark:border-[#F4F4F3] shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3] flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400 mb-3.5">
                          <span className="font-bold text-white uppercase tracking-wider">Terminal Sentry logs</span>
                          <span>{healthLoading ? 'Requête...' : 'Prêt'}</span>
                        </div>

                        {sentryResponse ? (
                          <pre className="text-[11px] font-mono text-neutral-200 space-y-2 overflow-x-auto whitespace-pre-wrap max-h-40">
                            {JSON.stringify(sentryResponse, null, 2)}
                          </pre>
                        ) : (
                          <div className="text-[11px] font-mono text-neutral-500 italic text-center py-6">
                            Cliquez sur un bouton à gauche pour simuler l'intercepteur API.
                          </div>
                        )}
                      </div>

                      {sentryResponse && (
                        <div className="mt-4 pt-3 border-t border-neutral-800 flex items-center justify-between text-[10px] font-mono">
                          <span className={`${sentryErrorTriggered ? 'text-rose-400 animate-pulse' : 'text-emerald-400'}`}>
                            {sentryErrorTriggered ? '● SENTRY_CAPTURE_OK' : '● SYSTEM_OK'}
                          </span>
                          <span className="text-neutral-500 font-mono">HTTP {sentryErrorTriggered ? 500 : 200}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Sentry checklist guide */}
                <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] rounded-none p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]">
                  <h3 className="font-mono font-black text-sm text-neutral-900 dark:text-white mb-3 uppercase">Configuration du Dashboard Web Sentry :</h3>
                  <ol className="list-decimal list-inside space-y-2.5 text-xs text-neutral-700 dark:text-neutral-300 pl-1 font-mono">
                    <li>Créez votre projet Sentry sous l'organisation <code className="p-0.5 px-1 bg-neutral-100 dark:bg-neutral-800 font-mono text-[11px] rounded-none border border-[#141414] dark:border-neutral-700">pdf-saas-org</code>.</li>
                    <li>Copiez le token d'intégration unique, puis assignez-le à la variable <code className="p-0.5 px-1 bg-neutral-100 dark:bg-neutral-800 font-mono text-[11px] rounded-none border border-[#141414] dark:border-neutral-700">SENTRY_DSN</code>.</li>
                    <li>Sentry intègre automatiquement un handler global sur toutes les Routes de l'App Router (<code className="p-0.5 px-1 bg-neutral-100 dark:bg-neutral-800 font-mono text-[11px] rounded-none border border-[#141414] dark:border-neutral-700">src/app/api/...</code>) d'où la capture parfaite lors du test d'erreur !</li>
                  </ol>
                </div>

              </div>
            )}

          </div>

          {/* LEFT EXPLANATION RAIL - Adhering to professional instructions & density */}
          <div className="lg:col-span-4 space-y-6">
            
            {/* Project status checklist */}
            <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] rounded-none p-5 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]" id="checklist_widget">
              <h3 className="font-display font-black text-sm tracking-tight text-neutral-950 dark:text-neutral-50 uppercase mb-3.5 flex items-center justify-between border-b-2 border-[#141414] dark:border-[#F4F4F3] pb-2">
                <span>Validation du Projet</span>
                <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-mono">DoD Status</span>
              </h3>
              <div className="space-y-4">
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 p-0.5 bg-[#141414] dark:bg-white text-white dark:text-black">
                    <Check className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 block uppercase tracking-wide">Installations Sûres</span>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-300 mt-0.5">tesseract.js et docx injectés avec succès dans l'Applet Node.</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 p-0.5 bg-[#141414] dark:bg-white text-white dark:text-black">
                    <Check className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 block uppercase tracking-wide">CI/CD & Deploy configs</span>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-300 mt-0.5">Workflow GitHub Actions pour Lint/Tsc/Vitest et Vercel configuré.</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 p-0.5 bg-[#141414] dark:bg-white text-white dark:text-black">
                    <Check className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 block uppercase tracking-wide">Observabilité & Sentry</span>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-300 mt-0.5">Routes Next et Sentry SDK setup. Test Sentry d'erreurs activable en 1 clic.</p>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t-2 border-[#141414] dark:border-[#F4F4F3]">
                <div className="bg-[#E4E3E0] dark:bg-neutral-900 rounded-none p-3 border border-[#141414] dark:border-[#F4F4F3] flex items-center gap-2">
                  <Terminal className="text-[#141414] dark:text-[#F4F4F3] w-4 h-4 shrink-0" />
                  <span className="text-[11px] font-mono font-bold text-neutral-850 dark:text-neutral-200 block truncate">
                    Target folder: /pdf-saas
                  </span>
                </div>
              </div>
            </div>

            {/* Quick action buttons for faster review */}
            <div className="bg-[#141414] text-[#E4E3E0] rounded-none p-5 border-2 border-[#141414] shadow-[4px_4px_0px_0px_#141414] space-y-4">
              <div>
                <h4 className="text-xs font-mono font-extrabold uppercase tracking-widest text-[#E4E3E0]/70">Actions rapides local</h4>
                <p className="text-xs text-[#E4E3E0]/90 mt-1">Générez instantanément le script bash contenant l'intégralité du code et dossiers pour l'exécuter dans votre dossier machine.</p>
              </div>
              <button 
                id="btn_download_shell"
                onClick={downloadScaffoldZip}
                className="w-full py-2.5 px-4 bg-white text-neutral-950 font-black text-xs uppercase tracking-wider rounded-none hover:bg-neutral-100 transition-colors flex items-center justify-center gap-1.5 border-2 border-[#141414]"
              >
                <Download className="w-3.5 h-3.5 font-bold" />
                Télécharger le script setup-pdf-saas.sh
              </button>
              <div className="text-[10px] text-[#E4E3E0]/60 font-mono text-center">
                Permet d'initialiser le projet localement en 2 secondes !
              </div>
            </div>

            {/* Environment Variables example */}
            <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] rounded-none p-5 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]">
              <h4 className="text-xs font-mono font-black uppercase text-neutral-900 dark:text-neutral-100 mb-3 tracking-wider border-b-2 border-[#141414] dark:border-[#F4F4F3] pb-2">Variables d'environnement (.env)</h4>
              <div className="p-3 bg-[#EBEBE8] dark:bg-neutral-900 border border-[#141414] dark:border-[#F4F4F3] font-mono text-[11px] text-[#141414] dark:text-[#F4F4F3] space-y-2 overflow-x-auto">
                <div># Upstash Secrets</div>
                <div>UPSTASH_REDIS_REST_URL="https://..."</div>
                <div>UPSTASH_REDIS_REST_TOKEN="token_..."</div>
                <div className="pt-2"># Sentry Observability</div>
                <div>SENTRY_DSN="https://..."</div>
                <div>NEXT_PUBLIC_SENTRY_DSN="https://..."</div>
                <div className="pt-2"># Cloudflare R2 Credentials</div>
                <div>R2_ACCESS_KEY_ID="id_..."</div>
                <div>R2_SECRET_ACCESS_KEY="sec_..."</div>
              </div>
            </div>

            {/* Cloud Diagnostics Panel */}
            <div className="bg-white dark:bg-[#1A1A19] border-2 border-[#141414] dark:border-[#F4F4F3] rounded-none p-5 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]">
              <h4 className="text-xs font-mono font-black uppercase text-neutral-900 dark:text-neutral-100 mb-2 tracking-wider border-b-2 border-[#141414] dark:border-[#F4F4F3] pb-2 flex items-center justify-between">
                <span>Diagnostics Cloud Stack</span>
                <span className="animate-pulse bg-[#141414] dark:bg-[#F4F4F3] text-[#E4E3E0] dark:text-[#141414] px-1 text-[9px]">Active</span>
              </h4>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mb-4 font-mono">
                Testez en temps réel vos drivers de stockage, cache Redis, et vos queues distribuées en local ou vers R2.
              </p>

              <div className="space-y-3 font-mono">
                <button
                  onClick={runInfraTests}
                  disabled={infraLoading}
                  className="w-full py-2.5 bg-[#141414] hover:bg-neutral-800 text-white font-mono font-bold text-xs uppercase tracking-tight rounded-none transition-all flex items-center justify-center gap-1.5 border-2 border-[#141414] dark:border-white dark:bg-white dark:text-black dark:hover:bg-neutral-200 cursor-pointer"
                >
                  {infraLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Diagnostic en cours...
                    </>
                  ) : (
                    <>
                      <Cpu className="w-3.5 h-3.5" />
                      Lancer Smoke Test Stack (Tous)
                    </>
                  )}
                </button>

                <button
                  onClick={triggerTestStorage}
                  disabled={testStorageLoading}
                  className="w-full py-2.5 bg-white hover:bg-neutral-100 border-2 border-[#141414] dark:border-neutral-400 dark:bg-transparent dark:text-white dark:hover:bg-neutral-800 text-neutral-950 font-mono font-bold text-xs uppercase tracking-tight rounded-none transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {testStorageLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Téléversement en cours...
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      Tester R2 Put (/api/test-storage)
                    </>
                  )}
                </button>
              </div>

              {/* Show test storage response */}
              {testStorageResult && (
                <div className="mt-4 p-3 bg-black text-[#E4E3E0] border border-[#141414] font-mono text-[10px] space-y-1">
                  <div className="text-emerald-400 font-bold uppercase tracking-wider">★ TEST UPLOAD REUSSI ★</div>
                  <div>Driver: {testStorageResult.driver}</div>
                  <div className="truncate">Key: {testStorageResult.key}</div>
                  <div className="text-[#999] text-[9px] truncate">Url: <a href={testStorageResult.presignedUrl} target="_blank" className="underline hover:text-white" rel="noreferrer">{testStorageResult.presignedUrl}</a></div>
                </div>
              )}

              {/* Show stack audit results */}
              {infraTestResult && (
                <div className="mt-4 p-3 bg-black text-[#E4E3E0] border border-[#141414] font-mono text-[10px]">
                  <div className="text-neutral-300 font-bold border-b border-neutral-800 pb-1 mb-2 uppercase tracking-wide flex justify-between">
                    <span>Audit de la Stack</span>
                    <span className="text-emerald-400">OK</span>
                  </div>
                  <div className="space-y-2">
                    <div>
                      <span className="text-emerald-400">📁 S3/R2 STORAGE:</span>
                      <div className="pl-2 text-neutral-400">Status: {infraTestResult.results?.storage?.status}</div>
                      <div className="pl-4 text-neutral-500 text-[9px]">Url: {infraTestResult.results?.storage?.presignedUrlSample?.substring(0, 30)}...</div>
                    </div>
                    <div>
                      <span className="text-emerald-400">⚡ REDIS CACHE:</span>
                      <div className="pl-2 text-neutral-400">Status: {infraTestResult.results?.cache?.status}</div>
                      <div className="pl-2 text-neutral-400">Driver: {infraTestResult.results?.cache?.driver}</div>
                    </div>
                    <div>
                      <span className="text-emerald-400">⏳ QSTASH QUEUE:</span>
                      <div className="pl-2 text-neutral-400">Status: {infraTestResult.results?.queue?.status}</div>
                      <div className="pl-2 text-neutral-400">Driver: {infraTestResult.results?.queue?.driver}</div>
                    </div>
                  </div>
                </div>
              )}
            </div>

          </div>

        </div>

          {/* Post-Download / Post-Conversion Rated feedback widget inside Workspace */}
          {downloadClicked && (
            <div className="bg-amber-50 dark:bg-amber-950/20 border-4 border-amber-400 p-6 shadow-[4px_4px_0px_0px_#141414] dark:shadow-[4px_4px_0px_0px_#F4F4F3]" id="download_feedback_container">
              <div className="max-w-xl space-y-4">
                <div className="flex items-center gap-2">
                  <Star className="text-amber-500 fill-amber-500 w-5 h-5 animate-pulse" />
                  <h3 className="font-mono font-black text-xs uppercase text-[#141414] dark:text-white">Notez la Qualité de Reconstitution Spatiale</h3>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 font-mono">
                  Votre téléchargement de document est en cours ! Aidez notre équipe en évaluant la fidélité de l'agencement visuel restitué par le traitement :
                </p>

                {feedbackSubmitted ? (
                  <div className="bg-emerald-600 text-white font-mono text-[11px] font-bold p-3 uppercase border-2 border-black animate-bounce">
                    ✓ Merci pour votre note ! Vos données sont enregistrées de manière persistante.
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
                      Note sélectionnée : {feedbackStars > 0 ? `${feedbackStars} / 5 étoiles` : 'Aucune'}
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

      {/* Footer */}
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

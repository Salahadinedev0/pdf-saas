export type ConversionStatus = 'idle' | 'loading' | 'parsing' | 'ocr' | 'formatting' | 'completed' | 'error';

export interface PDFPageData {
  pageNumber: number;
  text: string;
  hasSelectableText: boolean;
  ocrApplied: boolean;
  imagePreview?: string; // Base64 data URL for display
}

export interface ConversionResult {
  fileName: string;
  pages: PDFPageData[];
  detectedLanguage: string;
  wordBlobUrl?: string;
  wordFileName?: string;
}

export interface CodeTemplateFile {
  path: string;
  language: string;
  title: string;
  description: string;
  content: string;
}

/**
 * Highly robust utility to fix visual Arabic / RTL text extracted from PDFs.
 * Standardizes Arabic Presentation Forms to normal characters,
 * restores character logical order, handles numbers/punctuation,
 * and reconstructs the correct right-to-left reading flow.
 */
export function fixArabicAndRtlLine(text: string): string {
  if (!text) return "";

  // 1. Check if the text contains any Arabic characters (basic or presentation forms)
  const hasArabic = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
  if (!hasArabic) {
    return text;
  }

  // 2. Identify if this is visual/unshaped Arabic or spaced out.
  // - Contains presentation forms (isolated or shaped visual forms)
  const hasPresentationForms = /[\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);

  // - Or contains single-character spaces between Arabic letters (e.g., "ﺪ ﻣ ﺎ ﺤ ﻟ ا")
  // We use a robust statistical heuristic: if more than 40% of the Arabic tokens are 1-character long,
  // the text is spaced-out (unshaped letters with a single space between them).
  // Otherwise, they are normal multi-character Arabic words separated by word-boundary spaces.
  const wordsList = text.trim().split(/\s+/);
  const arabicWords = wordsList.filter(w => /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(w));
  const singleCharArabicWords = arabicWords.filter(w => w.length === 1);
  const isSpacedOut = arabicWords.length > 0 && (singleCharArabicWords.length / arabicWords.length > 0.4);

  if (!hasPresentationForms && !isSpacedOut) {
    // Normal logical, connected Arabic. Return as is to prevent any side effects on normal text.
    return text;
  }

  // 3. Define our word boundary placeholder.
  // Visual PDFs separate distinct words by larger gaps (2 or more spaces).
  // Intra-word letters are separated by exactly 1 space.
  const placeholder = " __RTL_WORD_SEP__ ";
  
  // Replace multiple spaces (2 or more) with our placeholder
  let mergedText = text.replace(/\s{2,}/g, placeholder);

  // 4. Split by the word separator placeholder to get individual blocks (words or tokens)
  const blocks = mergedText.split(placeholder.trim());

  const processedBlocks = blocks.map(block => {
    const trimmed = block.trim();
    if (!trimmed) return "";

    // If block is a URL or email, remove all internal spaces and preserve LTR order
    if (/^(https?:\/\/|www\.)/i.test(trimmed.replace(/\s+/g, "")) || /@/i.test(trimmed)) {
      return trimmed.replace(/\s+/g, "");
    }

    const blockHasArabic = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(trimmed);
    if (blockHasArabic) {
      // It's an Arabic word block.
      // Remove all single spaces (intra-word letter spacing)
      const cleaned = trimmed.replace(/\s+/g, "");
      
      // Since visual PDF extraction order is left-to-right (reversed),
      // we reverse the characters to restore logical right-to-left order.
      const chars = Array.from(cleaned);
      chars.reverse();
      const reversed = chars.join("");
      
      // Normalize presentation forms to standard Arabic characters so they shape & connect correctly
      return reversed.normalize("NFKC");
    }

    // If block consists only of digits, punctuation, and common symbols (often reversed in LTR extraction)
    const isPunctuationOrDigits = /^[0-9\s.,\/#!$%\^&\*;:{}=\-_`~()?[\]\u00A0\-\+]+$/.test(trimmed);
    if (isPunctuationOrDigits) {
      const cleaned = trimmed.replace(/\s+/g, "");
      
      // If it contains punctuation prefix (e.g. ". 1" -> ".1"), reverse to "1."
      const chars = Array.from(cleaned);
      chars.reverse();
      return chars.join("").trim();
    }

    // Otherwise (e.g. standard Latin words like "Instagram", "Tiktok"),
    // we clean internal spaces but do NOT reverse its letters.
    return trimmed.replace(/\s+/g, " ");
  });

  // 5. Since visual LTR extraction of RTL lines reverses the sequence of the words,
  // we reverse the list of processed blocks to restore the correct logical RTL reading order.
  processedBlocks.reverse();

  return processedBlocks.filter(b => b !== "").join(" ");
}

/**
 * Safely removes any control characters or invalid Unicode sequences
 * that would break XML generation in the Microsoft Word (.docx) file.
 */
export function sanitizeXmlString(str: string): string {
  if (!str) return "";
  // Strip characters outside the allowed XML 1.0 character range
  // Allowed range: #x9 | #xA | #xD | [#x20-#xD7FF] | [#xE000-#xFFFD] | [#x10000-#x10FFFF]
  try {
    return str.replace(/[^\x09\x0A\x0D\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "");
  } catch (e) {
    // Fallback if RegExp unicode flag is not fully supported in some environments
    return str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
  }
}

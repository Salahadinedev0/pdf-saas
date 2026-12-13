import type { ExtractedImage, ExtractedPage, RawTextItem } from "./types.js";
import { fixArabicAndRtlLine } from "./rtl-fixer.js";

export type ElementType = "paragraph" | "heading" | "list-item" | "table" | "image" | "page-break";

export interface HeadingElement {
  type: "heading";
  level: number;
  text: string;
}

export interface ParagraphElement {
  type: "paragraph";
  text: string;
}

export interface ListItemElement {
  type: "list-item";
  text: string;
  bulletType: "bullet" | "number";
  indent: number;
}

export interface TableElement {
  type: "table";
  rows: string[][];
}

export interface ImageElement {
  type: "image";
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
  data?: Uint8Array;
  mimeType?: "image/png" | "image/jpeg";
}

export interface PageBreakElement {
  type: "page-break";
}

export type DocumentElement =
  | HeadingElement
  | ParagraphElement
  | ListItemElement
  | TableElement
  | ImageElement
  | PageBreakElement;

export interface IntermediateDocument {
  elements: DocumentElement[];
  metadata: {
    title?: string;
    author?: string;
    createdAt?: string;
  };
}

export interface AnalyzeStructureOptions {
  includePageBreaks?: boolean;
  mode?: "structured" | "flow" | "text";
}

interface PositionedCell {
  x: number;
  right: number;
  text: string;
}

interface PendingTableRow {
  y: number;
  cells: PositionedCell[];
  items: RawTextItem[];
}

function alignTableColumns(pendingRows: PendingTableRow[]): string[][] {
  if (pendingRows.length === 0) return [];

  // Cluster column start X-coordinates across all rows so sparse rows stay aligned
  const allX: number[] = [];
  for (const row of pendingRows) {
    for (const c of row.cells) {
      allX.push(c.x);
    }
  }
  allX.sort((a, b) => a - b);

  const COL_CLUSTER_TOLERANCE = 32;
  const colAnchors: number[] = [];
  for (const x of allX) {
    const lastAnchor = colAnchors[colAnchors.length - 1];
    if (lastAnchor === undefined || x - lastAnchor > COL_CLUSTER_TOLERANCE) {
      colAnchors.push(x);
    }
  }

  // Also ensure we have at least as many columns as the max cell count in any row
  const maxCellsInAnyRow = Math.max(...pendingRows.map((r) => r.cells.length), 2);
  const useAnchors = colAnchors.length >= maxCellsInAnyRow && colAnchors.length <= maxCellsInAnyRow + 4;

  const rawRows: string[][] = pendingRows.map((row) => {
    if (!useAnchors) {
      return row.cells.map((c) => fixArabicAndRtlLine(c.text));
    }

    const rowOut = new Array<string>(colAnchors.length).fill("");
    for (const cell of row.cells) {
      // Find nearest anchor
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let idx = 0; idx < colAnchors.length; idx++) {
        const dist = Math.abs(cell.x - colAnchors[idx]);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = idx;
        }
      }
      const fixed = fixArabicAndRtlLine(cell.text);
      rowOut[bestIdx] = rowOut[bestIdx] ? `${rowOut[bestIdx]} ${fixed}`.trim() : fixed;
    }
    return rowOut;
  });

  // Remove columns that are completely empty across all rows
  const colCount = Math.max(...rawRows.map((r) => r.length), 0);
  const nonEmptyColIndices: number[] = [];
  for (let c = 0; c < colCount; c++) {
    if (rawRows.some((r) => (r[c] || "").trim() !== "")) {
      nonEmptyColIndices.push(c);
    }
  }

  const normalizedRows = rawRows.map((r) => nonEmptyColIndices.map((c) => r[c] || ""));

  // Detect if table is predominantly Arabic / RTL:
  // PDF.js extracts left-to-right, so the rightmost column (first logical Arabic column) is at the end.
  // Word's w:bidiVisual places cell 0 on the right, so reversing visual columns restores logical RTL column order.
  const allText = normalizedRows.flat().join(" ");
  const hasArabic = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(allText);
  if (hasArabic) {
    return normalizedRows.map((r) => [...r].reverse());
  }

  return normalizedRows;
}

export function analyzeStructure(
  pages: ExtractedPage[],
  options: AnalyzeStructureOptions = {}
): IntermediateDocument {
  const elements: DocumentElement[] = [];
  const mode = options.mode || "structured";
  const includePageBreaks = options.includePageBreaks ?? false;

  const LINE_DELTA_Y = 5.0; // Lines within 5pt are grouped
  const TABLE_COL_GAP = 25.0; // Horizontal gap implying columns

  for (let pageIdx = 0; pageIdx < pages.length; pageIdx++) {
    const page = pages[pageIdx];
    const pageImages: ExtractedImage[] = [...(page.images || [])].sort((a, b) => b.y - a.y);

    if (includePageBreaks && pageIdx > 0 && (page.items.length > 0 || pageImages.length > 0)) {
      elements.push({ type: "page-break" });
    }

    if (page.items.length === 0 && pageImages.length === 0) {
      continue;
    }

    // Plain text mode: keep paragraphs simple without table/heading heuristics, still preserve images unless text-only
    if (mode === "text") {
      const sortedItems = [...page.items].sort((a, b) => {
        if (Math.abs(b.y - a.y) > LINE_DELTA_Y) return b.y - a.y;
        return a.x - b.x;
      });
      const linesMap: { avgY: number; items: RawTextItem[] }[] = [];
      for (const item of sortedItems) {
        if ((item.str || "").trim() === "") continue;
        const found = linesMap.find((l) => Math.abs(l.avgY - item.y) <= LINE_DELTA_Y);
        if (found) {
          found.items.push(item);
          found.avgY = found.items.reduce((s, it) => s + it.y, 0) / found.items.length;
        } else {
          linesMap.push({ avgY: item.y, items: [item] });
        }
      }
      linesMap.sort((a, b) => b.avgY - a.avgY);
      for (const line of linesMap) {
        const lineItems = line.items.sort((a, b) => a.x - b.x);
        let assembled = "";
        let prevR = -1;
        for (const it of lineItems) {
          if (prevR === -1) {
            assembled = it.str;
          } else {
            const gap = it.x - prevR;
            const isArabicPair = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(assembled + it.str);
            const wordGap = Math.max(3.0, (it.fontSize || 10) * 0.28);
            assembled += (isArabicPair && gap > wordGap ? "  " : gap > 1.5 ? " " : "") + it.str;
          }
          prevR = Math.max(prevR, it.x + it.width);
        }
        const rawText = fixArabicAndRtlLine(assembled.trim());
        if (rawText) {
          elements.push({ type: "paragraph", text: rawText });
        }
      }
      continue;
    }

    // Sort items from top to bottom (Y decreases in PDF space) and left to right (X increases)
    const sortedItems = [...page.items].sort((a, b) => {
      if (Math.abs(b.y - a.y) > LINE_DELTA_Y) {
        return b.y - a.y;
      }
      return a.x - b.x;
    });

    // 1. Group items into physical Lines
    interface LineGroup {
      avgY: number;
      items: RawTextItem[];
    }

    const lines: LineGroup[] = [];
    for (const item of sortedItems) {
      if ((item.str || "").trim() === "") continue;

      let foundLine = false;
      for (const line of lines) {
        if (Math.abs(line.avgY - item.y) <= LINE_DELTA_Y) {
          line.items.push(item);
          line.avgY = line.items.reduce((sum, it) => sum + it.y, 0) / line.items.length;
          foundLine = true;
          break;
        }
      }

      if (!foundLine) {
        lines.push({
          avgY: item.y,
          items: [item],
        });
      }
    }

    lines.sort((a, b) => b.avgY - a.avgY);

    let nextImageIdx = 0;
    const emitImagesAboveY = (targetY: number) => {
      while (nextImageIdx < pageImages.length && pageImages[nextImageIdx].y >= targetY) {
        const img = pageImages[nextImageIdx++];
        elements.push({
          type: "image",
          name: img.name,
          width: img.width,
          height: img.height,
          x: img.x,
          y: img.y,
          data: img.data,
          mimeType: img.mimeType,
        });
      }
    };

    // 2. Classify and group lines into elements
    let pendingTableRows: PendingTableRow[] = [];

    const emitSingleLineElement = (
      rawFullLineText: string,
      items: RawTextItem[],
      lineY: number,
      prevLineY: number | null
    ) => {
      if (!rawFullLineText) return;

      // Rule B: List Item Detection
      const bulletMatch = rawFullLineText.match(/^([•\-\*]|\d+[\.\)]|[a-zA-Z][\.\)])\s+(.*)$/);
      if (bulletMatch) {
        const marker = bulletMatch[1];
        const text = bulletMatch[2];
        const isNumber = /^\d+[\.\)]|[a-zA-Z][\.\)]$/.test(marker);
        elements.push({
          type: "list-item",
          text,
          bulletType: isNumber ? "number" : "bullet",
          indent: 1,
        });
        return;
      }

      // Rule C: Heading Detection
      const maxFontSize = Math.max(...items.map((it) => it.fontSize));
      const isShort = rawFullLineText.length < 100;
      if (maxFontSize >= 14 && isShort) {
        let level = 3;
        if (maxFontSize >= 20) level = 1;
        else if (maxFontSize >= 15) level = 2;

        elements.push({
          type: "heading",
          level,
          text: rawFullLineText,
        });
        return;
      }

      // Rule D: Explicit Image/Shape Annotation fallback
      if (
        rawFullLineText.toLowerCase().includes("[image:") ||
        rawFullLineText.toLowerCase().includes("[graphique:")
      ) {
        elements.push({
          type: "image",
          name: rawFullLineText.replace(/[\[\]]/g, ""),
          width: 300,
          height: 200,
          x: items[0]?.x || 0,
          y: lineY,
        });
        return;
      }

      // Rule E: Paragraph Element
      const lastElement = elements[elements.length - 1];
      if (
        mode === "flow" &&
        lastElement &&
        lastElement.type === "paragraph" &&
        prevLineY !== null &&
        Math.abs(lineY - prevLineY) < 18.0
      ) {
        lastElement.text += " " + rawFullLineText;
      } else {
        elements.push({
          type: "paragraph",
          text: rawFullLineText,
        });
      }
    };

    const flushPendingTable = (prevLineY: number | null) => {
      if (pendingTableRows.length === 0) return;

      if (pendingTableRows.length >= 2) {
        const alignedRows = alignTableColumns(pendingTableRows);
        if (alignedRows.length >= 2 && (alignedRows[0]?.length || 0) >= 2) {
          elements.push({
            type: "table",
            rows: alignedRows,
          });
          pendingTableRows = [];
          return;
        }
      }

      // Only 1 row (or collapsed to 1 column): emit as regular text line instead of a fake 1-row table
      for (let rIdx = 0; rIdx < pendingTableRows.length; rIdx++) {
        const row = pendingTableRows[rIdx];
        const joined = fixArabicAndRtlLine(row.cells.map((c) => c.text).join("  ").trim());
        emitSingleLineElement(joined, row.items, row.y, rIdx > 0 ? pendingTableRows[rIdx - 1].y : prevLineY);
      }
      pendingTableRows = [];
    };

    for (let i = 0; i < lines.length; i++) {
      const lineGroup = lines[i];
      const items = lineGroup.items.sort((a, b) => a.x - b.x);

      // Flush any images located above this line BEFORE emitting the line
      if (nextImageIdx < pageImages.length && pageImages[nextImageIdx].y >= lineGroup.avgY) {
        flushPendingTable(i > 0 ? lines[i - 1].avgY : null);
        emitImagesAboveY(lineGroup.avgY);
      }

      // Check for columns/tabular data
      const cells: PositionedCell[] = [];
      let currentCellText = "";
      let currentCellStartX = items[0]?.x ?? 0;
      let lastRight = -1;

      for (const item of items) {
        if (lastRight === -1) {
          currentCellText = item.str;
          currentCellStartX = item.x;
        } else if (item.x - lastRight > TABLE_COL_GAP) {
          if (currentCellText.trim() !== "") {
            cells.push({
              x: currentCellStartX,
              right: lastRight,
              text: currentCellText.trim(),
            });
          }
          currentCellText = item.str;
          currentCellStartX = item.x;
        } else {
          const gap = item.x - lastRight;
          const isArabicPair = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(currentCellText + item.str);
          const wordGapThreshold = Math.max(3.0, (item.fontSize || 10) * 0.28);
          if (isArabicPair && gap > wordGapThreshold) {
            currentCellText += "  " + item.str;
          } else {
            const needsSpace = gap > 1.5;
            currentCellText += (needsSpace ? " " : "") + item.str;
          }
        }
        lastRight = Math.max(lastRight, item.x + item.width);
      }
      if (currentCellText.trim() !== "") {
        cells.push({
          x: currentCellStartX,
          right: lastRight,
          text: currentCellText.trim(),
        });
      }

      if (cells.length === 0) continue;

      // Rule A: Table Detection (collect consecutive multi-column lines when in structured mode)
      if (mode === "structured" && cells.length >= 2) {
        pendingTableRows.push({
          y: lineGroup.avgY,
          cells,
          items,
        });
        continue;
      } else {
        flushPendingTable(i > 0 ? lines[i - 1].avgY : null);
      }

      const rawFullLineText = fixArabicAndRtlLine(cells.map((c) => c.text).join(" ").trim());
      emitSingleLineElement(rawFullLineText, items, lineGroup.avgY, i > 0 ? lines[i - 1].avgY : null);
    }

    // Flush leftover tables and remaining images at the bottom of the page
    flushPendingTable(lines.length > 0 ? lines[lines.length - 1].avgY : null);
    emitImagesAboveY(-Infinity);
  }

  let inferredTitle = "Converti par SaaS PDF Suite";
  const firstHeading = elements.find((el) => el.type === "heading" && el.level === 1) as HeadingElement;
  if (firstHeading) {
    inferredTitle = firstHeading.text;
  }

  return {
    elements,
    metadata: {
      title: inferredTitle,
      author: "PDF Converter Premium Worker Engine",
      createdAt: new Date().toISOString(),
    },
  };
}

/**
 * Parses AI Vision output (containing optional Markdown tables and [[IMAGE: desc | ymin,xmin,ymax,xmax]] markers)
 * into structured DocumentElement[] for high-fidelity Word generation.
 */
export function parseAiPageOutputToElements(
  aiText: string,
  cropImageFn?: (ymin: number, xmin: number, ymax: number, xmax: number) => {
    data: Uint8Array;
    width: number;
    height: number;
  } | null
): { elements: DocumentElement[]; cleanDisplayText: string } {
  const elements: DocumentElement[] = [];
  const cleanLines: string[] = [];

  const rawLines = aiText.split(/\r?\n/);
  let i = 0;

  const isMarkdownTableRow = (line: string) => {
    const trimmed = line.trim();
    return trimmed.startsWith("|") && trimmed.endsWith("|") && trimmed.split("|").length >= 3;
  };

  const isMarkdownSeparatorRow = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("|")) return false;
    const inner = trimmed.replace(/\|/g, "").trim();
    return /^[\s\-:]+$/.test(inner) && inner.includes("-");
  };

  const parseMarkdownRowCells = (line: string): string[] => {
    const trimmed = line.trim();
    const parts = trimmed.slice(1, -1).split("|");
    return parts.map((cell) => fixArabicAndRtlLine(cell.trim()));
  };

  while (i < rawLines.length) {
    const line = rawLines[i];
    const trimmed = line.trim();

    // 1. Detect [[IMAGE: description | ymin,xmin,ymax,xmax]]
    const imgMatch = trimmed.match(/^\[\[IMAGE:\s*(.+?)\s*\|\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\]\]$/i);
    if (imgMatch) {
      const desc = imgMatch[1].trim() || "Illustration";
      const ymin = parseInt(imgMatch[2], 10);
      const xmin = parseInt(imgMatch[3], 10);
      const ymax = parseInt(imgMatch[4], 10);
      const xmax = parseInt(imgMatch[5], 10);

      cleanLines.push(`[🖼️ ${desc}]`);

      if (cropImageFn) {
        const cropped = cropImageFn(ymin, xmin, ymax, xmax);
        if (cropped) {
          elements.push({
            type: "image",
            name: desc,
            width: cropped.width,
            height: cropped.height,
            x: xmin,
            y: ymin,
            data: cropped.data,
            mimeType: "image/png",
          });
        }
      }
      i++;
      continue;
    }

    // 2. Detect Markdown Table block
    if (isMarkdownTableRow(line)) {
      const tableRows: string[][] = [];
      let j = i;
      while (j < rawLines.length && isMarkdownTableRow(rawLines[j])) {
        const current = rawLines[j];
        cleanLines.push(current);
        if (!isMarkdownSeparatorRow(current)) {
          tableRows.push(parseMarkdownRowCells(current));
        }
        j++;
      }

      if (tableRows.length >= 1) {
        // Normalize column count
        const maxCols = Math.max(...tableRows.map((r) => r.length), 1);
        const normalized = tableRows.map((r) => {
          const padded = [...r];
          while (padded.length < maxCols) padded.push("");
          return padded;
        });

        elements.push({
          type: "table",
          rows: normalized,
        });
      }
      i = j;
      continue;
    }

    // 3. Regular line / Markdown heading
    cleanLines.push(line);
    if (trimmed.length > 0) {
      const headingMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
      if (headingMatch) {
        elements.push({
          type: "heading",
          level: headingMatch[1].length,
          text: fixArabicAndRtlLine(headingMatch[2].trim()),
        });
      } else {
        elements.push({
          type: "paragraph",
          text: fixArabicAndRtlLine(line),
        });
      }
    }
    i++;
  }

  return {
    elements,
    cleanDisplayText: cleanLines.join("\n"),
  };
}

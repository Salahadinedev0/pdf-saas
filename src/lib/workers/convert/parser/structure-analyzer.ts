import { ExtractedPage, RawTextItem } from "./pdf-extractor.js";

export type ElementType = "paragraph" | "heading" | "list-item" | "table" | "image";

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
}

export type DocumentElement = HeadingElement | ParagraphElement | ListItemElement | TableElement | ImageElement;

export interface IntermediateDocument {
  elements: DocumentElement[];
  metadata: {
    title?: string;
    author?: string;
    createdAt?: string;
  };
}

export function analyzeStructure(pages: ExtractedPage[]): IntermediateDocument {
  const elements: DocumentElement[] = [];

  // Define some threshold constants
  const LINE_DELTA_Y = 5.0; // Lines within 5pt are grouped
  const TABLE_COL_GAP = 25.0; // Horizontal gap implying columns

  for (const page of pages) {
    if (page.items.length === 0) {
      continue;
    }

    // Sort items so that we go from top to bottom (Y decreases in PDF coordinate space)
    // and left to right (X increases).
    const sortedItems = [...page.items].sort((a, b) => {
      if (Math.abs(b.y - a.y) > LINE_DELTA_Y) {
        return b.y - a.y; // Higher Y first (top of page)
      }
      return a.x - b.x; // Left to right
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
          // Recalculate average y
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

    // Sort lines by Y descending (top to bottom)
    lines.sort((a, b) => b.avgY - a.avgY);

    // 2. Classify and group lines into elements
    let currentTableRows: string[][] = [];

    const flushTable = () => {
      if (currentTableRows.length > 0) {
        elements.push({
          type: "table",
          rows: [...currentTableRows],
        });
        currentTableRows = [];
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const lineGroup = lines[i];
      const items = lineGroup.items.sort((a, b) => a.x - b.x);

      // Check for columns/tabular data
      const cells: string[] = [];
      let currentCellText = "";
      let lastRight = -1;

      for (const item of items) {
        if (lastRight === -1) {
          currentCellText = item.str;
        } else if (item.x - lastRight > TABLE_COL_GAP) {
          cells.push(currentCellText.trim());
          currentCellText = item.str;
        } else {
          // If close, join words with a space or direct concat
          const needsSpace = item.x - lastRight > 2.0;
          currentCellText += (needsSpace ? " " : "") + item.str;
        }
        lastRight = item.x + item.width;
      }
      if (currentCellText.trim() !== "") {
        cells.push(currentCellText.trim());
      }

      const rawFullLineText = cells.join(" ").trim();
      if (rawFullLineText === "") continue;

      // Rule A: Table Detection (if multiple columns exist consistently)
      const isMultiCol = cells.length >= 2;
      // If we see columns, we might be starting or continuing a table
      if (isMultiCol) {
        currentTableRows.push(cells);
        continue;
      } else {
        // Not multicol, flush previous table rows first
        flushTable();
      }

      // Rule B: List Item Selection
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
        continue;
      }

      // Rule C: Heading Detection
      // Determine average font size
      const maxFontSize = Math.max(...items.map((it) => it.fontSize));
      const isShort = rawFullLineText.length < 100;
      // Typical body is ~10-11pt; sizes >= 14 with short lengths are likely headings
      if (maxFontSize >= 14 && isShort) {
        let level = 3;
        if (maxFontSize >= 20) level = 1;
        else if (maxFontSize >= 15) level = 2;

        elements.push({
          type: "heading",
          level,
          text: rawFullLineText,
        });
        continue;
      }

      // Rule D: Image/Shape Annotation (If requested, can insert mock images if empty areas or specific elements appear)
      if (rawFullLineText.toLowerCase().includes("[image:") || rawFullLineText.toLowerCase().includes("[graphique:")) {
        elements.push({
          type: "image",
          name: rawFullLineText.replace(/[\[\]]/g, ""),
          width: 300,
          height: 200,
          x: items[0].x,
          y: lineGroup.avgY,
        });
        continue;
      }

      // Rule E: Regular Paragraph Element
      // If the last element was a paragraph, and the vertical distance is small, we could append to it.
      // But for precision mapping, creating separate clear paragraphs is extremely safe and beautiful.
      const lastElement = elements[elements.length - 1];
      if (lastElement && lastElement.type === "paragraph" && i > 0 && Math.abs(lineGroup.avgY - lines[i - 1].avgY) < 18.0) {
        lastElement.text += " " + rawFullLineText;
      } else {
        elements.push({
          type: "paragraph",
          text: rawFullLineText,
        });
      }
    }

    // Flush any leftover tables
    flushTable();
  }

  // Deduce or mock metadata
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

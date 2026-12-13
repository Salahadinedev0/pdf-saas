import { Table, TableRow, TableCell, Paragraph, TextRun, WidthType, BorderStyle, AlignmentType, ShadingType } from "docx";
import { STYLES } from "./styles.js";
import { sanitizeXmlString } from "../parser/rtl-fixer.js";

export function buildDocxTable(rowTexts: string[][]): Table {
  // Determine max columns across rows to handle ragged rows cleanly
  const maxCols = Math.max(...rowTexts.map(row => row.length), 1);
  const cellWidthPercentage = Math.floor(100 / maxCols);

  const tableRows = rowTexts.map((rowCells, rowIndex) => {
    const isHeader = rowIndex === 0;

    const cells = Array.from({ length: maxCols }).map((_, colIndex) => {
      const text = rowCells[colIndex] || "";
      const isRtl = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
      const sanitized = sanitizeXmlString(text);
      
      const paragraph = new Paragraph({
        bidirectional: isRtl,
        children: [
          new TextRun({
            text: sanitized,
            font: STYLES.fontBody,
            size: isHeader ? 22 : 18, // 11pt vs 9pt
            bold: isHeader,
            color: isHeader ? "FFFFFF" : STYLES.colors.darkNeutral,
            rightToLeft: isRtl,
            language: isRtl ? { bidirectional: "ar-SA" } : undefined,
          }),
        ],
        alignment: isRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
      });

      return new TableCell({
        children: [paragraph],
        width: {
          size: cellWidthPercentage,
          type: WidthType.PERCENTAGE,
        },
        shading: {
          fill: isHeader 
            ? STYLES.colors.primary 
            : (rowIndex % 2 === 0 ? "FDFDFD" : STYLES.colors.lightNeutral),
          type: ShadingType.CLEAR,
        },
        margins: {
          top: 100, // Padding
          bottom: 100,
          left: 150,
          right: 150,
        },
      });
    });

    return new TableRow({
      children: cells,
      cantSplit: true,
      tableHeader: isHeader,
    });
  });

  const isRtlTable = rowTexts.some((row) =>
    row.some((cell) => /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(cell || ""))
  );

  return new Table({
    rows: tableRows,
    visuallyRightToLeft: isRtlTable,
    width: {
      size: 100,
      type: WidthType.PERCENTAGE,
    },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: STYLES.colors.border },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: STYLES.colors.border },
      left: { style: BorderStyle.SINGLE, size: 4, color: STYLES.colors.border },
      right: { style: BorderStyle.SINGLE, size: 4, color: STYLES.colors.border },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: STYLES.colors.border },
      insideVertical: { style: BorderStyle.SINGLE, size: 2, color: STYLES.colors.border },
    },
  });
}

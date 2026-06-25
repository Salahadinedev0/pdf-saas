import { Paragraph, TextRun } from "docx";
import { STYLES } from "./styles.js";

export function buildDocxImage(name: string, width: number, height: number): Paragraph {
  // Soft visual placeholder layout for document illustrations
  return new Paragraph({
    children: [
      new TextRun({
        text: `🖼️ [Illustration: ${name} (${width}x${height}px)]`,
        font: STYLES.fontBody,
        color: STYLES.colors.primary,
        bold: true,
        italics: true,
      }),
    ],
    spacing: { before: 120, after: 120 },
  });
}

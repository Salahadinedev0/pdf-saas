import { Paragraph, TextRun, ImageRun, AlignmentType } from "docx";
import { STYLES } from "./styles.js";
import { sanitizeXmlString } from "../parser/rtl-fixer.js";

export function buildDocxImage(
  name: string,
  width: number,
  height: number,
  data?: Uint8Array,
  mimeType: "image/png" | "image/jpeg" = "image/png"
): Paragraph {
  if (data && data.byteLength > 0) {
    // Fit image proportionally inside standard Word page printable width (~540px) & height (~720px)
    const MAX_WIDTH_PX = 540;
    const MAX_HEIGHT_PX = 720;
    let targetW = Math.max(24, Math.round(width || 300));
    let targetH = Math.max(24, Math.round(height || 200));

    if (targetW > MAX_WIDTH_PX) {
      const ratio = MAX_WIDTH_PX / targetW;
      targetW = MAX_WIDTH_PX;
      targetH = Math.max(24, Math.round(targetH * ratio));
    }
    if (targetH > MAX_HEIGHT_PX) {
      const ratio = MAX_HEIGHT_PX / targetH;
      targetH = MAX_HEIGHT_PX;
      targetW = Math.max(24, Math.round(targetW * ratio));
    }

    const cleanName = sanitizeXmlString(name || "Image").slice(0, 120) || "Image";

    return new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new ImageRun({
          type: mimeType === "image/jpeg" ? "jpg" : "png",
          data,
          transformation: {
            width: targetW,
            height: targetH,
          },
          altText: {
            title: cleanName,
            description: cleanName,
            name: cleanName,
          },
        }),
      ],
      spacing: { before: 140, after: 140 },
    });
  }

  // Fallback placeholder only when no binary image data was available
  return new Paragraph({
    children: [
      new TextRun({
        text: `[Illustration: ${sanitizeXmlString(name)} (${width}x${height}px)]`,
        font: STYLES.fontBody,
        color: STYLES.colors.primary,
        bold: true,
        italics: true,
      }),
    ],
    spacing: { before: 120, after: 120 },
  });
}

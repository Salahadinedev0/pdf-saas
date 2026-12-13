import { Document, Paragraph, TextRun, Packer, PageBreak, AlignmentType } from "docx";
import type { IntermediateDocument } from "../parser/structure-analyzer.js";
import { STYLES, getHeadingLevel } from "./styles.js";
import { buildDocxTable } from "./table-builder.js";
import { buildDocxImage } from "./image-inserter.js";
import { buildMetadataOptions } from "./metadata-writer.js";
import { sanitizeXmlString } from "../parser/rtl-fixer.js";

export function buildDocxDocument(intDoc: IntermediateDocument): Document {
  const children: any[] = [];

  intDoc.elements.forEach((elem) => {
    switch (elem.type) {
      case "page-break": {
        children.push(
          new Paragraph({
            children: [new PageBreak()],
          })
        );
        break;
      }

      case "heading": {
        const textVal = elem.text || "";
        const isRtl = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(textVal);
        const sanitized = sanitizeXmlString(textVal);

        children.push(
          new Paragraph({
            bidirectional: isRtl,
            alignment: isRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
            children: [
              new TextRun({
                text: sanitized,
                bold: true,
                rightToLeft: isRtl,
                language: isRtl ? { bidirectional: "ar-SA" } : undefined,
              }),
            ],
            heading: getHeadingLevel(elem.level),
            spacing: elem.level === 1 ? STYLES.spacing.heading1 : STYLES.spacing.heading2,
            keepNext: true,
          })
        );
        break;
      }

      case "list-item": {
        const textVal = elem.text || "";
        const isRtl = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(textVal);
        const sanitized = sanitizeXmlString(textVal);

        children.push(
          new Paragraph({
            bidirectional: isRtl,
            alignment: isRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
            children: [
              new TextRun({
                text: elem.bulletType === "bullet" ? "• " : "1. ",
                bold: true,
                font: STYLES.fontBody,
                rightToLeft: isRtl,
                language: isRtl ? { bidirectional: "ar-SA" } : undefined,
              }),
              new TextRun({
                text: sanitized,
                font: STYLES.fontBody,
                rightToLeft: isRtl,
                language: isRtl ? { bidirectional: "ar-SA" } : undefined,
              }),
            ],
            spacing: STYLES.spacing.listItem,
            indent: { left: 360 * elem.indent },
          })
        );
        break;
      }

      case "table": {
        children.push(buildDocxTable(elem.rows));
        children.push(new Paragraph({ spacing: { before: 100, after: 100 } }));
        break;
      }

      case "image": {
        children.push(
          buildDocxImage(elem.name, elem.width, elem.height, elem.data, elem.mimeType)
        );
        break;
      }

      case "paragraph":
      default: {
        const textVal = elem.text || "";
        const isRtl = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(textVal);
        const sanitized = sanitizeXmlString(textVal);

        children.push(
          new Paragraph({
            bidirectional: isRtl,
            alignment: isRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
            children: [
              new TextRun({
                text: sanitized,
                font: STYLES.fontBody,
                size: 22, // 11pt
                color: STYLES.colors.darkNeutral,
                rightToLeft: isRtl,
                language: isRtl ? { bidirectional: "ar-SA" } : undefined,
              }),
            ],
            spacing: STYLES.spacing.paragraph,
          })
        );
        break;
      }
    }
  });

  const safeMeta = {
    ...intDoc.metadata,
    title: sanitizeXmlString(intDoc.metadata?.title || "Converti par SaaS PDF Suite"),
  };

  return new Document({
    ...buildMetadataOptions(safeMeta),
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });
}

export async function compileIntermediateDocToDocx(intDoc: IntermediateDocument): Promise<Buffer> {
  const doc = buildDocxDocument(intDoc);
  return await Packer.toBuffer(doc);
}

import { Document, Paragraph, TextRun, Packer, PageBreak, AlignmentType } from "docx";
import { IntermediateDocument, DocumentElement } from "../parser/structure-analyzer.js";
import { STYLES, getHeadingLevel } from "./styles.js";
import { buildDocxTable } from "./table-builder.js";
import { buildDocxImage } from "./image-inserter.js";
import { buildMetadataOptions } from "./metadata-writer.js";

export async function compileIntermediateDocToDocx(intDoc: IntermediateDocument): Promise<Buffer> {
  const children: (Paragraph | any)[] = [];

  // Add decorative, premium document header
  children.push(
    new Paragraph({
      children: [
        new TextRun({
          text: intDoc.metadata.title || "DOCUMENT CONVERTI",
          font: STYLES.fontHeader,
          bold: true,
          size: 32, // 16pt
          color: STYLES.colors.primary,
        }),
      ],
      spacing: { before: 200, after: 100 },
      alignment: AlignmentType.CENTER,
    })
  );

  children.push(
    new Paragraph({
      children: [
        new TextRun({
          text: `Auteur: ${intDoc.metadata.author || "SaaS PDF Engine"} | Date: ${new Date().toLocaleDateString()}`,
          font: STYLES.fontBody,
          size: 18, // 9pt
          italics: true,
          color: "666666",
        }),
      ],
      spacing: { before: 0, after: 300 },
      alignment: AlignmentType.CENTER,
    })
  );

  // Unify all child elements based on design category
  intDoc.elements.forEach((elem) => {
    switch (elem.type) {
      case "heading": {
        children.push(
          new Paragraph({
            text: elem.text,
            heading: getHeadingLevel(elem.level),
            spacing: elem.level === 1 ? STYLES.spacing.heading1 : STYLES.spacing.heading2,
            keepNext: true,
          })
        );
        break;
      }

      case "list-item": {
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: elem.bulletType === "bullet" ? "• " : "1. ",
                bold: true,
                font: STYLES.fontBody,
              }),
              new TextRun({
                text: elem.text,
                font: STYLES.fontBody,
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
        // Add tiny spacing after table
        children.push(new Paragraph({ spacing: { before: 100, after: 100 } }));
        break;
      }

      case "image": {
        children.push(buildDocxImage(elem.name, elem.width, elem.height));
        break;
      }

      case "paragraph":
      default: {
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: elem.text,
                font: STYLES.fontBody,
                size: 22, // 11pt
                color: STYLES.colors.darkNeutral,
              }),
            ],
            spacing: STYLES.spacing.paragraph,
          })
        );
        break;
      }
    }
  });

  const doc = new Document({
    ...buildMetadataOptions(intDoc.metadata),
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  return await Packer.toBuffer(doc);
}

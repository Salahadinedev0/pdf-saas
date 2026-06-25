import { AlignmentType, HeadingLevel } from "docx";

export const STYLES = {
  fontHeader: "Calibri",
  fontBody: "Arial",
  colors: {
    primary: "2B579A", // Elegant corporate blue
    darkNeutral: "333333", // Crisp dark charcoal
    lightNeutral: "F4F4F4", // Soft light gray
    border: "CCCCCC",
  },
  spacing: {
    heading1: { before: 240, after: 120, line: 360 },
    heading2: { before: 180, after: 80, line: 300 },
    heading3: { before: 140, after: 60, line: 260 },
    paragraph: { before: 0, after: 120, line: 240 },
    listItem: { before: 0, after: 60, line: 240 },
  }
};

export function getHeadingLevel(level: number): any {
  switch (level) {
    case 1:
      return HeadingLevel.HEADING_1;
    case 2:
      return HeadingLevel.HEADING_2;
    default:
      return HeadingLevel.HEADING_3;
  }
}

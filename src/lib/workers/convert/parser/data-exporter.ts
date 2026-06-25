import { IntermediateDocument } from "./structure-analyzer.js";

export function exportIntermediateJson(doc: IntermediateDocument): string {
  return JSON.stringify(doc, null, 2);
}

export function importIntermediateJson(serialized: string): IntermediateDocument {
  return JSON.parse(serialized);
}

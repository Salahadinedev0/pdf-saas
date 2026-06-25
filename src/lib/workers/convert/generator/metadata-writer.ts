export interface DocxMetadata {
  title?: string;
  author?: string;
  description?: string;
  createdAt?: string;
}

export function buildMetadataOptions(meta: DocxMetadata): any {
  return {
    title: meta.title || "Converti par SaaS PDF Suite",
    creator: meta.author || "PDF Converter Premium Worker Engine",
    description: meta.description || "Transféré vers Word via le moteur SaaS Haute Résolution",
    lastModifiedBy: "SaaS PDF Suite Pipeline",
    revision: 1,
  };
}

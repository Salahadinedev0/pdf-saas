import crypto from "node:crypto";

// In-Memory store for telemetry & feedback tracking
export const feedbackStore: Array<{
  id: string;
  stars: number;
  comments: string;
  fileName: string;
  method: string;
  timestamp: string;
}> = [
  {
    id: "f1",
    stars: 5,
    comments: "Excellent translation and form retention on standard mode !",
    fileName: "formulaire_inscription.pdf",
    method: "Standard Parser",
    timestamp: new Date().toISOString()
  },
  {
    id: "f2",
    stars: 5,
    comments: "Incroyable ! La Solution B par IA a reconstitué parfaitement ma fiche d'inscription double, merci !",
    fileName: "fiche_double.pdf",
    method: "AI Vision (Solution B)",
    timestamp: new Date(Date.now() - 3600000).toISOString()
  }
];

// In-Memory analytics funnel events tracker
export const analyticsEvents = {
  upload_started: 184,
  upload_completed: 172,
  conversion_started: 172,
  conversion_completed_docx: 168,
  download_clicked: 145,
  feedback_stars_total: 10,
  feedback_count: 2
};

// Real-time Metrics capturing memory storage
export interface RequestTelemetry {
  method: string;
  path: string;
  status: number;
  durationMs: number;
}

export const requestHistory: RequestTelemetry[] = [];
export const maxHistorySize = 10000;

export function getLatencyPercentile(percentile: number): number {
  if (requestHistory.length === 0) return 0;
  const sorted = requestHistory.map(h => h.durationMs).sort((a, b) => a - b);
  const index = Math.ceil((percentile / 100) * sorted.length) - 1;
  return sorted[Math.max(0, index)];
}

export type JobType = "convert" | "ocr" | "cleanup-notify";

export interface ConvertPayload {
  jobId: string;
  sourceKey: string;
  targetFormat: string;
  options?: {
    ocr?: boolean;
    ocrLanguages?: string[];
    [key: string]: any;
  };
}

export interface OcrPayload {
  jobId: string;
  sourceKey: string;
  languages?: string[];
}

export interface CleanupNotifyPayload {
  jobId: string;
  reason?: string;
}

export interface QueueJobPayloadMap {
  convert: ConvertPayload;
  ocr: OcrPayload;
  "cleanup-notify": CleanupNotifyPayload;
}

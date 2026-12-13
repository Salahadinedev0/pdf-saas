export interface RawTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontName: string;
  fontSize: number;
}

export interface ExtractedImage {
  id: string;
  name: string;
  mimeType: "image/png" | "image/jpeg";
  data: Uint8Array;
  /** Natural pixel width of the image */
  naturalWidth: number;
  /** Natural pixel height of the image */
  naturalHeight: number;
  /** Display width in PDF points (approx px at 72dpi) */
  width: number;
  /** Display height in PDF points (approx px at 72dpi) */
  height: number;
  /** Left X position in PDF coordinate space */
  x: number;
  /** Top Y position in PDF coordinate space (higher Y = closer to top of page) */
  y: number;
}

export interface ExtractedPage {
  pageNumber: number;
  width: number;
  height: number;
  items: RawTextItem[];
  images?: ExtractedImage[];
}

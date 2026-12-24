// The web view's own picture functions, as image-preview.ts uses them (#11270). The server is type-checked without the
// web's library, whose globals (document, name) would then pass everywhere, and Node's types have none of these. The
// web features check reads the code against the web's library, not against this file.
interface ImageBitmap {
  readonly width: number;
  readonly height: number;
  close(): void;
}

interface OffscreenCanvasRenderingContext2D {
  imageSmoothingQuality: "low" | "medium" | "high";
  drawImage(image: ImageBitmap, x: number, y: number, width: number, height: number): void;
  getImageData(x: number, y: number, width: number, height: number): { readonly data: Uint8ClampedArray };
}

interface OffscreenCanvas {
  width: number;
  height: number;
  getContext(type: "2d", options?: { willReadFrequently?: boolean }): OffscreenCanvasRenderingContext2D | null;
  convertToBlob(options?: { type?: string; quality?: number }): Promise<Blob>;
}

declare const OffscreenCanvas: { new (width: number, height: number): OffscreenCanvas };

declare function createImageBitmap(
  image: Blob,
  options?: { resizeWidth?: number; resizeHeight?: number; resizeQuality?: "pixelated" | "low" | "medium" | "high" },
): Promise<ImageBitmap>;

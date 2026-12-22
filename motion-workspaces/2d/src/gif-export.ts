import { applyPalette, GIFEncoder, quantize } from "gifenc";

export interface GifFrameSource {
  width: number;
  height: number;
  drawFrame: (frame: number, context: CanvasRenderingContext2D) => void;
}

export interface GifExportOptions {
  frameCount: number;
  frameDelayMs: number;
  maxBytes?: number;
  maxColors?: number;
}

const MAX_DIMENSION = 640;
const MAX_FRAMES = 60;
const DEFAULT_MAX_BYTES = 8 * 1024 * 1024;

export function validateGifExport(source: GifFrameSource, options: GifExportOptions): void {
  if (!Number.isInteger(source.width) || source.width < 1 || source.width > MAX_DIMENSION) {
    throw new Error("GIF_WIDTH_OUT_OF_RANGE");
  }
  if (!Number.isInteger(source.height) || source.height < 1 || source.height > MAX_DIMENSION) {
    throw new Error("GIF_HEIGHT_OUT_OF_RANGE");
  }
  if (!Number.isInteger(options.frameCount) || options.frameCount < 2 || options.frameCount > MAX_FRAMES) {
    throw new Error("GIF_FRAME_COUNT_OUT_OF_RANGE");
  }
  if (!Number.isInteger(options.frameDelayMs) || options.frameDelayMs < 20 || options.frameDelayMs > 2_000) {
    throw new Error("GIF_FRAME_DELAY_OUT_OF_RANGE");
  }
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > DEFAULT_MAX_BYTES) {
    throw new Error("GIF_SIZE_LIMIT_OUT_OF_RANGE");
  }
  const maxColors = options.maxColors ?? 128;
  if (!Number.isInteger(maxColors) || maxColors < 2 || maxColors > 256) {
    throw new Error("GIF_COLOR_LIMIT_OUT_OF_RANGE");
  }
}

export async function encodeCanvasGif(
  source: GifFrameSource,
  options: GifExportOptions
): Promise<Uint8Array> {
  validateGifExport(source, options);
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxColors = options.maxColors ?? 128;
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("GIF_CANVAS_CONTEXT_UNAVAILABLE");

  const encoder = GIFEncoder();
  let palette: number[][] | undefined;
  for (let frame = 0; frame < options.frameCount; frame += 1) {
    source.drawFrame(frame, context);
    const pixels = context.getImageData(0, 0, source.width, source.height).data;
    if (!palette) palette = quantize(pixels, maxColors);
    const indexed = applyPalette(pixels, palette);
    encoder.writeFrame(indexed, source.width, source.height, {
      palette: frame === 0 ? palette : undefined,
      delay: options.frameDelayMs,
      repeat: 0
    });
    if ((frame + 1) % 8 === 0) await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  }
  encoder.finish();
  const bytes = encoder.bytes();
  if (bytes.byteLength > maxBytes) throw new Error("GIF_OUTPUT_SIZE_LIMIT_EXCEEDED");
  return bytes;
}

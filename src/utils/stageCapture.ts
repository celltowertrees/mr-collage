import Konva from 'konva';

export interface ContentRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Hides `nodes` for the duration of `fn`, then restores each node's prior
// visibility even if `fn` throws. Because everything happens synchronously
// inside one tick, the canvas never flickers.
export function withHiddenNodes<T>(nodes: readonly Konva.Node[], fn: () => T): T {
  const wasVisible = nodes.map((node) => node.visible());
  nodes.forEach((node) => node.visible(false));
  try {
    return fn();
  } finally {
    nodes.forEach((node, i) => node.visible(wasVisible[i]));
  }
}

// Draws `source` onto a freshly sized canvas, optionally over an opaque
// background (e.g. '#ffffff' for JPEGs and print cards).
export function compositeCanvas(
  source: CanvasImageSource,
  width: number,
  height: number,
  background?: string
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(source, 0, 0, width, height);
  }
  return canvas;
}

// Captures a content-space rectangle from `stage` into an exact-pixel canvas
// (`output.width` × `output.height`), compensating for the stage's current pan
// and zoom so the result is zoom-independent.
export function captureStageRegion(
  stage: Konva.Stage,
  region: ContentRect,
  output: { width: number; height: number },
  options?: { background?: string }
): HTMLCanvasElement {
  const scale = stage.scaleX();
  const topLeft = stage.getAbsoluteTransform().point({ x: region.x, y: region.y });
  const raw = stage.toCanvas({
    x: topLeft.x,
    y: topLeft.y,
    width: region.width * scale,
    height: region.height * scale,
    pixelRatio: output.width / (region.width * scale),
  });
  return compositeCanvas(raw, output.width, output.height, options?.background);
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the canvas capture.'))),
      type,
      quality
    )
  );
}

export function decodeImage(
  src: string,
  errorMessage = 'Image data could not be decoded.'
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(errorMessage));
    img.src = src;
  });
}

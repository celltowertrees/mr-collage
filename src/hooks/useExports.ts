import { useCallback, useState } from 'react';
import Konva from 'konva';
import { exportToICP, exportToStaticHTML } from '../store';
import { loadModelRenderer } from '../utils/loadModelRenderer';
import { clearMeasureCache, needsBake, rasterizeWordArt } from '../utils/wordArt';
import { fontWeightFor, loadGoogleFontFace } from '../utils/googleFonts';
import { downloadBlob, downloadURL } from '../utils/download';
import {
  canvasToBlob,
  captureStageRegion,
  compositeCanvas,
  decodeImage,
  withHiddenNodes,
} from '../utils/stageCapture';
import { cardExportSize, cardPaperId, cardPrintSizeIn, cardRect } from '../utils/card';
import { cardExportFilenames, expandCardPairs } from '../utils/cardPair';
import { lowResImagesOnCard, PRINT_DPI_LOW } from '../utils/printQuality';
import { setPngDpi } from '../utils/pngDpi';
import { setJpegDpi } from '../utils/jpegDpi';
import { jpegToPdf } from '../utils/jpegPdf';
import {
  CARD_EXPORT_DPI,
  CardExportFormat,
  CollageCard,
  CollageImage,
  CollageModel3D,
  CollageObject,
  isArtworkObject,
} from '../types';

interface Options {
  stageRef: React.RefObject<Konva.Stage | null>;
  images: CollageObject[];
  selectedIds: string[];
  stagePosition: { x: number; y: number };
  stageScale: number;
}

// JPEG at this quality is visually lossless for print and a fraction of the
// PNG's size; the PDF embeds the same JPEG.
const CARD_JPEG_QUALITY = 0.95;

// A captured card canvas (already on white, at print size) as a file.
async function encodeCard(canvas: HTMLCanvasElement, card: CollageCard, format: CardExportFormat) {
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const blob = await canvasToBlob(canvas, mime, format === 'png' ? undefined : CARD_JPEG_QUALITY).catch(() => null);
  if (!blob) return null;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (format === 'png') return new Blob([setPngDpi(bytes, CARD_EXPORT_DPI)], { type: 'image/png' });
  const jpeg = setJpegDpi(bytes, CARD_EXPORT_DPI);
  if (format === 'jpeg') return new Blob([jpeg], { type: 'image/jpeg' });
  const size = cardPrintSizeIn(card);
  const pdf = jpegToPdf(jpeg, {
    pixelWidth: canvas.width,
    pixelHeight: canvas.height,
    widthIn: size.width,
    heightIn: size.height,
  });
  return new Blob([pdf], { type: 'application/pdf' });
}

// Formats a post-export notice for any exported cards that contain low-res
// images, naming each card the way its exported filename does.
export function buildCardPrintNotice(
  targets: readonly CollageCard[],
  names: ReadonlyMap<string, string>,
  objects: CollageObject[]
): string | null {
  const soft = targets
    .map((card) => ({ name: names.get(card.id) ?? card.name, lowRes: lowResImagesOnCard(card, objects) }))
    .filter(({ lowRes }) => lowRes.length > 0);
  if (soft.length === 0) return null;
  return (
    soft
      .map(
        ({ name, lowRes }) =>
          `${name} has ${lowRes.length} ${lowRes.length === 1 ? 'image' : 'images'} below ${PRINT_DPI_LOW}dpi (softest ${Math.round(lowRes[0].dpi)}dpi).`
      )
      .join(' ') + " It's exported, but may look soft in print."
  );
}

// Every way the collage leaves the app: a JPEG of the whole thing, a PNG per
// selected object, a print-ready PNG/JPEG/PDF per card, ICP JSON, and a self-contained
// static HTML page.
export function useExports({ stageRef, images, selectedIds, stagePosition, stageScale }: Options) {
  // Exports never block on resolution, but a card about to print soft says so
  // once the file is on its way.
  const [printNotice, setPrintNotice] = useState<string | null>(null);
  const dismissPrintNotice = useCallback(() => setPrintNotice(null), []);
  const handleExportJPEG = useCallback(() => {
    const stage = stageRef.current;
    if (!stage || images.length === 0) return;

    const layer = stage.findOne<Konva.Layer>('.content')!;
    // No `relativeTo`: getClientRect() defaults to absolute/screen coordinates,
    // which is the same space stage.toDataURL()'s x/y/width/height expect
    // (they include the stage's current pan and zoom). Passing `relativeTo: stage`
    // stripped that transform out, so the crop region didn't match the content.
    const rect = layer.getClientRect();

    const padding = 40;
    const pixelRatio = 2;
    // Selection handles and card guides live on the other layers.
    const otherLayers = stage.getLayers().filter((l) => l !== layer);
    const raw = withHiddenNodes(otherLayers, () =>
      stage.toCanvas({
        x: rect.x - padding,
        y: rect.y - padding,
        width: rect.width + padding * 2,
        height: rect.height + padding * 2,
        pixelRatio,
      })
    );

    // JPEG has no alpha channel, so transparent canvas pixels would otherwise
    // composite to black. Composite onto white before encoding.
    const canvas = compositeCanvas(raw, raw.width, raw.height, '#ffffff');
    downloadURL(canvas.toDataURL('image/jpeg', 0.95), 'collage.jpg');
  }, [images, stageRef]);

  // One PNG per selected object, each holding just that object (with its
  // effects) on a transparent background. Every other layer child — other
  // objects, the Transformer, previews — is hidden for the capture and put
  // back before the next frame draws, so the canvas never flickers.
  const handleExportPNGs = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage || selectedIds.length === 0) return;

    const layer = stage.findOne<Konva.Layer>('.content')!;
    const children = layer.getChildren();
    // The Transformer and previews sit on their own layers; none belong in an
    // object's PNG.
    const otherLayers = stage.getLayers().filter((l) => l !== layer);
    // 2x the object's own canvas size, whatever the current zoom.
    const pixelRatio = 2 / stage.scaleX();
    // Stacking order, so the numbering matches what's on screen bottom-up.
    // A card isn't an object to cut out; it has its own export.
    const targets = images.filter((obj) => isArtworkObject(obj) && selectedIds.includes(obj.id));

    const captures: { name: string; canvas: HTMLCanvasElement }[] = [];
    targets.forEach((obj, i) => {
      // A masked image's shadow is drawn by a sibling node; take it along.
      const parts = [stage.findOne(`#${obj.id}`), stage.findOne(`#${obj.id}-mask-shadow`)].filter(
        (node): node is Konva.Node => !!node
      );
      if (parts.length === 0) return;
      const hidden = [...children.filter((child) => !parts.includes(child)), ...otherLayers];
      const canvas = withHiddenNodes(hidden, () => {
        const rects = parts.map((node) => node.getClientRect());
        const x = Math.min(...rects.map((r) => r.x));
        const y = Math.min(...rects.map((r) => r.y));
        const width = Math.max(...rects.map((r) => r.x + r.width)) - x;
        const height = Math.max(...rects.map((r) => r.y + r.height)) - y;
        return stage.toCanvas({ x, y, width, height, pixelRatio });
      });
      captures.push({ name: `collage-${i + 1}-${obj.kind}.png`, canvas });
    });

    for (const { name, canvas } of captures) {
      const blob = await canvasToBlob(canvas, 'image/png').catch(() => null);
      if (!blob) continue;
      downloadBlob(blob, name);
      // Browsers can drop downloads fired in the same tick as each other.
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }, [images, selectedIds, stageRef]);

  // A print-ready file per card (all of them, or just `ids`), in each card's
  // own format: whatever falls inside the frame, at 300dpi and the card's
  // exact physical size, tagged so print software reads it that way. Captured the same way as the PNG export
  // — guides, handles and every other card's paper hidden for the moment of
  // the capture — but at a pixel ratio that undoes the current zoom.
  const handleExportCards = useCallback(async (ids?: string[]) => {
    const stage = stageRef.current;
    if (!stage) return;
    const allCards = images.filter((obj): obj is CollageCard => obj.kind === 'card');
    // Either side of a front/back pair brings the other along.
    const wanted = ids ? expandCardPairs(ids, images) : null;
    const targets = wanted ? allCards.filter((card) => wanted.includes(card.id)) : allCards;
    const names = cardExportFilenames(images);
    setPrintNotice(buildCardPrintNotice(targets, names, images));
    if (targets.length === 0) return;

    const layer = stage.findOne<Konva.Layer>('.content')!;
    const papers = layer.find('.card-paper');
    const otherLayers = stage.getLayers().filter((l) => l !== layer);

    const captures = withHiddenNodes(otherLayers, () =>
      targets.map((card) => {
        const otherPapers = papers.filter((paper) => paper.id() !== cardPaperId(card.id));
        const rect = cardRect(card);
        const region = {
          x: card.x - card.width / 2 + rect.x,
          y: card.y - card.height / 2 + rect.y,
          width: rect.width,
          height: rect.height,
        };
        const canvas = withHiddenNodes(otherPapers, () =>
          captureStageRegion(stage, region, cardExportSize(card), { background: '#ffffff' })
        );
        return { card, canvas };
      })
    );

    for (const { card, canvas } of captures) {
      const format = card.exportFormat ?? 'png';
      const file = await encodeCard(canvas, card, format);
      if (!file) continue;
      downloadBlob(file, names.get(card.id)!);
      // Browsers can drop downloads fired in the same tick as each other.
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }, [images, stageRef]);

  const handleExportJSON = useCallback(() => {
    const data = exportToICP(images, { stagePosition, stageScale });
    downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'collage-icp.json');
  }, [images, stagePosition, stageScale]);

  const handleExportHTML = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage || images.length === 0) return;

    // Only cropped images need their natural (pre-crop) pixel size to scale
    // the <img> element up so the cropped region fills its display box.
    const naturalSizes: Record<string, { width: number; height: number }> = {};
    const croppedImages = images.filter((obj): obj is CollageImage => obj.kind === 'image' && !!obj.crop);
    await Promise.all(
      croppedImages.map(async (img) => {
        const el = await decodeImage(img.src).catch(() => null);
        if (el) naturalSizes[img.id] = { width: el.naturalWidth, height: el.naturalHeight };
      })
    );

    // A static file can't carry the live WebGL renderer, so each 3D object is
    // rendered once here and embedded as a PNG — the same pre-pass shape as
    // naturalSizes above.
    const models = images.filter((obj): obj is CollageModel3D => obj.kind === 'model3d');

    // An uploaded texture has to be decoded before it can be baked in, and the
    // live node's copy isn't reachable from here — so load them up front, the
    // same pre-pass shape as naturalSizes above. A texture that won't decode
    // just bakes the object untextured rather than failing the export.
    const textureImages = new Map<string, HTMLImageElement>();
    await Promise.all(
      models
        .filter((model) => model.material.texture?.source === 'image')
        .map(async (model) => {
          const el = await decodeImage((model.material.texture as { src: string }).src).catch(() => null);
          if (el) textureImages.set(model.id, el);
        })
    );

    const modelSnapshots: Record<string, string> = {};
    const renderModelToDataURL = models.length > 0 ? (await loadModelRenderer()).renderModelToDataURL : null;
    for (const model of models) {
      if (!renderModelToDataURL) break;
      const snapshot = renderModelToDataURL(
        {
          shape: model.shape,
          rotation3D: model.rotation3D,
          light: model.light,
          material: model.material,
          textureImage: textureImages.get(model.id) ?? null,
        },
        model.width,
        model.height
      );
      if (snapshot) modelSnapshots[model.id] = snapshot;
    }

    // Warped or extruded text has no CSS equivalent: draw it once, with its
    // real font loaded, and embed the picture. Plain, gradient and outlined
    // text stays live HTML text.
    const textSnapshots: Record<string, string> = {};
    for (const text of images) {
      if (text.kind !== 'text' || !needsBake(text)) continue;
      await loadGoogleFontFace(text.fontFamily, fontWeightFor(text.bold), text.italic);
      clearMeasureCache(text.fontFamily);
      const canvas = rasterizeWordArt(text, Math.max(2, stageScale * 2));
      if (canvas) textSnapshots[text.id] = canvas.toDataURL('image/png');
    }

    const html = await exportToStaticHTML(
      images,
      { x: stagePosition.x, y: stagePosition.y, scale: stageScale, width: stage.width(), height: stage.height() },
      naturalSizes,
      modelSnapshots,
      textSnapshots
    );

    downloadBlob(new Blob([html], { type: 'text/html' }), 'collage.html');
  }, [images, stagePosition, stageScale, stageRef]);

  return {
    handleExportJPEG,
    handleExportPNGs,
    handleExportCards,
    handleExportJSON,
    handleExportHTML,
    printNotice,
    dismissPrintNotice,
  };
}

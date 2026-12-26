import { useState, useCallback, useEffect, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  BaseObject,
  CARD_SIZES,
  CARD_UNITS_PER_INCH,
  CardSizeId,
  CollageCard,
  CollageImage,
  CollageModel3D,
  CollageObject,
  CollageText,
  DEFAULT_LIGHT_3D,
  DEFAULT_MATERIAL_3D,
  DEFAULT_ROTATION_3D,
  GenerationData,
  ObjectChanges,
  PrimitiveShape,
  SHAPE_LABELS,
  Tool,
} from '../types';
import type { BgRect } from './useBgRectDrawer';
import { loadState } from '../store';
import { useAutosave } from './useAutosave';
import { useHistory } from './useHistory';
import { DEFAULT_FONT_FAMILY } from '../utils/googleFonts';
import { applyObjectChanges, duplicateObject, linkCardBack, remapIds, removeObjects } from '../utils/cardPair';

// What a new text object says until it's typed over (it starts selected).
export const PLACEHOLDER_TEXT = 'Your Text Here';

// The fields every new object starts with, whatever its kind: a fresh id, no
// rotation, unit scale, fully opaque.
function newObjectBase(
  fields: Pick<BaseObject, 'x' | 'y' | 'width' | 'height' | 'zIndex' | 'name'>
): Omit<BaseObject, 'gradientMask' | 'shadow' | 'blendMode' | 'flipX' | 'flipY'> {
  return { id: uuidv4(), rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, ...fields };
}

export function useCollage() {
  const {
    present: images,
    set: setImages,
    undo,
    redo,
    reset: resetImages,
    canUndo,
    canRedo,
  } = useHistory<CollageObject[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [tool, setTool] = useState<Tool>('select');
  const [stagePosition, setStagePosition] = useState({ x: 0, y: 0 });
  const [stageScale, setStageScale] = useState(1);
  const nextZIndex = useRef(1);
  const initialized = useRef(false);

  useEffect(() => {
    loadState().then((saved) => {
      if (saved) {
        resetImages(saved.images);
        setStagePosition(saved.stagePosition);
        setStageScale(saved.stageScale);
        const maxZ = saved.images.reduce((max, img) => Math.max(max, img.zIndex), 0);
        nextZIndex.current = maxZ + 1;
      }
      // Only allow saving after load completes
      initialized.current = true;
    });
  }, [resetImages]);

  useAutosave({ images, stagePosition, stageScale }, initialized);

  // The content-space point at the middle of the window, where uploaded and
  // generated objects are placed.
  const viewportCenter = useCallback(
    () => ({
      x: (-stagePosition.x + window.innerWidth / 2) / stageScale,
      y: (-stagePosition.y + window.innerHeight / 2) / stageScale,
    }),
    [stagePosition, stageScale]
  );

  const addImage = useCallback((
    src: string,
    name: string,
    naturalWidth: number,
    naturalHeight: number,
    generation?: GenerationData
  ) => {
    const maxDim = 400;
    const ratio = Math.min(maxDim / naturalWidth, maxDim / naturalHeight, 1);
    const img: CollageImage = {
      ...newObjectBase({
        ...viewportCenter(),
        width: naturalWidth,
        height: naturalHeight,
        zIndex: nextZIndex.current++,
        name,
      }),
      kind: 'image',
      src,
      scaleX: ratio,
      scaleY: ratio,
      ...(generation ? { generation } : {}),
    };
    setImages((prev) => [...prev, img]);
    setSelectedIds([img.id]);
  }, [viewportCenter, setImages]);

  // 3D objects are procedural, so unlike addImage there's no natural pixel
  // size to fit — the box is fixed and scale starts at 1.
  const addModel3D = useCallback((shape: PrimitiveShape) => {
    const model: CollageModel3D = {
      ...newObjectBase({
        ...viewportCenter(),
        width: 360,
        height: 360,
        zIndex: nextZIndex.current++,
        name: SHAPE_LABELS[shape],
      }),
      kind: 'model3d',
      shape,
      rotation3D: { ...DEFAULT_ROTATION_3D },
      light: { ...DEFAULT_LIGHT_3D },
      material: { ...DEFAULT_MATERIAL_3D },
    };
    setImages((prev) => [...prev, model]);
    setSelectedIds([model.id]);
  }, [viewportCenter, setImages]);

  // A card lands landscape at the middle of the view, at its true print size
  // in canvas units.
  const addCard = useCallback((sizeId: CardSizeId) => {
    const size = CARD_SIZES[sizeId];
    const card: CollageCard = {
      ...newObjectBase({
        ...viewportCenter(),
        width: size.widthIn * CARD_UNITS_PER_INCH,
        height: size.heightIn * CARD_UNITS_PER_INCH,
        zIndex: nextZIndex.current++,
        name: size.label,
      }),
      kind: 'card',
      sizeId,
      includeBleed: true,
    };
    setImages((prev) => [...prev, card]);
    setSelectedIds([card.id]);
  }, [viewportCenter, setImages]);

  // Gives a card a linked back beside it, selected, as one undo step.
  const addCardBack = useCallback((frontId: string) => {
    const backId = uuidv4();
    const zIndex = nextZIndex.current++;
    setImages((prev) => linkCardBack(prev, frontId, backId, zIndex));
    setSelectedIds([backId]);
  }, [setImages]);

  // Returns the new object's id so callers (e.g. the Text tool's
  // click-to-place handler) can immediately open it for editing. It starts
  // with no size: the node measures it on first render, centred on `point`.
  // `style` carries a WordArt preset picked ahead of placing it.
  const addText = useCallback(
    (point: { x: number; y: number }, style?: Partial<CollageText>, options?: { group?: string }): string => {
      const textObj: CollageText = {
        ...newObjectBase({ ...point, width: 0, height: 0, zIndex: nextZIndex.current++, name: 'Text' }),
        kind: 'text',
        text: PLACEHOLDER_TEXT,
        fontFamily: DEFAULT_FONT_FAMILY,
        fontSize: 32,
        bold: false,
        italic: false,
        underline: false,
        color: '#000000',
        ...style,
      };
      setImages((prev) => [...prev, textObj], options);
      setSelectedIds([textObj.id]);
      return textObj.id;
    },
    [setImages]
  );

  const updateImage = useCallback(
    (id: string, changes: ObjectChanges, options?: { coalesce?: boolean; amend?: boolean; group?: string }) => {
      // A card's size, orientation and bleed carry over to its other side.
      setImages((prev) => applyObjectChanges(prev, id, changes), options);
    },
    [setImages]
  );

  // Swaps a generated image's picture for a freshly generated one, as one undo
  // step. Placement, rotation, layering and effects stay; the displayed width
  // is kept and the height follows the new picture's shape (with any stretch
  // the user gave the old one). Crop and shape mask were drawn around the old
  // picture's content, so they're dropped rather than misapplied — undo
  // brings them back. The replacement takes a NEW id: blobs are keyed by id
  // and written only the first time an id is seen, so reusing the id would
  // leave the old picture in storage to come back on reload. The new id also
  // lets an undo restore the original whole, blob included.
  const regenerateImage = useCallback(
    (id: string, src: string, naturalWidth: number, naturalHeight: number, generation: GenerationData) => {
      const newId = uuidv4();
      setImages((prev) =>
        prev.map((obj) => {
          if (obj.id !== id || obj.kind !== 'image') return obj;
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { mask: _mask, crop: _crop, ...rest } = obj;
          const scaleX = (obj.width * obj.scaleX) / naturalWidth;
          const replacement: CollageImage = {
            ...rest,
            id: newId,
            src,
            width: naturalWidth,
            height: naturalHeight,
            scaleX,
            scaleY: scaleX * (obj.scaleY / obj.scaleX),
            name: generation.prompt,
            generation,
          };
          return replacement;
        })
      );
      setSelectedIds((prev) => prev.map((sid) => (sid === id ? newId : sid)));
    },
    [setImages]
  );

  const deleteImage = useCallback((id: string | string[], options?: { group?: string }) => {
    const ids = Array.isArray(id) ? id : [id];
    // A pair's surviving side becomes a plain card.
    setImages((prev) => removeObjects(prev, ids), options);
    setSelectedIds((prev) => prev.filter((sid) => !ids.includes(sid)));
  }, [setImages]);

  const bringToFront = useCallback((id: string) => {
    setImages((prev) =>
      prev.map((img) => (img.id === id ? { ...img, zIndex: nextZIndex.current++ } : img))
    );
  }, [setImages]);

  const sendToBack = useCallback((id: string) => {
    setImages((prev) => {
      const minZ = prev.reduce((min, img) => Math.min(min, img.zIndex), Infinity);
      return prev.map((img) => (img.id === id ? { ...img, zIndex: minZ - 1 } : img));
    });
  }, [setImages]);

  const moveImages = useCallback(
    (ids: string[], dx: number, dy: number, options?: { coalesce?: boolean }) => {
      // Applies the delta via the functional updater (not updateImage's
      // stale-closure `image.x`) so back-to-back moves fired before a
      // re-render — e.g. holding an arrow key down — each build on the other
      // instead of collapsing into a single step.
      setImages(
        (prev) => prev.map((img) => (ids.includes(img.id) ? { ...img, x: img.x + dx, y: img.y + dy } : img)),
        options
      );
    },
    [setImages]
  );

  const nudgeImages = useCallback(
    (ids: string[], dx: number, dy: number) => moveImages(ids, dx, dy, { coalesce: true }),
    [moveImages]
  );

  const addBackground = useCallback(
    (
      src: string,
      name: string,
      naturalWidth: number,
      naturalHeight: number,
      rect: BgRect,
      belowZIndex: number
    ) => {
      const bg: CollageImage = {
        ...newObjectBase({
          x: rect.x + rect.width / 2,
          y: rect.y + rect.height / 2,
          width: naturalWidth,
          height: naturalHeight,
          zIndex: belowZIndex - 1,
          name,
        }),
        kind: 'image',
        src,
        scaleX: rect.width / naturalWidth,
        scaleY: rect.height / naturalHeight,
      };
      setImages((prev) => [...prev, bg]);
      setSelectedIds([bg.id]);
    },
    [setImages]
  );

  const duplicateImage = useCallback((id: string) => {
    setImages((prev) => {
      const source = prev.find((img) => img.id === id);
      if (!source) return prev;
      const newImg = duplicateObject(source, uuidv4(), nextZIndex.current++);
      setSelectedIds([newImg.id]);
      return [...prev, newImg];
    });
  }, [setImages]);

  // Brings in a parsed ICP file as one undo step. Every object gets a fresh
  // id: blobs are keyed by id and written only the first time an id is seen,
  // so reusing a file's ids could leave a stale blob under a new image (or
  // collide with an object already on the canvas when adding).
  const importObjects = useCallback(
    (
      incoming: CollageObject[],
      mode: 'add' | 'replace',
      viewport?: { stagePosition: { x: number; y: number }; stageScale: number }
    ) => {
      // Keep the file's own stacking order, but restack it from nextZIndex up
      // so added objects land above everything already on the canvas.
      const minZ = incoming.reduce((min, obj) => Math.min(min, obj.zIndex), Infinity);
      const zBase = mode === 'add' ? nextZIndex.current : 1;
      // remapIds keeps front/back pairs pointing at each other's new ids.
      const fresh = remapIds(incoming, () => uuidv4()).map((obj) => ({
        ...obj,
        zIndex: obj.zIndex - minZ + zBase,
      }));
      const maxZ = fresh.reduce((max, obj) => Math.max(max, obj.zIndex), zBase - 1);

      if (mode === 'replace') {
        setImages(fresh);
        setSelectedIds([]);
        nextZIndex.current = maxZ + 1;
        if (viewport) {
          setStagePosition(viewport.stagePosition);
          setStageScale(viewport.stageScale);
        }
      } else {
        setImages((prev) => [...prev, ...fresh]);
        setSelectedIds(fresh.map((obj) => obj.id));
        nextZIndex.current = Math.max(nextZIndex.current, maxZ + 1);
      }
    },
    [setImages]
  );

  return {
    images,
    setImages,
    selectedIds,
    setSelectedIds,
    tool,
    setTool,
    stagePosition,
    setStagePosition,
    stageScale,
    setStageScale,
    addImage,
    addBackground,
    addText,
    addModel3D,
    addCard,
    addCardBack,
    updateImage,
    moveImages,
    nudgeImages,
    regenerateImage,
    deleteImage,
    bringToFront,
    sendToBack,
    duplicateImage,
    importObjects,
    undo,
    redo,
    canUndo,
    canRedo,
  };
}

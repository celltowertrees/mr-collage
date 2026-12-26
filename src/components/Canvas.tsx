import { useRef, useEffect, useCallback, useMemo, useState } from 'react';
import { Stage, Layer } from 'react-konva';
import Konva from 'konva';
import { CollageObject, GradientMask, MaskData, ObjectChanges, Rotation3D, Tool } from '../types';
import { CollageImageNode } from './CollageImageNode';
import { CollageTextNode } from './CollageTextNode';
import type { WordArtLayout } from '../utils/wordArt';
import { CollageModel3DNode } from './CollageModel3DNode';
import { CardPaper } from './CollageCardNode';
import { CanvasOverlayLayer } from './CanvasOverlayLayer';
import { RegenerateButton } from './RegenerateButton';
import { useCanvasViewport, type ViewportControls } from '../hooks/useCanvasViewport';
import { useStageSelection } from '../hooks/useStageSelection';
import { useMaskDrawer } from '../hooks/useMaskDrawer';
import { useGradientMaskDrawer } from '../hooks/useGradientMaskDrawer';
import { useModel3DRotator } from '../hooks/useModel3DRotator';
import { useMarqueeSelect } from '../hooks/useMarqueeSelect';
import type { PointerToolHandlers } from '../hooks/pointerTool';

export type { ViewportControls };

interface CanvasProps {
  images: CollageObject[];
  selectedIds: string[];
  tool: Tool;
  stagePosition: { x: number; y: number };
  stageScale: number;
  onSelect: (ids: string[]) => void;
  onUpdateImage: (id: string, changes: ObjectChanges, options?: { coalesce?: boolean; amend?: boolean; group?: string }) => void;
  onMoveSelected: (draggedId: string, dx: number, dy: number) => void;
  onStagePositionChange: (pos: { x: number; y: number }) => void;
  onStageScaleChange: (scale: number) => void;
  onDrop: (files: FileList) => void;
  onPaste: (e: ClipboardEvent) => void;
  onAddText: (point: { x: number; y: number }) => void;
  onStartEditingText: (id: string, caretIndex?: number) => void;
  // The text being typed into, and its selection, for drawing the caret.
  textEditing: { id: string; start: number; end: number } | null;
  // A click or drag on the text being edited, as a caret index.
  onEditPointer: (index: number, extend: boolean) => void;
  stageRef: React.RefObject<Konva.Stage | null>;
  cropDrawer: PointerToolHandlers;
  cropPreviewRect: { x: number; y: number; width: number; height: number; rotation: number } | null;
  bgRectDrawer: PointerToolHandlers;
  bgRectPreview: { x: number; y: number; width: number; height: number } | null;
  // Region (content coords) a background is currently being generated for.
  bgLoadingRect: { x: number; y: number; width: number; height: number } | null;
  // Opens the regenerate dialog for a generated image.
  onRegenerate: (id: string) => void;
  // Space is held: pan from any tool, without changing the tool.
  spacePanning: boolean;
  // Filled in by Canvas so the keyboard shortcuts can drive the view.
  viewportRef: React.Ref<ViewportControls>;
}

export function Canvas({
  images,
  selectedIds,
  tool: activeTool,
  stagePosition,
  stageScale,
  onSelect,
  onUpdateImage,
  onMoveSelected,
  onStagePositionChange,
  onStageScaleChange,
  onDrop,
  onPaste,
  onAddText,
  onStartEditingText,
  textEditing,
  onEditPointer,
  stageRef,
  cropDrawer,
  cropPreviewRect,
  bgRectDrawer,
  bgRectPreview,
  bgLoadingRect,
  onRegenerate,
  spacePanning,
  viewportRef,
}: CanvasProps) {
  // Holding Space borrows the Pan tool for as long as it's held; the toolbar
  // keeps showing (and returns to) the tool the user actually picked.
  const tool: Tool = spacePanning ? 'pan' : activeTool;
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedImage = selectedIds.length === 1 ? images.find((img) => img.id === selectedIds[0]) ?? null : null;
  // Shape masks only ever apply to images — checked positively so future kinds
  // don't accidentally inherit image-only tools.
  const selectedImageOnly = selectedImage?.kind === 'image' ? selectedImage : null;
  const isMaskTool = tool.startsWith('mask-');
  const isRotate3DTool = tool === 'rotate3d';
  const isGradientTool = tool === 'mask-gradient';
  const isCropTool = tool === 'crop';
  const isBgRectTool = tool === 'bg-rect';
  const isSelectTool = tool === 'select';
  const isTextTool = tool === 'text';

  const selectedModel3D =
    selectedImage?.kind === 'model3d' && (isSelectTool || isRotate3DTool) ? selectedImage : null;
  const selectionHasText = images.some((obj) => obj.kind === 'text' && selectedIds.includes(obj.id));
  const selectionAllText =
    selectedIds.length > 0 && images.every((obj) => !selectedIds.includes(obj.id) || obj.kind === 'text');

  // Each text node reports the layout it drew so the caret can be placed from
  // the same glyph positions.
  const [textLayouts, setTextLayouts] = useState<Record<string, WordArtLayout>>({});
  const handleTextLayout = useCallback((id: string, layout: WordArtLayout) => {
    setTextLayouts((prev) => (prev[id] === layout ? prev : { ...prev, [id]: layout }));
  }, []);
  const editingTextObj = textEditing
    ? images.find((obj): obj is Extract<CollageObject, { kind: 'text' }> => obj.kind === 'text' && obj.id === textEditing.id) ?? null
    : null;

  // A single selected AI-generated image gets a Regenerate button.
  const regenTargetId =
    isSelectTool && selectedImage?.kind === 'image' && selectedImage.generation ? selectedImage.id : null;

  const { trRef, suppressNextClickRef, onNodeMount, nodeHandlers } = useStageSelection({
    stageRef,
    selectedIds,
    tool,
    onSelect,
    onUpdateImage,
    onMoveSelected,
  });

  const { toContentPoint, handleWheel, panDragging, setPanDragging, containerPointerProps } = useCanvasViewport({
    stageRef,
    trRef,
    images,
    onStagePositionChange,
    onStageScaleChange,
    viewportRef,
  });

  const handleMaskComplete = useCallback(
    (imageId: string, mask: MaskData) => {
      onUpdateImage(imageId, { mask });
    },
    [onUpdateImage]
  );

  const maskDrawer = useMaskDrawer({
    tool,
    targetImage: selectedImageOnly,
    stageRef,
    onMaskComplete: handleMaskComplete,
  });

  const handleGradientMaskChange = useCallback(
    (imageId: string, gradientMask: GradientMask) => {
      onUpdateImage(imageId, { gradientMask });
    },
    [onUpdateImage]
  );

  const gradientMaskDrawer = useGradientMaskDrawer({
    active: isGradientTool,
    targetImage: selectedImage,
    stageRef,
    onChange: handleGradientMaskChange,
  });

  // Coalesced so the whole orbit gesture collapses into one undo step.
  const handleRotation3DChange = useCallback(
    (modelId: string, rotation3D: Rotation3D) => {
      onUpdateImage(modelId, { rotation3D }, { coalesce: true });
    },
    [onUpdateImage]
  );

  const model3DRotator = useModel3DRotator({
    active: isRotate3DTool,
    targetImage: selectedImage,
    onChange: handleRotation3DChange,
  });

  useEffect(() => {
    const handler = (e: ClipboardEvent) => onPaste(e);
    window.addEventListener('paste', handler);
    return () => window.removeEventListener('paste', handler);
  }, [onPaste]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }, []);

  const handleDropEvent = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer.files.length > 0) {
        onDrop(e.dataTransfer.files);
      }
    },
    [onDrop]
  );

  const handleStageClick = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (e.evt.button !== 0) return;
      if (isMaskTool || isCropTool || isBgRectTool) return;
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      if (isTextTool) {
        const stage = e.target.getStage();
        const pointer = stage?.getPointerPosition();
        if (pointer) onAddText(toContentPoint(pointer));
        return;
      }
      if (e.target === e.target.getStage() && !e.evt.shiftKey) {
        onSelect([]);
      }
    },
    [onSelect, isMaskTool, isCropTool, isBgRectTool, isTextTool, onAddText, toContentPoint, suppressNextClickRef]
  );

  const marquee = useMarqueeSelect({
    active: isSelectTool,
    images,
    stageRef,
    toContentPoint,
    onSelect,
    suppressNextClickRef,
  });

  const pointerTool: PointerToolHandlers = isRotate3DTool
    ? model3DRotator
    : isGradientTool
      ? gradientMaskDrawer
      : isMaskTool
        ? maskDrawer
        : isCropTool
          ? cropDrawer
          : isBgRectTool
            ? bgRectDrawer
            : marquee;

  const getCursor = () => {
    if (panDragging) return 'grabbing';
    if (tool === 'pan' || isRotate3DTool) return 'grab';
    if (isMaskTool || isCropTool || isTextTool || isBgRectTool) return 'crosshair';
    return 'default';
  };

  const sorted = useMemo(() => [...images].sort((a, b) => a.zIndex - b.zIndex), [images]);
  const cards = useMemo(() => images.filter((obj) => obj.kind === 'card'), [images]);

  return (
    <div
      ref={containerRef}
      className="canvas-container"
      onDragOver={handleDragOver}
      onDrop={handleDropEvent}
      {...containerPointerProps}
    >
      <Stage
        ref={stageRef as React.LegacyRef<Konva.Stage>}
        width={window.innerWidth}
        height={window.innerHeight}
        x={stagePosition.x}
        y={stagePosition.y}
        scaleX={stageScale}
        scaleY={stageScale}
        draggable={tool === 'pan'}
        onClick={handleStageClick}
        onTap={handleStageClick}
        onMouseDown={(e) => {
          if (e.evt.button === 0) pointerTool.handleMouseDown(e);
        }}
        onMouseMove={pointerTool.handleMouseMove}
        onMouseUp={pointerTool.handleMouseUp}
        onDblClick={isMaskTool ? maskDrawer.handleDblClick : undefined}
        onWheel={handleWheel}
        onDragStart={(e) => {
          if (e.target === e.target.getStage()) setPanDragging(true);
        }}
        onDragMove={(e) => {
          if (e.target === e.target.getStage()) trRef.current?.forceUpdate();
        }}
        onDragEnd={(e) => {
          if (e.target === e.target.getStage()) {
            setPanDragging(false);
            onStagePositionChange({ x: e.target.x(), y: e.target.y() });
          }
        }}
        style={{ cursor: getCursor() }}
      >
        <Layer name="content">
          {/* Card paper sits under every object, whatever its zIndex. */}
          {cards.map((card) => (
            <CardPaper key={card.id} card={card} />
          ))}
          {sorted.map((obj) => {
            if (obj.kind === 'card') return null;
            if (obj.kind === 'text') {
              return (
                <CollageTextNode
                  key={obj.id}
                  {...nodeHandlers}
                  textObj={obj}
                  onEditStart={onStartEditingText}
                  onLayout={handleTextLayout}
                  editing={textEditing?.id === obj.id}
                  onEditPointer={onEditPointer}
                />
              );
            }
            if (obj.kind === 'model3d') {
              return <CollageModel3DNode key={obj.id} {...nodeHandlers} model={obj} />;
            }
            return <CollageImageNode key={obj.id} {...nodeHandlers} image={obj} onNodeMount={onNodeMount} />;
          })}
        </Layer>
        <CanvasOverlayLayer
          cards={cards}
          objects={images}
          selectedIds={selectedIds}
          stageScale={stageScale}
          stageRef={stageRef}
          trRef={trRef}
          nodeHandlers={nodeHandlers}
          tool={tool}
          selectionHasText={selectionHasText}
          selectionAllText={selectionAllText}
          editingTextObj={editingTextObj}
          editingTextLayout={editingTextObj ? textLayouts[editingTextObj.id] : undefined}
          textEditing={textEditing}
          selectedModel3D={selectedModel3D}
          onRotation3DChange={handleRotation3DChange}
          onGizmoGestureStart={() => {
            suppressNextClickRef.current = true;
          }}
          maskPreview={maskDrawer.getPreview()}
          gradientPreviewLine={gradientMaskDrawer.getPreviewLine()}
          gradientHandles={gradientMaskDrawer.getHandles()}
          onGradientHandleDrag={gradientMaskDrawer.handleHandleDrag}
          cropPreviewRect={cropPreviewRect}
          marqueeRect={marquee.marqueeRect}
          bgRectPreview={bgRectPreview}
          bgLoadingRect={bgLoadingRect}
        />
      </Stage>
      <RegenerateButton targetId={regenTargetId} stageRef={stageRef} onRegenerate={onRegenerate} />
    </div>
  );
}

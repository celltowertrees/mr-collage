import { useEffect, useRef } from 'react';
import { Circle, Layer, Line, Rect, Transformer } from 'react-konva';
import Konva from 'konva';
import { CollageCard, CollageModel3D, CollageObject, CollageText, Rotation3D, Tool } from '../types';
import { CardFrame } from './CollageCardNode';
import { TextCaret } from './TextCaret';
import { Model3DRotationGizmo } from './Model3DRotationGizmo';
import { cardSide } from '../utils/cardPair';
import type { WordArtLayout } from '../utils/wordArt';
import type { ObjectNodeProps } from '../hooks/useObjectNode';

const BG_RECT_PREVIEW_STYLE = {
  fill: 'rgba(23, 23, 23, 0.06)',
  stroke: 'rgba(23, 23, 23, 0.85)',
  strokeWidth: 1.5,
  dash: [6, 4],
  listening: false,
};

const CROP_PREVIEW_STYLE = {
  stroke: '#171717',
  strokeWidth: 1.5,
  dash: [6, 4],
  listening: false,
};

const PREVIEW_STYLE = {
  stroke: '#171717',
  strokeWidth: 1.5,
  dash: [6, 4],
  listening: false,
};

const BG_LOADING_STYLE = {
  fill: 'rgba(23, 23, 23, 0.06)',
  stroke: 'rgba(23, 23, 23, 0.7)',
  strokeWidth: 1.5,
  dash: [6, 4],
  listening: false,
};

const MARQUEE_STYLE = {
  fill: 'rgba(23, 23, 23, 0.07)',
  stroke: '#171717',
  strokeWidth: 1,
  listening: false,
};

const GRADIENT_LINE_STYLE = {
  stroke: '#171717',
  strokeWidth: 1.5,
  dash: [6, 4],
  listening: false,
};

const GRADIENT_HANDLE_RADIUS = 6;

export interface MaskPreview {
  type: 'circle' | 'rect' | 'polygon';
  props: Record<string, unknown>;
}

interface Props {
  cards: CollageCard[];
  objects: CollageObject[];
  selectedIds: string[];
  stageScale: number;
  stageRef: React.RefObject<Konva.Stage | null>;
  trRef: React.RefObject<Konva.Transformer>;
  nodeHandlers: ObjectNodeProps;
  tool: Tool;
  selectionHasText: boolean;
  selectionAllText: boolean;
  editingTextObj: CollageText | null;
  editingTextLayout: WordArtLayout | undefined;
  textEditing: { id: string; start: number; end: number } | null;
  selectedModel3D: CollageModel3D | null;
  onRotation3DChange: (modelId: string, rotation3D: Rotation3D) => void;
  onGizmoGestureStart: () => void;
  maskPreview: MaskPreview | null;
  gradientPreviewLine: { points: number[] } | null;
  gradientHandles: { start: { x: number; y: number }; end: { x: number; y: number } } | null;
  onGradientHandleDrag: (which: 'start' | 'end', stagePoint: { x: number; y: number }) => void;
  cropPreviewRect: { x: number; y: number; width: number; height: number; rotation: number } | null;
  marqueeRect: { x: number; y: number; width: number; height: number } | null;
  bgRectPreview: { x: number; y: number; width: number; height: number } | null;
  bgLoadingRect: { x: number; y: number; width: number; height: number } | null;
}

// Selection chrome, card guides, gizmos, and in-progress tool previews live on
// their own Konva layer so frame-by-frame interaction repaints only these few
// shapes instead of every object (and its shadow) on the content layer below.
export function CanvasOverlayLayer({
  cards,
  objects,
  selectedIds,
  stageScale,
  stageRef,
  trRef,
  nodeHandlers,
  tool,
  selectionHasText,
  selectionAllText,
  editingTextObj,
  editingTextLayout,
  textEditing,
  selectedModel3D,
  onRotation3DChange,
  onGizmoGestureStart,
  maskPreview,
  gradientPreviewLine,
  gradientHandles,
  onGradientHandleDrag,
  cropPreviewRect,
  marqueeRect,
  bgRectPreview,
  bgLoadingRect,
}: Props) {
  const isMaskTool = tool.startsWith('mask-');
  const isRotate3DTool = tool === 'rotate3d';
  const isCropTool = tool === 'crop';

  // The "generating background" indicator pulses via Konva.Animation in content
  // coordinates so it tracks pans and zooms mid-gesture.
  const bgLoadingRef = useRef<Konva.Rect>(null);
  useEffect(() => {
    const node = bgLoadingRef.current;
    if (!bgLoadingRect || !node) return;
    const anim = new Konva.Animation((frame) => {
      const phase = ((frame?.time ?? 0) / 1400) * 2 * Math.PI;
      node.fill(`rgba(23, 23, 23, ${0.05 + 0.04 * (1 - Math.cos(phase))})`);
    }, node.getLayer());
    anim.start();
    return () => {
      anim.stop();
    };
  }, [bgLoadingRect]);

  const renderMaskPreview = () => {
    if (!maskPreview) return null;
    switch (maskPreview.type) {
      case 'circle':
        return <Circle name="mask-preview" {...maskPreview.props} {...PREVIEW_STYLE} />;
      case 'rect':
        return <Rect name="mask-preview" {...maskPreview.props} {...PREVIEW_STYLE} />;
      case 'polygon':
        return <Line name="mask-preview" {...maskPreview.props} {...PREVIEW_STYLE} closed={false} />;
    }
  };

  return (
    <Layer name="overlay">
      {cards.map((card) => (
        <CardFrame
          key={card.id}
          {...nodeHandlers}
          card={card}
          side={cardSide(card, objects)}
          selected={selectedIds.includes(card.id)}
          stageScale={stageScale}
        />
      ))}
      <Transformer
        ref={trRef}
        borderStroke="#171717"
        borderStrokeWidth={1}
        anchorStroke="#171717"
        anchorFill="#ffffff"
        anchorStrokeWidth={1}
        anchorCornerRadius={0}
        padding={selectionHasText ? 8 : 0}
        rotateEnabled={!isMaskTool && !isCropTool && !isRotate3DTool}
        enabledAnchors={
          isMaskTool || isCropTool || isRotate3DTool || tool === 'mask-gradient'
            ? []
            : selectionAllText
              ? ['top-left', 'top-right', 'bottom-left', 'bottom-right']
              : [
                  'top-left',
                  'top-right',
                  'bottom-left',
                  'bottom-right',
                  'middle-left',
                  'middle-right',
                  'top-center',
                  'bottom-center',
                ]
        }
        boundBoxFunc={(oldBox, newBox) => {
          if (Math.abs(newBox.width) < 10 || Math.abs(newBox.height) < 10) return oldBox;
          return newBox;
        }}
      />
      {editingTextObj && editingTextLayout && textEditing && (
        <TextCaret
          textObj={editingTextObj}
          layout={editingTextLayout}
          selectionStart={textEditing.start}
          selectionEnd={textEditing.end}
        />
      )}
      {selectedModel3D && (
        <Model3DRotationGizmo
          model={selectedModel3D}
          stageScale={stageScale}
          stageRef={stageRef}
          onChange={onRotation3DChange}
          onGestureStart={onGizmoGestureStart}
        />
      )}
      {renderMaskPreview()}
      {gradientPreviewLine && (
        <Line name="gradient-preview" points={gradientPreviewLine.points} {...GRADIENT_LINE_STYLE} />
      )}
      {gradientHandles && (
        <>
          <Line
            name="gradient-handle-line"
            points={[
              gradientHandles.start.x,
              gradientHandles.start.y,
              gradientHandles.end.x,
              gradientHandles.end.y,
            ]}
            {...GRADIENT_LINE_STYLE}
          />
          <Circle
            name="gradient-handle-start"
            x={gradientHandles.start.x}
            y={gradientHandles.start.y}
            radius={GRADIENT_HANDLE_RADIUS}
            fill="#ffffff"
            stroke="#171717"
            strokeWidth={1.5}
            draggable
            onDragEnd={(e) => onGradientHandleDrag('start', { x: e.target.x(), y: e.target.y() })}
          />
          <Circle
            name="gradient-handle-end"
            x={gradientHandles.end.x}
            y={gradientHandles.end.y}
            radius={GRADIENT_HANDLE_RADIUS}
            fill="#171717"
            stroke="#ffffff"
            strokeWidth={1.5}
            draggable
            onDragEnd={(e) => onGradientHandleDrag('end', { x: e.target.x(), y: e.target.y() })}
          />
        </>
      )}
      {isCropTool && cropPreviewRect && (
        <Rect name="crop-preview" {...cropPreviewRect} {...CROP_PREVIEW_STYLE} />
      )}
      {marqueeRect && <Rect name="marquee" {...marqueeRect} {...MARQUEE_STYLE} />}
      {bgRectPreview && <Rect name="bg-rect-preview" {...bgRectPreview} {...BG_RECT_PREVIEW_STYLE} />}
      {bgLoadingRect && (
        <Rect ref={bgLoadingRef} name="bg-loading" {...bgLoadingRect} {...BG_LOADING_STYLE} />
      )}
    </Layer>
  );
}

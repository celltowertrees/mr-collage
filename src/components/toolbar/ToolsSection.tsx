import { cardSizeText } from '../../utils/card';
import { CARD_SIZES, CardSizeId, PRIMITIVE_SHAPES, PrimitiveShape, SHAPE_LABELS, Tool } from '../../types';
import type { VisionDetail } from '../../services/openai';
import { loadModelRenderer } from '../../utils/loadModelRenderer';
import { features } from '../../featureFlags';
import {
  SelectIcon, PanIcon, TextToolIcon, UploadIcon, UndoIcon, RedoIcon, SparkleIcon, BgGenIcon, CubeIcon, CardIcon,
} from '../ToolbarIcons';
import { PopupMenu, PopupMenuItem, ToolButton } from './primitives';

interface Props {
  tool: Tool;
  onToolChange: (tool: Tool) => void;
  visionDetail: VisionDetail;
  onVisionDetailChange: (detail: VisionDetail) => void;
  onUpload: () => void;
  onOpenStickerGenerator: () => void;
  onAddModel3D: (shape: PrimitiveShape) => void;
  onAddCard: (sizeId: CardSizeId) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

// Always on screen: the tools, ways to add something, and undo/redo.
export function ToolsSection({
  tool,
  onToolChange,
  visionDetail,
  onVisionDetailChange,
  onUpload,
  onOpenStickerGenerator,
  onAddModel3D,
  onAddCard,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}: Props) {
  return (
    <div className="toolbar-section">
      <ToolButton active={tool === 'select'} onClick={() => onToolChange('select')} title="Select (V)">
        <SelectIcon />
      </ToolButton>
      <ToolButton active={tool === 'pan'} onClick={() => onToolChange('pan')} title="Pan (H)">
        <PanIcon />
      </ToolButton>
      <ToolButton active={tool === 'text'} onClick={() => onToolChange('text')} title="Text (T)">
        <TextToolIcon />
      </ToolButton>
      {features.backgroundGeneration && (
        <ToolButton
          active={tool === 'bg-rect'}
          onClick={() => onToolChange(tool === 'bg-rect' ? 'select' : 'bg-rect')}
          title="Generate Background — draw a rectangle over the images to use as context"
        >
          <BgGenIcon />
        </ToolButton>
      )}
      {tool === 'bg-rect' && (
        <>
          <span className="toolbar-field"><span>Detail</span></span>
          {(['low', 'auto', 'high'] as VisionDetail[]).map((d) => (
            <ToolButton
              key={d}
              active={visionDetail === d}
              onClick={() => onVisionDetailChange(d)}
              title={
                d === 'low'  ? 'Low — fast, cheap, good for mood & color' :
                d === 'auto' ? 'Auto — OpenAI decides based on image size' :
                               'High — detailed, slower, more accurate'
              }
              variant="pill"
            >
              {d.charAt(0).toUpperCase() + d.slice(1)}
            </ToolButton>
          ))}
          <span className="mask-hint">Draw a rectangle over your images</span>
        </>
      )}
      <div className="toolbar-divider" />
      <ToolButton onClick={onUpload} title="Upload Image">
        <UploadIcon />
      </ToolButton>
      <ToolButton onClick={onOpenStickerGenerator} title="Generate Sticker (AI)">
        <SparkleIcon />
      </ToolButton>
      {features.model3d && (
        <PopupMenu
          title="Add 3D Object"
          trigger={<CubeIcon />}
          popupClassName="toolbar-menu-compact"
          onOpen={() => {
            // Fetch the renderer (three.js is lazy-loaded) and pay the WebGL
            // context + shader compile now, while the menu is open, instead
            // of inside the click that places the object.
            loadModelRenderer().then((renderer) => renderer.warmUpModelRenderer(), () => {});
          }}
        >
          {(close) =>
            PRIMITIVE_SHAPES.map((shape) => (
              <PopupMenuItem
                key={shape}
                onClick={() => {
                  onAddModel3D(shape);
                  close();
                }}
              >
                {SHAPE_LABELS[shape]}
              </PopupMenuItem>
            ))
          }
        </PopupMenu>
      )}
      <PopupMenu title="Add Card" trigger={<CardIcon />}>
        {(close) =>
          (Object.keys(CARD_SIZES) as CardSizeId[]).map((sizeId) => (
            <PopupMenuItem
              key={sizeId}
              onClick={() => {
                onAddCard(sizeId);
                close();
              }}
            >
              {CARD_SIZES[sizeId].label} ({cardSizeText(sizeId)})
            </PopupMenuItem>
          ))
        }
      </PopupMenu>
      <div className="toolbar-divider" />
      <ToolButton onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)">
        <UndoIcon />
      </ToolButton>
      <ToolButton onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)">
        <RedoIcon />
      </ToolButton>
    </div>
  );
}

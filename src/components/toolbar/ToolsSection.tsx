import { cardSizeText } from '../../utils/card';
import { CARD_SIZES, CardSizeId, PRIMITIVE_SHAPES, SHAPE_LABELS } from '../../types';
import type { VisionDetail } from '../../services/openai';
import { loadModelRenderer } from '../../utils/loadModelRenderer';
import { features } from '../../featureFlags';
import { useCollageActions, useCollageState } from '../../context/useCollageContext';
import {
  SelectIcon, PanIcon, TextToolIcon, UploadIcon, UndoIcon, RedoIcon, SparkleIcon, BgGenIcon, CubeIcon, CardIcon,
} from '../ToolbarIcons';
import { PopupMenu, PopupMenuItem, ToolButton } from './primitives';

interface Props {
  onUpload: () => void;
  onOpenStickerGenerator: () => void;
}

// Always on screen in the primary bar: tools, insert actions, and undo/redo.
export function ToolsSection({ onUpload, onOpenStickerGenerator }: Props) {
  const { tool, canUndo, canRedo } = useCollageState();
  const { setTool, addModel3D, addCard, undo, redo } = useCollageActions();

  return (
    <div className="toolbar-section">
      <ToolButton active={tool === 'select'} onClick={() => setTool('select')} title="Select (V)">
        <SelectIcon />
      </ToolButton>
      <ToolButton active={tool === 'pan'} onClick={() => setTool('pan')} title="Pan (H)">
        <PanIcon />
      </ToolButton>
      <ToolButton active={tool === 'text'} onClick={() => setTool('text')} title="Text (T)">
        <TextToolIcon />
      </ToolButton>
      {features.backgroundGeneration && (
        <ToolButton
          active={tool === 'bg-rect'}
          onClick={() => setTool(tool === 'bg-rect' ? 'select' : 'bg-rect')}
          title="Generate Background — draw a rectangle over the images to use as context"
        >
          <BgGenIcon />
        </ToolButton>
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
                  addModel3D(shape);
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
                addCard(sizeId);
                close();
              }}
            >
              {CARD_SIZES[sizeId].label} ({cardSizeText(sizeId)})
            </PopupMenuItem>
          ))
        }
      </PopupMenu>
      <div className="toolbar-divider" />
      <ToolButton onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)">
        <UndoIcon />
      </ToolButton>
      <ToolButton onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)">
        <RedoIcon />
      </ToolButton>
    </div>
  );
}

// Shown in the contextual bar when Generate Background mode is active.
export function BgRectOptionsSection({
  visionDetail,
  onVisionDetailChange,
}: {
  visionDetail: VisionDetail;
  onVisionDetailChange: (detail: VisionDetail) => void;
}) {
  return (
    <div className="toolbar-section">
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
    </div>
  );
}

import { ArtworkObject, Tool } from '../../types';
import { useCollageActions, useCollageState } from '../../context/useCollageContext';
import { CircleMaskIcon, RectMaskIcon, PolygonMaskIcon, GradientMaskIcon, XIcon, CropIcon, CheckIcon } from '../ToolbarIcons';
import { ToolButton } from './primitives';

// Shape masks (images only) and the gradient fade (every artwork kind).
export function MaskSection({ obj }: { obj: ArtworkObject }) {
  const { tool } = useCollageState();
  const { setTool, updateObject } = useCollageActions();
  const image = obj.kind === 'image' ? obj : null;
  const isMaskTool = tool.startsWith('mask-');
  const toggleTool = (t: Tool) => setTool(tool === t ? 'select' : t);

  return (
    <div className="toolbar-section">
      <div className="toolbar-divider" />
      {image && (
        <>
          <ToolButton active={tool === 'mask-circle'} onClick={() => toggleTool('mask-circle')} title="Circle Mask">
            <CircleMaskIcon />
          </ToolButton>
          <ToolButton active={tool === 'mask-rect'} onClick={() => toggleTool('mask-rect')} title="Rectangle Mask">
            <RectMaskIcon />
          </ToolButton>
          <ToolButton
            active={tool === 'mask-polygon'}
            onClick={() => toggleTool('mask-polygon')}
            title="Freeform Mask (click points, double-click to finish)"
          >
            <PolygonMaskIcon />
          </ToolButton>
          {image.mask && (
            <ToolButton danger onClick={() => updateObject(image.id, { mask: undefined })} title="Clear Mask">
              <XIcon />
            </ToolButton>
          )}
          <div className="toolbar-divider" />
        </>
      )}
      <ToolButton active={tool === 'mask-gradient'} onClick={() => toggleTool('mask-gradient')} title="Gradient Fade">
        <GradientMaskIcon />
      </ToolButton>
      {obj.gradientMask && (
        <ToolButton danger onClick={() => updateObject(obj.id, { gradientMask: undefined })} title="Clear Gradient">
          <XIcon />
        </ToolButton>
      )}
      {isMaskTool && (
        <span className="mask-hint">
          {tool === 'mask-polygon'
            ? 'Click to add points, double-click to finish'
            : tool === 'mask-gradient'
              ? 'Drag a line to fade from opaque to transparent'
              : 'Click and drag to draw mask'}
        </span>
      )}
      <div className="toolbar-divider" />
    </div>
  );
}

interface CropProps {
  hasPendingCrop: boolean;
  onApplyCrop: () => void;
  onCancelCrop: () => void;
}

export function CropSection({ hasPendingCrop, onApplyCrop, onCancelCrop }: CropProps) {
  const { tool } = useCollageState();
  const { setTool } = useCollageActions();

  return (
    <div className="toolbar-section">
      <ToolButton active={tool === 'crop'} onClick={() => setTool(tool === 'crop' ? 'select' : 'crop')} title="Crop">
        <CropIcon />
      </ToolButton>
      {tool === 'crop' && (
        <>
          <ToolButton onClick={onApplyCrop} disabled={!hasPendingCrop} title="Apply Crop">
            <CheckIcon />
          </ToolButton>
          <ToolButton danger onClick={onCancelCrop} title="Cancel Crop">
            <XIcon />
          </ToolButton>
          <span className="mask-hint">Click and drag to draw the crop area</span>
        </>
      )}
    </div>
  );
}

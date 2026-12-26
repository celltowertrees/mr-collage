import { ArtworkObject, BLEND_MODES, BlendMode, ObjectChanges } from '../../types';
import { useCollageActions } from '../../context/useCollageContext';
import {
  BringToFrontIcon, SendToBackIcon, DuplicateIcon, DeleteIcon, FlipHorizontalIcon, FlipVerticalIcon,
} from '../ToolbarIcons';
import { PopupMenu, PopupMenuItem, SliderField, ToolButton } from './primitives';

function formatBlendModeLabel(mode: BlendMode): string {
  return mode
    .split('-')
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ');
}

// What every kind of artwork object has: opacity, rotation, blend mode,
// stacking, duplicate/delete, and flipping.
export function ObjectSection({ obj }: { obj: ArtworkObject }) {
  const { updateObject, bringToFront, sendToBack, duplicateObject, deleteObjects } = useCollageActions();
  const update = (changes: ObjectChanges, options?: { coalesce?: boolean }) => updateObject(obj.id, changes, options);

  return (
    <div className="toolbar-section">
      <SliderField
        label="Opacity"
        min={0}
        max={1}
        step={0.05}
        value={obj.opacity}
        display={`${Math.round(obj.opacity * 100)}%`}
        onChange={(value) => update({ opacity: value }, { coalesce: true })}
      />

      <SliderField
        label="Rotation"
        min={0}
        max={360}
        step={1}
        value={obj.rotation}
        display={`${Math.round(obj.rotation)}°`}
        onChange={(value) => update({ rotation: value }, { coalesce: true })}
      />

      <PopupMenu
        title="Blend Mode"
        trigger={formatBlendModeLabel(obj.blendMode ?? 'normal')}
        triggerVariant="pill"
      >
        {(close) =>
          BLEND_MODES.map((mode) => (
            <PopupMenuItem
              key={mode}
              active={(obj.blendMode ?? 'normal') === mode}
              onClick={() => {
                update({ blendMode: mode === 'normal' ? undefined : mode });
                close();
              }}
            >
              {formatBlendModeLabel(mode)}
            </PopupMenuItem>
          ))
        }
      </PopupMenu>

      <div className="toolbar-divider" />

      <ToolButton onClick={() => bringToFront(obj.id)} title="Bring to Front">
        <BringToFrontIcon />
      </ToolButton>
      <ToolButton onClick={() => sendToBack(obj.id)} title="Send to Back">
        <SendToBackIcon />
      </ToolButton>
      <ToolButton onClick={() => duplicateObject(obj.id)} title="Duplicate">
        <DuplicateIcon />
      </ToolButton>
      <ToolButton danger onClick={() => deleteObjects(obj.id)} title="Delete">
        <DeleteIcon />
      </ToolButton>
      <div className="toolbar-divider" />
      <ToolButton active={obj.flipX} onClick={() => update({ flipX: !obj.flipX })} title="Flip Horizontal">
        <FlipHorizontalIcon />
      </ToolButton>
      <ToolButton active={obj.flipY} onClick={() => update({ flipY: !obj.flipY })} title="Flip Vertical">
        <FlipVerticalIcon />
      </ToolButton>
    </div>
  );
}

import { useCallback } from 'react';
import Konva from 'konva';
import { ArtworkObject, GradientMask } from '../types';
import { stageToImageLocal, localToStage } from '../utils/geometry';
import { useLocalDrag, type LocalPoint } from './useLocalDrag';

interface UseGradientMaskDrawerProps {
  active: boolean;
  target: ArtworkObject | null;
  stageRef: React.RefObject<Konva.Stage | null>;
  onChange: (objectId: string, gradientMask: GradientMask) => void;
}

// A gradient line is only drawn from scratch when the object doesn't already
// have one — once it exists, its draggable endpoint handles adjust it.
const canDrawFreshGradient = (obj: ArtworkObject) => !obj.gradientMask;

export function useGradientMaskDrawer({
  active,
  target,
  stageRef,
  onChange,
}: UseGradientMaskDrawerProps) {
  const handleCommit = useCallback(
    (obj: ArtworkObject, start: LocalPoint, end: LocalPoint) => {
      if (Math.hypot(end.x - start.x, end.y - start.y) < 5) return;
      onChange(obj.id, { start, end });
    },
    [onChange]
  );

  const drag = useLocalDrag({
    active,
    target,
    stageRef,
    canStart: canDrawFreshGradient,
    onCommit: handleCommit,
  });

  const getPreviewLine = useCallback((): { points: number[] } | null => {
    if (!target || !drag.drawing || !drag.startPoint || !drag.currentPoint) return null;
    const a = localToStage(drag.startPoint.x, drag.startPoint.y, target);
    const b = localToStage(drag.currentPoint.x, drag.currentPoint.y, target);
    return { points: [a.x, a.y, b.x, b.y] };
  }, [target, drag.drawing, drag.startPoint, drag.currentPoint]);

  const getHandles = useCallback((): {
    start: { x: number; y: number };
    end: { x: number; y: number };
  } | null => {
    if (!target || !active || !target.gradientMask) return null;
    return {
      start: localToStage(target.gradientMask.start.x, target.gradientMask.start.y, target),
      end: localToStage(target.gradientMask.end.x, target.gradientMask.end.y, target),
    };
  }, [target, active]);

  const handleHandleDrag = useCallback(
    (which: 'start' | 'end', stagePoint: { x: number; y: number }) => {
      if (!target || !target.gradientMask) return;
      const local = stageToImageLocal(stagePoint.x, stagePoint.y, target);
      const g = target.gradientMask;
      onChange(target.id, which === 'start' ? { ...g, start: local } : { ...g, end: local });
    },
    [target, onChange]
  );

  return {
    handleMouseDown: drag.handleMouseDown,
    handleMouseMove: drag.handleMouseMove,
    handleMouseUp: drag.handleMouseUp,
    getPreviewLine,
    getHandles,
    handleHandleDrag,
  };
}

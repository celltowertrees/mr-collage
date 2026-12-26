import { useCallback } from 'react';
import Konva from 'konva';
import { GradientMask, CollageObject } from '../types';
import { stageToImageLocal, localToStage } from '../utils/geometry';
import { useLocalDrag, type LocalPoint } from './useLocalDrag';

interface UseGradientMaskDrawerProps {
  active: boolean;
  targetImage: CollageObject | null;
  stageRef: React.RefObject<Konva.Stage | null>;
  onChange: (imageId: string, gradientMask: GradientMask) => void;
}

// A gradient line is only drawn from scratch when the object doesn't already
// have one — once it exists, its draggable endpoint handles adjust it.
const canDrawFreshGradient = (obj: CollageObject) => !obj.gradientMask;

export function useGradientMaskDrawer({
  active,
  targetImage,
  stageRef,
  onChange,
}: UseGradientMaskDrawerProps) {
  const handleCommit = useCallback(
    (obj: CollageObject, start: LocalPoint, end: LocalPoint) => {
      if (Math.hypot(end.x - start.x, end.y - start.y) < 5) return;
      onChange(obj.id, { start, end });
    },
    [onChange]
  );

  const drag = useLocalDrag({
    active,
    target: targetImage,
    stageRef,
    canStart: canDrawFreshGradient,
    onCommit: handleCommit,
  });

  const getPreviewLine = useCallback((): { points: number[] } | null => {
    if (!targetImage || !drag.drawing || !drag.startPoint || !drag.currentPoint) return null;
    const a = localToStage(drag.startPoint.x, drag.startPoint.y, targetImage);
    const b = localToStage(drag.currentPoint.x, drag.currentPoint.y, targetImage);
    return { points: [a.x, a.y, b.x, b.y] };
  }, [targetImage, drag.drawing, drag.startPoint, drag.currentPoint]);

  const getHandles = useCallback((): {
    start: { x: number; y: number };
    end: { x: number; y: number };
  } | null => {
    if (!targetImage || !active || !targetImage.gradientMask) return null;
    return {
      start: localToStage(targetImage.gradientMask.start.x, targetImage.gradientMask.start.y, targetImage),
      end: localToStage(targetImage.gradientMask.end.x, targetImage.gradientMask.end.y, targetImage),
    };
  }, [targetImage, active]);

  const handleHandleDrag = useCallback(
    (which: 'start' | 'end', stagePoint: { x: number; y: number }) => {
      if (!targetImage || !targetImage.gradientMask) return;
      const local = stageToImageLocal(stagePoint.x, stagePoint.y, targetImage);
      const g = targetImage.gradientMask;
      onChange(targetImage.id, which === 'start' ? { ...g, start: local } : { ...g, end: local });
    },
    [targetImage, onChange]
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

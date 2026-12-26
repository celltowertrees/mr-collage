import { useState, useCallback, useEffect } from 'react';
import Konva from 'konva';
import { CollageImage, CropRect } from '../types';
import { localToStage } from '../utils/geometry';
import { useLocalDrag, type LocalPoint } from './useLocalDrag';

interface UseCropDrawerProps {
  active: boolean;
  targetImage: CollageImage | null;
  stageRef: React.RefObject<Konva.Stage | null>;
}

export function useCropDrawer({ active, targetImage, stageRef }: UseCropDrawerProps) {
  // The last confirmed drag, in the target image's current local space —
  // clamped to its bounds. Cleared whenever crop mode is (re-)entered or the
  // selected image changes, so a stale rect never leaks into a new session.
  const [committedRect, setCommittedRect] = useState<CropRect | null>(null);

  useEffect(() => {
    setCommittedRect(null);
  }, [active, targetImage?.id]);

  const handleCommit = useCallback((img: CollageImage, start: LocalPoint, end: LocalPoint) => {
    const x = Math.min(start.x, end.x);
    const y = Math.min(start.y, end.y);
    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);
    if (width <= 5 || height <= 5) return;

    // Clamp to the image's current local bounds — the crop box can't extend
    // past pixels that aren't currently displayed.
    const clampedX = Math.max(0, x);
    const clampedY = Math.max(0, y);
    const clampedWidth = Math.min(width - (clampedX - x), img.width - clampedX);
    const clampedHeight = Math.min(height - (clampedY - y), img.height - clampedY);
    if (clampedWidth <= 5 || clampedHeight <= 5) return;

    setCommittedRect({ x: clampedX, y: clampedY, width: clampedWidth, height: clampedHeight });
  }, []);

  const drag = useLocalDrag({
    active,
    target: targetImage,
    stageRef,
    onCommit: handleCommit,
  });

  const getPreviewRect = useCallback((): {
    x: number;
    y: number;
    width: number;
    height: number;
    rotation: number;
  } | null => {
    if (!targetImage) return null;

    const local =
      drag.drawing && drag.startPoint && drag.currentPoint
        ? {
            x: Math.min(drag.startPoint.x, drag.currentPoint.x),
            y: Math.min(drag.startPoint.y, drag.currentPoint.y),
            width: Math.abs(drag.currentPoint.x - drag.startPoint.x),
            height: Math.abs(drag.currentPoint.y - drag.startPoint.y),
          }
        : committedRect;
    if (!local) return null;

    const topLeft = localToStage(local.x, local.y, targetImage);
    return {
      x: topLeft.x,
      y: topLeft.y,
      width: local.width * Math.abs(targetImage.scaleX),
      height: local.height * Math.abs(targetImage.scaleY),
      rotation: targetImage.rotation,
    };
  }, [targetImage, drag.drawing, drag.startPoint, drag.currentPoint, committedRect]);

  return {
    handleMouseDown: drag.handleMouseDown,
    handleMouseMove: drag.handleMouseMove,
    handleMouseUp: drag.handleMouseUp,
    getPreviewRect,
    committedRect,
  };
}

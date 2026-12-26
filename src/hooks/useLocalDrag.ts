import { useCallback, useEffect, useState } from 'react';
import Konva from 'konva';
import { BaseObject } from '../types';
import { stageToImageLocal } from '../utils/geometry';
import { useStagePointer } from './useStagePointer';
import type { StagePointerEvent } from './pointerTool';

export interface LocalPoint {
  x: number;
  y: number;
}

interface Options<T extends BaseObject> {
  active: boolean;
  target: T | null;
  stageRef: React.RefObject<Konva.Stage | null>;
  // Optional gate checked on mousedown (e.g. skip dragging when a gradient
  // fade already exists and is edited via its handles instead).
  canStart?: (target: T) => boolean;
  onCommit: (target: T, start: LocalPoint, end: LocalPoint) => void;
}

// Two-point drag gesture in an object's local coordinate space, reset whenever
// the tool deactivates or the target object changes.
export function useLocalDrag<T extends BaseObject>({
  active,
  target,
  stageRef,
  canStart,
  onCommit,
}: Options<T>) {
  const [drawing, setDrawing] = useState(false);
  const [startPoint, setStartPoint] = useState<LocalPoint | null>(null);
  const [currentPoint, setCurrentPoint] = useState<LocalPoint | null>(null);

  useEffect(() => {
    setDrawing(false);
    setStartPoint(null);
    setCurrentPoint(null);
  }, [active, target?.id]);

  const getStagePointer = useStagePointer(stageRef);

  const handleMouseDown = useCallback(
    (e: StagePointerEvent) => {
      if (!target || !active) return;
      if (canStart && !canStart(target)) return;
      const pt = getStagePointer();
      if (!pt) return;
      e.evt.preventDefault();
      const local = stageToImageLocal(pt.x, pt.y, target);
      setStartPoint(local);
      setCurrentPoint(local);
      setDrawing(true);
    },
    [active, target, canStart, getStagePointer]
  );

  const handleMouseMove = useCallback(() => {
    if (!target || !active || !drawing || !startPoint) return;
    const pt = getStagePointer();
    if (!pt) return;
    setCurrentPoint(stageToImageLocal(pt.x, pt.y, target));
  }, [active, target, drawing, startPoint, getStagePointer]);

  const handleMouseUp = useCallback(() => {
    if (!target || !drawing || !startPoint || !currentPoint) return;
    setDrawing(false);
    setStartPoint(null);
    setCurrentPoint(null);
    onCommit(target, startPoint, currentPoint);
  }, [target, drawing, startPoint, currentPoint, onCommit]);

  return {
    drawing,
    startPoint,
    currentPoint,
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
  };
}

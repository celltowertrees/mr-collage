import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import Konva from 'konva';
import { CollageObject } from '../types';
import { fitBounds, zoomAbout, type View } from '../utils/viewport';

export interface ViewportControls {
  zoomBy: (factor: number) => void;
  zoomTo: (scale: number) => void;
  zoomToFit: () => void;
}

// How long the wheel has to stay still before the pan/zoom it produced is
// handed to React (and so saved, and seen by the text-edit overlay).
const WHEEL_COMMIT_DELAY_MS = 150;

// Screen px left around everything after Shift+1 (zoom to fit).
const FIT_PADDING_PX = 64;

interface Options {
  stageRef: React.RefObject<Konva.Stage | null>;
  trRef: React.RefObject<Konva.Transformer>;
  images: CollageObject[];
  onStagePositionChange: (pos: { x: number; y: number }) => void;
  onStageScaleChange: (scale: number) => void;
  viewportRef: React.Ref<ViewportControls>;
}

// Owns stage camera motion: wheel pan/zoom (imperative on Konva, committed to
// React once the wheel settles), middle-button panning from any tool, and
// keyboard zoom/fit controls exposed through `viewportRef`.
export function useCanvasViewport({
  stageRef,
  trRef,
  images,
  onStagePositionChange,
  onStageScaleChange,
  viewportRef,
}: Options) {
  // Converts a pointer position (screen px, relative to the stage container)
  // into content coordinates — the same space object.x / object.y live in.
  const toContentPoint = useCallback(
    (pointer: { x: number; y: number }) => {
      const stage = stageRef.current;
      if (!stage) return pointer;
      return {
        x: (pointer.x - stage.x()) / stage.scaleX(),
        y: (pointer.y - stage.y()) / stage.scaleY(),
      };
    },
    [stageRef]
  );

  // Only one timer is ever pending. Each wheel event stamps the time, and the
  // timer re-arms itself for whatever's left of the quiet window — avoiding
  // clearTimeout/setTimeout churn on every wheel tick.
  const wheelCommitTimer = useRef<number | null>(null);
  const lastWheelAt = useRef(0);
  const commitViewport = useCallback(
    function settle() {
      const remaining = WHEEL_COMMIT_DELAY_MS - (performance.now() - lastWheelAt.current);
      if (remaining > 0) {
        wheelCommitTimer.current = window.setTimeout(settle, remaining);
        return;
      }
      wheelCommitTimer.current = null;
      const stage = stageRef.current;
      if (!stage) return;
      onStageScaleChange(stage.scaleX());
      onStagePositionChange({ x: stage.x(), y: stage.y() });
    },
    [onStageScaleChange, onStagePositionChange, stageRef]
  );

  useEffect(
    () => () => {
      if (wheelCommitTimer.current !== null) clearTimeout(wheelCommitTimer.current);
    },
    []
  );

  // Moves the stage directly, the way Konva does during a pan drag. React
  // only hears about it when `commit` is set (or when the wheel settles).
  const applyView = useCallback(
    (view: View, commit: boolean) => {
      const stage = stageRef.current;
      if (!stage) return;
      stage.scale({ x: view.scale, y: view.scale });
      stage.position({ x: view.x, y: view.y });
      // The Transformer caches its screen-space rect.
      trRef.current?.forceUpdate();
      stage.batchDraw();
      if (commit) {
        onStageScaleChange(view.scale);
        onStagePositionChange({ x: view.x, y: view.y });
      }
    },
    [stageRef, trRef, onStageScaleChange, onStagePositionChange]
  );

  const currentView = useCallback((): View | null => {
    const stage = stageRef.current;
    return stage ? { x: stage.x(), y: stage.y(), scale: stage.scaleX() } : null;
  }, [stageRef]);

  // Figma-style: plain scroll / trackpad swipe pans in every tool;
  // Ctrl/Cmd+scroll (and trackpad pinch) zooms about the pointer.
  const handleWheel = useCallback(
    (e: Konva.KonvaEventObject<WheelEvent>) => {
      e.evt.preventDefault();
      const stage = stageRef.current;
      const view = currentView();
      if (!stage || !view) return;

      // Firefox can report line-based deltas; scale them to pixels.
      const unit = e.evt.deltaMode === 1 ? 16 : e.evt.deltaMode === 2 ? stage.height() : 1;
      if (e.evt.ctrlKey || e.evt.metaKey) {
        const pointer = stage.getPointerPosition();
        if (!pointer) return;
        const dy = Math.max(-10, Math.min(10, e.evt.deltaY * unit));
        applyView(zoomAbout(view, pointer, Math.exp(-dy * 0.01)), false);
      } else {
        let dx = e.evt.deltaX * unit;
        let dy = e.evt.deltaY * unit;
        // Shift+wheel means sideways on mice that only have a vertical wheel.
        if (e.evt.shiftKey && dx === 0) [dx, dy] = [dy, 0];
        applyView({ ...view, x: view.x - dx, y: view.y - dy }, false);
      }

      lastWheelAt.current = performance.now();
      if (wheelCommitTimer.current === null) {
        wheelCommitTimer.current = window.setTimeout(commitViewport, WHEEL_COMMIT_DELAY_MS);
      }
    },
    [stageRef, currentView, applyView, commitViewport]
  );

  useImperativeHandle(
    viewportRef,
    () => {
      const centre = () => ({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
      return {
        zoomBy: (factor) => {
          const view = currentView();
          if (view) applyView(zoomAbout(view, centre(), factor), true);
        },
        zoomTo: (scale) => {
          const view = currentView();
          if (view) applyView(zoomAbout(view, centre(), scale / view.scale), true);
        },
        zoomToFit: () => {
          const stage = stageRef.current;
          if (!stage) return;
          let bounds: { x: number; y: number; width: number; height: number } | null = null;
          for (const obj of images) {
            const box = stage.findOne(`#${obj.id}`)?.getClientRect({ relativeTo: stage });
            if (!box) continue;
            if (!bounds) {
              bounds = box;
            } else {
              const x = Math.min(bounds.x, box.x);
              const y = Math.min(bounds.y, box.y);
              bounds = {
                x,
                y,
                width: Math.max(bounds.x + bounds.width, box.x + box.width) - x,
                height: Math.max(bounds.y + bounds.height, box.y + box.height) - y,
              };
            }
          }
          if (!bounds) return;
          applyView(fitBounds(bounds, { width: stage.width(), height: stage.height() }, FIT_PADDING_PX), true);
        },
      };
    },
    [images, stageRef, currentView, applyView]
  );

  // A middle-button drag pans from any tool. Handled on the container with
  // native pointer events (Konva only drags with the primary button), and
  // committed to React once on release, like a pan drag.
  const [panDragging, setPanDragging] = useState(false);
  const middlePanRef = useRef<{ x: number; y: number } | null>(null);

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 1) return;
    e.preventDefault(); // no autoscroll
    e.currentTarget.setPointerCapture(e.pointerId);
    middlePanRef.current = { x: e.clientX, y: e.clientY };
    setPanDragging(true);
  }, []);

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const last = middlePanRef.current;
      const view = currentView();
      if (!last || !view) return;
      middlePanRef.current = { x: e.clientX, y: e.clientY };
      applyView({ ...view, x: view.x + e.clientX - last.x, y: view.y + e.clientY - last.y }, false);
    },
    [currentView, applyView]
  );

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!middlePanRef.current) return;
      middlePanRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      setPanDragging(false);
      const view = currentView();
      if (view) onStagePositionChange({ x: view.x, y: view.y });
    },
    [currentView, onStagePositionChange]
  );

  const onMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button === 1) e.preventDefault(); // no autoscroll
  }, []);

  // Two-finger pinch-to-zoom and pan on touchscreens. Moves the Konva stage
  // directly per touch frame and commits once the gesture ends.
  const pinchRef = useRef<{ midX: number; midY: number; dist: number } | null>(null);

  const readPinch = (touches: React.TouchList, rect: DOMRect) => {
    const a = touches[0];
    const b = touches[1];
    return {
      midX: (a.clientX + b.clientX) / 2 - rect.left,
      midY: (a.clientY + b.clientY) / 2 - rect.top,
      dist: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY),
    };
  };

  const onTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (e.touches.length !== 2) return;
      stageRef.current?.stopDrag();
      pinchRef.current = readPinch(e.touches, e.currentTarget.getBoundingClientRect());
    },
    [stageRef]
  );

  const onTouchMove = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (e.touches.length !== 2) return;
      const prev = pinchRef.current;
      const view = currentView();
      if (!prev || !view) return;
      const next = readPinch(e.touches, e.currentTarget.getBoundingClientRect());
      pinchRef.current = next;
      const factor = prev.dist > 0 ? next.dist / prev.dist : 1;
      const panned: View = {
        ...view,
        x: view.x + (next.midX - prev.midX),
        y: view.y + (next.midY - prev.midY),
      };
      applyView(zoomAbout(panned, { x: next.midX, y: next.midY }, factor), false);
    },
    [currentView, applyView]
  );

  const onTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (!pinchRef.current || e.touches.length >= 2) return;
      pinchRef.current = null;
      const view = currentView();
      if (view) {
        onStageScaleChange(view.scale);
        onStagePositionChange({ x: view.x, y: view.y });
      }
    },
    [currentView, onStageScaleChange, onStagePositionChange]
  );

  return {
    toContentPoint,
    handleWheel,
    panDragging,
    setPanDragging,
    containerPointerProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
      onMouseDown,
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
    },
  };
}

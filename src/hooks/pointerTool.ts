import Konva from 'konva';

export type StagePointerEvent = Konva.KonvaEventObject<MouseEvent | TouchEvent>;

// Every canvas pointer tool (mask, gradient, crop, background rect, 3D rotate,
// marquee) implements this shape so Canvas can route stage mouse & touch events
// through whichever tool is active.
export interface PointerToolHandlers {
  handleMouseDown: (e: StagePointerEvent) => void;
  handleMouseMove: (e: StagePointerEvent) => void;
  handleMouseUp: () => void;
}

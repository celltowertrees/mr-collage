import { createContext, useContext } from 'react';
import { CollageObject, Tool } from '../types';
import type { useCollage } from '../hooks/useCollage';

type CollageHookResult = ReturnType<typeof useCollage>;

export interface CollageStateValue {
  objects: CollageObject[];
  selectedIds: string[];
  selectedObject: CollageObject | null;
  tool: Tool;
  stagePosition: { x: number; y: number };
  stageScale: number;
  canUndo: boolean;
  canRedo: boolean;
}

export type CollageActionsValue = Pick<
  CollageHookResult,
  | 'setSelectedIds'
  | 'setTool'
  | 'setStagePosition'
  | 'setStageScale'
  | 'addImage'
  | 'addBackground'
  | 'addText'
  | 'addModel3D'
  | 'addCard'
  | 'addCardBack'
  | 'updateObject'
  | 'moveObjects'
  | 'nudgeObjects'
  | 'regenerateImage'
  | 'deleteObjects'
  | 'bringToFront'
  | 'sendToBack'
  | 'duplicateObject'
  | 'importObjects'
  | 'undo'
  | 'redo'
>;

export const CollageStateContext = createContext<CollageStateValue | null>(null);
export const CollageActionsContext = createContext<CollageActionsValue | null>(null);

export function useCollageState(): CollageStateValue {
  const value = useContext(CollageStateContext);
  if (!value) throw new Error('useCollageState must be used inside a CollageProvider');
  return value;
}

export function useCollageActions(): CollageActionsValue {
  const value = useContext(CollageActionsContext);
  if (!value) throw new Error('useCollageActions must be used inside a CollageProvider');
  return value;
}

import { useMemo, type ReactNode } from 'react';
import { useCollage } from '../hooks/useCollage';
import {
  CollageActionsContext,
  CollageStateContext,
  type CollageActionsValue,
  type CollageStateValue,
} from './useCollageContext';

export function CollageProvider({ children }: { children: ReactNode }) {
  const {
    objects,
    selectedIds,
    tool,
    stagePosition,
    stageScale,
    canUndo,
    canRedo,
    setSelectedIds,
    setTool,
    setStagePosition,
    setStageScale,
    addImage,
    addBackground,
    addText,
    addModel3D,
    addCard,
    addCardBack,
    updateObject,
    moveObjects,
    nudgeObjects,
    regenerateImage,
    deleteObjects,
    bringToFront,
    sendToBack,
    duplicateObject,
    importObjects,
    undo,
    redo,
  } = useCollage();

  const selectedObject = useMemo(
    () => (selectedIds.length === 1 ? objects.find((obj) => obj.id === selectedIds[0]) ?? null : null),
    [objects, selectedIds]
  );

  const state = useMemo<CollageStateValue>(
    () => ({
      objects,
      selectedIds,
      selectedObject,
      tool,
      stagePosition,
      stageScale,
      canUndo,
      canRedo,
    }),
    [objects, selectedIds, selectedObject, tool, stagePosition, stageScale, canUndo, canRedo]
  );

  const actions = useMemo<CollageActionsValue>(
    () => ({
      setSelectedIds,
      setTool,
      setStagePosition,
      setStageScale,
      addImage,
      addBackground,
      addText,
      addModel3D,
      addCard,
      addCardBack,
      updateObject,
      moveObjects,
      nudgeObjects,
      regenerateImage,
      deleteObjects,
      bringToFront,
      sendToBack,
      duplicateObject,
      importObjects,
      undo,
      redo,
    }),
    [
      setSelectedIds,
      setTool,
      setStagePosition,
      setStageScale,
      addImage,
      addBackground,
      addText,
      addModel3D,
      addCard,
      addCardBack,
      updateObject,
      moveObjects,
      nudgeObjects,
      regenerateImage,
      deleteObjects,
      bringToFront,
      sendToBack,
      duplicateObject,
      importObjects,
      undo,
      redo,
    ]
  );

  return (
    <CollageActionsContext.Provider value={actions}>
      <CollageStateContext.Provider value={state}>{children}</CollageStateContext.Provider>
    </CollageActionsContext.Provider>
  );
}

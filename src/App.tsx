import { useRef, useCallback, useEffect, useState } from 'react';
import Konva from 'konva';
import { useCollageActions, useCollageState } from './context/useCollageContext';
import { CollageProvider } from './context/CollageProvider';
import { Canvas, type ViewportControls } from './components/Canvas';
import { Toolbar } from './components/Toolbar';
import { TextEditor, type TextEditorHandle } from './components/TextEditor';
import { StickerGenerator } from './components/StickerGenerator';
import { ImportChoiceDialog, ImportErrorDialog } from './components/ImportDialog';
import { PLACEHOLDER_TEXT } from './hooks/useCollage';
import { useImageLoader } from './hooks/useImageLoader';
import { useCropDrawer } from './hooks/useCropDrawer';
import { useBackgroundGeneration } from './hooks/useBackgroundGeneration';
import { useExports } from './hooks/useExports';
import { useImportFlow } from './hooks/useImportFlow';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { BgPromptEditPanel, BgStatusPanel } from './components/BackgroundStatus';
import { localToStage } from './utils/geometry';
import { CollageText } from './types';
import { applyWordArtPreset } from './utils/wordArtPresets';
import './App.css';

function CollageWorkspace() {
  const { objects, selectedIds, selectedObject, tool, stagePosition, stageScale } = useCollageState();
  const {
    setSelectedIds,
    setTool,
    addImage,
    addBackground,
    addText,
    updateObject,
    regenerateImage,
    nudgeObjects,
    deleteObjects,
    importObjects,
    undo,
    redo,
  } = useCollageActions();

  const stageRef = useRef<Konva.Stage>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // The text being typed into on the canvas. `group` names the editing
  // session's undo step: every keystroke (and, for a new text, its creation)
  // lands in it, so one Ctrl+Z undoes the whole session.
  const [editing, setEditing] = useState<{
    id: string;
    group: string;
    initial: { start: number; end: number };
  } | null>(null);
  const [editSelection, setEditSelection] = useState({ start: 0, end: 0 });
  const editorRef = useRef<TextEditorHandle>(null);
  const editSession = useRef(0);
  // A WordArt preset picked with the Text tool, for the next text placed.
  const [nextTextStyle, setNextTextStyle] = useState<{ name: string; style: Partial<CollageText> } | null>(null);
  const editingTextId = editing?.id ?? null;
  const [stickerGeneratorOpen, setStickerGeneratorOpen] = useState(false);
  // The generated image the sticker dialog is regenerating, if any.
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const { loadFromFiles, loadFromClipboard } = useImageLoader(addImage);

  const regeneratingObj = regeneratingId ? objects.find((obj) => obj.id === regeneratingId) : undefined;
  const regenerating =
    regeneratingObj?.kind === 'image' && regeneratingObj.generation
      ? { id: regeneratingObj.id, generation: regeneratingObj.generation }
      : null;

  // The crop tool only ever targets images — narrow positively here.
  const selectedImageOnly = selectedObject?.kind === 'image' ? selectedObject : null;
  const editingText: CollageText | null =
    objects.find((obj): obj is CollageText => obj.kind === 'text' && obj.id === editingTextId) ?? null;

  const bg = useBackgroundGeneration({ images: objects, tool, setTool, stageRef, addBackground });
  const {
    handleExportJPEG,
    handleExportPNGs,
    handleExportJSON,
    handleExportHTML,
    handleExportCards,
    printNotice,
    dismissPrintNotice,
  } = useExports({
    stageRef,
    images: objects,
    selectedIds,
    stagePosition,
    stageScale,
  });

  const importFlow = useImportFlow({ hasObjects: objects.length > 0, importObjects });

  const cropDrawer = useCropDrawer({
    active: tool === 'crop',
    targetImage: selectedImageOnly,
    stageRef,
  });

  const applyCrop = useCallback(() => {
    if (!selectedImageOnly || !cropDrawer.committedRect) return;
    const rect = cropDrawer.committedRect;
    const prevCrop = selectedImageOnly.crop ?? {
      x: 0,
      y: 0,
      width: selectedImageOnly.width,
      height: selectedImageOnly.height,
    };
    const center = localToStage(rect.x + rect.width / 2, rect.y + rect.height / 2, selectedImageOnly);
    updateObject(selectedImageOnly.id, {
      x: center.x,
      y: center.y,
      width: rect.width,
      height: rect.height,
      crop: { x: prevCrop.x + rect.x, y: prevCrop.y + rect.y, width: rect.width, height: rect.height },
    });
    setTool('select');
  }, [selectedImageOnly, cropDrawer.committedRect, updateObject, setTool]);

  const cancelCrop = useCallback(() => {
    setTool('select');
  }, [setTool]);

  const handleUploadClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files) {
        loadFromFiles(e.target.files);
        e.target.value = '';
      }
    },
    [loadFromFiles]
  );

  // Holding Space pans from whatever tool is active, without switching it.
  const [spacePanning, setSpacePanning] = useState(false);
  const viewportRef = useRef<ViewportControls>(null);
  const zoomBy = useCallback((factor: number) => viewportRef.current?.zoomBy(factor), []);
  const zoomTo = useCallback((scale: number) => viewportRef.current?.zoomTo(scale), []);
  const zoomToFit = useCallback(() => viewportRef.current?.zoomToFit(), []);
  useKeyboardShortcuts({
    selectedIds,
    setTool,
    deleteImage: deleteObjects,
    nudgeImages: nudgeObjects,
    undo,
    redo,
    setSpacePanning,
    zoomBy,
    zoomTo,
    zoomToFit,
  });

  useEffect(() => {
    const handleResize = () => {
      const width = window.visualViewport?.width ?? window.innerWidth;
      const height = window.visualViewport?.height ?? window.innerHeight;
      stageRef.current?.width(width);
      stageRef.current?.height(height);
    };
    window.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
    };
  }, []);

  // Placing text with the Text tool is a single click: create it with
  // placeholder words selected (so typing replaces them), switch back to
  // Select so the formatting toolbar shows up, and start typing on it.
  const handleAddText = useCallback(
    (point: { x: number; y: number }) => {
      const group = `text-edit:${++editSession.current}`;
      const id = addText(point, nextTextStyle?.style, { group });
      setTool('select');
      setEditing({ id, group, initial: { start: 0, end: PLACEHOLDER_TEXT.length } });
    },
    [addText, setTool, nextTextStyle]
  );

  const handleStartEditingText = useCallback(
    (id: string, caretIndex?: number) => {
      const obj = objects.find((o) => o.id === id);
      if (obj?.kind !== 'text') return;
      const at = caretIndex ?? obj.text.length;
      setSelectedIds([id]);
      setEditing({ id, group: `text-edit:${++editSession.current}`, initial: { start: at, end: at } });
    },
    [objects, setSelectedIds]
  );

  const handleEditTextChange = useCallback(
    (text: string) => {
      if (editing) updateObject(editing.id, { text }, { group: editing.group });
    },
    [editing, updateObject]
  );

  // Finishing leaves the text as typed — there's nothing to commit, it was
  // live all along. Text emptied out is removed, in the same undo step.
  const handleFinishEditing = useCallback(() => {
    if (!editing) return;
    const obj = objects.find((o) => o.id === editing.id);
    if (obj?.kind === 'text' && obj.text.trim() === '') deleteObjects(editing.id, { group: editing.group });
    setEditing(null);
  }, [editing, objects, deleteObjects]);

  const handleEditPointer = useCallback((index: number, extend: boolean) => {
    editorRef.current?.place(index, extend);
  }, []);

  // The edited object went away under the editor (undo, delete).
  useEffect(() => {
    if (editing && !editingText) setEditing(null);
  }, [editing, editingText]);

  return (
    <div className="app">
      <Toolbar
        onUpload={handleUploadClick}
        onOpenStickerGenerator={() => setStickerGeneratorOpen(true)}
        visionDetail={bg.visionDetail}
        onVisionDetailChange={bg.setVisionDetail}
        onExportJPEG={handleExportJPEG}
        onExportJSON={handleExportJSON}
        onExportHTML={handleExportHTML}
        onExportPNGs={handleExportPNGs}
        onExportCards={handleExportCards}
        onImportJSON={importFlow.handleImportJSON}
        hasPendingCrop={cropDrawer.committedRect !== null}
        onApplyCrop={applyCrop}
        onCancelCrop={cancelCrop}
        nextTextStyleName={nextTextStyle?.name ?? null}
        onPickNextTextStyle={(preset) => setNextTextStyle({ name: preset.name, style: applyWordArtPreset(preset) })}
      />
      <Canvas
        onDrop={loadFromFiles}
        onPaste={loadFromClipboard}
        onAddText={handleAddText}
        onStartEditingText={handleStartEditingText}
        textEditing={editing ? { id: editing.id, ...editSelection } : null}
        onEditPointer={handleEditPointer}
        stageRef={stageRef}
        cropDrawer={cropDrawer}
        cropPreviewRect={cropDrawer.getPreviewRect()}
        bgRectDrawer={bg.bgRectDrawer}
        bgRectPreview={bg.bgRectDrawer.previewRect}
        bgLoadingRect={bg.bgLoading}
        onRegenerate={setRegeneratingId}
        spacePanning={spacePanning}
        viewportRef={viewportRef}
      />
      {editing && editingText && (
        <TextEditor
          key={editing.group}
          ref={editorRef}
          textObj={editingText}
          stagePosition={stagePosition}
          stageScale={stageScale}
          initialSelection={editing.initial}
          onTextChange={handleEditTextChange}
          onSelectionChange={(start, end) => setEditSelection({ start, end })}
          onFinish={handleFinishEditing}
        />
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />
      {stickerGeneratorOpen && (
        <StickerGenerator
          onAddSticker={addImage}
          onClose={() => setStickerGeneratorOpen(false)}
        />
      )}
      {regenerating && (
        <StickerGenerator
          initial={regenerating.generation}
          onAddSticker={(src, _name, width, height, generation) =>
            regenerateImage(regenerating.id, src, width, height, generation)
          }
          onClose={() => setRegeneratingId(null)}
        />
      )}
      {bg.bgProgress && (
        <BgStatusPanel progress={bg.bgProgress} startedAt={bg.startedAt} />
      )}
      {bg.bgAwaiting && (
        <BgPromptEditPanel
          prompt={bg.bgAwaiting.prompt}
          startedAt={bg.startedAt}
          onGenerate={bg.handleBgGenerate}
          onCancel={bg.handleBgCancel}
        />
      )}
      {bg.bgError && (
        <div className="bg-error-toast">
          <span>{bg.bgError}</span>
          <button className="bg-error-dismiss" onClick={bg.dismissError}>✕</button>
        </div>
      )}
      {printNotice && (
        <div className="print-notice-toast" role="status">
          <span>⚠ {printNotice}</span>
          <button className="bg-error-dismiss" aria-label="Dismiss" onClick={dismissPrintNotice}>✕</button>
        </div>
      )}
      {importFlow.pendingImport && (
        <ImportChoiceDialog
          fileName={importFlow.pendingImport.fileName}
          objectCount={importFlow.pendingImport.objects.length}
          onAdd={importFlow.handleImportAdd}
          onReplace={importFlow.handleImportReplace}
          onCancel={importFlow.handleImportCancel}
        />
      )}
      {importFlow.importError && (
        <ImportErrorDialog message={importFlow.importError} onClose={importFlow.handleImportErrorClose} />
      )}
      {objects.length === 0 && (
        <div className="empty-state">
          <p>Drop images here, paste from clipboard, or upload</p>
          <p className="shortcut-hint shortcut-hint-desktop">
            V Select &middot; H Pan &middot; Space Hold to pan &middot; Scroll Zoom
          </p>
          <p className="shortcut-hint shortcut-hint-touch">
            Tap upload to add images &middot; Two fingers to pan &amp; pinch to zoom
          </p>
        </div>
      )}
    </div>
  );
}

function App() {
  return (
    <CollageProvider>
      <CollageWorkspace />
    </CollageProvider>
  );
}

export default App;

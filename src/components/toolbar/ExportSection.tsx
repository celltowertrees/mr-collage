import { ToolButton } from './primitives';

interface Props {
  onImportJSON: () => void;
  onExportJPEG: () => void;
  onExportJSON: () => void;
  onExportHTML: () => void;
  onExportPNGs: () => void;
  onExportCards: () => void;
  hasSelection: boolean;
  hasCards: boolean;
}

export function ExportSection({
  onImportJSON,
  onExportJPEG,
  onExportJSON,
  onExportHTML,
  onExportPNGs,
  onExportCards,
  hasSelection,
  hasCards,
}: Props) {
  return (
    <div className="toolbar-section toolbar-right">
      <ToolButton onClick={onImportJSON} title="Import ICP JSON" variant="accent">
        Import
      </ToolButton>
      <ToolButton onClick={onExportJPEG} title="Export JPEG" variant="accent">
        JPEG
      </ToolButton>
      <ToolButton onClick={onExportJSON} title="Export ICP JSON" variant="accent">
        JSON
      </ToolButton>
      <ToolButton onClick={onExportHTML} title="Export HTML" variant="accent">
        HTML
      </ToolButton>
      {hasCards && (
        <ToolButton onClick={onExportCards} title="Export All Cards" variant="accent">
          Cards
        </ToolButton>
      )}
      {hasSelection && (
        <ToolButton onClick={onExportPNGs} title="Export Selected as PNG" variant="accent">
          PNGs
        </ToolButton>
      )}
    </div>
  );
}

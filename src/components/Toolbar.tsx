import { isArtworkObject } from '../types';
import type { VisionDetail } from '../services/openai';
import { useCollageState } from '../context/useCollageContext';
import { BgRectOptionsSection, ToolsSection } from './toolbar/ToolsSection';
import { ObjectSection } from './toolbar/ObjectSection';
import { TextSection, WordArtStylesButton } from './toolbar/TextSection';
import type { WordArtPreset } from '../utils/wordArtPresets';
import { Model3DSection } from './toolbar/Model3DSection';
import { CropSection, MaskSection } from './toolbar/MaskSection';
import { ShadowSection, VignetteSection } from './toolbar/EffectSections';
import { ExportSection } from './toolbar/ExportSection';
import { CardSection } from './toolbar/CardSection';
import { imagePrintDpi, lowResOnAnyCard, PRINT_DPI_LOW, PRINT_DPI_VERY_LOW } from '../utils/printQuality';

interface ToolbarProps {
  onUpload: () => void;
  onOpenStickerGenerator: () => void;
  visionDetail: VisionDetail;
  onVisionDetailChange: (detail: VisionDetail) => void;
  onExportJPEG: () => void;
  onExportJSON: () => void;
  onExportHTML: () => void;
  onExportPNGs: () => void;
  onExportCards: (ids?: string[]) => void;
  onImportJSON: () => void;
  hasPendingCrop: boolean;
  onApplyCrop: () => void;
  onCancelCrop: () => void;
  // A WordArt preset picked with the Text tool out, for the next text placed.
  nextTextStyleName: string | null;
  onPickNextTextStyle: (preset: WordArtPreset) => void;
}

export function Toolbar(props: ToolbarProps) {
  const { tool, selectedObject: selected, objects } = useCollageState();
  // Shape mask/crop/vignette only ever apply to images; shadow/blend
  // mode/flip/gradient fade apply to every artwork kind; text formatting and
  // 3D controls only ever apply to their own kind. Each check is positive so a
  // future kind has to opt in rather than inheriting controls by accident.
  const artwork = selected && isArtworkObject(selected) ? selected : null;
  const image = selected?.kind === 'image' ? selected : null;
  const text = selected?.kind === 'text' ? selected : null;
  const model = selected?.kind === 'model3d' ? selected : null;
  const card = selected?.kind === 'card' ? selected : null;
  const imageDpi = image && lowResOnAnyCard(image, objects) ? imagePrintDpi(image) : null;

  const showBgOptions = tool === 'bg-rect';
  const showTextToolOptions = tool === 'text' && !text;
  const showCardContext = card !== null && tool !== 'pan';
  const showArtworkContext = artwork !== null && tool !== 'pan';
  const hasContext = showBgOptions || showTextToolOptions || showCardContext || showArtworkContext;

  return (
    <div className="toolbar">
      <div className="toolbar-primary">
        <div className="toolbar-title">Mr. Collage</div>
        <ToolsSection
          onUpload={props.onUpload}
          onOpenStickerGenerator={props.onOpenStickerGenerator}
        />
        <ExportSection
          onImportJSON={props.onImportJSON}
          onExportJPEG={props.onExportJPEG}
          onExportJSON={props.onExportJSON}
          onExportHTML={props.onExportHTML}
          onExportPNGs={props.onExportPNGs}
          onExportCards={() => props.onExportCards()}
        />
      </div>

      {hasContext && (
        <div className="toolbar-context">
          {showBgOptions && (
            <BgRectOptionsSection
              visionDetail={props.visionDetail}
              onVisionDetailChange={props.onVisionDetailChange}
            />
          )}

          {showTextToolOptions && (
            <div className="toolbar-section">
              <WordArtStylesButton onPick={props.onPickNextTextStyle} />
              <span className="mask-hint">
                {props.nextTextStyleName ? `Next text: ${props.nextTextStyleName}` : 'Click canvas to place text'}
              </span>
            </div>
          )}

          {showCardContext && <CardSection card={card} onExport={(id) => props.onExportCards([id])} />}

          {showArtworkContext && (
            <>
              <ObjectSection obj={artwork} />
              {imageDpi !== null && (
                <div className="toolbar-section">
                  <span
                    className={`print-warning${imageDpi < PRINT_DPI_VERY_LOW ? ' very-low' : ''}`}
                    title={`Below ${PRINT_DPI_LOW}dpi this image will look soft on the printed card. Shrink it, or use a larger original.`}
                  >
                    ⚠ Prints at {Math.round(imageDpi)}dpi
                  </span>
                </div>
              )}
              {text && <TextSection text={text} />}
              {model && <Model3DSection model={model} />}
              <MaskSection obj={artwork} />
              {image && (
                <CropSection
                  hasPendingCrop={props.hasPendingCrop}
                  onApplyCrop={props.onApplyCrop}
                  onCancelCrop={props.onCancelCrop}
                />
              )}
              <ShadowSection obj={artwork} />
              {image && <VignetteSection image={image} />}
            </>
          )}
        </div>
      )}
    </div>
  );
}

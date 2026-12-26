import { CARD_EXPORT_FORMATS, CardExportFormat, CollageCard } from '../../types';
import { useCollageActions, useCollageState } from '../../context/useCollageContext';
import { cardSide } from '../../utils/cardPair';
import { lowResImagesOnCard, PRINT_DPI_LOW, PRINT_DPI_VERY_LOW } from '../../utils/printQuality';
import { DeleteIcon } from '../ToolbarIcons';
import { ToolButton } from './primitives';

const FORMAT_LABELS: Record<CardExportFormat, string> = { png: 'PNG', jpeg: 'JPEG', pdf: 'PDF' };

interface Props {
  card: CollageCard;
  onExport: (id: string) => void;
}

// A card has a fixed print size, so instead of the object and effect
// controls it gets orientation, bleed, and its own export. Orientation and
// bleed apply to both sides of a pair, and exporting either side exports both.
export function CardSection({ card, onExport }: Props) {
  const { objects } = useCollageState();
  const { addCardBack, updateObject, deleteObjects, setSelectedIds } = useCollageActions();
  const side = cardSide(card, objects);
  const lowRes = lowResImagesOnCard(card, objects);
  const portrait = card.height > card.width;

  const setPortrait = (wantPortrait: boolean) => {
    if (wantPortrait === portrait) return;
    updateObject(card.id, { width: card.height, height: card.width });
  };

  return (
    <div className="toolbar-section">
      <ToolButton active={!portrait} onClick={() => setPortrait(false)} title="Landscape" variant="pill">
        Landscape
      </ToolButton>
      <ToolButton active={portrait} onClick={() => setPortrait(true)} title="Portrait" variant="pill">
        Portrait
      </ToolButton>
      <label className="toolbar-field" title="Add 1/8 in on every side for a print shop to trim off">
        <input
          type="checkbox"
          checked={card.includeBleed}
          onChange={(e) => updateObject(card.id, { includeBleed: e.target.checked })}
        />
        <span>Include Bleed</span>
      </label>
      {side === null && (
        <ToolButton onClick={() => addCardBack(card.id)} title="Add Back" variant="pill">
          Add Back
        </ToolButton>
      )}
      {side === 'back' && (
        <label className="toolbar-field" title="Show where USPS needs the address, stamp and barcode (guides only, never exported)">
          <input
            type="checkbox"
            checked={!!card.addressGuides}
            onChange={(e) => updateObject(card.id, { addressGuides: e.target.checked })}
          />
          <span>Address Layout</span>
        </label>
      )}
      <div className="toolbar-divider" />
      <label className="toolbar-field" title="Print file type">
        <span>Format</span>
        <select
          aria-label="Card Format"
          value={card.exportFormat ?? 'png'}
          onChange={(e) => updateObject(card.id, { exportFormat: e.target.value as CardExportFormat })}
        >
          {CARD_EXPORT_FORMATS.map((format) => (
            <option key={format} value={format}>
              {FORMAT_LABELS[format]}
            </option>
          ))}
        </select>
      </label>
      {lowRes.length > 0 && (
        <button
          className={`print-warning${lowRes[0].dpi < PRINT_DPI_VERY_LOW ? ' very-low' : ''}`}
          title="Select Low-Resolution Images"
          aria-label={`Select the images printing below ${PRINT_DPI_LOW}dpi`}
          onClick={() => setSelectedIds(lowRes.map(({ image }) => image.id))}
        >
          ⚠ {lowRes.length} {lowRes.length === 1 ? 'image prints' : 'images print'} soft · {Math.round(lowRes[0].dpi)}dpi
        </button>
      )}
      <ToolButton onClick={() => onExport(card.id)} title="Export Card" variant="pill">
        {side ? 'Export Front & Back' : 'Export Card'}
      </ToolButton>
      <ToolButton onClick={() => deleteObjects(card.id)} title="Delete" danger>
        <DeleteIcon />
      </ToolButton>
    </div>
  );
}

export interface CircleMask {
  type: 'circle';
  cx: number;
  cy: number;
  radius: number;
}

export interface RectMask {
  type: 'rect';
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PolygonMask {
  type: 'polygon';
  points: { x: number; y: number }[];
}

export type MaskData = CircleMask | RectMask | PolygonMask;

export interface GradientMask {
  start: { x: number; y: number };
  end: { x: number; y: number };
}

// innerRadius/outerRadius are fractions of an ellipse fit to the image's own
// aspect ratio, where 1.0 reaches the midpoint of each edge (and a corner
// sits at ~1.41) — so the same default values give a sensible vignette
// regardless of the image's width/height.
export interface VignetteData {
  enabled: boolean;
  innerRadius: number;
  outerRadius: number;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const BLEND_MODES = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
] as const;

export type BlendMode = (typeof BLEND_MODES)[number];

export interface ShadowData {
  enabled: boolean;
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
  opacity: number;
}

export const PRIMITIVE_SHAPES = [
  'cube',
  'sphere',
  'cylinder',
  'cone',
  'torus',
  'torusKnot',
  'icosahedron',
] as const;

export type PrimitiveShape = (typeof PRIMITIVE_SHAPES)[number];

// Display names for the shape picker, and the default `name` a new 3D object
// gets.
export const SHAPE_LABELS: Record<PrimitiveShape, string> = {
  cube: 'Cube',
  sphere: 'Sphere',
  cylinder: 'Cylinder',
  cone: 'Cone',
  torus: 'Torus',
  torusKnot: 'Torus Knot',
  icosahedron: 'Icosahedron',
};

// Degrees, applied in XYZ order to the model itself — distinct from the
// BaseObject `rotation` every object has. The 2D rotation spins the
// already-lit sprite in the canvas plane (its highlights turn with it), while
// rotation3D.z rolls the model underneath a world-fixed light (its highlights
// stay put). Both are useful, so both are kept.
export interface Rotation3D {
  x: number;
  y: number;
  z: number;
}

// One directional key light, steered in spherical terms rather than as a
// vector so the toolbar can expose it as two angle sliders. `ambient` is a
// flat fill that keeps unlit faces from going pure black.
export interface DirectionalLightData {
  azimuth: number;   // 0-360 degrees, the compass bearing the light comes from
  elevation: number; // -90 to 90 degrees above the horizon
  intensity: number;
  color: string;
  ambient: number;
}

// Procedural patterns, drawn in code rather than stored — they cost nothing to
// persist and nothing to load, which is why they're offered alongside uploaded
// images rather than only the latter.
export const TEXTURE_PRESETS = ['checker', 'grid', 'stripes', 'dots', 'noise', 'brushed'] as const;

export type TexturePreset = (typeof TEXTURE_PRESETS)[number];

// `repeat` tiles the pattern across the surface. An uploaded texture carries
// its own image data, so — like a CollageImage's `src` — it lives in
// IndexedDB rather than localStorage (see store/persistence.ts).
export type Model3DTexture =
  | { source: 'preset'; preset: TexturePreset; repeat: number }
  | { source: 'image'; src: string; repeat: number };

export interface Model3DMaterial {
  color: string;
  metalness: number;
  roughness: number;
  // Multiplied by `color`, so the colour swatch tints whatever texture is on
  // the surface rather than being replaced by it.
  texture?: Model3DTexture;
}

// Shared by object creation (useCollage) and the toolbar's reset controls so
// "what a new 3D object looks like" is stated once. A front-right key light
// above the horizon with a soft fill is the classic product-shot setup, and
// reads as 3D immediately on any of the primitives.
export const DEFAULT_LIGHT_3D: DirectionalLightData = {
  azimuth: 45,
  elevation: 40,
  intensity: 2.4,
  color: '#ffffff',
  ambient: 0.6,
};

export const DEFAULT_MATERIAL_3D: Model3DMaterial = {
  color: '#c9ccd4',
  metalness: 0.15,
  roughness: 0.45,
};

// Off-axis so a cube reads as a cube on arrival rather than as a flat square.
export const DEFAULT_ROTATION_3D: Rotation3D = { x: -20, y: 30, z: 0 };

// Core spatial & transform fields shared by every canvas node (artwork and
// card frames alike) so positioning, stacking, undo, autosave, and ICP
// interchange work uniformly.
export interface BaseObject {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  zIndex: number;
  name: string;
}

// Visual effects shared by every artwork kind (image, text, 3D model) —
// deliberately omitted from CollageCard, which is a print frame, not artwork.
// Shape mask, vignette, and crop stay image-only below.
export interface ArtworkEffects {
  gradientMask?: GradientMask;
  shadow?: ShadowData;
  blendMode?: Exclude<BlendMode, 'normal'>;
  flipX?: boolean;
  flipY?: boolean;
}

export interface ArtworkBase extends BaseObject, ArtworkEffects {}

// What an AI-generated image was made from: the prompt as the user typed it
// and the style preset picked alongside it (empty for None) — not the full
// text sent to OpenAI, which wraps both in sticker instructions. Kept so the
// image can be regenerated from an edited prompt.
export interface GenerationData {
  prompt: string;
  style: string;
}

export interface CollageImage extends ArtworkBase {
  kind: 'image';
  src: string;
  generation?: GenerationData;
  mask?: MaskData;
  vignette?: VignetteData;
  crop?: CropRect;
}

// WordArt-style warps: each bends the text's baseline (or, for bulge and
// pinch, each letter's height) along a shape. `amount` runs 0–100.
export const WARP_SHAPES = [
  'arch-up',
  'arch-down',
  'circle',
  'wave',
  'slant-up',
  'slant-down',
  'bulge',
  'pinch',
] as const;
export type WarpShape = (typeof WARP_SHAPES)[number];

export interface TextWarp {
  shape: WarpShape;
  amount: number;
}

// The fill runs from the text's `color` to `to`, at `angle` degrees
// (0 = left to right, 90 = top to bottom), across the text's whole box.
export interface TextGradient {
  to: string;
  angle: number;
}

export interface TextOutline {
  color: string;
  width: number;
}

// Classic WordArt depth: the letters are stacked `depth` units back along
// `angle` degrees (45 = down and to the right).
export interface TextExtrusion {
  color: string;
  depth: number;
  angle: number;
}

export type TextAlign = 'left' | 'center' | 'right';

// Everything past `color` is optional so saves and ICP files from before
// WordArt load unchanged, as plain left-aligned text.
export interface CollageText extends ArtworkBase {
  kind: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
  align?: TextAlign;
  letterSpacing?: number;
  lineHeight?: number;
  gradient?: TextGradient;
  outline?: TextOutline;
  extrusion?: TextExtrusion;
  warp?: TextWarp;
}

// A 3D object is pure metadata: the shape is procedural, so unlike an image
// there is no blob to store and nothing to load asynchronously. It carries the
// shared BaseObject effects (gradient fade, shadow, blend mode, flip) but not
// mask/vignette/crop, which stay image-only for the same reason they do for
// text.
export interface CollageModel3D extends ArtworkBase {
  kind: 'model3d';
  shape: PrimitiveShape;
  rotation3D: Rotation3D;
  light: DirectionalLightData;
  material: Model3DMaterial;
}

export type CardSizeId = 'postcard' | 'postcardMax' | 'greeting' | 'a6' | 'square';

export interface CardSize {
  label: string;
  // Landscape trim size in inches; the source of truth for geometry.
  widthIn: number;
  heightIn: number;
  // Set for sizes defined in millimetres, so they read in their own units.
  mm?: { width: number; height: number };
}

const MM_PER_INCH = 25.4;

// Print sizes a card frame can take, landscape. Adding a size is one entry
// here — everything downstream reads width/height off the card.
export const CARD_SIZES: Record<CardSizeId, CardSize> = {
  postcard: { label: 'Postcard', widthIn: 6, heightIn: 4 },
  // The largest card USPS still mails at the postcard rate.
  postcardMax: { label: 'Max Postcard', widthIn: 6, heightIn: 4.25 },
  // The classic folded-flat greeting / holiday card (fits an A7 envelope).
  greeting: { label: 'Greeting Card', widthIn: 7, heightIn: 5 },
  a6: { label: 'A6', widthIn: 148 / MM_PER_INCH, heightIn: 105 / MM_PER_INCH, mm: { width: 148, height: 105 } },
  square: { label: 'Square', widthIn: 5, heightIn: 5 },
};

export const CARD_EXPORT_FORMATS = ['png', 'jpeg', 'pdf'] as const;
export type CardExportFormat = (typeof CARD_EXPORT_FORMATS)[number];

// 100 canvas units to the inch keeps a card comfortably sized next to what
// the app already makes (a new image is capped at 400 units, new text is 32),
// and 3x of that is print resolution.
export const CARD_UNITS_PER_INCH = 100;
export const CARD_EXPORT_DPI = 300;
export const CARD_BLEED_IN = 0.125;
// How far inside the trim to keep anything that mustn't be cut off.
export const CARD_SAFE_MARGIN_IN = 0.125;

// A frame on the canvas marking what prints as a card: not artwork itself,
// but whatever sits inside it. It shares BaseObject so undo, autosave and
// ICP come for free; `width`/`height` are the trim size in canvas units
// (swapped for portrait), and it never takes scale, rotation or effects.
export interface CollageCard extends BaseObject {
  kind: 'card';
  sizeId: CardSizeId;
  includeBleed: boolean;
  // How "Export Card" writes this card; PNG when unset (older saves).
  exportFormat?: CardExportFormat;
  // Front/back pairing: each side points at the other. A link only counts
  // while it's mutual (see cardPartner), so a dangling one is harmless.
  pair?: CardPair;
  // A back's toggleable USPS address guides, drawn on the overlay only.
  addressGuides?: boolean;
}

export type CardSide = 'front' | 'back';

export interface CardPair {
  id: string;
  side: CardSide;
}

export type ArtworkObject = CollageImage | CollageText | CollageModel3D;

export type CollageObject = ArtworkObject | CollageCard;

// Partial-of-the-intersection (rather than Partial<CollageObject>, which
// distributes over the union and would reject a change bag mixing fields
// from both kinds) so callers can pass whichever subset of fields applies to
// the object being updated without fighting the discriminant. `kind` is
// omitted from both sides before intersecting: CollageImage['kind'] &
// CollageText['kind'] is `'image' & 'text'`, i.e. `never` — which collapses
// the *entire* mapped type to `never`, not just that one field.
export type ObjectChanges = Partial<
  Omit<CollageImage, 'kind'> & Omit<CollageText, 'kind'> & Omit<CollageModel3D, 'kind'> & Omit<CollageCard, 'kind'>
>;

export function isArtworkObject(obj: CollageObject): obj is ArtworkObject {
  return obj.kind !== 'card';
}

export function isCardObject(obj: CollageObject): obj is CollageCard {
  return obj.kind === 'card';
}

export function isTextObject(obj: CollageObject): obj is CollageText {
  return obj.kind === 'text';
}

export interface CanvasState {
  images: CollageObject[];
  stagePosition: { x: number; y: number };
  stageScale: number;
}

export type Tool =
  | 'select'
  | 'pan'
  | 'text'
  | 'mask-circle'
  | 'mask-rect'
  | 'mask-polygon'
  | 'mask-gradient'
  | 'crop'
  | 'bg-rect'
  | 'rotate3d';

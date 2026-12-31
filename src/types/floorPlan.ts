/**
 * Core TypeScript data models for DrukFloor Studio.
 *
 * Coordinate System Convention:
 * - All coordinates (x, y) and dimensions (radius, width, height) are stored in **meters (m)**.
 * - Positive X points right (East), positive Y points down (South) to match SVG screen space.
 * - Because the Shoelace formula takes the absolute value of signed area, clockwise and
 *   counter-clockwise polygons both produce exact positive areas.
 */

/** A 2D point in world space (meters). */
export interface Point {
  x: number;
  y: number;
}

/**
 * Determines whether a shape adds floorable area or subtracts a cutout/hole.
 * - 'add': floorable zone (room, alcove, bay window, circular landing)
 * - 'subtract': non-floored cutout (pillar, column, closet, kitchen island, stairwell)
 */
export type ShapeOperation = 'add' | 'subtract';

/** Supported primitive shape types on the 2D canvas. */
export type ShapeKind = 'polygon' | 'rectangle' | 'circle';

/** Base properties shared by every shape in the floor plan ledger. */
export interface BaseShape {
  id: string;
  label: string;
  kind: ShapeKind;
  operation: ShapeOperation;
  /** Optional room notes shown on the printed quote sheet. */
  notes?: string;
}

/**
 * Polygon shape defined by an ordered list of vertices (meters).
 * Minimum 3 vertices required to enclose non-zero area.
 */
export interface PolygonShape extends BaseShape {
  kind: 'polygon';
  points: Point[];
}

/**
 * Axis-aligned rectangle shape stored as 4 polygon-compatible fields (top-left x/y + width/height).
 * Modeling rectangles explicitly makes exact W × H editing super intuitive for users, while
 * converting them to 4 vertices lets them reuse the exact same Shoelace & intersection math.
 */
export interface RectangleShape extends BaseShape {
  kind: 'rectangle';
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Circle shape defined by center point and radius (both in meters).
 * Area = π × r²
 * Circumference = 2 × π × r
 */
export interface CircleShape extends BaseShape {
  kind: 'circle';
  cx: number;
  cy: number;
  radius: number;
}

/** Discriminated union of all shapes stored in a project. */
export type FloorShape = PolygonShape | RectangleShape | CircleShape;

/** Interactive tools available in the left drafting toolbar. */
export type EditorTool =
  | 'select'
  | 'pan'
  | 'polygon'
  | 'rectangle'
  | 'circle'
  | 'cutout-rect'
  | 'cutout-polygon'
  | 'cutout-circle';

/** Supported display currencies. Base input rates are always stored in BTN (Nu.). */
export type CurrencyCode = 'BTN' | 'USD' | 'AUD';

/** Supported display area units. Internal calculations always run in square meters (m²). */
export type AreaUnit = 'm2' | 'sqft';

/** Configurable basis for underlayment / extras cost. */
export type UnderlaymentBasis = 'net' | 'waste';

/**
 * Pricing & quote settings.
 * All monetary inputs are stored in Bhutanese Ngultrum (BTN / Nu.) per metric unit
 * so switching display currency never introduces rounding drift.
 */
export interface PricingSettings {
  /** Base material rate in Nu. per square meter (e.g., laminated timber, engineered oak, vinyl). */
  materialPricePerM2: number;
  /** Standard cutting/installation waste percentage (default 10%). */
  wastePercent: number;
  /** When enabled, automatically adds extra waste% if the plan contains any circular shape. */
  autoCurvedWaste: boolean;
  /** Extra waste percentage applied when circular/curved shapes exist (typically 2–3%). */
  curvedWasteBonusPercent: number;
  /** Installation labor rate in Nu. per square meter. */
  laborRatePerM2: number;
  /** Underlayment / adhesive / moisture barrier extras in Nu. per square meter. */
  underlaymentRatePerM2: number;
  /** Whether underlayment/extras multiply by Net Area (default) or Area with Waste. */
  underlaymentBasis: UnderlaymentBasis;
  /** Skirting / baseboard price in Nu. per linear meter. */
  skirtingPricePerM: number;
  /** Contractor profit margin / markup percentage applied to the subtotal (default 20%). */
  profitMarginPercent: number;
  /** Active display currency. */
  currency: CurrencyCode;
  /** Active display area unit (m² default for Bhutan, toggleable to sq ft). */
  areaUnit: AreaUnit;
  /** Exchange rates expressed as 1 foreign unit = X BTN (adjustable by the user). */
  exchangeRates: {
    USD: number; // e.g., 1 USD ≈ 84.5 BTN
    AUD: number; // e.g., 1 AUD ≈ 55.2 BTN
  };
}

/** Optional quote metadata shown on the Print / Export PDF Quote view. */
export interface QuoteMeta {
  businessName: string;
  businessTagline: string;
  businessAddress: string;
  businessPhone: string;
  clientName: string;
  siteLocation: string;
  quoteNumber: string;
  quoteDate: string;
  validDays: number;
  materialSpec: string;
}

/** Complete saved project record persisted in localStorage. */
export interface FloorPlanProject {
  id: string;
  name: string;
  updatedAt: string;
  shapes: FloorShape[];
  pricing: PricingSettings;
  meta: QuoteMeta;
}

/** Geometry analysis for a single shape. */
export interface ShapeMetrics {
  id: string;
  label: string;
  kind: ShapeKind;
  operation: ShapeOperation;
  /** Always non-negative raw area magnitude (m²). */
  rawAreaM2: number;
  /** Positive for 'add', negative for 'subtract' (m²). */
  signedAreaM2: number;
  /** Perimeter (polygon/rectangle) or circumference (circle) in meters. */
  perimeterM: number;
  /** True if a polygon has crossing edges (bow-tie / figure-8). */
  isSelfIntersecting: boolean;
  /** Approximate visual center for placing labels on the SVG canvas. */
  center: Point;
  /** Axis-aligned bounding box in meters. */
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

/** Warning surfaced to the user when geometry or area assumptions need attention. */
export interface GeometryWarning {
  id: string;
  severity: 'warning' | 'info';
  message: string;
  shapeId?: string;
}

/** Output of the full pricing & area calculation ledger. */
export interface QuoteBreakdown {
  shapeMetrics: ShapeMetrics[];
  warnings: GeometryWarning[];
  /** Sum of all 'add' shape areas (m²). */
  grossAddedAreaM2: number;
  /** Sum of all 'subtract' cutout areas (m²). */
  totalCutoutAreaM2: number;
  /** Raw signed sum (added - subtracted) BEFORE clamping to zero. */
  rawNetAreaM2: number;
  /** Clamped net area (>= 0) used for all downstream costs. */
  netAreaM2: number;
  /** True when cutouts exceeded added area and net area was clamped to 0. */
  wasClampedToZero: boolean;
  /** Total linear perimeter from added shapes (used for skirting/baseboard). */
  addedPerimeterM: number;
  /** Total cutout perimeter (informational; e.g., column wraps/trim). */
  cutoutPerimeterM: number;
  /** Whether the plan contains at least one circle (add or subtract). */
  hasCircularFeatures: boolean;
  /** Base waste % entered by user. */
  baseWastePercent: number;
  /** Extra curved waste % actually applied (0 if disabled or no circles). */
  appliedCurvedWastePercent: number;
  /** Effective total waste % = base + applied curved bonus. */
  effectiveWastePercent: number;
  /** Net Area × (1 + effectiveWastePercent / 100). */
  areaWithWasteM2: number;
  /** All monetary totals below are stored in BTN (Nu.). Use formatMoney() to display in active currency. */
  materialCostBTN: number;
  laborCostBTN: number;
  underlaymentCostBTN: number;
  skirtingCostBTN: number;
  subtotalBTN: number;
  profitAmountBTN: number;
  grandTotalBTN: number;
  /** Effective rate per net square meter (grand total / net area). */
  effectivePricePerNetM2BTN: number;
}

/** Result of one built-in geometry self-check test. */
export interface SelfCheckResult {
  id: string;
  title: string;
  description: string;
  expectedLabel: string;
  actualLabel: string;
  diff: number;
  passed: boolean;
}

/**
 * Default Bhutan-oriented pricing rates, starter floor plan, and test presets.
 *
 * Customize these defaults if your business uses different material tiers
 * (e.g., solid oak parquet, engineered timber, SPC vinyl, ceramic tile, or bamboo).
 */

import type {
  FloorPlanProject,
  FloorShape,
  PricingSettings,
  QuoteMeta,
} from '../types/floorPlan';

/**
 * Default rates in Bhutanese Ngultrum (BTN / Nu.) — typical mid-range engineered
 * timber / SPC flooring estimate in Thimphu/Paro. Adjust freely in the UI or here.
 */
export const DEFAULT_PRICING: PricingSettings = {
  materialPricePerM2: 1850, // Nu. 1,850 / m²
  wastePercent: 10, // 10% standard waste allowance
  autoCurvedWaste: true, // Add bonus waste when circular features exist
  curvedWasteBonusPercent: 2, // +2% extra waste for curved cuts
  laborRatePerM2: 380, // Nu. 380 / m² installation labor
  underlaymentRatePerM2: 160, // Nu. 160 / m² moisture barrier / underlay
  underlaymentBasis: 'net', // Default: Net Area (toggleable to Area with Waste)
  skirtingPricePerM: 220, // Nu. 220 / linear meter
  profitMarginPercent: 20, // 20% contractor markup
  currency: 'BTN',
  areaUnit: 'm2',
  // Approximate reference exchange rates (1 foreign unit in BTN)
  exchangeRates: {
    USD: 84.5,
    AUD: 55.2,
  },
};

export function createDefaultMeta(quoteNumber = 'DF-2026-0104'): QuoteMeta {
  const today = new Date().toISOString().slice(0, 10);
  return {
    businessName: 'DrukFloor Construction & Interiors',
    businessTagline: 'Timber, SPC Vinyl & Architectural Flooring Specialists',
    businessAddress: 'Norzin Lam, Thimphu, Kingdom of Bhutan',
    businessPhone: '+975 17 000 000 · quotes@drukfloor.bt',
    clientName: 'Dasho Kinley Wangchuk (Residence)',
    siteLocation: 'Motithang, Thimphu',
    quoteNumber,
    quoteDate: today,
    validDays: 14,
    materialSpec: '12mm Engineered Bhutan Oak / AC4 Wear Layer',
  };
}

/**
 * Default starter floor plan loaded on first visit so users immediately see
 * polygons, circles, cutouts, dimension labels, and real-time pricing in action.
 */
export const STARTER_SHAPES: FloorShape[] = [
  {
    id: 'room-living-l',
    label: 'Living & Dining Hall',
    kind: 'polygon',
    operation: 'add',
    notes: 'Main L-shaped living zone',
    points: [
      { x: 1, y: 1 },
      { x: 7, y: 1 },
      { x: 7, y: 4 },
      { x: 4.5, y: 4 },
      { x: 4.5, y: 6.5 },
      { x: 1, y: 6.5 },
    ],
  },
  {
    id: 'bay-window-circle',
    label: 'Circular Altar Bay',
    kind: 'circle',
    operation: 'add',
    notes: 'Rounded bay extension',
    cx: 7,
    cy: 2.5,
    radius: 1.0,
  },
  {
    id: 'cutout-island',
    label: 'Kitchen Island',
    kind: 'rectangle',
    operation: 'subtract',
    notes: 'Non-floored cabinet island',
    x: 2,
    y: 2.2,
    width: 1.8,
    height: 0.9,
  },
  {
    id: 'cutout-pillar',
    label: 'Central Pillar',
    kind: 'circle',
    operation: 'subtract',
    notes: 'Concrete structural column',
    cx: 5.5,
    cy: 2.5,
    radius: 0.35,
  },
];

/** Quick-load template presets for both client demos and math verification. */
export interface ShapePreset {
  id: string;
  name: string;
  subtitle: string;
  shapes: FloorShape[];
}

export const SHAPE_PRESETS: ShapePreset[] = [
  {
    id: 'starter-bhutan',
    name: 'Living Room + Bay & Pillar',
    subtitle: 'L-shape, circular bay, island & column cutouts',
    shapes: STARTER_SHAPES,
  },
  {
    id: 'verify-5x4',
    name: 'Verify: 5m × 4m Rectangle',
    subtitle: 'Exact 20.00 m² room, 18.00 m perimeter',
    shapes: [
      {
        id: 'verify-rect-1',
        label: '5m × 4m Room',
        kind: 'rectangle',
        operation: 'add',
        x: 2,
        y: 1.5,
        width: 5,
        height: 4,
      },
    ],
  },
  {
    id: 'verify-l-shape',
    name: 'Verify: L-Shaped Polygon',
    subtitle: 'Exact 24.00 m² (6×5 − 3×2 notch)',
    shapes: [
      {
        id: 'verify-l-1',
        label: 'L-Shape Room',
        kind: 'polygon',
        operation: 'add',
        points: [
          { x: 1.5, y: 1.5 },
          { x: 7.5, y: 1.5 },
          { x: 7.5, y: 4.5 },
          { x: 4.5, y: 4.5 },
          { x: 4.5, y: 6.5 },
          { x: 1.5, y: 6.5 },
        ],
      },
    ],
  },
  {
    id: 'verify-20-minus-pi',
    name: 'Verify: 20 m² − 1m Pillar',
    subtitle: 'Exact 20 − π ≈ 16.86 m² net area',
    shapes: [
      {
        id: 'verify-room-20',
        label: '20 m² Room (5m × 4m)',
        kind: 'rectangle',
        operation: 'add',
        x: 2,
        y: 1.5,
        width: 5,
        height: 4,
      },
      {
        id: 'verify-pillar-1m',
        label: '1m Radius Pillar Cutout',
        kind: 'circle',
        operation: 'subtract',
        cx: 4.5,
        cy: 3.5,
        radius: 1.0,
      },
    ],
  },
];

export function createStarterProject(): FloorPlanProject {
  return {
    id: 'project-default-thimphu',
    name: 'Motithang Residence — Ground Floor',
    updatedAt: new Date().toISOString(),
    shapes: STARTER_SHAPES,
    pricing: { ...DEFAULT_PRICING, exchangeRates: { ...DEFAULT_PRICING.exchangeRates } },
    meta: createDefaultMeta(),
  };
}

/** Short unique ID generator suitable for client-side shapes and projects. */
export function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
}

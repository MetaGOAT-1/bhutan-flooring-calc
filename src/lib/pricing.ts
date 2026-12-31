/**
 * Pricing & Quote Calculation Engine for DrukFloor Studio.
 *
 * All formulas run in **BTN (Nu.)** and **metric units (m², m)** internally:
 *
 *   Net Area           = max(0, Σ(Added Areas) − Σ(Cutout Areas))
 *   Effective Waste %  = Base Waste % + (Curved Bonus % if circles exist & enabled)
 *   Area with Waste    = Net Area × (1 + Effective Waste % / 100)
 *   Skirting Length    = Σ(Perimeter of Added Shapes)
 *
 *   Material Cost      = Area with Waste × Material Price per m²
 *   Labor Cost         = Net Area × Labor Rate per m²
 *   Underlayment Cost  = (Net Area OR Area with Waste) × Underlayment Rate per m²
 *   Skirting Cost      = Skirting Length × Skirting Price per m
 *
 *   Subtotal           = Material + Labor + Underlayment + Skirting
 *   Profit Margin      = Subtotal × (Profit Margin % / 100)
 *   Grand Total Quote  = Subtotal + Profit Margin
 *
 * Display currency conversions (USD, AUD) happen only when formatting for UI/print.
 */

import {
  boundsOverlap,
  circleArea,
  circlesOverlap,
  computeShapeMetrics,
  isCenterInsideShape,
  polygonArea,
  roundTo,
} from './geometry';
import type {
  CurrencyCode,
  FloorShape,
  GeometryWarning,
  PricingSettings,
  QuoteBreakdown,
  SelfCheckResult,
} from '../types/floorPlan';

/**
 * Calculates the complete area breakdown, geometry warnings, and quote costs.
 */
export function calculateQuote(
  shapes: FloorShape[],
  pricing: PricingSettings
): QuoteBreakdown {
  const shapeMetrics = shapes.map((shape) => computeShapeMetrics(shape));
  const warnings: GeometryWarning[] = [];

  // 1. Sum additive shapes and subtractive cutouts separately (transparent ledger)
  let grossAddedAreaM2 = 0;
  let totalCutoutAreaM2 = 0;
  let addedPerimeterM = 0;
  let cutoutPerimeterM = 0;
  let hasCircularFeatures = false;

  for (const m of shapeMetrics) {
    if (m.kind === 'circle') {
      hasCircularFeatures = true;
    }

    if (m.operation === 'add') {
      grossAddedAreaM2 += m.rawAreaM2;
      addedPerimeterM += m.perimeterM;
    } else {
      totalCutoutAreaM2 += m.rawAreaM2;
      cutoutPerimeterM += m.perimeterM;
    }

    // Warn on bow-tie / figure-8 self-intersecting polygons
    if (m.isSelfIntersecting) {
      warnings.push({
        id: `self-intersect-${m.id}`,
        severity: 'warning',
        shapeId: m.id,
        message: `"${m.label}" has crossing edges (self-intersecting polygon). Shoelace area may be inaccurate — drag vertices to untangle it.`,
      });
    }
  }

  // 2. Check for overlapping shapes of the same type (potential double-counting)
  const addShapes = shapes.filter((s) => s.operation === 'add');
  const cutoutShapes = shapes.filter((s) => s.operation === 'subtract');

  for (let i = 0; i < cutoutShapes.length; i++) {
    for (let j = i + 1; j < cutoutShapes.length; j++) {
      const a = cutoutShapes[i];
      const b = cutoutShapes[j];
      const ma = shapeMetrics.find((m) => m.id === a.id)!;
      const mb = shapeMetrics.find((m) => m.id === b.id)!;
      const overlap =
        a.kind === 'circle' && b.kind === 'circle'
          ? circlesOverlap(a, b)
          : boundsOverlap(ma.bounds, mb.bounds);

      if (overlap) {
        warnings.push({
          id: `cutout-overlap-${a.id}-${b.id}`,
          severity: 'info',
          message: `Cutouts "${a.label}" and "${b.label}" overlap or sit very close. Shape ledger subtracts each independently — verify you are not double-subtracting.`,
        });
      }
    }
  }

  // Inform user if a cutout's center is not inside any added room
  for (const cutout of cutoutShapes) {
    const mc = shapeMetrics.find((m) => m.id === cutout.id)!;
    const isInsideAny = addShapes.some((room) => isCenterInsideShape(mc.center, room));
    if (addShapes.length > 0 && !isInsideAny) {
      warnings.push({
        id: `orphan-cutout-${cutout.id}`,
        severity: 'warning',
        shapeId: cutout.id,
        message: `Cutout "${cutout.label}" appears to be outside the added floor area. It is still subtracted in the ledger — confirm its placement.`,
      });
    }
  }

  // Inform user if added rooms overlap each other (ledger sums both)
  if (addShapes.length > 1) {
    for (let i = 0; i < addShapes.length; i++) {
      for (let j = i + 1; j < addShapes.length; j++) {
        const a = addShapes[i];
        const b = addShapes[j];
        const ma = shapeMetrics.find((m) => m.id === a.id)!;
        const mb = shapeMetrics.find((m) => m.id === b.id)!;
        const overlap =
          a.kind === 'circle' && b.kind === 'circle'
            ? circlesOverlap(a, b)
            : boundsOverlap(ma.bounds, mb.bounds);

        if (overlap) {
          warnings.push({
            id: `room-overlap-${a.id}-${b.id}`,
            severity: 'info',
            message: `Floor zones "${a.label}" and "${b.label}" overlap. Remember the ledger sums each shape's full area.`,
          });
        }
      }
    }
  }

  // 3. Raw net area and non-negative clamping
  const rawNetAreaM2 = grossAddedAreaM2 - totalCutoutAreaM2;
  const wasClampedToZero = rawNetAreaM2 < -1e-6;
  const netAreaM2 = Math.max(0, rawNetAreaM2);

  if (wasClampedToZero) {
    warnings.push({
      id: 'negative-area-clamped',
      severity: 'warning',
      message: `Cutout area (${totalCutoutAreaM2.toFixed(2)} m²) exceeds floor area (${grossAddedAreaM2.toFixed(2)} m²). Net area has been clamped to 0.00 m² instead of returning a negative quote.`,
    });
  }

  // 4. Waste factor (with optional extra % for curved/circular cuts)
  const baseWastePercent = Math.max(0, pricing.wastePercent);
  const appliedCurvedWastePercent =
    pricing.autoCurvedWaste && hasCircularFeatures
      ? Math.max(0, pricing.curvedWasteBonusPercent)
      : 0;
  const effectiveWastePercent = baseWastePercent + appliedCurvedWastePercent;

  // Area with waste = Net Area × (1 + effectiveWaste% / 100)
  const areaWithWasteM2 = netAreaM2 * (1 + effectiveWastePercent / 100);

  // 5. Itemized costs in BTN (Nu.)
  const materialPrice = Math.max(0, pricing.materialPricePerM2);
  const laborRate = Math.max(0, pricing.laborRatePerM2);
  const underlayRate = Math.max(0, pricing.underlaymentRatePerM2);
  const skirtingPrice = Math.max(0, pricing.skirtingPricePerM);
  const marginPercent = Math.max(0, pricing.profitMarginPercent);

  const materialCostBTN = areaWithWasteM2 * materialPrice;
  const laborCostBTN = netAreaM2 * laborRate;

  // Configurable underlayment/extras basis: Net Area (default) or Area with Waste
  const underlayAreaBasis =
    pricing.underlaymentBasis === 'waste' ? areaWithWasteM2 : netAreaM2;
  const underlaymentCostBTN = underlayAreaBasis * underlayRate;

  // Skirting/baseboard runs along the perimeter of added floor zones
  const skirtingCostBTN = addedPerimeterM * skirtingPrice;

  const subtotalBTN =
    materialCostBTN + laborCostBTN + underlaymentCostBTN + skirtingCostBTN;
  const profitAmountBTN = subtotalBTN * (marginPercent / 100);
  const grandTotalBTN = subtotalBTN + profitAmountBTN;

  const effectivePricePerNetM2BTN = netAreaM2 > 0 ? grandTotalBTN / netAreaM2 : 0;

  return {
    shapeMetrics,
    warnings,
    grossAddedAreaM2: roundTo(grossAddedAreaM2, 4),
    totalCutoutAreaM2: roundTo(totalCutoutAreaM2, 4),
    rawNetAreaM2: roundTo(rawNetAreaM2, 4),
    netAreaM2: roundTo(netAreaM2, 4),
    wasClampedToZero,
    addedPerimeterM: roundTo(addedPerimeterM, 4),
    cutoutPerimeterM: roundTo(cutoutPerimeterM, 4),
    hasCircularFeatures,
    baseWastePercent,
    appliedCurvedWastePercent,
    effectiveWastePercent,
    areaWithWasteM2: roundTo(areaWithWasteM2, 4),
    materialCostBTN,
    laborCostBTN,
    underlaymentCostBTN,
    skirtingCostBTN,
    subtotalBTN,
    profitAmountBTN,
    grandTotalBTN,
    effectivePricePerNetM2BTN,
  };
}

/** Converts a BTN (Nu.) amount into the selected display currency. */
export function convertFromBTN(
  amountBTN: number,
  currency: CurrencyCode,
  exchangeRates: PricingSettings['exchangeRates']
): number {
  if (currency === 'USD') {
    return amountBTN / Math.max(0.01, exchangeRates.USD);
  }
  if (currency === 'AUD') {
    return amountBTN / Math.max(0.01, exchangeRates.AUD);
  }
  return amountBTN;
}

/** Returns the display symbol/prefix for a currency code. */
export function getCurrencySymbol(currency: CurrencyCode): string {
  switch (currency) {
    case 'USD':
      return '$';
    case 'AUD':
      return 'A$';
    case 'BTN':
    default:
      return 'Nu. ';
  }
}

/**
 * Formats a BTN monetary value in the active currency (BTN, USD, or AUD).
 * Example: formatMoney(12500, pricing) → "Nu. 12,500" or "$147.93".
 */
export function formatMoney(
  amountBTN: number,
  pricing: Pick<PricingSettings, 'currency' | 'exchangeRates'>,
  options?: { decimals?: number }
): string {
  const converted = convertFromBTN(
    amountBTN,
    pricing.currency,
    pricing.exchangeRates
  );
  const decimals = options?.decimals ?? (pricing.currency === 'BTN' ? 0 : 2);
  const formatted = converted.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${getCurrencySymbol(pricing.currency)}${formatted}`;
}

/**
 * Runs the built-in geometry & quote verification self-checks displayed in the UI.
 * Matches the exact required verification scenarios plus perimeter and clamping checks.
 */
export function runGeometrySelfChecks(): SelfCheckResult[] {
  const tolerance = 1e-4;

  // Test 1: 5m × 4m rectangle = 20 m²
  const rectPts = [
    { x: 0, y: 0 },
    { x: 5, y: 0 },
    { x: 5, y: 4 },
    { x: 0, y: 4 },
  ];
  const rectArea = polygonArea(rectPts);
  const rectExpected = 20;

  // Test 2: L-shaped polygon = 6×5 (30) − 3×2 (6) = 24 m²
  const lShapePts = [
    { x: 0, y: 0 },
    { x: 6, y: 0 },
    { x: 6, y: 3 },
    { x: 3, y: 3 },
    { x: 3, y: 5 },
    { x: 0, y: 5 },
  ];
  const lArea = polygonArea(lShapePts);
  const lExpected = 24;

  // Test 3: 20 m² room with a 1m-radius circular cutout = 20 − π ≈ 16.8584 m²
  const cutoutArea = circleArea(1);
  const netWithCutout = rectArea - cutoutArea;
  const netExpected = 20 - Math.PI;

  // Test 4: Cutout larger than room clamps safely to 0 m² (no negative quote)
  const dummyPricing: PricingSettings = {
    materialPricePerM2: 1850,
    wastePercent: 10,
    autoCurvedWaste: false,
    curvedWasteBonusPercent: 2,
    laborRatePerM2: 350,
    underlaymentRatePerM2: 180,
    underlaymentBasis: 'net',
    skirtingPricePerM: 220,
    profitMarginPercent: 20,
    currency: 'BTN',
    areaUnit: 'm2',
    exchangeRates: { USD: 84.5, AUD: 55.2 },
  };
  const clampedBreakdown = calculateQuote(
    [
      { id: 'r1', label: 'Small Room', kind: 'rectangle', operation: 'add', x: 0, y: 0, width: 2, height: 2 },
      { id: 'c1', label: 'Huge Hole', kind: 'circle', operation: 'subtract', cx: 1, cy: 1, radius: 2 },
    ],
    dummyPricing
  );

  // Test 5: Circle circumference for r = 1m is 2π ≈ 6.2832 m
  const circMetrics = computeShapeMetrics({
    id: 'test-circle',
    label: 'Unit Circle',
    kind: 'circle',
    operation: 'add',
    cx: 0,
    cy: 0,
    radius: 1,
  });

  return [
    {
      id: 'rect-5x4',
      title: '5m × 4m Rectangle Area',
      description: 'Verifies Shoelace formula on a standard 5m × 4m rectangular room.',
      expectedLabel: '20.0000 m²',
      actualLabel: `${rectArea.toFixed(4)} m²`,
      diff: Math.abs(rectArea - rectExpected),
      passed: Math.abs(rectArea - rectExpected) < tolerance,
    },
    {
      id: 'l-shape',
      title: 'L-Shaped Concave Polygon',
      description: '6m × 5m bounding box minus a 3m × 2m top-right/bottom-right notch (30 − 6 = 24 m²).',
      expectedLabel: '24.0000 m²',
      actualLabel: `${lArea.toFixed(4)} m²`,
      diff: Math.abs(lArea - lExpected),
      passed: Math.abs(lArea - lExpected) < tolerance,
    },
    {
      id: 'room-minus-circle',
      title: '20 m² Room − 1m Radius Circular Cutout',
      description: 'Additive/subtractive ledger check: 20 − πr² where r = 1.0 m.',
      expectedLabel: `${netExpected.toFixed(4)} m²`,
      actualLabel: `${netWithCutout.toFixed(4)} m²`,
      diff: Math.abs(netWithCutout - netExpected),
      passed: Math.abs(netWithCutout - netExpected) < tolerance,
    },
    {
      id: 'circle-circumference',
      title: 'Circle Circumference (r = 1m)',
      description: 'Checks 2πr formula for rounded skirting / curved column wrap.',
      expectedLabel: `${(2 * Math.PI).toFixed(4)} m`,
      actualLabel: `${circMetrics.perimeterM.toFixed(4)} m`,
      diff: Math.abs(circMetrics.perimeterM - 2 * Math.PI),
      passed: Math.abs(circMetrics.perimeterM - 2 * Math.PI) < tolerance,
    },
    {
      id: 'negative-clamp',
      title: 'Negative Area Clamping Guard',
      description: 'A 4 m² room with a 12.57 m² cutout clamps net area to 0 m² and raises a warning.',
      expectedLabel: '0.0000 m² (warned)',
      actualLabel: `${clampedBreakdown.netAreaM2.toFixed(4)} m² (${clampedBreakdown.wasClampedToZero ? 'warned' : 'no warn'})`,
      diff: clampedBreakdown.netAreaM2,
      passed:
        clampedBreakdown.netAreaM2 === 0 &&
        clampedBreakdown.wasClampedToZero &&
        clampedBreakdown.grandTotalBTN >= 0,
    },
  ];
}

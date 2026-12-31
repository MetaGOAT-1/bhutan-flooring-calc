import { describe, expect, it } from 'vitest';
import {
  circleArea,
  circleCircumference,
  isPolygonSelfIntersecting,
  polygonArea,
  polygonPerimeter,
} from './geometry';
import { calculateQuote, convertFromBTN, runGeometrySelfChecks } from './pricing';
import { DEFAULT_PRICING } from './presets';

describe('Geometry engine (Shoelace & Circles)', () => {
  it('computes a 5m × 4m rectangle as exactly 20 m² and 18 m perimeter', () => {
    const rect = [
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 5, y: 4 },
      { x: 0, y: 4 },
    ];
    expect(polygonArea(rect)).toBeCloseTo(20, 6);
    expect(polygonPerimeter(rect)).toBeCloseTo(18, 6);
    // Reverse (counter-clockwise) winding must yield identical positive area
    expect(polygonArea([...rect].reverse())).toBeCloseTo(20, 6);
  });

  it('computes an L-shaped polygon (6×5 minus 3×2 notch) as 24 m²', () => {
    const lShape = [
      { x: 0, y: 0 },
      { x: 6, y: 0 },
      { x: 6, y: 3 },
      { x: 3, y: 3 },
      { x: 3, y: 5 },
      { x: 0, y: 5 },
    ];
    expect(polygonArea(lShape)).toBeCloseTo(24, 6);
    expect(polygonPerimeter(lShape)).toBeCloseTo(22, 6);
  });

  it('computes a 20 m² room minus a 1m-radius circular cutout as 20 − π m²', () => {
    const quote = calculateQuote(
      [
        {
          id: 'room',
          label: 'Room',
          kind: 'rectangle',
          operation: 'add',
          x: 0,
          y: 0,
          width: 5,
          height: 4,
        },
        {
          id: 'pillar',
          label: 'Pillar',
          kind: 'circle',
          operation: 'subtract',
          cx: 2.5,
          cy: 2,
          radius: 1,
        },
      ],
      { ...DEFAULT_PRICING, autoCurvedWaste: false }
    );

    expect(quote.grossAddedAreaM2).toBeCloseTo(20, 4);
    expect(quote.totalCutoutAreaM2).toBeCloseTo(Math.PI, 4);
    expect(quote.netAreaM2).toBeCloseTo(20 - Math.PI, 4);
    expect(quote.addedPerimeterM).toBeCloseTo(18, 4);
    expect(quote.cutoutPerimeterM).toBeCloseTo(2 * Math.PI, 4);
  });

  it('computes circle area and circumference accurately', () => {
    expect(circleArea(1)).toBeCloseTo(Math.PI, 6);
    expect(circleArea(2)).toBeCloseTo(4 * Math.PI, 6);
    expect(circleCircumference(1)).toBeCloseTo(2 * Math.PI, 6);
    expect(circleArea(-3)).toBe(0);
  });

  it('detects self-intersecting bow-tie polygons cleanly', () => {
    const bowtie = [
      { x: 0, y: 0 },
      { x: 4, y: 4 },
      { x: 4, y: 0 },
      { x: 0, y: 4 },
    ];
    expect(isPolygonSelfIntersecting(bowtie)).toBe(true);

    const simpleSquare = [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 4 },
      { x: 0, y: 4 },
    ];
    expect(isPolygonSelfIntersecting(simpleSquare)).toBe(false);
  });
});

describe('Pricing & Quote ledger', () => {
  it('applies waste %, curved bonus %, skirting, underlayment basis, and profit margin accurately', () => {
    const quote = calculateQuote(
      [
        {
          id: 'r1',
          label: 'Room',
          kind: 'rectangle',
          operation: 'add',
          x: 0,
          y: 0,
          width: 5,
          height: 4,
        },
        {
          id: 'c1',
          label: 'Column',
          kind: 'circle',
          operation: 'subtract',
          cx: 2,
          cy: 2,
          radius: 1,
        },
      ],
      {
        materialPricePerM2: 1000,
        wastePercent: 10,
        autoCurvedWaste: true,
        curvedWasteBonusPercent: 2,
        laborRatePerM2: 200,
        underlaymentRatePerM2: 100,
        underlaymentBasis: 'net',
        skirtingPricePerM: 150,
        profitMarginPercent: 20,
        currency: 'BTN',
        areaUnit: 'm2',
        exchangeRates: { USD: 80, AUD: 50 },
      }
    );

    const net = 20 - Math.PI;
    expect(quote.effectiveWastePercent).toBe(12); // 10% + 2% curved bonus
    expect(quote.areaWithWasteM2).toBeCloseTo(net * 1.12, 3);
    expect(quote.materialCostBTN).toBeCloseTo(quote.areaWithWasteM2 * 1000, 1);
    expect(quote.laborCostBTN).toBeCloseTo(net * 200, 1);
    expect(quote.underlaymentCostBTN).toBeCloseTo(net * 100, 1);
    expect(quote.skirtingCostBTN).toBeCloseTo(18 * 150, 1);

    const expectedSubtotal =
      quote.materialCostBTN +
      quote.laborCostBTN +
      quote.underlaymentCostBTN +
      quote.skirtingCostBTN;
    expect(quote.subtotalBTN).toBeCloseTo(expectedSubtotal, 1);
    expect(quote.profitAmountBTN).toBeCloseTo(expectedSubtotal * 0.2, 1);
    expect(quote.grandTotalBTN).toBeCloseTo(expectedSubtotal * 1.2, 1);

    expect(convertFromBTN(800, 'USD', { USD: 80, AUD: 50 })).toBeCloseTo(10, 4);
    expect(convertFromBTN(500, 'AUD', { USD: 80, AUD: 50 })).toBeCloseTo(10, 4);
  });

  it('clamps negative net area to 0 and warns the user', () => {
    const quote = calculateQuote(
      [
        { id: 'r', label: 'Tiny', kind: 'rectangle', operation: 'add', x: 0, y: 0, width: 1, height: 1 },
        { id: 'cut', label: 'Big Cut', kind: 'rectangle', operation: 'subtract', x: 0, y: 0, width: 3, height: 3 },
      ],
      DEFAULT_PRICING
    );
    expect(quote.rawNetAreaM2).toBeCloseTo(-8, 4);
    expect(quote.netAreaM2).toBe(0);
    expect(quote.wasClampedToZero).toBe(true);
    expect(quote.warnings.some((w) => w.id === 'negative-area-clamped')).toBe(true);
  });

  it('passes all built-in UI self-checks', () => {
    const checks = runGeometrySelfChecks();
    expect(checks.every((c) => c.passed)).toBe(true);
  });
});

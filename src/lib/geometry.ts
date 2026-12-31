/**
 * Geometry & Area Math Engine for DrukFloor Studio.
 *
 * Every function in this file is pure (no React, no DOM) and uses meters (m)
 * as the single source of truth. This makes the math easy to read, verify, and
 * unit-test independently of the UI.
 *
 * Key Mathematical Assumptions (documented for v1):
 * 1. Additive/Subtractive Shape Ledger:
 *    We compute each shape's area individually and sum:
 *      Net Area = Σ(Added Areas) − Σ(Cutout Areas)
 *    This is fast, transparent, and matches how estimators verify quotes by hand.
 *    If two cutouts overlap each other or two added rooms overlap, the app raises
 *    a non-blocking warning so the user can double-check the layout.
 * 2. Arbitrary Polygons:
 *    Area uses the Shoelace formula (Gauss's area formula). It works for convex
 *    and concave polygons (like L-shapes, U-shapes, notches) as long as edges do
 *    not cross each other. Crossing edges trigger a self-intersection warning.
 * 3. Circles:
 *    Area = π × r², Circumference = 2 × π × r.
 */

import type {
  AreaUnit,
  FloorShape,
  Point,
  RectangleShape,
  ShapeMetrics,
} from '../types/floorPlan';

/** Exact metric-to-imperial area conversion factor: 1 m² = 10.7639104167 sq ft. */
export const SQM_TO_SQFT = 10.7639104167;

/** Exact metric-to-imperial length conversion factor: 1 m = 3.280839895 ft. */
export const M_TO_FT = 3.280839895;

/** Rounds a floating-point number to a clean decimal precision (avoids 0.30000000000000004). */
export function roundTo(value: number, decimals = 4): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Snaps a single scalar coordinate (meters) to the nearest grid increment. */
export function snapValue(value: number, snapStep: number): number {
  if (snapStep <= 0) return roundTo(value, 3);
  return roundTo(Math.round(value / snapStep) * snapStep, 3);
}

/** Snaps a 2D point to the active grid snap step (0 disables snapping). */
export function snapPoint(point: Point, snapStep: number): Point {
  return {
    x: snapValue(point.x, snapStep),
    y: snapValue(point.y, snapStep),
  };
}

/** Euclidean distance between two points in meters: √((dx)² + (dy)²). */
export function distance(a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.hypot(dx, dy);
}

/** Midpoint between two points (used to place edge dimension labels and "+" handles). */
export function midpoint(a: Point, b: Point): Point {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  };
}

/**
 * Converts a RectangleShape into its 4 corner vertices in clockwise order.
 * Reusing vertices lets rectangles participate in Shoelace math, snapping,
 * and polygon conversion cleanly.
 */
export function rectangleToPoints(rect: Pick<RectangleShape, 'x' | 'y' | 'width' | 'height'>): Point[] {
  const x0 = Math.min(rect.x, rect.x + rect.width);
  const y0 = Math.min(rect.y, rect.y + rect.height);
  const x1 = Math.max(rect.x, rect.x + rect.width);
  const y1 = Math.max(rect.y, rect.y + rect.height);
  return [
    { x: x0, y: y0 }, // top-left
    { x: x1, y: y0 }, // top-right
    { x: x1, y: y1 }, // bottom-right
    { x: x0, y: y1 }, // bottom-left
  ];
}

/**
 * Shoelace Formula (Signed Area) for any simple polygon.
 *
 * How it works:
 * For each edge from vertex (x_i, y_i) to the next vertex (x_{i+1}, y_{i+1}),
 * accumulate the 2D cross product:
 *   cross = x_i * y_{i+1} − x_{i+1} * y_i
 *
 * Then divide the total sum by 2:
 *   signedArea = 0.5 * Σ(x_i * y_{i+1} − x_{i+1} * y_i)
 *
 * Example: 5m × 4m rectangle with vertices (0,0)→(5,0)→(5,4)→(0,4):
 *   (0*0 - 5*0) + (5*4 - 5*0) + (5*4 - 0*4) + (0*0 - 0*4) = 0 + 20 + 20 + 0 = 40
 *   signedArea = 40 / 2 = 20 m²
 *
 * The sign tells you winding direction; call `polygonArea()` when you want
 * the always-positive magnitude.
 */
export function signedPolygonArea(points: Point[]): number {
  const n = points.length;
  if (n < 3) return 0;

  let sum = 0;
  for (let i = 0; i < n; i++) {
    const current = points[i];
    const next = points[(i + 1) % n]; // wraps last vertex back to vertex 0
    sum += current.x * next.y - next.x * current.y;
  }
  return sum / 2;
}

/** Always non-negative polygon area (m²) computed via the Shoelace formula. */
export function polygonArea(points: Point[]): number {
  return Math.abs(signedPolygonArea(points));
}

/**
 * Polygon perimeter (m): sum of every edge length around the closed loop.
 */
export function polygonPerimeter(points: Point[]): number {
  const n = points.length;
  if (n < 2) return 0;

  let total = 0;
  for (let i = 0; i < n; i++) {
    const current = points[i];
    const next = points[(i + 1) % n];
    total += distance(current, next);
  }
  return total;
}

/** Circle area (m²): A = π × r². Clamps negative radii to 0 safely. */
export function circleArea(radius: number): number {
  if (radius <= 0) return 0;
  return Math.PI * radius * radius;
}

/** Circle circumference (m): C = 2 × π × r. Clamps negative radii to 0 safely. */
export function circleCircumference(radius: number): number {
  if (radius <= 0) return 0;
  return 2 * Math.PI * radius;
}

/**
 * Computes the geometric centroid (center of mass) of a polygon.
 * Falls back to the arithmetic mean of vertices for degenerate shapes
 * (e.g., collinear points or zero-area self-intersecting bow-ties).
 */
export function polygonCentroid(points: Point[]): Point {
  const n = points.length;
  if (n === 0) return { x: 0, y: 0 };
  if (n < 3) {
    return {
      x: points.reduce((acc, p) => acc + p.x, 0) / n,
      y: points.reduce((acc, p) => acc + p.y, 0) / n,
    };
  }

  const signedArea = signedPolygonArea(points);
  if (Math.abs(signedArea) < 1e-6) {
    return {
      x: points.reduce((acc, p) => acc + p.x, 0) / n,
      y: points.reduce((acc, p) => acc + p.y, 0) / n,
    };
  }

  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const cross = p1.x * p2.y - p2.x * p1.y;
    cx += (p1.x + p2.x) * cross;
    cy += (p1.y + p2.y) * cross;
  }

  const factor = 1 / (6 * signedArea);
  return { x: cx * factor, y: cy * factor };
}

/** Orientation helper for segment intersection testing. */
function cross2D(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/** Checks whether point `p` lies on the closed line segment `ab` (assuming collinear). */
function onSegment(a: Point, b: Point, p: Point, eps = 1e-7): boolean {
  return (
    p.x >= Math.min(a.x, b.x) - eps &&
    p.x <= Math.max(a.x, b.x) + eps &&
    p.y >= Math.min(a.y, b.y) - eps &&
    p.y <= Math.max(a.y, b.y) + eps
  );
}

/**
 * Returns true if line segment AB strictly or improperly intersects segment CD.
 * Used to detect self-intersecting (bow-tie / figure-8) polygons.
 */
export function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const eps = 1e-7;
  const o1 = cross2D(a, b, c);
  const o2 = cross2D(a, b, d);
  const o3 = cross2D(c, d, a);
  const o4 = cross2D(c, d, b);

  // General case: segments straddle each other
  if (((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) &&
      ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))) {
    return true;
  }

  // Special collinear/touching cases
  if (Math.abs(o1) <= eps && onSegment(a, b, c, eps)) return true;
  if (Math.abs(o2) <= eps && onSegment(a, b, d, eps)) return true;
  if (Math.abs(o3) <= eps && onSegment(c, d, a, eps)) return true;
  if (Math.abs(o4) <= eps && onSegment(c, d, b, eps)) return true;

  return false;
}

/**
 * Detects whether a polygon is self-intersecting (non-simple).
 * We test every pair of non-adjacent edges. Adjacent edges naturally share
 * a vertex, so we skip pairs (i, i+1) and the wrap-around pair (0, n-1).
 */
export function isPolygonSelfIntersecting(points: Point[]): boolean {
  const n = points.length;
  if (n < 4) return false; // triangles can never self-intersect

  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];

    for (let j = i + 1; j < n; j++) {
      // Skip identical or adjacent edges
      const isAdjacent = j === i || j === i + 1 || (i === 0 && j === n - 1);
      if (isAdjacent) continue;

      const c = points[j];
      const d = points[(j + 1) % n];

      if (segmentsIntersect(a, b, c, d)) {
        return true;
      }
    }
  }
  return false;
}

/** Computes the axis-aligned bounding box of a set of points. */
export function pointsBounds(points: Point[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  if (points.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

/** Returns true if two axis-aligned bounding boxes strictly overlap (touching edges ignored). */
export function boundsOverlap(
  a: { minX: number; minY: number; maxX: number; maxY: number },
  b: { minX: number; minY: number; maxX: number; maxY: number },
  eps = 1e-4
): boolean {
  return (
    a.minX < b.maxX - eps &&
    a.maxX > b.minX + eps &&
    a.minY < b.maxY - eps &&
    a.maxY > b.minY + eps
  );
}

/**
 * Simple circle-vs-circle overlap check.
 * Returns true if two circles share more than a single tangent point.
 */
export function circlesOverlap(
  c1: { cx: number; cy: number; radius: number },
  c2: { cx: number; cy: number; radius: number },
  eps = 1e-4
): boolean {
  const dist = Math.hypot(c1.cx - c2.cx, c1.cy - c2.cy);
  return dist < c1.radius + c2.radius - eps;
}

/**
 * Ray-casting point-in-polygon check.
 * Helpful for warning users if a cutout sits completely outside every added room.
 */
export function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Checks if a shape's center lies inside another floor shape (fast heuristic for cutout placement). */
export function isCenterInsideShape(point: Point, container: FloorShape): boolean {
  if (container.kind === 'circle') {
    return Math.hypot(point.x - container.cx, point.y - container.cy) <= container.radius + 1e-4;
  }
  const pts = container.kind === 'rectangle' ? rectangleToPoints(container) : container.points;
  return pointInPolygon(point, pts);
}

/**
 * Computes area, perimeter, center, bounds, and validation flags for any FloorShape.
 */
export function computeShapeMetrics(shape: FloorShape): ShapeMetrics {
  const sign = shape.operation === 'add' ? 1 : -1;

  if (shape.kind === 'circle') {
    const r = Math.max(0, shape.radius);
    const area = circleArea(r);
    return {
      id: shape.id,
      label: shape.label,
      kind: shape.kind,
      operation: shape.operation,
      rawAreaM2: area,
      signedAreaM2: sign * area,
      perimeterM: circleCircumference(r),
      isSelfIntersecting: false,
      center: { x: shape.cx, y: shape.cy },
      bounds: {
        minX: shape.cx - r,
        minY: shape.cy - r,
        maxX: shape.cx + r,
        maxY: shape.cy + r,
      },
    };
  }

  const pts = shape.kind === 'rectangle' ? rectangleToPoints(shape) : shape.points;
  const area = polygonArea(pts);
  const perimeter = polygonPerimeter(pts);
  const selfIntersecting =
    shape.kind === 'polygon' ? isPolygonSelfIntersecting(pts) : false;

  return {
    id: shape.id,
    label: shape.label,
    kind: shape.kind,
    operation: shape.operation,
    rawAreaM2: area,
    signedAreaM2: sign * area,
    perimeterM: perimeter,
    isSelfIntersecting: selfIntersecting,
    center: polygonCentroid(pts),
    bounds: pointsBounds(pts),
  };
}

/** Translates a FloorShape by (dx, dy) meters (returns a brand-new immutable object). */
export function translateShape(shape: FloorShape, dx: number, dy: number): FloorShape {
  if (shape.kind === 'circle') {
    return {
      ...shape,
      cx: roundTo(shape.cx + dx, 3),
      cy: roundTo(shape.cy + dy, 3),
    };
  }
  if (shape.kind === 'rectangle') {
    return {
      ...shape,
      x: roundTo(shape.x + dx, 3),
      y: roundTo(shape.y + dy, 3),
    };
  }
  return {
    ...shape,
    points: shape.points.map((p) => ({
      x: roundTo(p.x + dx, 3),
      y: roundTo(p.y + dy, 3),
    })),
  };
}

/** Converts an area in m² to the selected display unit. */
export function convertArea(areaM2: number, unit: AreaUnit): number {
  return unit === 'sqft' ? areaM2 * SQM_TO_SQFT : areaM2;
}

/** Formats an area value with unit suffix (`m²` or `sq ft`). */
export function formatArea(areaM2: number, unit: AreaUnit, decimals = 2): string {
  const value = convertArea(areaM2, unit);
  const suffix = unit === 'sqft' ? 'sq ft' : 'm²';
  return `${value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} ${suffix}`;
}

/** Formats a linear length in meters (e.g., `4.50 m`). */
export function formatLength(meters: number, decimals = 2): string {
  return `${meters.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} m`;
}

/**
 * Computes the overall bounding box enclosing all shapes in the project.
 * Used by the Fit-to-Screen button and the Print/PDF SVG snapshot.
 */
export function computeProjectBounds(shapes: FloorShape[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  if (shapes.length === 0) {
    return { minX: 0, minY: 0, maxX: 10, maxY: 8 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const s of shapes) {
    const b = computeShapeMetrics(s).bounds;
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }

  return { minX, minY, maxX, maxY };
}

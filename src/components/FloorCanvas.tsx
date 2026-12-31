/**
 * Interactive 2D SVG Floor Plan Editor (DrukFloor Studio).
 *
 * Uses a pure SVG viewport with exact world-to-screen scaling (`camera.zoom` = pixels per meter).
 * Why SVG instead of Canvas/Konva?
 * - Razor-sharp vector lines and labels at any zoom level.
 * - Zero peer-dependency issues with React 19 / Vite.
 * - Every shape, vertex handle, and mid-edge "+" handle uses standard DOM pointer events.
 * - Exact 1:1 correspondence with the static Print / PDF diagram snapshot.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import {
  computeProjectBounds,
  computeShapeMetrics,
  distance,
  formatArea,
  midpoint,
  rectangleToPoints,
  roundTo,
  snapPoint,
  translateShape,
} from '../lib/geometry';
import { makeId } from '../lib/presets';
import type {
  AreaUnit,
  EditorTool,
  FloorShape,
  Point,
  PolygonShape,
  RectangleShape,
  CircleShape,
} from '../types/floorPlan';

export interface CameraState {
  /** World X coordinate (meters) at top-left of viewport */
  x: number;
  /** World Y coordinate (meters) at top-left of viewport */
  y: number;
  /** Scale factor in CSS pixels per meter */
  zoom: number;
}

interface FloorCanvasProps {
  shapes: FloorShape[];
  selectedShapeId: string | null;
  activeTool: EditorTool;
  gridSize: 0.5 | 1;
  snapStep: number;
  areaUnit: AreaUnit;
  camera: CameraState;
  showDimensions: boolean;
  onCameraChange: (cam: CameraState) => void;
  onSelectShape: (id: string | null) => void;
  onShapesPreview: (shapes: FloorShape[]) => void;
  onShapesCommit: (nextShapes: FloorShape[], previousShapes?: FloorShape[]) => void;
  onAddShape: (shape: FloorShape) => void;
  onToolChange: (tool: EditorTool) => void;
  onRegisterFitFn: (fn: () => void) => void;
}

type DragState =
  | {
      type: 'pan';
      startClientX: number;
      startClientY: number;
      startCamX: number;
      startCamY: number;
    }
  | {
      type: 'move-shape';
      shapeId: string;
      startWorld: Point;
      initialShapes: FloorShape[];
      initialShape: FloorShape;
      moved: boolean;
    }
  | {
      type: 'drag-vertex';
      shapeId: string;
      vertexIndex: number;
      initialShapes: FloorShape[];
      moved: boolean;
    }
  | {
      type: 'drag-rect-corner';
      shapeId: string;
      cornerIndex: 0 | 1 | 2 | 3; // 0: TL, 1: TR, 2: BR, 3: BL
      anchor: Point; // opposite corner stays pinned
      initialShapes: FloorShape[];
      moved: boolean;
    }
  | {
      type: 'drag-circle-radius';
      shapeId: string;
      center: Point;
      initialShapes: FloorShape[];
      moved: boolean;
    }
  | {
      type: 'draw-rect';
      operation: 'add' | 'subtract';
      startWorld: Point;
      currentWorld: Point;
    }
  | {
      type: 'draw-circle';
      operation: 'add' | 'subtract';
      center: Point;
      radius: number;
    };

export const FloorCanvas: React.FC<FloorCanvasProps> = ({
  shapes,
  selectedShapeId,
  activeTool,
  gridSize,
  snapStep,
  areaUnit,
  camera,
  showDimensions,
  onCameraChange,
  onSelectShape,
  onShapesPreview,
  onShapesCommit,
  onAddShape,
  onToolChange,
  onRegisterFitFn,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const [viewport, setViewport] = useState({ width: 900, height: 600 });
  const [cursorWorld, setCursorWorld] = useState<Point>({ x: 0, y: 0 });
  const [snappedCursor, setSnappedCursor] = useState<Point>({ x: 0, y: 0 });
  const [spacePressed, setSpacePressed] = useState(false);

  // Active click-to-place polygon draft points (scoped to activeTool to avoid effect resets)
  const [draft, setDraft] = useState<{ tool: EditorTool; points: Point[] }>({
    tool: activeTool,
    points: [],
  });
  const [hoverCloseFirstVertex, setHoverCloseFirstVertex] = useState(false);

  const isPolygonTool = activeTool === 'polygon' || activeTool === 'cutout-polygon';
  const draftPolygon = useMemo(
    () => (isPolygonTool && draft.tool === activeTool ? draft.points : []),
    [isPolygonTool, draft, activeTool]
  );

  const setDraftPolygon = useCallback(
    (updater: Point[] | ((prev: Point[]) => Point[])) => {
      setDraft((prev) => {
        const base = prev.tool === activeTool ? prev.points : [];
        const nextPoints = typeof updater === 'function' ? updater(base) : updater;
        return { tool: activeTool, points: nextPoints };
      });
    },
    [activeTool]
  );

  // Active pointer drag operation
  const [drag, setDrag] = useState<DragState | null>(null);

  // Track container dimensions so the SVG viewBox stays strictly 1:1 isotropic
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: rect.width, height: rect.height });
      }
    };
    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Compute and expose Fit-to-Screen function to parent header/toolbar buttons
  const fitToScreen = useCallback(() => {
    const bounds = computeProjectBounds(shapes);
    const contentW = Math.max(2, bounds.maxX - bounds.minX);
    const contentH = Math.max(2, bounds.maxY - bounds.minY);
    const padFactor = 0.72; // leave comfortable margin around edges for labels

    const zoomX = (viewport.width * padFactor) / contentW;
    const zoomY = (viewport.height * padFactor) / contentH;
    const nextZoom = Math.max(22, Math.min(180, Math.min(zoomX, zoomY)));

    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;
    const viewW = viewport.width / nextZoom;
    const viewH = viewport.height / nextZoom;

    onCameraChange({
      x: centerX - viewW / 2,
      y: centerY - viewH / 2,
      zoom: nextZoom,
    });
  }, [shapes, viewport.width, viewport.height, onCameraChange]);

  useEffect(() => {
    onRegisterFitFn(fitToScreen);
  }, [fitToScreen, onRegisterFitFn]);

  // Fit automatically once on first real viewport measurement so starter room sits centered
  const didInitialFitRef = useRef(false);
  useEffect(() => {
    if (!didInitialFitRef.current && viewport.width > 100 && viewport.height > 100) {
      didInitialFitRef.current = true;
      fitToScreen();
    }
  }, [viewport.width, viewport.height, fitToScreen]);

  // Helper: convert clientX/clientY to world coordinates (meters)
  const clientToWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: camera.x + (clientX - rect.left) / camera.zoom,
        y: camera.y + (clientY - rect.top) / camera.zoom,
      };
    },
    [camera]
  );

  // Finish the currently drafted polygon (requires >= 3 distinct vertices)
  const finalizeDraftPolygon = useCallback(() => {
    if (draftPolygon.length < 3) {
      setDraftPolygon([]);
      setHoverCloseFirstVertex(false);
      return;
    }

    const operation: 'add' | 'subtract' =
      activeTool === 'cutout-polygon' ? 'subtract' : 'add';
    const count = shapes.filter((s) =>
      operation === 'add' ? s.operation === 'add' : s.operation === 'subtract'
    ).length;

    const newPoly: PolygonShape = {
      id: makeId(operation === 'add' ? 'poly' : 'cut'),
      label: operation === 'add' ? `Floor Zone ${count + 1}` : `Cutout ${count + 1}`,
      kind: 'polygon',
      operation,
      points: draftPolygon.map((p) => ({ x: roundTo(p.x, 3), y: roundTo(p.y, 3) })),
    };

    onAddShape(newPoly);
    setDraftPolygon([]);
    setHoverCloseFirstVertex(false);
    onToolChange('select');
  }, [activeTool, draftPolygon, onAddShape, onToolChange, setDraftPolygon, shapes]);

  // Keyboard shortcuts specific to canvas drafting (Space to pan, Enter to close poly, Backspace, Escape)
  useEffect(() => {
    const isTypingInInput = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e.target)) return;

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setSpacePressed(true);
      } else if (e.key === 'Escape') {
        if (draftPolygon.length > 0) {
          setDraftPolygon([]);
          setHoverCloseFirstVertex(false);
        } else {
          onToolChange('select');
        }
      } else if (e.key === 'Enter' && draftPolygon.length >= 3) {
        e.preventDefault();
        finalizeDraftPolygon();
      } else if (e.key === 'Backspace' && draftPolygon.length > 0) {
        e.preventDefault();
        setDraftPolygon((prev) => prev.slice(0, -1));
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [draftPolygon.length, finalizeDraftPolygon, onToolChange, setDraftPolygon]);

  // Wheel zoom centered directly on the user's cursor
  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;

    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const worldBeforeX = camera.x + px / camera.zoom;
    const worldBeforeY = camera.y + py / camera.zoom;

    const zoomFactor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const nextZoom = Math.max(18, Math.min(260, camera.zoom * zoomFactor));

    onCameraChange({
      x: worldBeforeX - px / nextZoom,
      y: worldBeforeY - py / nextZoom,
      zoom: nextZoom,
    });
  };

  // Start pan, draw, or deselect on empty canvas pointer down
  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    // Only handle left-click or middle-click
    if (e.button !== 0 && e.button !== 1) return;

    const rawWorld = clientToWorld(e.clientX, e.clientY);
    const snapped = snapPoint(rawWorld, snapStep);

    // Middle mouse, Space bar, or Pan tool always pans
    if (e.button === 1 || spacePressed || activeTool === 'pan') {
      e.preventDefault();
      svgRef.current?.setPointerCapture(e.pointerId);
      setDrag({
        type: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startCamX: camera.x,
        startCamY: camera.y,
      });
      return;
    }

    // Polygon & Cutout Polygon click-to-add vertices
    if (activeTool === 'polygon' || activeTool === 'cutout-polygon') {
      e.preventDefault();
      // Check if user clicked on first vertex to close shape
      if (draftPolygon.length >= 3) {
        const first = draftPolygon[0];
        const closeThreshold = 14 / camera.zoom;
        if (distance(rawWorld, first) <= closeThreshold) {
          finalizeDraftPolygon();
          return;
        }
      }
      // Avoid duplicate consecutive points
      const last = draftPolygon[draftPolygon.length - 1];
      if (!last || distance(last, snapped) > 0.02) {
        setDraftPolygon((prev) => [...prev, snapped]);
      }
      return;
    }

    // Rectangle & Cutout Rectangle click-and-drag
    if (activeTool === 'rectangle' || activeTool === 'cutout-rect') {
      e.preventDefault();
      svgRef.current?.setPointerCapture(e.pointerId);
      setDrag({
        type: 'draw-rect',
        operation: activeTool === 'cutout-rect' ? 'subtract' : 'add',
        startWorld: snapped,
        currentWorld: snapped,
      });
      return;
    }

    // Circle & Cutout Circle click center and drag radius
    if (activeTool === 'circle' || activeTool === 'cutout-circle') {
      e.preventDefault();
      svgRef.current?.setPointerCapture(e.pointerId);
      setDrag({
        type: 'draw-circle',
        operation: activeTool === 'cutout-circle' ? 'subtract' : 'add',
        center: snapped,
        radius: 0,
      });
      return;
    }

    // Select mode clicking blank background clears selection
    if (activeTool === 'select') {
      onSelectShape(null);
    }
  };

  // Start dragging a shape body to translate it
  const handleShapePointerDown = (e: React.PointerEvent, shape: FloorShape) => {
    if (e.button === 1 || spacePressed || activeTool === 'pan') return;
    if (activeTool !== 'select') return; // let drawing tools draw cleanly on top of rooms

    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);
    onSelectShape(shape.id);

    const rawWorld = clientToWorld(e.clientX, e.clientY);
    setDrag({
      type: 'move-shape',
      shapeId: shape.id,
      startWorld: snapPoint(rawWorld, snapStep),
      initialShapes: shapes,
      initialShape: shape,
      moved: false,
    });
  };

  // Start dragging an individual polygon vertex
  const handleVertexPointerDown = (
    e: React.PointerEvent,
    shape: PolygonShape,
    vertexIndex: number
  ) => {
    if (e.button !== 0 || spacePressed || activeTool !== 'select') return;
    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);
    onSelectShape(shape.id);

    setDrag({
      type: 'drag-vertex',
      shapeId: shape.id,
      vertexIndex,
      initialShapes: shapes,
      moved: false,
    });
  };

  // Double-click or right-click a vertex to delete it (minimum 3 vertices)
  const handleDeleteVertex = (shape: PolygonShape, vertexIndex: number) => {
    if (shape.points.length <= 3) return;
    const nextShapes = shapes.map((s) => {
      if (s.id !== shape.id || s.kind !== 'polygon') return s;
      return {
        ...s,
        points: s.points.filter((_, idx) => idx !== vertexIndex),
      };
    });
    onShapesCommit(nextShapes, shapes);
  };

  // Click mid-edge "+" handle to insert a new vertex along that polygon edge
  const handleInsertVertex = (
    e: React.PointerEvent,
    shape: PolygonShape,
    edgeIndex: number
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const p1 = shape.points[edgeIndex];
    const p2 = shape.points[(edgeIndex + 1) % shape.points.length];
    const mid = snapPoint(midpoint(p1, p2), snapStep > 0 ? snapStep : 0.05);

    const nextPoints = [...shape.points];
    nextPoints.splice(edgeIndex + 1, 0, mid);

    const nextShapes = shapes.map((s) =>
      s.id === shape.id && s.kind === 'polygon' ? { ...s, points: nextPoints } : s
    );
    onShapesCommit(nextShapes, shapes);
  };

  // Start dragging a rectangle corner handle
  const handleRectCornerPointerDown = (
    e: React.PointerEvent,
    shape: RectangleShape,
    cornerIndex: 0 | 1 | 2 | 3
  ) => {
    if (e.button !== 0 || spacePressed || activeTool !== 'select') return;
    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);

    const pts = rectangleToPoints(shape);
    const oppositeIndex = ((cornerIndex + 2) % 4) as 0 | 1 | 2 | 3;

    setDrag({
      type: 'drag-rect-corner',
      shapeId: shape.id,
      cornerIndex,
      anchor: pts[oppositeIndex],
      initialShapes: shapes,
      moved: false,
    });
  };

  // Start dragging circle rim handle to adjust radius
  const handleCircleRadiusPointerDown = (
    e: React.PointerEvent,
    shape: CircleShape
  ) => {
    if (e.button !== 0 || spacePressed || activeTool !== 'select') return;
    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);

    setDrag({
      type: 'drag-circle-radius',
      shapeId: shape.id,
      center: { x: shape.cx, y: shape.cy },
      initialShapes: shapes,
      moved: false,
    });
  };

  // Pointer move handles hover preview + all active drags
  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rawWorld = clientToWorld(e.clientX, e.clientY);
    const snapped = snapPoint(rawWorld, snapStep);
    setCursorWorld(rawWorld);
    setSnappedCursor(snapped);

    if ((activeTool === 'polygon' || activeTool === 'cutout-polygon') && draftPolygon.length >= 3) {
      const closeThreshold = 14 / camera.zoom;
      setHoverCloseFirstVertex(distance(rawWorld, draftPolygon[0]) <= closeThreshold);
    } else if (hoverCloseFirstVertex) {
      setHoverCloseFirstVertex(false);
    }

    if (!drag) return;

    if (drag.type === 'pan') {
      const dxPx = e.clientX - drag.startClientX;
      const dyPx = e.clientY - drag.startClientY;
      onCameraChange({
        ...camera,
        x: drag.startCamX - dxPx / camera.zoom,
        y: drag.startCamY - dyPx / camera.zoom,
      });
      return;
    }

    if (drag.type === 'draw-rect') {
      setDrag({ ...drag, currentWorld: snapped });
      return;
    }

    if (drag.type === 'draw-circle') {
      const r = roundTo(distance(drag.center, snapped), 3);
      setDrag({ ...drag, radius: r });
      return;
    }

    if (drag.type === 'move-shape') {
      const dx = roundTo(snapped.x - drag.startWorld.x, 3);
      const dy = roundTo(snapped.y - drag.startWorld.y, 3);
      const movedShape = translateShape(drag.initialShape, dx, dy);
      const nextShapes = drag.initialShapes.map((s) =>
        s.id === drag.shapeId ? movedShape : s
      );
      if (dx !== 0 || dy !== 0) {
        if (!drag.moved) setDrag({ ...drag, moved: true });
        onShapesPreview(nextShapes);
      }
      return;
    }

    if (drag.type === 'drag-vertex') {
      const nextShapes = drag.initialShapes.map((s) => {
        if (s.id !== drag.shapeId || s.kind !== 'polygon') return s;
        const pts = s.points.map((p, idx) => (idx === drag.vertexIndex ? snapped : p));
        return { ...s, points: pts };
      });
      if (!drag.moved) setDrag({ ...drag, moved: true });
      onShapesPreview(nextShapes);
      return;
    }

    if (drag.type === 'drag-rect-corner') {
      const minX = Math.min(drag.anchor.x, snapped.x);
      const minY = Math.min(drag.anchor.y, snapped.y);
      const width = Math.max(0.2, roundTo(Math.abs(snapped.x - drag.anchor.x), 3));
      const height = Math.max(0.2, roundTo(Math.abs(snapped.y - drag.anchor.y), 3));
      const nextShapes = drag.initialShapes.map((s) =>
        s.id === drag.shapeId && s.kind === 'rectangle'
          ? { ...s, x: roundTo(minX, 3), y: roundTo(minY, 3), width, height }
          : s
      );
      if (!drag.moved) setDrag({ ...drag, moved: true });
      onShapesPreview(nextShapes);
      return;
    }

    if (drag.type === 'drag-circle-radius') {
      const nextRadius = Math.max(0.15, roundTo(distance(drag.center, snapped), 3));
      const nextShapes = drag.initialShapes.map((s) =>
        s.id === drag.shapeId && s.kind === 'circle'
          ? { ...s, radius: nextRadius }
          : s
      );
      if (!drag.moved) setDrag({ ...drag, moved: true });
      onShapesPreview(nextShapes);
    }
  };

  // Finish drags and push a single clean undo step
  const handlePointerUp = () => {
    if (!drag) return;

    if (drag.type === 'draw-rect') {
      const w = roundTo(Math.abs(drag.currentWorld.x - drag.startWorld.x), 3);
      const h = roundTo(Math.abs(drag.currentWorld.y - drag.startWorld.y), 3);
      if (w >= 0.2 && h >= 0.2) {
        const count = shapes.filter((s) => s.operation === drag.operation).length;
        const rectShape: RectangleShape = {
          id: makeId(drag.operation === 'add' ? 'rect' : 'cut'),
          label:
            drag.operation === 'add' ? `Floor Rect ${count + 1}` : `Cutout ${count + 1}`,
          kind: 'rectangle',
          operation: drag.operation,
          x: roundTo(Math.min(drag.startWorld.x, drag.currentWorld.x), 3),
          y: roundTo(Math.min(drag.startWorld.y, drag.currentWorld.y), 3),
          width: w,
          height: h,
        };
        onAddShape(rectShape);
        onToolChange('select');
      }
    } else if (drag.type === 'draw-circle') {
      if (drag.radius >= 0.15) {
        const count = shapes.filter((s) => s.operation === drag.operation).length;
        const circleShape: CircleShape = {
          id: makeId(drag.operation === 'add' ? 'circle' : 'pillar'),
          label:
            drag.operation === 'add'
              ? `Circular Zone ${count + 1}`
              : `Column Cutout ${count + 1}`,
          kind: 'circle',
          operation: drag.operation,
          cx: roundTo(drag.center.x, 3),
          cy: roundTo(drag.center.y, 3),
          radius: roundTo(drag.radius, 3),
        };
        onAddShape(circleShape);
        onToolChange('select');
      }
    } else if (
      (drag.type === 'move-shape' ||
        drag.type === 'drag-vertex' ||
        drag.type === 'drag-rect-corner' ||
        drag.type === 'drag-circle-radius') &&
      drag.moved
    ) {
      onShapesCommit(shapes, drag.initialShapes);
    }

    setDrag(null);
  };

  // Screen-consistent pixel-to-world scale helper (so handles & labels look crisp at any zoom)
  const px = 1 / camera.zoom;

  const viewW = viewport.width / camera.zoom;
  const viewH = viewport.height / camera.zoom;

  // Grid bounds in world meters
  const minorStep = gridSize === 1 ? 0.5 : 0.25;
  const gxStart = Math.floor(camera.x / minorStep) * minorStep;
  const gxEnd = camera.x + viewW + minorStep;
  const gyStart = Math.floor(camera.y / minorStep) * minorStep;
  const gyEnd = camera.y + viewH + minorStep;

  const gridLines: { pos: number; axis: 'x' | 'y'; major: boolean; origin: boolean }[] = [];
  for (let x = gxStart; x <= gxEnd; x = roundTo(x + minorStep, 3)) {
    const isOrigin = Math.abs(x) < 1e-4;
    const isMajor = Math.abs(x % gridSize) < 1e-4 || Math.abs((x % gridSize) - gridSize) < 1e-4;
    gridLines.push({ pos: x, axis: 'x', major: isMajor, origin: isOrigin });
  }
  for (let y = gyStart; y <= gyEnd; y = roundTo(y + minorStep, 3)) {
    const isOrigin = Math.abs(y) < 1e-4;
    const isMajor = Math.abs(y % gridSize) < 1e-4 || Math.abs((y % gridSize) - gridSize) < 1e-4;
    gridLines.push({ pos: y, axis: 'y', major: isMajor, origin: isOrigin });
  }

  // Render 'add' shapes underneath 'subtract' cutouts so holes are always visible & clickable
  const orderedShapes = [
    ...shapes.filter((s) => s.operation === 'add'),
    ...shapes.filter((s) => s.operation === 'subtract'),
  ];

  // Cursor style reflects active tool / drag state
  const cursorClass =
    drag?.type === 'pan'
      ? 'cursor-grabbing'
      : spacePressed || activeTool === 'pan'
        ? 'cursor-grab'
        : activeTool === 'select'
          ? 'cursor-default'
          : 'cursor-crosshair';

  const toolHint = (() => {
    if (spacePressed || activeTool === 'pan') return 'Drag anywhere to pan the blueprint';
    switch (activeTool) {
      case 'select':
        return 'Click shape to edit · Drag vertices/handles · Double-click vertex to remove';
      case 'polygon':
        return draftPolygon.length === 0
          ? 'Click grid to place first polygon corner'
          : `${draftPolygon.length} pts · Click start dot or press Enter to close · Backspace undoes`;
      case 'cutout-polygon':
        return draftPolygon.length === 0
          ? 'Click grid to outline non-floored cutout polygon'
          : `${draftPolygon.length} pts · Click start dot or press Enter to close cutout`;
      case 'rectangle':
        return 'Click and drag to draw a rectangular floor zone';
      case 'cutout-rect':
        return 'Click and drag to carve out a rectangular cutout (closet, island, stairwell)';
      case 'circle':
        return 'Click center and drag outward to draw a circular bay or round room';
      case 'cutout-circle':
        return 'Click center and drag outward to place a circular pillar/column cutout';
    }
  })();

  const renderEdgeLabel = (p1: Point, p2: Point, key: string, color = '#0f172a') => {
    if (!showDimensions) return null;
    const len = distance(p1, p2);
    if (len * camera.zoom < 38) return null; // skip tiny unreadable labels
    const mid = midpoint(p1, p2);
    const label = `${len.toFixed(2)}m`;
    const pillW = (label.length * 6.4 + 10) * px;
    const pillH = 18 * px;

    return (
      <g key={key} pointerEvents="none">
        <rect
          x={mid.x - pillW / 2}
          y={mid.y - pillH / 2}
          width={pillW}
          height={pillH}
          rx={4 * px}
          fill="rgba(255,255,255,0.92)"
          stroke="rgba(148,163,184,0.5)"
          strokeWidth={1 * px}
        />
        <text
          x={mid.x}
          y={mid.y + 4 * px}
          textAnchor="middle"
          fontSize={10.5 * px}
          fontFamily="JetBrains Mono, monospace"
          fontWeight={600}
          fill={color}
        >
          {label}
        </text>
      </g>
    );
  };

  return (
    <div
      ref={containerRef}
      className="relative flex-1 min-w-0 h-full overflow-hidden bg-[#f8f6f1] select-none"
    >
      <svg
        ref={svgRef}
        id="floor-plan-svg"
        viewBox={`${camera.x} ${camera.y} ${viewW} ${viewH}`}
        className={`w-full h-full touch-none block ${cursorClass}`}
        onWheel={handleWheel}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => {
          if (
            (activeTool === 'polygon' || activeTool === 'cutout-polygon') &&
            draftPolygon.length >= 3
          ) {
            finalizeDraftPolygon();
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <defs>
          {/* Architectural 45° diagonal red hatch for cutout/hole zones */}
          <pattern
            id="cutout-hatch"
            patternUnits="userSpaceOnUse"
            width={10 * px}
            height={10 * px}
            patternTransform="rotate(45)"
          >
            <rect width={10 * px} height={10 * px} fill="rgba(185, 28, 28, 0.08)" />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2={10 * px}
              stroke="rgba(185, 28, 28, 0.32)"
              strokeWidth={1.6 * px}
            />
          </pattern>

          {/* Subtle cross-hatch warning pattern when a polygon self-intersects */}
          <pattern
            id="warning-hatch"
            patternUnits="userSpaceOnUse"
            width={12 * px}
            height={12 * px}
            patternTransform="rotate(-45)"
          >
            <rect width={12 * px} height={12 * px} fill="rgba(217, 119, 6, 0.14)" />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2={12 * px}
              stroke="rgba(217, 119, 6, 0.45)"
              strokeWidth={1.8 * px}
            />
          </pattern>
        </defs>

        {/* Metric Drafting Grid */}
        <g pointerEvents="none">
          {gridLines.map((line, i) => {
            const stroke = line.origin
              ? '#c5bdb0'
              : line.major
                ? '#e0dad0'
                : '#ece8e0';
            const strokeWidth = line.origin ? 1.4 * px : line.major ? 1 * px : 0.7 * px;
            if (line.axis === 'x') {
              return (
                <line
                  key={`gx-${i}`}
                  x1={line.pos}
                  y1={camera.y}
                  x2={line.pos}
                  y2={camera.y + viewH}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                />
              );
            }
            return (
              <line
                key={`gy-${i}`}
                x1={camera.x}
                y1={line.pos}
                x2={camera.x + viewW}
                y2={line.pos}
                stroke={stroke}
                strokeWidth={strokeWidth}
              />
            );
          })}

          {/* Axis meter markers along top & left viewport edges */}
          {gridLines
            .filter((l) => l.axis === 'x' && l.major && Math.round(l.pos * 100) % (gridSize === 1 ? 100 : 100) === 0)
            .map((l) => (
              <text
                key={`tx-${l.pos}`}
                x={l.pos + 3 * px}
                y={camera.y + 13 * px}
                fontSize={9.5 * px}
                fontFamily="JetBrains Mono, monospace"
                fill="#94a3b8"
              >
                {l.pos}m
              </text>
            ))}
          {gridLines
            .filter((l) => l.axis === 'y' && l.major && Math.round(l.pos * 100) % (gridSize === 1 ? 100 : 100) === 0)
            .map((l) => (
              <text
                key={`ty-${l.pos}`}
                x={camera.x + 5 * px}
                y={l.pos - 3 * px}
                fontSize={9.5 * px}
                fontFamily="JetBrains Mono, monospace"
                fill="#94a3b8"
              >
                {l.pos}m
              </text>
            ))}
        </g>

        {/* Saved Floor Shapes (Added zones first, then cutouts on top) */}
        {orderedShapes.map((shape) => {
          const metrics = computeShapeMetrics(shape);
          const isSelected = shape.id === selectedShapeId;
          const isAdd = shape.operation === 'add';

          const fill = metrics.isSelfIntersecting
            ? 'url(#warning-hatch)'
            : isAdd
              ? isSelected
                ? 'rgba(15, 92, 92, 0.22)'
                : 'rgba(15, 92, 92, 0.14)'
              : 'url(#cutout-hatch)';

          const stroke = metrics.isSelfIntersecting
            ? '#d97706'
            : isSelected
              ? '#b45309'
              : isAdd
                ? '#0f5c5c'
                : '#b91c1c';

          const strokeWidth = (isSelected ? 2.4 : 1.75) * px;
          const dashArray = isAdd ? undefined : `${6 * px} ${4 * px}`;

          if (shape.kind === 'circle') {
            const rimHandlePos = { x: shape.cx + shape.radius, y: shape.cy };
            const isSmallCircle = shape.radius * camera.zoom < 56;
            // Offset label rightwards if circle sits directly on another shape's vertical edge
            const labelOffsetX = !isSmallCircle && isAdd ? shape.radius * 0.3 : 0;
            const haloStyle: React.CSSProperties = {
              paintOrder: 'stroke fill',
              stroke: 'rgba(255,255,255,0.94)',
              strokeWidth: `${3.5 * px}px`,
              strokeLinejoin: 'round',
            };
            const nameY = isSmallCircle
              ? shape.cy - shape.radius - 19 * px
              : shape.cy + shape.radius * 0.34;
            const areaY = isSmallCircle
              ? shape.cy - shape.radius - 6 * px
              : nameY + 13 * px;
            const rPillY = isSmallCircle
              ? shape.cy + shape.radius + 11 * px
              : shape.cy - 12 * px;
            const rPillX = isSmallCircle ? shape.cx : shape.cx + shape.radius * 0.5;

            return (
              <g key={shape.id}>
                <circle
                  cx={shape.cx}
                  cy={shape.cy}
                  r={shape.radius}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  strokeDasharray={dashArray}
                  className={activeTool === 'select' ? 'cursor-move' : undefined}
                  onPointerDown={(e) => handleShapePointerDown(e, shape)}
                />

                {/* Dashed radius line + radius label */}
                {showDimensions && (
                  <g pointerEvents="none">
                    <line
                      x1={shape.cx}
                      y1={shape.cy}
                      x2={rimHandlePos.x}
                      y2={rimHandlePos.y}
                      stroke={stroke}
                      strokeWidth={1.2 * px}
                      strokeDasharray={`${4 * px} ${3 * px}`}
                    />
                    <rect
                      x={rPillX - 27 * px}
                      y={rPillY - 8 * px}
                      width={54 * px}
                      height={16 * px}
                      rx={4 * px}
                      fill="rgba(255,255,255,0.95)"
                      stroke="rgba(148,163,184,0.5)"
                      strokeWidth={0.9 * px}
                    />
                    <text
                      x={rPillX}
                      y={rPillY + 3.5 * px}
                      textAnchor="middle"
                      fontSize={9.5 * px}
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight={600}
                      fill={stroke}
                    >
                      r={shape.radius.toFixed(2)}m
                    </text>
                  </g>
                )}

                {/* Shape name & area badge with collision-safe placement */}
                <g pointerEvents="none">
                  <text
                    x={shape.cx + labelOffsetX}
                    y={nameY}
                    textAnchor="middle"
                    fontSize={10.5 * px}
                    fontWeight={700}
                    fill={stroke}
                    style={haloStyle}
                  >
                    {shape.label}
                  </text>
                  <text
                    x={shape.cx + labelOffsetX}
                    y={areaY}
                    textAnchor="middle"
                    fontSize={10 * px}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight={600}
                    fill="#1e293b"
                    style={haloStyle}
                  >
                    {isAdd ? '+' : '−'}
                    {formatArea(metrics.rawAreaM2, areaUnit)}
                  </text>
                </g>

                {/* Edit handles when selected in Select mode */}
                {isSelected && activeTool === 'select' && (
                  <g>
                    {/* Center dot */}
                    <circle
                      cx={shape.cx}
                      cy={shape.cy}
                      r={5 * px}
                      fill="#ffffff"
                      stroke="#b45309"
                      strokeWidth={2 * px}
                      className="cursor-move"
                      onPointerDown={(e) => handleShapePointerDown(e, shape)}
                    />
                    {/* Radius drag handle on right rim */}
                    <circle
                      cx={rimHandlePos.x}
                      cy={rimHandlePos.y}
                      r={6.5 * px}
                      fill="#d97706"
                      stroke="#ffffff"
                      strokeWidth={2 * px}
                      className="cursor-ew-resize"
                      onPointerDown={(e) => handleCircleRadiusPointerDown(e, shape)}
                    />
                  </g>
                )}
              </g>
            );
          }

          // Polygon or Rectangle share identical polygon rendering
          const pts = shape.kind === 'rectangle' ? rectangleToPoints(shape) : shape.points;
          const ptsAttr = pts.map((p) => `${p.x},${p.y}`).join(' ');
          const haloStyle: React.CSSProperties = {
            paintOrder: 'stroke fill',
            stroke: 'rgba(255,255,255,0.94)',
            strokeWidth: `${3.8 * px}px`,
            strokeLinejoin: 'round',
          };

          // Lift added room label toward top-interior if a cutout sits close to its centroid
          const hasCenterCutout =
            isAdd &&
            shapes.some((other) => {
              if (other.operation !== 'subtract') return false;
              const om = computeShapeMetrics(other);
              return distance(om.center, metrics.center) < Math.max(1.6, (om.bounds.maxY - om.bounds.minY) * 0.75);
            });
          const labelY = hasCenterCutout
            ? Math.min(metrics.center.y, metrics.bounds.minY + Math.max(0.58, (metrics.bounds.maxY - metrics.bounds.minY) * 0.16))
            : metrics.center.y;

          return (
            <g key={shape.id}>
              <polygon
                points={ptsAttr}
                fill={fill}
                stroke={stroke}
                strokeWidth={strokeWidth}
                strokeDasharray={dashArray}
                strokeLinejoin="round"
                className={activeTool === 'select' ? 'cursor-move' : undefined}
                onPointerDown={(e) => handleShapePointerDown(e, shape)}
              />

              {/* Edge dimension labels */}
              {pts.map((p1, idx) =>
                renderEdgeLabel(
                  p1,
                  pts[(idx + 1) % pts.length],
                  `${shape.id}-e-${idx}`,
                  stroke
                )
              )}

              {/* Center label + area readout (lifted when a cutout overlaps center) */}
              <g pointerEvents="none">
                <text
                  x={metrics.center.x}
                  y={labelY - 4 * px}
                  textAnchor="middle"
                  fontSize={12 * px}
                  fontWeight={700}
                  fill={stroke}
                  style={haloStyle}
                >
                  {shape.label}
                </text>
                <text
                  x={metrics.center.x}
                  y={labelY + 12 * px}
                  textAnchor="middle"
                  fontSize={11 * px}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight={600}
                  fill="#0f172a"
                  style={haloStyle}
                >
                  {isAdd ? '' : '−'}
                  {formatArea(metrics.rawAreaM2, areaUnit)}
                </text>
                {metrics.isSelfIntersecting && (
                  <text
                    x={metrics.center.x}
                    y={labelY + 26 * px}
                    textAnchor="middle"
                    fontSize={10 * px}
                    fontWeight={700}
                    fill="#b45309"
                    style={haloStyle}
                  >
                    ⚠ Self-intersecting edges
                  </text>
                )}
              </g>

              {/* Selected Polygon edit handles: draggable vertices + mid-edge "+" insert buttons */}
              {isSelected && activeTool === 'select' && shape.kind === 'polygon' && (
                <g>
                  {/* Mid-edge insert vertex buttons */}
                  {shape.points.map((p1, idx) => {
                    const p2 = shape.points[(idx + 1) % shape.points.length];
                    if (distance(p1, p2) * camera.zoom < 60) return null;
                    const mid = midpoint(p1, p2);
                    return (
                      <g
                        key={`${shape.id}-mid-${idx}`}
                        className="cursor-pointer opacity-75 hover:opacity-100"
                        onPointerDown={(e) => handleInsertVertex(e, shape, idx)}
                      >
                        <circle
                          cx={mid.x}
                          cy={mid.y}
                          r={7 * px}
                          fill="#ffffff"
                          stroke="#0f5c5c"
                          strokeWidth={1.5 * px}
                        />
                        <text
                          x={mid.x}
                          y={mid.y + 3.5 * px}
                          textAnchor="middle"
                          fontSize={11 * px}
                          fontWeight={700}
                          fill="#0f5c5c"
                        >
                          +
                        </text>
                      </g>
                    );
                  })}

                  {/* Draggable vertex handles */}
                  {shape.points.map((pt, idx) => (
                    <circle
                      key={`${shape.id}-v-${idx}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={6 * px}
                      fill="#ffffff"
                      stroke="#b45309"
                      strokeWidth={2.2 * px}
                      className="cursor-grab active:cursor-grabbing"
                      onPointerDown={(e) => handleVertexPointerDown(e, shape, idx)}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        handleDeleteVertex(shape, idx);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleDeleteVertex(shape, idx);
                      }}
                    >
                      <title>Drag to move · Double-click or right-click to delete vertex</title>
                    </circle>
                  ))}
                </g>
              )}

              {/* Selected Rectangle corner resize handles */}
              {isSelected && activeTool === 'select' && shape.kind === 'rectangle' && (
                <g>
                  {pts.map((pt, idx) => (
                    <rect
                      key={`${shape.id}-c-${idx}`}
                      x={pt.x - 5.5 * px}
                      y={pt.y - 5.5 * px}
                      width={11 * px}
                      height={11 * px}
                      rx={2 * px}
                      fill="#ffffff"
                      stroke="#b45309"
                      strokeWidth={2.2 * px}
                      className={idx % 2 === 0 ? 'cursor-nwse-resize' : 'cursor-nesw-resize'}
                      onPointerDown={(e) =>
                        handleRectCornerPointerDown(e, shape, idx as 0 | 1 | 2 | 3)
                      }
                    />
                  ))}
                </g>
              )}
            </g>
          );
        })}

        {/* Active Draft Rectangle Preview */}
        {drag?.type === 'draw-rect' && (() => {
          const x = Math.min(drag.startWorld.x, drag.currentWorld.x);
          const y = Math.min(drag.startWorld.y, drag.currentWorld.y);
          const w = Math.abs(drag.currentWorld.x - drag.startWorld.x);
          const h = Math.abs(drag.currentWorld.y - drag.startWorld.y);
          const isAdd = drag.operation === 'add';
          const color = isAdd ? '#0f5c5c' : '#b91c1c';
          return (
            <g pointerEvents="none">
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                fill={isAdd ? 'rgba(15,92,92,0.16)' : 'rgba(185,28,28,0.12)'}
                stroke={color}
                strokeWidth={2 * px}
                strokeDasharray={`${5 * px} ${3 * px}`}
              />
              {w > 0.05 && h > 0.05 && (
                <text
                  x={x + w / 2}
                  y={y + h / 2 + 4 * px}
                  textAnchor="middle"
                  fontSize={12 * px}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight={700}
                  fill={color}
                >
                  {w.toFixed(2)}m × {h.toFixed(2)}m ({formatArea(w * h, areaUnit)})
                </text>
              )}
            </g>
          );
        })()}

        {/* Active Draft Circle Preview */}
        {drag?.type === 'draw-circle' && (() => {
          const isAdd = drag.operation === 'add';
          const color = isAdd ? '#0f5c5c' : '#b91c1c';
          return (
            <g pointerEvents="none">
              <circle
                cx={drag.center.x}
                cy={drag.center.y}
                r={drag.radius}
                fill={isAdd ? 'rgba(15,92,92,0.16)' : 'rgba(185,28,28,0.12)'}
                stroke={color}
                strokeWidth={2 * px}
                strokeDasharray={`${5 * px} ${3 * px}`}
              />
              <line
                x1={drag.center.x}
                y1={drag.center.y}
                x2={snappedCursor.x}
                y2={snappedCursor.y}
                stroke={color}
                strokeWidth={1.4 * px}
              />
              {drag.radius > 0.05 && (
                <text
                  x={drag.center.x}
                  y={drag.center.y - 8 * px}
                  textAnchor="middle"
                  fontSize={11.5 * px}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight={700}
                  fill={color}
                >
                  r = {drag.radius.toFixed(2)}m ({formatArea(Math.PI * drag.radius * drag.radius, areaUnit)})
                </text>
              )}
            </g>
          );
        })()}

        {/* Active Draft Polygon Preview */}
        {(activeTool === 'polygon' || activeTool === 'cutout-polygon') &&
          draftPolygon.length > 0 && (() => {
            const isAdd = activeTool === 'polygon';
            const color = isAdd ? '#0f5c5c' : '#b91c1c';
            const polyPath = [...draftPolygon, snappedCursor]
              .map((p) => `${p.x},${p.y}`)
              .join(' ');
            const last = draftPolygon[draftPolygon.length - 1];
            return (
              <g pointerEvents="none">
                {draftPolygon.length >= 2 && (
                  <polygon
                    points={polyPath}
                    fill={isAdd ? 'rgba(15,92,92,0.12)' : 'rgba(185,28,28,0.10)'}
                    stroke="none"
                  />
                )}
                <polyline
                  points={draftPolygon.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="none"
                  stroke={color}
                  strokeWidth={2.2 * px}
                  strokeLinejoin="round"
                />
                <line
                  x1={last.x}
                  y1={last.y}
                  x2={snappedCursor.x}
                  y2={snappedCursor.y}
                  stroke={color}
                  strokeWidth={1.7 * px}
                  strokeDasharray={`${5 * px} ${4 * px}`}
                />
                {renderEdgeLabel(last, snappedCursor, 'draft-edge', color)}
                {draftPolygon.map((pt, idx) => (
                  <circle
                    key={`draft-v-${idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={(idx === 0 && hoverCloseFirstVertex ? 8.5 : 5) * px}
                    fill={idx === 0 && hoverCloseFirstVertex ? '#f59e0b' : '#ffffff'}
                    stroke={idx === 0 && hoverCloseFirstVertex ? '#b45309' : color}
                    strokeWidth={2 * px}
                  />
                ))}
              </g>
            );
          })()}

        {/* Live snapped crosshair cursor dot for drawing tools */}
        {activeTool !== 'select' && activeTool !== 'pan' && !spacePressed && (
          <circle
            cx={snappedCursor.x}
            cy={snappedCursor.y}
            r={3.5 * px}
            fill={activeTool.startsWith('cutout') ? '#b91c1c' : '#0f5c5c'}
            pointerEvents="none"
          />
        )}
      </svg>

      {/* Floating Finish/Cancel bar while drawing a polygon */}
      {(activeTool === 'polygon' || activeTool === 'cutout-polygon') &&
        draftPolygon.length > 0 && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-white/95 backdrop-blur border border-stone-200 shadow-lg rounded-full px-3.5 py-1.5 z-10">
            <span className="text-xs font-medium text-slate-700 tabular-nums">
              {draftPolygon.length} {draftPolygon.length === 1 ? 'vertex' : 'vertices'} placed
            </span>
            <button
              type="button"
              disabled={draftPolygon.length < 3}
              onClick={finalizeDraftPolygon}
              className="inline-flex items-center gap-1 rounded-full bg-pine-800 px-3 py-1 text-xs font-semibold text-white hover:bg-pine-900 disabled:opacity-40 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Close Shape
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftPolygon([]);
                setHoverCloseFirstVertex(false);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-stone-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
          </div>
        )}

      {/* Subtle Bottom Drafting HUD & Legend (never overlap) */}
      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
        <div className="bg-white/92 backdrop-blur border border-stone-200/90 shadow-sm rounded-lg px-2.5 py-1 flex items-center gap-2.5 text-[10.5px] text-slate-600 min-w-0">
          <span className="font-mono tabular-nums font-medium text-slate-800 shrink-0">
            X {snapStep > 0 ? snappedCursor.x.toFixed(2) : cursorWorld.x.toFixed(2)}m · Y{' '}
            {snapStep > 0 ? snappedCursor.y.toFixed(2) : cursorWorld.y.toFixed(2)}m
          </span>
          <span className="h-3 w-px bg-stone-200 shrink-0" />
          <span className="font-mono tabular-nums shrink-0">
            {Math.round(camera.zoom)} px/m
          </span>
          <span className="h-3 w-px bg-stone-200 hidden xl:inline-block shrink-0" />
          <span className="hidden xl:inline-block text-slate-500 truncate">
            {toolHint}
          </span>
        </div>

        <div className="hidden sm:flex items-center gap-3 shrink-0 bg-white/92 backdrop-blur border border-stone-200/90 shadow-sm rounded-lg px-2.5 py-1 text-[10.5px] text-slate-600">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-sm bg-pine-800/20 border border-pine-800" />
            Floor Area (+)
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-sm bg-red-600/15 border border-dashed border-red-700" />
            Cutout (−)
          </span>
        </div>
      </div>
    </div>
  );
};

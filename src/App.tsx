/**
 * Root Application Component — DrukFloor Studio.
 *
 * Manages:
 * - Multi-project workspace persisted automatically in localStorage
 * - Active drafting tool, metric grid size, snap step, and camera pan/zoom
 * - Undo/Redo history stack for shape edits (capped at 50 entries)
 * - Real-time quote calculations via `calculateQuote()`
 * - Keyboard shortcuts for fast CAD-style workflow
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FloorCanvas, type CameraState } from './components/FloorCanvas';
import { HeaderBar } from './components/HeaderBar';
import { InspectorBar } from './components/InspectorBar';
import { PricingPanel } from './components/PricingPanel';
import { QuotePrintView } from './components/QuotePrintView';
import { SelfCheckModal } from './components/SelfCheckModal';
import { Toolbar } from './components/Toolbar';
import { translateShape } from './lib/geometry';
import {
  DEFAULT_PRICING,
  createDefaultMeta,
  makeId,
} from './lib/presets';
import { calculateQuote, runGeometrySelfChecks } from './lib/pricing';
import { loadWorkspace, saveWorkspace } from './lib/storage';
import type {
  EditorTool,
  FloorPlanProject,
  FloorShape,
  PricingSettings,
  QuoteMeta,
} from './types/floorPlan';

const MAX_HISTORY = 50;

export function App() {
  // Hydrate workspace from localStorage once on mount
  const initialWorkspace = useMemo(() => loadWorkspace(), []);
  const [projects, setProjects] = useState<FloorPlanProject[]>(initialWorkspace.projects);
  const [activeProjectId, setActiveProjectId] = useState<string>(
    initialWorkspace.activeProjectId
  );

  // Undo / Redo stacks storing deep shape snapshots
  const [past, setPast] = useState<FloorShape[][]>([]);
  const [future, setFuture] = useState<FloorShape[][]>([]);

  // Editor interaction state
  const [activeTool, setActiveTool] = useState<EditorTool>('select');
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);
  const [gridSize, setGridSize] = useState<0.5 | 1>(1);
  const [snapStep, setSnapStep] = useState<number>(0.25);
  const [showDimensions, setShowDimensions] = useState<boolean>(true);
  const [camera, setCamera] = useState<CameraState>({ x: -0.5, y: -0.5, zoom: 72 });

  // Modals
  const [printOpen, setPrintOpen] = useState(false);
  const [selfCheckOpen, setSelfCheckOpen] = useState(false);

  // Ref holding the latest fitToScreen callback exposed by FloorCanvas
  const fitFnRef = useRef<() => void>(() => {});
  const registerFitFn = useCallback((fn: () => void) => {
    fitFnRef.current = fn;
  }, []);

  // Derive the active project safely
  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId]
  );

  // Auto-save whenever projects or activeProjectId changes
  useEffect(() => {
    saveWorkspace(projects, activeProjectId);
  }, [projects, activeProjectId]);

  // Real-time quote calculation & built-in self-check verification
  const breakdown = useMemo(
    () => calculateQuote(activeProject.shapes, activeProject.pricing),
    [activeProject.shapes, activeProject.pricing]
  );
  const selfCheckResults = useMemo(() => runGeometrySelfChecks(), []);
  const allChecksPassed = selfCheckResults.every((r) => r.passed);

  const selectedShape = useMemo(
    () => activeProject.shapes.find((s) => s.id === selectedShapeId) ?? null,
    [activeProject.shapes, selectedShapeId]
  );

  // Helper to update the active project immutably
  const patchActiveProject = useCallback(
    (updater: (proj: FloorPlanProject) => FloorPlanProject) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProject.id
            ? { ...updater(p), updatedAt: new Date().toISOString() }
            : p
        )
      );
    },
    [activeProject.id]
  );

  // Live drag preview update (does not push to undo stack until pointerUp)
  const handleShapesPreview = useCallback(
    (nextShapes: FloorShape[]) => {
      patchActiveProject((p) => ({ ...p, shapes: nextShapes }));
    },
    [patchActiveProject]
  );

  // Commit shape changes with one clean Undo entry
  const handleShapesCommit = useCallback(
    (nextShapes: FloorShape[], previousShapes?: FloorShape[]) => {
      const snapshot = previousShapes ?? activeProject.shapes;
      setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), snapshot]);
      setFuture([]);
      patchActiveProject((p) => ({ ...p, shapes: nextShapes }));
    },
    [activeProject.shapes, patchActiveProject]
  );

  const handleAddShape = useCallback(
    (shape: FloorShape) => {
      handleShapesCommit([...activeProject.shapes, shape]);
      setSelectedShapeId(shape.id);
    },
    [activeProject.shapes, handleShapesCommit]
  );

  const handleUpdateShape = useCallback(
    (updated: FloorShape) => {
      const nextShapes = activeProject.shapes.map((s) =>
        s.id === updated.id ? updated : s
      );
      handleShapesCommit(nextShapes);
    },
    [activeProject.shapes, handleShapesCommit]
  );

  const handleDuplicateShape = useCallback(
    (id: string) => {
      const target = activeProject.shapes.find((s) => s.id === id);
      if (!target) return;
      const copy = {
        ...translateShape(target, 0.5, 0.5),
        id: makeId(target.kind),
        label: `${target.label} Copy`,
      };
      handleShapesCommit([...activeProject.shapes, copy]);
      setSelectedShapeId(copy.id);
    },
    [activeProject.shapes, handleShapesCommit]
  );

  const handleDeleteShape = useCallback(
    (id: string) => {
      const nextShapes = activeProject.shapes.filter((s) => s.id !== id);
      handleShapesCommit(nextShapes);
      if (selectedShapeId === id) setSelectedShapeId(null);
    },
    [activeProject.shapes, handleShapesCommit, selectedShapeId]
  );

  const handleClearAll = useCallback(() => {
    if (activeProject.shapes.length === 0) return;
    handleShapesCommit([]);
    setSelectedShapeId(null);
  }, [activeProject.shapes.length, handleShapesCommit]);

  const handleUndo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setFuture((prevFuture) => [activeProject.shapes, ...prevFuture.slice(0, MAX_HISTORY - 1)]);
      patchActiveProject((p) => ({ ...p, shapes: previous }));
      return prevPast.slice(0, -1);
    });
  }, [activeProject.shapes, patchActiveProject]);

  const handleRedo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0];
      setPast((prevPast) => [...prevPast.slice(-(MAX_HISTORY - 1)), activeProject.shapes]);
      patchActiveProject((p) => ({ ...p, shapes: next }));
      return prevFuture.slice(1);
    });
  }, [activeProject.shapes, patchActiveProject]);

  // Project management handlers
  const handleSelectProject = (id: string) => {
    setActiveProjectId(id);
    setSelectedShapeId(null);
    setPast([]);
    setFuture([]);
    setTimeout(() => fitFnRef.current(), 30);
  };

  const handleCreateProject = () => {
    const newId = makeId('proj');
    const newProject: FloorPlanProject = {
      id: newId,
      name: `New Floor Plan ${projects.length + 1}`,
      updatedAt: new Date().toISOString(),
      shapes: [],
      pricing: {
        ...DEFAULT_PRICING,
        exchangeRates: { ...DEFAULT_PRICING.exchangeRates },
      },
      meta: createDefaultMeta(`DF-${new Date().getFullYear()}-${String(projects.length + 101).padStart(4, '0')}`),
    };
    setProjects((prev) => [newProject, ...prev]);
    setActiveProjectId(newId);
    setSelectedShapeId(null);
    setPast([]);
    setFuture([]);
    setActiveTool('polygon');
  };

  const handleDeleteProject = (id: string) => {
    if (projects.length <= 1) return;
    const remaining = projects.filter((p) => p.id !== id);
    setProjects(remaining);
    if (activeProjectId === id) {
      setActiveProjectId(remaining[0].id);
      setSelectedShapeId(null);
      setPast([]);
      setFuture([]);
    }
  };

  const handleLoadPreset = (shapes: FloorShape[], presetName: string) => {
    const cloned: FloorShape[] = JSON.parse(JSON.stringify(shapes));
    handleShapesCommit(cloned);
    setSelectedShapeId(null);
    patchActiveProject((p) => ({ ...p, name: presetName }));
    setTimeout(() => fitFnRef.current(), 30);
  };

  const handlePricingChange = useCallback(
    (pricing: PricingSettings) => {
      patchActiveProject((p) => ({ ...p, pricing }));
    },
    [patchActiveProject]
  );

  const handleMetaChange = useCallback(
    (meta: QuoteMeta) => {
      patchActiveProject((p) => ({ ...p, meta }));
    },
    [patchActiveProject]
  );

  // Zoom controls centered smoothly on current view
  const handleZoomBy = (factor: number) => {
    setCamera((prev) => {
      const nextZoom = Math.max(18, Math.min(260, prev.zoom * factor));
      return { ...prev, zoom: nextZoom };
    });
  };

  // Global keyboard shortcuts (Undo/Redo, Delete shape, Quick Tools)
  useEffect(() => {
    const isInput = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (printOpen || selfCheckOpen) {
        if (e.key === 'Escape') {
          setPrintOpen(false);
          setSelfCheckOpen(false);
        }
        return;
      }
      if (isInput(e.target)) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedShapeId) {
        e.preventDefault();
        handleDeleteShape(selectedShapeId);
      } else if (!mod && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'v') setActiveTool('select');
        else if (lower === 'p') setActiveTool('polygon');
        else if (lower === 'r') setActiveTool('rectangle');
        else if (lower === 'c') setActiveTool('circle');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDeleteShape, handleRedo, handleUndo, printOpen, selectedShapeId, selfCheckOpen]);

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#f6f4ef] overflow-x-hidden lg:overflow-hidden">
      {/* Main Interactive Studio Shell (hidden during A4 printing) */}
      <div className="no-print flex-1 flex flex-col min-h-0">
        <HeaderBar
          projects={projects}
          activeProject={activeProject}
          canUndo={past.length > 0}
          canRedo={future.length > 0}
          allChecksPassed={allChecksPassed}
          onSelectProject={handleSelectProject}
          onCreateProject={handleCreateProject}
          onRenameProject={(name) => patchActiveProject((p) => ({ ...p, name }))}
          onDeleteProject={handleDeleteProject}
          onLoadPreset={handleLoadPreset}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onClearAll={handleClearAll}
          onOpenSelfCheck={() => setSelfCheckOpen(true)}
          onOpenPrintView={() => setPrintOpen(true)}
        />

        <div className="flex-1 flex flex-col lg:flex-row min-h-0">
          {/* Left Canvas Region (Toolbar + SVG Editor + Bottom Inspector) */}
          <div className="flex-1 flex flex-col min-w-0 min-h-[520px] lg:min-h-0">
            <div className="flex-1 flex min-h-0">
              <Toolbar
                activeTool={activeTool}
                gridSize={gridSize}
                snapStep={snapStep}
                showDimensions={showDimensions}
                onToolChange={setActiveTool}
                onGridSizeChange={setGridSize}
                onSnapStepChange={setSnapStep}
                onToggleDimensions={() => setShowDimensions((v) => !v)}
                onZoomIn={() => handleZoomBy(1.2)}
                onZoomOut={() => handleZoomBy(1 / 1.2)}
                onFitToScreen={() => fitFnRef.current()}
              />

              <FloorCanvas
                shapes={activeProject.shapes}
                selectedShapeId={selectedShapeId}
                activeTool={activeTool}
                gridSize={gridSize}
                snapStep={snapStep}
                areaUnit={activeProject.pricing.areaUnit}
                camera={camera}
                showDimensions={showDimensions}
                onCameraChange={setCamera}
                onSelectShape={setSelectedShapeId}
                onShapesPreview={handleShapesPreview}
                onShapesCommit={handleShapesCommit}
                onAddShape={handleAddShape}
                onToolChange={setActiveTool}
                onRegisterFitFn={registerFitFn}
              />
            </div>

            <InspectorBar
              shapes={activeProject.shapes}
              selectedShape={selectedShape}
              areaUnit={activeProject.pricing.areaUnit}
              onSelectShape={setSelectedShapeId}
              onUpdateShape={handleUpdateShape}
              onDuplicateShape={handleDuplicateShape}
              onDeleteShape={handleDeleteShape}
            />
          </div>

          {/* Sticky Right-Side Pricing & Quote Summary Panel */}
          <PricingPanel
            pricing={activeProject.pricing}
            breakdown={breakdown}
            onPricingChange={handlePricingChange}
            onOpenPrintView={() => setPrintOpen(true)}
          />
        </div>
      </div>

      {/* Print / Export PDF Quote Modal */}
      {printOpen && (
        <QuotePrintView
          project={activeProject}
          breakdown={breakdown}
          onMetaChange={handleMetaChange}
          onClose={() => setPrintOpen(false)}
        />
      )}

      {/* Geometry Engine Self-Check Modal */}
      {selfCheckOpen && (
        <SelfCheckModal
          results={selfCheckResults}
          onLoadFixture={handleLoadPreset}
          onClose={() => setSelfCheckOpen(false)}
        />
      )}
    </div>
  );
}

export default App;

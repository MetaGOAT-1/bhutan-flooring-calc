/**
 * Contextual Bottom Inspector Strip for the selected shape & quick Shapes Ledger toggle.
 * Lets users rename shapes, toggle Add Area vs Subtract/Cutout (especially handy for
 * circles!), enter exact numeric dimensions (width, height, radius), add a polygon vertex,
 * duplicate, or delete the selected shape.
 */

import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Layers,
  MinusCircle,
  Plus,
  PlusCircle,
  Trash2,
} from 'lucide-react';
import { computeShapeMetrics, formatArea, formatLength, midpoint, roundTo } from '../lib/geometry';
import type { AreaUnit, FloorShape, ShapeOperation } from '../types/floorPlan';

interface InspectorBarProps {
  shapes: FloorShape[];
  selectedShape: FloorShape | null;
  areaUnit: AreaUnit;
  onSelectShape: (id: string) => void;
  onUpdateShape: (shape: FloorShape) => void;
  onDuplicateShape: (id: string) => void;
  onDeleteShape: (id: string) => void;
}

export const InspectorBar: React.FC<InspectorBarProps> = ({
  shapes,
  selectedShape,
  areaUnit,
  onSelectShape,
  onUpdateShape,
  onDuplicateShape,
  onDeleteShape,
}) => {
  const [ledgerOpen, setLedgerOpen] = useState(false);

  const selectedMetrics = selectedShape ? computeShapeMetrics(selectedShape) : null;

  const setOperation = (op: ShapeOperation) => {
    if (!selectedShape) return;
    onUpdateShape({ ...selectedShape, operation: op });
  };

  const addVertexToPolygon = () => {
    if (!selectedShape || selectedShape.kind !== 'polygon') return;
    const pts = selectedShape.points;
    if (pts.length < 2) return;
    const mid = midpoint(pts[0], pts[pts.length - 1]);
    onUpdateShape({
      ...selectedShape,
      points: [...pts, { x: roundTo(mid.x, 3), y: roundTo(mid.y, 3) }],
    });
  };

  return (
    <div className="bg-white border-t border-stone-200/90 z-10 relative">
      {/* Main compact bar */}
      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 min-h-[48px]">
        {selectedShape && selectedMetrics ? (
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Editable shape name */}
            <input
              type="text"
              value={selectedShape.label}
              onChange={(e) => onUpdateShape({ ...selectedShape, label: e.target.value })}
              aria-label="Selected shape name"
              className="w-40 rounded-md border border-stone-200 px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-pine-700"
            />

            {/* Add Area vs Subtract / Cutout toggle */}
            <div className="inline-flex rounded-md border border-stone-200 overflow-hidden text-[11px] font-medium">
              <button
                type="button"
                id="toggle-op-add"
                onClick={() => setOperation('add')}
                className={`inline-flex items-center gap-1 px-2 py-1 cursor-pointer transition-colors ${
                  selectedShape.operation === 'add'
                    ? 'bg-pine-800 text-white'
                    : 'bg-white text-slate-600 hover:bg-stone-50'
                }`}
              >
                <PlusCircle className="w-3 h-3" />
                Add Area
              </button>
              <button
                type="button"
                id="toggle-op-subtract"
                onClick={() => setOperation('subtract')}
                className={`inline-flex items-center gap-1 px-2 py-1 cursor-pointer transition-colors ${
                  selectedShape.operation === 'subtract'
                    ? 'bg-red-700 text-white'
                    : 'bg-white text-slate-600 hover:bg-stone-50'
                }`}
              >
                <MinusCircle className="w-3 h-3" />
                Cutout
              </button>
            </div>

            {/* Shape-specific exact numeric inputs */}
            {selectedShape.kind === 'circle' && (
              <label className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                <span>Radius</span>
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  value={selectedShape.radius}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (!Number.isNaN(val) && val > 0) {
                      onUpdateShape({ ...selectedShape, radius: roundTo(val, 3) });
                    }
                  }}
                  className="w-16 rounded-md border border-stone-200 px-1.5 py-1 text-xs font-mono tabular-nums text-slate-800 focus:outline-none focus:ring-1 focus:ring-pine-700"
                />
                <span className="font-mono text-slate-400">m</span>
              </label>
            )}

            {selectedShape.kind === 'rectangle' && (
              <div className="inline-flex items-center gap-2 text-[11px] text-slate-600">
                <label className="inline-flex items-center gap-1">
                  <span>W</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0.2"
                    value={selectedShape.width}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (!Number.isNaN(val) && val > 0) {
                        onUpdateShape({ ...selectedShape, width: roundTo(val, 3) });
                      }
                    }}
                    className="w-16 rounded-md border border-stone-200 px-1.5 py-1 text-xs font-mono tabular-nums text-slate-800 focus:outline-none focus:ring-1 focus:ring-pine-700"
                  />
                </label>
                <label className="inline-flex items-center gap-1">
                  <span>H</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0.2"
                    value={selectedShape.height}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (!Number.isNaN(val) && val > 0) {
                        onUpdateShape({ ...selectedShape, height: roundTo(val, 3) });
                      }
                    }}
                    className="w-16 rounded-md border border-stone-200 px-1.5 py-1 text-xs font-mono tabular-nums text-slate-800 focus:outline-none focus:ring-1 focus:ring-pine-700"
                  />
                  <span className="font-mono text-slate-400">m</span>
                </label>
              </div>
            )}

            {selectedShape.kind === 'polygon' && (
              <button
                type="button"
                onClick={addVertexToPolygon}
                className="inline-flex items-center gap-1 rounded-md border border-stone-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-stone-50 cursor-pointer"
                title="Add another vertex (or click any mid-edge + handle on the canvas)"
              >
                <Plus className="w-3 h-3" />
                Vertex ({selectedShape.points.length})
              </button>
            )}

            {/* Quick selected shape metrics readout */}
            <div className="hidden lg:flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-600 pl-2 border-l border-stone-200">
              <span>
                Area:{' '}
                <strong
                  className={
                    selectedShape.operation === 'add' ? 'text-pine-900' : 'text-red-700'
                  }
                >
                  {selectedShape.operation === 'add' ? '+' : '−'}
                  {formatArea(selectedMetrics.rawAreaM2, areaUnit)}
                </strong>
              </span>
              <span className="text-stone-300">·</span>
              <span>
                {selectedShape.kind === 'circle' ? 'Circ' : 'Perim'}:{' '}
                <strong className="text-slate-800">
                  {formatLength(selectedMetrics.perimeterM)}
                </strong>
              </span>
            </div>
          </div>
        ) : (
          <div className="text-xs text-slate-500">
            Select any shape on the canvas or in the Shapes Ledger to inspect, resize, or toggle Add/Cutout.
          </div>
        )}

        {/* Right-side actions */}
        <div className="flex items-center gap-1.5 ml-auto">
          {selectedShape && (
            <>
              <button
                type="button"
                onClick={() => onDuplicateShape(selectedShape.id)}
                title="Duplicate selected shape"
                className="inline-flex items-center gap-1 rounded-md border border-stone-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-stone-100 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Copy</span>
              </button>
              <button
                type="button"
                id="delete-selected-btn"
                onClick={() => onDeleteShape(selectedShape.id)}
                title="Delete selected shape (Delete)"
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Delete</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setLedgerOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-stone-100 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            Shapes ({shapes.length})
            {ledgerOpen ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Shapes Ledger drawer */}
      {ledgerOpen && (
        <div className="border-t border-stone-200 bg-[#faf9f6] px-3 py-2 max-h-48 overflow-y-auto studio-scroll">
          {shapes.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              No shapes yet. Pick a tool from the left toolbar or load a preset from the top bar.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
              {shapes.map((shape) => {
                const m = computeShapeMetrics(shape);
                const isSelected = selectedShape?.id === shape.id;
                const isAdd = shape.operation === 'add';
                return (
                  <button
                    key={shape.id}
                    type="button"
                    onClick={() => onSelectShape(shape.id)}
                    className={`text-left rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-saffron-500 bg-amber-50/70'
                        : 'border-stone-200 bg-white hover:border-stone-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 truncate">
                        {shape.label}
                      </div>
                      <div className="text-[10px] text-slate-500 capitalize">
                        {shape.kind} · {isAdd ? 'Add Area' : 'Cutout'}
                        {m.isSelfIntersecting ? ' · ⚠ Self-intersecting' : ''}
                      </div>
                    </div>
                    <div
                      className={`text-[11px] font-mono font-semibold tabular-nums shrink-0 ${
                        isAdd ? 'text-pine-900' : 'text-red-700'
                      }`}
                    >
                      {isAdd ? '+' : '−'}
                      {formatArea(m.rawAreaM2, areaUnit)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

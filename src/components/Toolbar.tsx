/**
 * Compact vertical drafting tool palette for the left side of the 2D floor canvas.
 * Groups navigation, additive floor tools, cutout/subtract tools, grid/snap controls,
 * and zoom actions in a clean architectural toolbar.
 */

import React from 'react';
import {
  Circle,
  Hand,
  Maximize2,
  MousePointer2,
  Pentagon,
  Ruler,
  Scissors,
  Square,
  ZoomIn,
  ZoomOut,
  CircleMinus,
  SquareMinus,
} from 'lucide-react';
import type { EditorTool } from '../types/floorPlan';

interface ToolbarProps {
  activeTool: EditorTool;
  gridSize: 0.5 | 1;
  snapStep: number;
  showDimensions: boolean;
  onToolChange: (tool: EditorTool) => void;
  onGridSizeChange: (size: 0.5 | 1) => void;
  onSnapStepChange: (step: number) => void;
  onToggleDimensions: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitToScreen: () => void;
}

interface ToolButtonDef {
  id: EditorTool;
  label: string;
  shortcut?: string;
  icon: React.FC<{ className?: string }>;
  tone: 'neutral' | 'add' | 'subtract';
}

const TOOL_GROUPS: ToolButtonDef[][] = [
  [
    { id: 'select', label: 'Select / Edit', shortcut: 'V', icon: MousePointer2, tone: 'neutral' },
    { id: 'pan', label: 'Pan Canvas', shortcut: 'Space', icon: Hand, tone: 'neutral' },
  ],
  [
    { id: 'polygon', label: 'Add Polygon', shortcut: 'P', icon: Pentagon, tone: 'add' },
    { id: 'rectangle', label: 'Add Rectangle', shortcut: 'R', icon: Square, tone: 'add' },
    { id: 'circle', label: 'Add Circle', shortcut: 'C', icon: Circle, tone: 'add' },
  ],
  [
    { id: 'cutout-polygon', label: 'Cutout Polygon', icon: Scissors, tone: 'subtract' },
    { id: 'cutout-rect', label: 'Cutout Rect', icon: SquareMinus, tone: 'subtract' },
    { id: 'cutout-circle', label: 'Cutout Pillar', icon: CircleMinus, tone: 'subtract' },
  ],
];

export const Toolbar: React.FC<ToolbarProps> = ({
  activeTool,
  gridSize,
  snapStep,
  showDimensions,
  onToolChange,
  onGridSizeChange,
  onSnapStepChange,
  onToggleDimensions,
  onZoomIn,
  onZoomOut,
  onFitToScreen,
}) => {
  return (
    <aside
      aria-label="Drafting tools"
      className="w-[70px] shrink-0 bg-white border-r border-stone-200/90 flex flex-col items-center py-1.5 gap-1 overflow-y-auto studio-scroll z-10"
    >
      {TOOL_GROUPS.map((group, gIdx) => (
        <div key={gIdx} className="w-full px-1 flex flex-col items-center gap-0.5">
          {gIdx === 1 && (
            <span className="text-[8.5px] font-bold uppercase tracking-wider text-pine-800/75 mt-0.5">
              Add +
            </span>
          )}
          {gIdx === 2 && (
            <span className="text-[8.5px] font-bold uppercase tracking-wider text-red-700/75 mt-0.5">
              Cut −
            </span>
          )}
          {group.map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            const activeClass =
              tool.tone === 'subtract'
                ? 'bg-red-700 text-white shadow-sm'
                : tool.tone === 'add'
                  ? 'bg-pine-800 text-white shadow-sm'
                  : 'bg-slate-900 text-white shadow-sm';
            const idleClass =
              tool.tone === 'subtract'
                ? 'text-red-700 hover:bg-red-50'
                : tool.tone === 'add'
                  ? 'text-pine-900 hover:bg-pine-50'
                  : 'text-slate-700 hover:bg-stone-100';

            return (
              <button
                key={tool.id}
                id={`tool-${tool.id}`}
                type="button"
                title={tool.shortcut ? `${tool.label} (${tool.shortcut})` : tool.label}
                onClick={() => onToolChange(tool.id)}
                className={`w-full rounded-md py-1 px-0.5 flex flex-col items-center gap-0 transition-colors cursor-pointer ${
                  active ? activeClass : idleClass
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="text-[9px] leading-[1.15] font-medium text-center mt-0.5">
                  {tool.label.replace('Add ', '').replace('Cutout ', '').replace(' Canvas', '').replace(' / Edit', '')}
                </span>
              </button>
            );
          })}
          {gIdx < TOOL_GROUPS.length - 1 && <div className="w-9 h-px bg-stone-200 mt-0.5" />}
        </div>
      ))}

      <div className="w-9 h-px bg-stone-200" />

      {/* Metric Grid & Snap Controls */}
      <div className="w-full px-1 flex flex-col gap-1">
        <div className="flex flex-col items-center gap-0.5">
          <span className="text-[8.5px] font-bold uppercase tracking-wider text-slate-400">
            Grid
          </span>
          <div className="grid grid-cols-2 w-full rounded border border-stone-200 overflow-hidden text-[9px] font-mono">
            {([0.5, 1] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onGridSizeChange(sz)}
                className={`py-0.5 cursor-pointer transition-colors ${
                  gridSize === sz
                    ? 'bg-slate-800 text-white font-semibold'
                    : 'bg-white text-slate-600 hover:bg-stone-100'
                }`}
                title={`1 major square = ${sz}m`}
              >
                {sz}m
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col items-center gap-0.5">
          <label
            htmlFor="snap-select"
            className="text-[8.5px] font-bold uppercase tracking-wider text-slate-400"
          >
            Snap
          </label>
          <select
            id="snap-select"
            value={snapStep}
            onChange={(e) => onSnapStepChange(Number(e.target.value))}
            className="w-full rounded border border-stone-200 bg-white px-0.5 py-0.5 text-[9.5px] font-mono text-slate-700 text-center focus:outline-none focus:ring-1 focus:ring-pine-700 cursor-pointer"
          >
            <option value={0}>Off</option>
            <option value={0.1}>0.1m</option>
            <option value={0.25}>0.25m</option>
            <option value={0.5}>0.5m</option>
          </select>
        </div>

        <button
          type="button"
          onClick={onToggleDimensions}
          title="Toggle edge & radius dimension labels"
          className={`w-full rounded py-1 flex items-center justify-center gap-1 text-[9px] font-semibold border cursor-pointer transition-colors ${
            showDimensions
              ? 'border-pine-700/30 bg-pine-50 text-pine-900'
              : 'border-stone-200 bg-white text-slate-500 hover:bg-stone-50'
          }`}
        >
          <Ruler className="w-3 h-3" />
          Dims
        </button>
      </div>

      {/* Zoom & Fit Controls */}
      <div className="mt-auto w-full px-1 flex flex-col gap-1 pt-1.5 border-t border-stone-200">
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={onZoomIn}
            title="Zoom in"
            className="h-6 rounded border border-stone-200 flex items-center justify-center text-slate-700 hover:bg-stone-100 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onZoomOut}
            title="Zoom out"
            className="h-6 rounded border border-stone-200 flex items-center justify-center text-slate-700 hover:bg-stone-100 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
        </div>
        <button
          type="button"
          id="fit-to-screen-btn"
          onClick={onFitToScreen}
          title="Fit all shapes to screen"
          className="w-full py-1 rounded border border-stone-200 flex items-center justify-center gap-1 text-[9.5px] font-semibold text-slate-700 hover:bg-stone-100 cursor-pointer"
        >
          <Maximize2 className="w-3 h-3" />
          Fit
        </button>
      </div>
    </aside>
  );
};

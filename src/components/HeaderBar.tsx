/**
 * Top Header Bar for DrukFloor Studio.
 * Contains brand identity, saved project switcher/creator, quick preset loader,
 * Undo/Redo, Clear All, Self-Check verification badge, and Print/Export trigger.
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  FolderPlus,
  LayoutTemplate,
  Printer,
  Redo2,
  Trash2,
  Undo2,
} from 'lucide-react';
import { SHAPE_PRESETS } from '../lib/presets';
import type { FloorPlanProject, FloorShape } from '../types/floorPlan';

interface HeaderBarProps {
  projects: FloorPlanProject[];
  activeProject: FloorPlanProject;
  canUndo: boolean;
  canRedo: boolean;
  allChecksPassed: boolean;
  onSelectProject: (id: string) => void;
  onCreateProject: () => void;
  onRenameProject: (name: string) => void;
  onDeleteProject: (id: string) => void;
  onLoadPreset: (shapes: FloorShape[], presetName: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearAll: () => void;
  onOpenSelfCheck: () => void;
  onOpenPrintView: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  projects,
  activeProject,
  canUndo,
  canRedo,
  allChecksPassed,
  onSelectProject,
  onCreateProject,
  onRenameProject,
  onDeleteProject,
  onLoadPreset,
  onUndo,
  onRedo,
  onClearAll,
  onOpenSelfCheck,
  onOpenPrintView,
}) => {
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closeOnOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProjectsOpen(false);
        setPresetsOpen(false);
      }
    };
    document.addEventListener('mousedown', closeOnOutside);
    return () => document.removeEventListener('mousedown', closeOnOutside);
  }, []);

  return (
    <header
      ref={menuRef}
      className="h-14 shrink-0 bg-white border-b border-stone-200/90 px-3 sm:px-4 flex items-center justify-between gap-2 z-20"
    >
      {/* Brand + Project Switcher */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-pine-800 flex items-center justify-center text-white shadow-sm">
            <svg viewBox="0 0 24 24" className="w-4.5 h-4.5" fill="none" stroke="currentColor" strokeWidth="2.1">
              <path d="M4 5h16v9h-7v5H4V5z" strokeLinejoin="round" />
              <circle cx="9.5" cy="10" r="1.8" strokeDasharray="2 1.5" />
            </svg>
          </div>
          <div className="hidden sm:block leading-tight">
            <h1 className="text-sm font-bold tracking-tight text-slate-900">
              DrukFloor Studio
            </h1>
            <p className="text-[10px] text-slate-500 font-medium">
              Bhutan Flooring Quote CAD
            </p>
          </div>
        </div>

        <div className="h-6 w-px bg-stone-200 hidden sm:block" />

        {/* Project Name + Dropdown */}
        <div className="relative flex items-center gap-1 min-w-0">
          <input
            type="text"
            value={activeProject.name}
            onChange={(e) => onRenameProject(e.target.value)}
            aria-label="Project name"
            className="w-36 sm:w-52 md:w-60 rounded-md px-2 py-1 text-xs font-semibold text-slate-800 bg-transparent hover:bg-stone-100 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine-700/25 truncate"
          />
          <button
            type="button"
            onClick={() => {
              setProjectsOpen((v) => !v);
              setPresetsOpen(false);
            }}
            title="Switch or create saved project (localStorage)"
            className="p-1.5 rounded-md text-slate-500 hover:bg-stone-100 hover:text-slate-800 cursor-pointer"
          >
            <ChevronDown className="w-4 h-4" />
          </button>

          {projectsOpen && (
            <div className="absolute top-full left-0 mt-1.5 w-72 bg-white border border-stone-200 rounded-xl shadow-xl p-2 z-50">
              <div className="flex items-center justify-between px-2 py-1 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Saved Projects ({projects.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onCreateProject();
                    setProjectsOpen(false);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-pine-800 hover:text-pine-900 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  New
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto studio-scroll space-y-0.5">
                {projects.map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-xs ${
                      p.id === activeProject.id
                        ? 'bg-pine-50 text-pine-900 font-semibold'
                        : 'text-slate-700 hover:bg-stone-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProject(p.id);
                        setProjectsOpen(false);
                      }}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="truncate">{p.name}</div>
                      <div className="text-[10px] text-slate-400 font-normal">
                        {p.shapes.length} shapes · Updated{' '}
                        {new Date(p.updatedAt).toLocaleDateString()}
                      </div>
                    </button>
                    {projects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteProject(p.id)}
                        title="Delete project"
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <p className="mt-2 pt-1.5 border-t border-stone-100 px-2 text-[10px] text-slate-400">
                Auto-saved locally in your browser (localStorage).
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Right-side Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Templates / Presets Dropdown */}
        <div className="relative hidden md:block">
          <button
            type="button"
            onClick={() => {
              setPresetsOpen((v) => !v);
              setProjectsOpen(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-stone-50 cursor-pointer"
          >
            <LayoutTemplate className="w-3.5 h-3.5 text-slate-500" />
            Templates
          </button>

          {presetsOpen && (
            <div className="absolute top-full right-0 mt-1.5 w-72 bg-white border border-stone-200 rounded-xl shadow-xl p-2 z-50">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Load Floor Plan Preset
              </div>
              <div className="space-y-1 mt-0.5">
                {SHAPE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onLoadPreset(preset.shapes, preset.name);
                      setPresetsOpen(false);
                    }}
                    className="w-full text-left rounded-lg px-2.5 py-2 hover:bg-pine-50/70 transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-slate-800">
                      {preset.name}
                    </div>
                    <div className="text-[10.5px] text-slate-500">{preset.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Undo / Redo */}
        <div className="inline-flex items-center rounded-lg border border-stone-200 overflow-hidden bg-white">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo (Ctrl+Z)"
            className="p-1.5 text-slate-700 hover:bg-stone-100 disabled:opacity-30 cursor-pointer disabled:cursor-default"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <span className="w-px h-5 bg-stone-200" />
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
            className="p-1.5 text-slate-700 hover:bg-stone-100 disabled:opacity-30 cursor-pointer disabled:cursor-default"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        {/* Clear All */}
        <button
          type="button"
          onClick={onClearAll}
          title="Clear all shapes"
          className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 hover:border-red-200 hover:bg-red-50 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Clear</span>
        </button>

        {/* Geometry Math Self-Check Badge */}
        <button
          id="self-check-btn"
          type="button"
          onClick={onOpenSelfCheck}
          title="Verify Shoelace, L-shape, and circular cutout formulas"
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
            allChecksPassed
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Math Check</span>
        </button>

        {/* Print / Export PDF Quote */}
        <button
          id="header-print-btn"
          type="button"
          onClick={onOpenPrintView}
          className="inline-flex items-center gap-1.5 rounded-lg bg-pine-800 hover:bg-pine-900 text-white px-3 py-1.5 text-xs font-semibold shadow-sm cursor-pointer transition-colors"
        >
          <Printer className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Export Quote</span>
        </button>
      </div>
    </header>
  );
};

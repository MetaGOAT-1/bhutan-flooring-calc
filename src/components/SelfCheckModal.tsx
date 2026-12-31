/**
 * In-App Geometry Verification Self-Check Modal.
 * Runs the live math assertions (5m×4m rectangle = 20 m², L-shape = 24 m²,
 * 20 m² room − 1m-radius circular cutout = 20 − π m², circumference, negative clamp)
 * and lets users load any test fixture onto the canvas in one click.
 */

import React from 'react';
import { CheckCircle2, Play, X, XCircle } from 'lucide-react';
import { SHAPE_PRESETS } from '../lib/presets';
import type { FloorShape, SelfCheckResult } from '../types/floorPlan';

interface SelfCheckModalProps {
  results: SelfCheckResult[];
  onLoadFixture: (shapes: FloorShape[], name: string) => void;
  onClose: () => void;
}

export const SelfCheckModal: React.FC<SelfCheckModalProps> = ({
  results,
  onLoadFixture,
  onClose,
}) => {
  const passedCount = results.filter((r) => r.passed).length;

  const presetMap: Record<string, string> = {
    'rect-5x4': 'verify-5x4',
    'l-shape': 'verify-l-shape',
    'room-minus-circle': 'verify-20-minus-pi',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Geometry Engine Self-Check"
      className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-xl bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between bg-[#faf9f6]">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Geometry Engine Self-Check
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {passedCount} / {results.length} live mathematical checks passed (tolerance: 0.0001)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-stone-200/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-2.5 max-h-[65vh] overflow-y-auto studio-scroll">
          {results.map((check) => {
            const presetId = presetMap[check.id];
            const preset = presetId
              ? SHAPE_PRESETS.find((p) => p.id === presetId)
              : undefined;

            return (
              <div
                key={check.id}
                className={`rounded-xl border p-3.5 flex items-start gap-3 ${
                  check.passed
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : 'border-red-200 bg-red-50/50'
                }`}
              >
                {check.passed ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-900">{check.title}</h3>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                        check.passed
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {check.passed ? 'Pass' : 'Fail'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5">{check.description}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <div className="flex items-center gap-3">
                      <span className="text-slate-500">
                        Expected: <strong className="text-slate-800">{check.expectedLabel}</strong>
                      </span>
                      <span className="text-slate-500">
                        Actual: <strong className="text-pine-900">{check.actualLabel}</strong>
                      </span>
                    </div>
                    {preset && (
                      <button
                        type="button"
                        onClick={() => {
                          onLoadFixture(preset.shapes, preset.name);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-white border border-stone-200 px-2 py-0.5 text-[10.5px] font-sans font-semibold text-pine-800 hover:bg-pine-50 cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        Load on Canvas
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3 border-t border-stone-200 bg-[#faf9f6] flex items-center justify-between text-[11px] text-slate-500">
          <span>
            Formulas: Shoelace <code className="font-mono">0.5|Σ(xᵢyᵢ₊₁−xᵢ₊₁yᵢ)|</code> · Circle{' '}
            <code className="font-mono">πr²</code>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 text-white px-3.5 py-1.5 text-xs font-semibold hover:bg-slate-800 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

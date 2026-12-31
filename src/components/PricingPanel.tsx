/**
 * Sticky Right-Side Pricing & Real-Time Quote Summary Panel.
 * Stays visible while users draft and reshape the floor plan on the canvas so every
 * vertex drag immediately updates net area, skirting length, waste, and grand total.
 */

import React, { useState } from 'react';
import {
  AlertTriangle,
  Info,
  Printer,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { formatArea, formatLength } from '../lib/geometry';
import { formatMoney, getCurrencySymbol } from '../lib/pricing';
import { DEFAULT_PRICING } from '../lib/presets';
import type {
  AreaUnit,
  CurrencyCode,
  PricingSettings,
  QuoteBreakdown,
} from '../types/floorPlan';

interface PricingPanelProps {
  pricing: PricingSettings;
  breakdown: QuoteBreakdown;
  onPricingChange: (next: PricingSettings) => void;
  onOpenPrintView: () => void;
}

const CURRENCIES: { code: CurrencyCode; label: string }[] = [
  { code: 'BTN', label: 'Nu. BTN' },
  { code: 'USD', label: '$ USD' },
  { code: 'AUD', label: 'A$ AUD' },
];

const UNITS: { code: AreaUnit; label: string }[] = [
  { code: 'm2', label: 'm²' },
  { code: 'sqft', label: 'sq ft' },
];

export const PricingPanel: React.FC<PricingPanelProps> = ({
  pricing,
  breakdown,
  onPricingChange,
  onOpenPrintView,
}) => {
  const [showFxEditor, setShowFxEditor] = useState(false);

  const updateField = <K extends keyof PricingSettings>(
    key: K,
    value: PricingSettings[K]
  ) => {
    onPricingChange({ ...pricing, [key]: value });
  };

  const parseNum = (raw: string, fallback = 0): number => {
    const n = parseFloat(raw);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };

  const resetDefaults = () => {
    onPricingChange({
      ...DEFAULT_PRICING,
      currency: pricing.currency,
      areaUnit: pricing.areaUnit,
      exchangeRates: { ...DEFAULT_PRICING.exchangeRates },
    });
  };

  return (
    <aside
      aria-label="Pricing and Quote Calculator"
      className="w-full lg:w-[356px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-stone-200/90 flex flex-col max-h-none lg:max-h-full overflow-hidden z-10"
    >
      {/* Sticky Grand Total Header */}
      <div className="bg-pine-900 text-white px-4 py-3.5 shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] uppercase tracking-widest text-teal-200/90 font-semibold">
              Estimated Grand Total
            </p>
            <div
              id="grand-total-display"
              className="text-2xl font-bold font-mono tabular-nums tracking-tight mt-0.5 leading-none"
            >
              {formatMoney(breakdown.grandTotalBTN, pricing)}
            </div>
          </div>

          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wider text-teal-200/80">
              Net Area
            </p>
            <div
              id="net-area-display"
              className="text-base font-semibold font-mono tabular-nums text-amber-300 mt-0.5 leading-tight"
            >
              {formatArea(breakdown.netAreaM2, pricing.areaUnit)}
            </div>
          </div>
        </div>

        {/* Currency & Unit Quick Toggles */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <div
            className="inline-flex rounded-md bg-white/10 p-0.5 text-[10.5px] font-semibold"
            role="group"
            aria-label="Display currency"
          >
            {CURRENCIES.map((c) => (
              <button
                key={c.code}
                id={`currency-${c.code}`}
                type="button"
                onClick={() => updateField('currency', c.code)}
                className={`px-2 py-1 rounded transition-colors cursor-pointer ${
                  pricing.currency === c.code
                    ? 'bg-white text-pine-900 shadow-sm'
                    : 'text-teal-100 hover:bg-white/10'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div
            className="inline-flex rounded-md bg-white/10 p-0.5 text-[10.5px] font-semibold"
            role="group"
            aria-label="Area unit"
          >
            {UNITS.map((u) => (
              <button
                key={u.code}
                id={`unit-${u.code}`}
                type="button"
                onClick={() => updateField('areaUnit', u.code)}
                className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                  pricing.areaUnit === u.code
                    ? 'bg-white text-pine-900 shadow-sm'
                    : 'text-teal-100 hover:bg-white/10'
                }`}
              >
                {u.label}
              </button>
            ))}
          </div>
        </div>

        {pricing.currency !== 'BTN' && (
          <div className="mt-2 flex items-center justify-between text-[10px] text-teal-100/90">
            <span className="font-mono">
              1 {pricing.currency} = {pricing.exchangeRates[pricing.currency]} Nu.
            </span>
            <button
              type="button"
              onClick={() => setShowFxEditor((v) => !v)}
              className="underline hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <SlidersHorizontal className="w-3 h-3" />
              {showFxEditor ? 'Hide FX' : 'Edit FX'}
            </button>
          </div>
        )}

        {pricing.currency !== 'BTN' && showFxEditor && (
          <div className="mt-2 grid grid-cols-2 gap-2 pt-2 border-t border-white/15">
            <label className="text-[10px] text-teal-100">
              1 USD (Nu.)
              <input
                type="number"
                step="0.1"
                value={pricing.exchangeRates.USD}
                onChange={(e) =>
                  updateField('exchangeRates', {
                    ...pricing.exchangeRates,
                    USD: parseNum(e.target.value, 84.5),
                  })
                }
                className="mt-0.5 w-full rounded bg-white/15 border border-white/25 px-2 py-1 text-xs font-mono text-white focus:outline-none focus:ring-1 focus:ring-amber-300"
              />
            </label>
            <label className="text-[10px] text-teal-100">
              1 AUD (Nu.)
              <input
                type="number"
                step="0.1"
                value={pricing.exchangeRates.AUD}
                onChange={(e) =>
                  updateField('exchangeRates', {
                    ...pricing.exchangeRates,
                    AUD: parseNum(e.target.value, 55.2),
                  })
                }
                className="mt-0.5 w-full rounded bg-white/15 border border-white/25 px-2 py-1 text-xs font-mono text-white focus:outline-none focus:ring-1 focus:ring-amber-300"
              />
            </label>
          </div>
        )}
      </div>

      {/* Scrollable Inputs & Breakdown Body */}
      <div className="flex-1 overflow-y-auto studio-scroll px-4 py-3.5 space-y-4">
        {/* Geometry / Ledger Warnings */}
        {breakdown.warnings.length > 0 && (
          <div className="space-y-1.5">
            {breakdown.warnings.map((w) => (
              <div
                key={w.id}
                className={`rounded-lg border px-2.5 py-2 text-[11px] leading-snug flex items-start gap-2 ${
                  w.severity === 'warning'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-sky-50 border-sky-200 text-sky-900'
                }`}
              >
                {w.severity === 'warning' ? (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                ) : (
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-sky-600" />
                )}
                <span>{w.message}</span>
              </div>
            ))}
          </div>
        )}

        {/* Area & Perimeter Summary Strip */}
        <section>
          <h2 className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            Area &amp; Perimeter
          </h2>
          <div className="rounded-lg border border-stone-200 bg-[#faf9f6] divide-y divide-stone-200/80 text-xs">
            <div className="flex justify-between px-3 py-1.5">
              <span className="text-slate-600">Gross Added Floor</span>
              <span className="font-mono tabular-nums font-medium text-pine-900">
                +{formatArea(breakdown.grossAddedAreaM2, pricing.areaUnit)}
              </span>
            </div>
            <div className="flex justify-between px-3 py-1.5">
              <span className="text-slate-600">Cutouts / Holes</span>
              <span className="font-mono tabular-nums font-medium text-red-700">
                −{formatArea(breakdown.totalCutoutAreaM2, pricing.areaUnit)}
              </span>
            </div>
            <div className="flex justify-between px-3 py-1.5 bg-white font-semibold">
              <span className="text-slate-900">Net Floor Area</span>
              <span className="font-mono tabular-nums text-slate-900">
                {formatArea(breakdown.netAreaM2, pricing.areaUnit)}
              </span>
            </div>
            <div className="flex justify-between px-3 py-1.5">
              <span className="text-slate-600">
                Area w/ Waste ({breakdown.effectiveWastePercent}%)
              </span>
              <span className="font-mono tabular-nums font-semibold text-saffron-600">
                {formatArea(breakdown.areaWithWasteM2, pricing.areaUnit)}
              </span>
            </div>
            <div className="flex justify-between px-3 py-1.5">
              <span className="text-slate-600">Skirting Perimeter</span>
              <span className="font-mono tabular-nums font-medium text-slate-800">
                {formatLength(breakdown.addedPerimeterM)}
              </span>
            </div>
          </div>
        </section>

        {/* Rate Inputs (stored in BTN / metric) */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              Unit Rates (Base BTN / Metric)
            </h2>
            <button
              type="button"
              onClick={resetDefaults}
              className="inline-flex items-center gap-1 text-[10.5px] text-slate-500 hover:text-pine-800 cursor-pointer"
              title="Reset rates to Bhutan default estimates"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <RateInput
              id="input-material"
              label="Material Price"
              unit="Nu./m²"
              value={pricing.materialPricePerM2}
              step={50}
              onChange={(v) => updateField('materialPricePerM2', v)}
            />
            <RateInput
              id="input-waste"
              label="Waste Factor"
              unit="%"
              value={pricing.wastePercent}
              step={1}
              onChange={(v) => updateField('wastePercent', v)}
            />
            <RateInput
              id="input-labor"
              label="Labor Rate"
              unit="Nu./m²"
              value={pricing.laborRatePerM2}
              step={20}
              onChange={(v) => updateField('laborRatePerM2', v)}
            />
            <RateInput
              id="input-underlay"
              label="Underlay / Extras"
              unit="Nu./m²"
              value={pricing.underlaymentRatePerM2}
              step={10}
              onChange={(v) => updateField('underlaymentRatePerM2', v)}
            />
            <RateInput
              id="input-skirting"
              label="Skirting / Baseboard"
              unit="Nu./m"
              value={pricing.skirtingPricePerM}
              step={10}
              onChange={(v) => updateField('skirtingPricePerM', v)}
            />
            <RateInput
              id="input-margin"
              label="Profit Margin"
              unit="%"
              value={pricing.profitMarginPercent}
              step={1}
              onChange={(v) => updateField('profitMarginPercent', v)}
            />
          </div>

          {/* Smart toggles: Curved Waste Bonus & Underlayment Basis */}
          <div className="mt-2.5 space-y-2">
            <div className="rounded-lg border border-stone-200 px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]">
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={pricing.autoCurvedWaste}
                  onChange={(e) => updateField('autoCurvedWaste', e.target.checked)}
                  className="accent-pine-800 rounded cursor-pointer"
                />
                <span>
                  Curved-cut bonus{' '}
                  {breakdown.hasCircularFeatures && pricing.autoCurvedWaste && (
                    <span className="text-saffron-600 font-semibold">(active)</span>
                  )}
                </span>
              </label>
              <div className="inline-flex items-center gap-1">
                <span className="text-slate-400">+</span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={0.5}
                  value={pricing.curvedWasteBonusPercent}
                  disabled={!pricing.autoCurvedWaste}
                  onChange={(e) =>
                    updateField('curvedWasteBonusPercent', parseNum(e.target.value, 2))
                  }
                  className="w-11 rounded border border-stone-200 px-1 py-0.5 text-[11px] font-mono text-right disabled:opacity-40"
                />
                <span className="text-slate-400 font-mono">%</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] px-0.5">
              <span className="text-slate-500">Underlayment basis</span>
              <div className="inline-flex rounded border border-stone-200 overflow-hidden text-[10.5px]">
                <button
                  type="button"
                  onClick={() => updateField('underlaymentBasis', 'net')}
                  className={`px-2 py-0.5 cursor-pointer ${
                    pricing.underlaymentBasis === 'net'
                      ? 'bg-slate-800 text-white font-medium'
                      : 'bg-white text-slate-600 hover:bg-stone-50'
                  }`}
                >
                  Net Area
                </button>
                <button
                  type="button"
                  onClick={() => updateField('underlaymentBasis', 'waste')}
                  className={`px-2 py-0.5 cursor-pointer ${
                    pricing.underlaymentBasis === 'waste'
                      ? 'bg-slate-800 text-white font-medium'
                      : 'bg-white text-slate-600 hover:bg-stone-50'
                  }`}
                >
                  w/ Waste
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Itemized Cost Breakdown */}
        <section>
          <h2 className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            Quote Breakdown ({pricing.currency})
          </h2>
          <div className="rounded-lg border border-stone-200 bg-white divide-y divide-stone-100 text-xs">
            <CostRow
              label={`Material (${formatArea(breakdown.areaWithWasteM2, 'm2', 2)})`}
              value={formatMoney(breakdown.materialCostBTN, pricing)}
            />
            <CostRow
              label={`Labor (${formatArea(breakdown.netAreaM2, 'm2', 2)})`}
              value={formatMoney(breakdown.laborCostBTN, pricing)}
            />
            <CostRow
              label={`Underlayment (${pricing.underlaymentBasis === 'waste' ? 'w/ waste' : 'net'})`}
              value={formatMoney(breakdown.underlaymentCostBTN, pricing)}
            />
            <CostRow
              label={`Skirting (${formatLength(breakdown.addedPerimeterM, 2)})`}
              value={formatMoney(breakdown.skirtingCostBTN, pricing)}
            />
            <div className="flex justify-between px-3 py-2 bg-[#faf9f6] font-semibold text-slate-800">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">
                {formatMoney(breakdown.subtotalBTN, pricing)}
              </span>
            </div>
            <CostRow
              label={`Profit Margin (${pricing.profitMarginPercent}%)`}
              value={formatMoney(breakdown.profitAmountBTN, pricing)}
              muted
            />
            <div className="flex justify-between px-3 py-2.5 bg-pine-50 font-bold text-pine-900 text-sm">
              <span>Grand Total</span>
              <span className="font-mono tabular-nums">
                {formatMoney(breakdown.grandTotalBTN, pricing)}
              </span>
            </div>
          </div>
          {breakdown.netAreaM2 > 0 && (
            <p className="mt-1.5 text-[10.5px] text-slate-500 text-right font-mono tabular-nums">
              Effective rate: {getCurrencySymbol(pricing.currency)}
              {pricing.currency === 'BTN'
                ? Math.round(breakdown.effectivePricePerNetM2BTN).toLocaleString('en-US')
                : (
                    breakdown.effectivePricePerNetM2BTN /
                    pricing.exchangeRates[pricing.currency]
                  ).toFixed(2)}{' '}
              / m² (installed)
            </p>
          )}
        </section>
      </div>

      {/* Footer Print CTA */}
      <div className="p-3 border-t border-stone-200 bg-[#faf9f6] shrink-0">
        <button
          id="panel-print-btn"
          type="button"
          onClick={onOpenPrintView}
          className="w-full rounded-lg bg-pine-800 hover:bg-pine-900 text-white font-semibold text-xs py-2.5 px-4 flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          Print / Export PDF Quote
        </button>
      </div>
    </aside>
  );
};

interface RateInputProps {
  id: string;
  label: string;
  unit: string;
  value: number;
  step: number;
  onChange: (value: number) => void;
}

const RateInput: React.FC<RateInputProps> = ({
  id,
  label,
  unit,
  value,
  step,
  onChange,
}) => (
  <label htmlFor={id} className="block">
    <span className="text-[10.5px] font-medium text-slate-600 flex items-center justify-between">
      <span>{label}</span>
      <span className="font-mono text-[9.5px] text-slate-400">{unit}</span>
    </span>
    <input
      id={id}
      type="number"
      min={0}
      step={step}
      value={value}
      onChange={(e) => {
        const parsed = parseFloat(e.target.value);
        onChange(Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
      }}
      className="mt-1 w-full rounded-md border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-mono tabular-nums font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-pine-700/25 focus:border-pine-700"
    />
  </label>
);

const CostRow: React.FC<{ label: string; value: string; muted?: boolean }> = ({
  label,
  value,
  muted,
}) => (
  <div className={`flex justify-between px-3 py-1.5 ${muted ? 'text-slate-600' : 'text-slate-700'}`}>
    <span className="truncate pr-2">{label}</span>
    <span className="font-mono tabular-nums shrink-0">{value}</span>
  </div>
);

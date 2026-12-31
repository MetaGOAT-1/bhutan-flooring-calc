/**
 * Print / Export PDF Quote View.
 * Opens as an interactive preview modal where users can edit business/client quote metadata
 * (placeholder Bhutan company details, site address, quote number, material spec), then
 * click "Print / Save as PDF" which uses the browser's print dialog with clean A4 styling.
 */

import React from 'react';
import { Printer, X } from 'lucide-react';
import { FloorDiagramSnapshot } from './FloorDiagramSnapshot';
import { formatArea, formatLength } from '../lib/geometry';
import { formatMoney } from '../lib/pricing';
import type { FloorPlanProject, QuoteBreakdown, QuoteMeta } from '../types/floorPlan';

interface QuotePrintViewProps {
  project: FloorPlanProject;
  breakdown: QuoteBreakdown;
  onMetaChange: (meta: QuoteMeta) => void;
  onClose: () => void;
}

export const QuotePrintView: React.FC<QuotePrintViewProps> = ({
  project,
  breakdown,
  onMetaChange,
  onClose,
}) => {
  const { meta, pricing, shapes } = project;

  const updateMeta = <K extends keyof QuoteMeta>(key: K, value: QuoteMeta[K]) => {
    onMetaChange({ ...meta, [key]: value });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quote Preview (A4 Print / PDF)"
      className="print-only-container fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm overflow-y-auto p-4 sm:p-6 flex flex-col items-center"
    >
      {/* Top Action Bar (hidden when printing) */}
      <div className="no-print w-full max-w-[820px] mb-3 flex flex-wrap items-center justify-between gap-2 bg-white rounded-xl border border-stone-200 shadow-lg px-4 py-2.5">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Quote Preview (A4 Print / PDF)</h2>
          <p className="text-[11px] text-slate-500">
            Click any business or client field below to customize before printing or saving as PDF.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-pine-800 hover:bg-pine-900 text-white px-4 py-2 text-xs font-semibold shadow-sm cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print / Save PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
            Close
          </button>
        </div>
      </div>

      {/* Printable A4 Sheet */}
      <article
        id="quote-print-sheet"
        className="print-sheet w-full max-w-[820px] bg-white rounded-xl border border-stone-200 shadow-2xl p-6 sm:p-9 text-slate-800 space-y-6"
      >
        {/* Business Letterhead */}
        <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b-2 border-pine-800">
          <div className="space-y-1 flex-1">
            <input
              type="text"
              value={meta.businessName}
              onChange={(e) => updateMeta('businessName', e.target.value)}
              className="w-full text-xl font-bold tracking-tight text-pine-900 bg-transparent border-b border-transparent hover:border-stone-200 focus:border-pine-700 focus:outline-none"
            />
            <input
              type="text"
              value={meta.businessTagline}
              onChange={(e) => updateMeta('businessTagline', e.target.value)}
              className="w-full text-xs text-slate-500 bg-transparent border-b border-transparent hover:border-stone-200 focus:border-pine-700 focus:outline-none"
            />
            <input
              type="text"
              value={meta.businessAddress}
              onChange={(e) => updateMeta('businessAddress', e.target.value)}
              className="w-full text-xs text-slate-600 bg-transparent border-b border-transparent hover:border-stone-200 focus:border-pine-700 focus:outline-none"
            />
            <input
              type="text"
              value={meta.businessPhone}
              onChange={(e) => updateMeta('businessPhone', e.target.value)}
              className="w-full text-xs font-mono text-slate-600 bg-transparent border-b border-transparent hover:border-stone-200 focus:border-pine-700 focus:outline-none"
            />
          </div>

          <div className="sm:text-right shrink-0 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-saffron-600">
              Flooring Quotation
            </div>
            <div className="text-xs text-slate-600 flex sm:justify-end items-center gap-1.5">
              <span>Quote #:</span>
              <input
                type="text"
                value={meta.quoteNumber}
                onChange={(e) => updateMeta('quoteNumber', e.target.value)}
                className="w-28 sm:text-right font-mono font-semibold text-slate-900 bg-transparent border-b border-transparent hover:border-stone-200 focus:border-pine-700 focus:outline-none"
              />
            </div>
            <div className="text-xs text-slate-600 flex sm:justify-end items-center gap-1.5">
              <span>Date:</span>
              <input
                type="date"
                value={meta.quoteDate}
                onChange={(e) => updateMeta('quoteDate', e.target.value)}
                className="font-mono text-slate-800 bg-transparent focus:outline-none"
              />
            </div>
            <div className="text-xs text-slate-500">
              Valid for {meta.validDays} days · Currency: {pricing.currency}
            </div>
          </div>
        </header>

        {/* Client & Site Block */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#faf9f6] rounded-lg border border-stone-200 p-4 print-avoid-break">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Prepared For
            </p>
            <input
              type="text"
              value={meta.clientName}
              onChange={(e) => updateMeta('clientName', e.target.value)}
              className="w-full font-semibold text-slate-900 bg-transparent border-b border-transparent hover:border-stone-200 focus:border-pine-700 focus:outline-none"
            />
            <input
              type="text"
              value={meta.siteLocation}
              onChange={(e) => updateMeta('siteLocation', e.target.value)}
              className="w-full text-slate-600 mt-0.5 bg-transparent border-b border-transparent hover:border-stone-200 focus:border-pine-700 focus:outline-none"
            />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Project &amp; Material Specification
            </p>
            <div className="font-semibold text-slate-900">{project.name}</div>
            <input
              type="text"
              value={meta.materialSpec}
              onChange={(e) => updateMeta('materialSpec', e.target.value)}
              className="w-full text-slate-600 mt-0.5 bg-transparent border-b border-transparent hover:border-stone-200 focus:border-pine-700 focus:outline-none"
            />
          </div>
        </section>

        {/* Vector Diagram Snapshot */}
        <section className="print-avoid-break">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Floor Plan Diagram (Metric Scale)
            </h3>
            <span className="text-[11px] font-mono text-slate-500">
              Net Area: {formatArea(breakdown.netAreaM2, pricing.areaUnit)} · Perimeter:{' '}
              {formatLength(breakdown.addedPerimeterM)}
            </span>
          </div>
          <div className="h-64 w-full">
            <FloorDiagramSnapshot shapes={shapes} areaUnit={pricing.areaUnit} />
          </div>
          <div className="mt-1.5 flex items-center gap-4 text-[10.5px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 bg-pine-800/15 border border-pine-800 inline-block" />
              Floorable Zone (+)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 bg-red-600/15 border border-dashed border-red-700 inline-block" />
              Cutout / Non-Floored (−)
            </span>
          </div>
        </section>

        {/* Shape-by-Shape Area Ledger */}
        <section className="print-avoid-break">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
            Area Breakdown Ledger
          </h3>
          <table className="w-full text-xs border border-stone-200 rounded-lg overflow-hidden">
            <thead className="bg-stone-100 text-slate-600">
              <tr>
                <th className="text-left px-3 py-2 font-semibold">Zone / Feature</th>
                <th className="text-left px-3 py-2 font-semibold">Type</th>
                <th className="text-left px-3 py-2 font-semibold">Operation</th>
                <th className="text-right px-3 py-2 font-semibold">Perimeter</th>
                <th className="text-right px-3 py-2 font-semibold">Area ({pricing.areaUnit === 'm2' ? 'm²' : 'sq ft'})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {breakdown.shapeMetrics.map((m) => (
                <tr key={m.id}>
                  <td className="px-3 py-1.5 font-medium text-slate-800">{m.label}</td>
                  <td className="px-3 py-1.5 capitalize text-slate-600">{m.kind}</td>
                  <td className="px-3 py-1.5">
                    <span
                      className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        m.operation === 'add'
                          ? 'bg-pine-50 text-pine-900'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {m.operation === 'add' ? 'Add' : 'Cutout'}
                    </span>
                  </td>
                  <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-600">
                    {formatLength(m.perimeterM)}
                  </td>
                  <td
                    className={`px-3 py-1.5 text-right font-mono tabular-nums font-semibold ${
                      m.operation === 'add' ? 'text-pine-900' : 'text-red-700'
                    }`}
                  >
                    {m.operation === 'add' ? '+' : '−'}
                    {formatArea(m.rawAreaM2, pricing.areaUnit)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-[#faf9f6] border-t-2 border-stone-200 font-semibold">
              <tr>
                <td colSpan={3} className="px-3 py-2 text-slate-800">
                  Net Floor Area (Added − Cutouts)
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                  {formatLength(breakdown.addedPerimeterM)}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-pine-900">
                  {formatArea(breakdown.netAreaM2, pricing.areaUnit)}
                </td>
              </tr>
            </tfoot>
          </table>
        </section>

        {/* Financial Quotation Table */}
        <section className="print-avoid-break">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
            Cost Estimate ({pricing.currency})
          </h3>
          <table className="w-full text-xs border border-stone-200">
            <thead className="bg-stone-100 text-slate-600">
              <tr>
                <th className="text-left px-3 py-2 font-semibold">Line Item</th>
                <th className="text-right px-3 py-2 font-semibold">Qty</th>
                <th className="text-right px-3 py-2 font-semibold">Rate (BTN)</th>
                <th className="text-right px-3 py-2 font-semibold">Amount ({pricing.currency})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              <tr>
                <td className="px-3 py-2">
                  Flooring Material (incl. {breakdown.effectiveWastePercent}% waste
                  {breakdown.appliedCurvedWastePercent > 0 ? ', curved bonus included' : ''})
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {breakdown.areaWithWasteM2.toFixed(2)} m²
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  Nu. {pricing.materialPricePerM2.toLocaleString('en-US')}/m²
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums font-medium">
                  {formatMoney(breakdown.materialCostBTN, pricing)}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2">Installation Labor</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {breakdown.netAreaM2.toFixed(2)} m²
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  Nu. {pricing.laborRatePerM2.toLocaleString('en-US')}/m²
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums font-medium">
                  {formatMoney(breakdown.laborCostBTN, pricing)}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2">
                  Underlayment &amp; Extras (basis:{' '}
                  {pricing.underlaymentBasis === 'waste' ? 'area w/ waste' : 'net area'})
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {(pricing.underlaymentBasis === 'waste'
                    ? breakdown.areaWithWasteM2
                    : breakdown.netAreaM2
                  ).toFixed(2)}{' '}
                  m²
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  Nu. {pricing.underlaymentRatePerM2.toLocaleString('en-US')}/m²
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums font-medium">
                  {formatMoney(breakdown.underlaymentCostBTN, pricing)}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2">Skirting / Baseboard Supply &amp; Fit</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {breakdown.addedPerimeterM.toFixed(2)} m
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  Nu. {pricing.skirtingPricePerM.toLocaleString('en-US')}/m
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums font-medium">
                  {formatMoney(breakdown.skirtingCostBTN, pricing)}
                </td>
              </tr>
              <tr className="bg-[#faf9f6] font-semibold">
                <td colSpan={3} className="px-3 py-2 text-right">
                  Subtotal
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {formatMoney(breakdown.subtotalBTN, pricing)}
                </td>
              </tr>
              <tr>
                <td colSpan={3} className="px-3 py-2 text-right text-slate-600">
                  Profit Margin / Contractor Markup ({pricing.profitMarginPercent}%)
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {formatMoney(breakdown.profitAmountBTN, pricing)}
                </td>
              </tr>
              <tr className="bg-pine-900 text-white font-bold text-sm">
                <td colSpan={3} className="px-3 py-2.5 text-right uppercase tracking-wide text-xs">
                  Grand Total Quote
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                  {formatMoney(breakdown.grandTotalBTN, pricing)}
                </td>
              </tr>
            </tbody>
          </table>
          {pricing.currency !== 'BTN' && (
            <p className="mt-1.5 text-[10px] text-slate-500 text-right font-mono">
              Converted from BTN base total ({formatMoney(breakdown.grandTotalBTN, { currency: 'BTN', exchangeRates: pricing.exchangeRates })}) at 1 {pricing.currency} = {pricing.exchangeRates[pricing.currency]} Nu.
            </p>
          )}
        </section>

        {/* Terms & Signature Footer */}
        <footer className="pt-4 border-t border-stone-200 grid grid-cols-1 sm:grid-cols-2 gap-6 text-[10.5px] text-slate-500 print-avoid-break">
          <div>
            <p className="font-semibold text-slate-700 mb-1">Assumptions &amp; Notes</p>
            <ul className="list-disc pl-4 space-y-0.5">
              <li>Final billing subject to on-site laser measurement confirmation.</li>
              <li>Polygon areas calculated via Shoelace formula; circles via πr².</li>
              <li>Cutouts are subtracted via an additive/subtractive shape ledger.</li>
              <li>50% advance on material confirmation; balance on completion.</li>
            </ul>
          </div>
          <div className="flex flex-col justify-end sm:items-end gap-6">
            <div className="w-48 border-b border-stone-400" />
            <div className="sm:text-right">
              <div className="font-semibold text-slate-700">Authorized Signature</div>
              <div>{meta.businessName}</div>
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
};

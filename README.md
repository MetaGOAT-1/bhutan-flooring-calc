# DrukFloor Studio — 2D Floor Plan & Flooring Quote Calculator

A production-ready, client-side **2D Floor Plan & Flooring Quote Calculator** built for construction and flooring businesses in **Bhutan**. Draft rooms with arbitrary polygons, rectangles, circles, and cutouts on a metric grid — and watch net floor area, skirting perimeter, waste allowance, and total quotes in **BTN (Nu.) / USD / AUD** update in real time.

No backend required for v1: projects auto-save to `localStorage`, and client proposals export cleanly to PDF via browser print (`@media print` A4 stylesheet).

---

## Quick Start

```bash
npm install
npm run dev
```

Other helpful commands:

```bash
npm test         # Run Vitest unit tests (Shoelace, L-shape, circle cutouts, pricing)
npm run build    # Type-check with TypeScript and build production bundle to dist/
npm run preview  # Preview the production build locally
```

---

## Project Structure

```text
bhutan-flooring-calc/
├── index.html                        # App title, SEO metadata, Google Fonts (Inter + JetBrains Mono)
├── vite.config.ts                    # Vite + React + Tailwind CSS v4 configuration
├── package.json                      # Dependencies and npm scripts
└── src/
    ├── main.tsx                      # React entry point
    ├── index.css                     # Tailwind v4 theme tokens & A4 @media print rules
    ├── App.tsx                       # Root state, undo/redo stacks, keyboard shortcuts, layout
    ├── types/
    │   └── floorPlan.ts              # Strongly typed models for shapes, pricing, projects & quotes
    ├── lib/
    │   ├── geometry.ts               # Shoelace formula, circles, perimeter, self-intersection & snapping
    │   ├── geometry.test.ts          # Vitest math & pricing verification tests
    │   ├── pricing.ts                # Additive/subtractive ledger, waste, skirting, profit & FX math
    │   ├── presets.ts                # Default Bhutan rates, starter layout & verification presets
    │   └── storage.ts                # localStorage persistence helpers
    └── components/
        ├── HeaderBar.tsx             # Brand bar, project switcher, templates, undo/redo, math check
        ├── Toolbar.tsx               # Left tool palette (add/cutout shapes, grid, snap, zoom/fit)
        ├── FloorCanvas.tsx           # Interactive 2D SVG CAD canvas with draggable vertices/handles
        ├── InspectorBar.tsx          # Bottom bar for selected shape (Add/Cutout, exact dims, ledger)
        ├── PricingPanel.tsx          # Sticky right-hand live pricing & quote breakdown panel
        ├── FloorDiagramSnapshot.tsx  # Clean static vector floor diagram rendered inside printed quotes
        ├── QuotePrintView.tsx        # Editable A4 quote preview & Print / Save as PDF view
        └── SelfCheckModal.tsx        # Live in-app geometry math verification panel
```

---

## How Shapes & Cutouts Are Modeled

All coordinates and dimensions are stored in **meters (`m`)** inside a single `FloorShape[]` array (see [`src/types/floorPlan.ts`](src/types/floorPlan.ts)):

| Shape `kind` | Stored Properties | Area Formula | Perimeter / Circumference |
| :--- | :--- | :--- | :--- |
| `polygon` | `points: { x, y }[]` | **Shoelace formula**: `0.5 × |Σ(xᵢyᵢ₊₁ − xᵢ₊₁yᵢ)|` | Sum of edge lengths |
| `rectangle` | `x, y, width, height` | Converted to 4 vertices → Shoelace (`w × h`) | `2 × (w + h)` |
| `circle` | `cx, cy, radius` | `π × r²` | `2 × π × r` |

Every shape has an `operation` flag:
- **`'add'`** — Floorable area (rooms, alcoves, circular altar bays). Displayed in deep pine teal.
- **`'subtract'`** — Non-floored cutout/hole (concrete pillars, kitchen islands, closets, stairwells). Displayed with diagonal red hatching.

### Additive / Subtractive Shape Ledger & Edge-Case Assumptions
In [`src/lib/pricing.ts`](src/lib/pricing.ts), net floor area is calculated transparently as:

```text
Net Area = max(0, Σ(Added Shape Areas) − Σ(Cutout Shape Areas))
```

1. **No negative quotes**: If cutouts ever exceed added area, `netAreaM2` is clamped to `0.00 m²` and a warning banner alerts the user.
2. **Self-intersection detection**: Every polygon checks non-adjacent edge pairs (`isPolygonSelfIntersecting`). Crossing edges ("bow-tie" shapes) highlight in amber with a warning so users can untangle vertices.
3. **Overlap warnings**: Overlapping added rooms or overlapping cutouts trigger non-blocking informational notices so estimators can confirm they aren't double-counting or double-subtracting.
4. **Skirting / Baseboard**: Auto-calculated from the sum of perimeters of `'add'` shapes (external room walls).
5. **Curved-edge waste bonus**: When enabled (on by default), having any circular shape automatically adds an adjustable bonus (`+2%` default) to the waste factor to account for curved cuts.

---

## How to Change Bhutan Defaults (Rates & Currency)

Open [`src/lib/presets.ts`](src/lib/presets.ts) and edit `DEFAULT_PRICING`:

```ts
export const DEFAULT_PRICING: PricingSettings = {
  materialPricePerM2: 1850,   // Nu. / m² (base material cost)
  wastePercent: 10,           // Default cutting waste %
  autoCurvedWaste: true,      // Auto extra waste for circular shapes
  curvedWasteBonusPercent: 2, // +2% extra when circles are present
  laborRatePerM2: 380,        // Nu. / m² installation labor
  underlaymentRatePerM2: 160, // Nu. / m² underlay / moisture barrier
  underlaymentBasis: 'net',   // 'net' (default) or 'waste'
  skirtingPricePerM: 220,     // Nu. / linear meter
  profitMarginPercent: 20,    // Contractor profit margin %
  currency: 'BTN',            // Default display currency: 'BTN' | 'USD' | 'AUD'
  areaUnit: 'm2',             // Default area unit: 'm2' | 'sqft'
  exchangeRates: {
    USD: 84.5,                // 1 USD = 84.5 BTN
    AUD: 55.2,                // 1 AUD = 55.2 BTN
  },
};
```

You can also customize the default business letterhead (company name, Norzin Lam Thimphu address, phone/email) inside `createDefaultMeta()` in the same file — or edit any field directly in the **Print / Export PDF Quote** view before printing.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `V` | Select / Edit tool |
| `P` | Add Polygon tool |
| `R` | Add Rectangle tool |
| `C` | Add Circle tool |
| `Space` + Drag | Pan the canvas |
| Scroll Wheel | Zoom in/out toward cursor |
| `Enter` | Close polygon while drawing |
| `Backspace` | Undo last polygon vertex (or delete selected shape) |
| `Delete` | Delete selected shape |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` / `Ctrl + Y` | Redo |
| `Esc` | Cancel current draft or return to Select tool |

---

## Geometry Verification Tests

Built-in unit tests in [`src/lib/geometry.test.ts`](src/lib/geometry.test.ts) and the in-app **Math Check** button confirm:
1. **5m × 4m Rectangle** = `20.0000 m²` (perimeter `18.00 m`)
2. **L-Shaped Polygon** (`6×5 − 3×2` notch) = `24.0000 m²`
3. **20 m² Room − 1m-radius Circular Cutout** = `20 − π ≈ 16.8584 m²`
4. **Circle Circumference (`r = 1m`)** = `2π ≈ 6.2832 m`
5. **Negative Area Clamping** — clamps safely to `0.0000 m²` with warning

/**
 * Static, auto-fitted SVG floor plan snapshot for the Print / Export PDF Quote view.
 * Renders crisp vector geometry, cutout hatching, dimension labels, and shape area callouts
 * with no editing handles so printed client proposals look architectural and clean.
 */

import React from 'react';
import {
  computeProjectBounds,
  computeShapeMetrics,
  distance,
  formatArea,
  midpoint,
  rectangleToPoints,
} from '../lib/geometry';
import type { AreaUnit, FloorShape } from '../types/floorPlan';

interface FloorDiagramSnapshotProps {
  shapes: FloorShape[];
  areaUnit: AreaUnit;
  className?: string;
}

export const FloorDiagramSnapshot: React.FC<FloorDiagramSnapshotProps> = ({
  shapes,
  areaUnit,
  className = '',
}) => {
  const bounds = computeProjectBounds(shapes);
  const pad = Math.max(1.2, Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) * 0.16);
  const minX = bounds.minX - pad;
  const minY = bounds.minY - pad;
  const vbWidth = Math.max(4, bounds.maxX - bounds.minX + pad * 2);
  const vbHeight = Math.max(3, bounds.maxY - bounds.minY + pad * 2);

  // Scale stroke & text relative to world size so every room fits legibly
  const unit = Math.max(vbWidth, vbHeight) / 14;
  const addShapes = shapes.filter((s) => s.operation === 'add');
  const cutouts = shapes.filter((s) => s.operation === 'subtract');

  // Build integer grid lines for context
  const gxStart = Math.floor(minX);
  const gxEnd = Math.ceil(minX + vbWidth);
  const gyStart = Math.floor(minY);
  const gyEnd = Math.ceil(minY + vbHeight);

  const renderShape = (shape: FloorShape) => {
    const metrics = computeShapeMetrics(shape);
    const isAdd = shape.operation === 'add';
    const fill = isAdd ? 'rgba(15, 92, 92, 0.14)' : 'url(#snapshot-cutout-hatch)';
    const stroke = isAdd ? '#0f5c5c' : '#b91c1c';
    const dash = isAdd ? undefined : `${0.16 * unit} ${0.1 * unit}`;

    const haloStyle: React.CSSProperties = {
      paintOrder: 'stroke fill',
      stroke: 'rgba(255,255,255,0.95)',
      strokeWidth: `${0.08 * unit}px`,
      strokeLinejoin: 'round',
    };

    if (shape.kind === 'circle') {
      const isSmall = shape.radius < 0.65;
      const rY = isSmall ? shape.cy + shape.radius + 0.22 * unit : shape.cy - 0.12 * unit;
      const areaY = isSmall ? shape.cy - shape.radius - 0.14 * unit : shape.cy + 0.34 * unit;
      const labelOffsetX = !isSmall && isAdd ? shape.radius * 0.28 : 0;

      return (
        <g key={shape.id}>
          <circle
            cx={shape.cx}
            cy={shape.cy}
            r={shape.radius}
            fill={fill}
            stroke={stroke}
            strokeWidth={0.045 * unit}
            strokeDasharray={dash}
          />
          {/* Radius line */}
          <line
            x1={shape.cx}
            y1={shape.cy}
            x2={shape.cx + shape.radius}
            y2={shape.cy}
            stroke={stroke}
            strokeWidth={0.025 * unit}
            strokeDasharray={`${0.08 * unit} ${0.06 * unit}`}
          />
          <text
            x={isSmall ? shape.cx : shape.cx + shape.radius * 0.5}
            y={rY}
            textAnchor="middle"
            fontSize={0.19 * unit}
            fontFamily="JetBrains Mono, monospace"
            fill={stroke}
            fontWeight={600}
            style={haloStyle}
          >
            r={shape.radius.toFixed(2)}m
          </text>
          <text
            x={shape.cx + labelOffsetX}
            y={areaY}
            textAnchor="middle"
            fontSize={0.2 * unit}
            fontFamily="Inter, sans-serif"
            fill="#1e293b"
            fontWeight={700}
            style={haloStyle}
          >
            {isAdd ? '+' : '−'}
            {formatArea(metrics.rawAreaM2, areaUnit)}
          </text>
        </g>
      );
    }

    const pts = shape.kind === 'rectangle' ? rectangleToPoints(shape) : shape.points;
    const ptsAttr = pts.map((p) => `${p.x},${p.y}`).join(' ');
    const hasCenterCutout =
      isAdd &&
      cutouts.some((cut) => {
        const cm = computeShapeMetrics(cut);
        return distance(cm.center, metrics.center) < Math.max(1.6, (cm.bounds.maxY - cm.bounds.minY) * 0.75);
      });
    const labelY = hasCenterCutout
      ? Math.min(metrics.center.y, metrics.bounds.minY + Math.max(0.55, (metrics.bounds.maxY - metrics.bounds.minY) * 0.16))
      : metrics.center.y;

    return (
      <g key={shape.id}>
        <polygon
          points={ptsAttr}
          fill={fill}
          stroke={stroke}
          strokeWidth={0.045 * unit}
          strokeDasharray={dash}
          strokeLinejoin="round"
        />
        {/* Edge dimension labels */}
        {pts.map((p1, idx) => {
          const p2 = pts[(idx + 1) % pts.length];
          const len = distance(p1, p2);
          if (len < 0.35) return null;
          const mid = midpoint(p1, p2);
          return (
            <g key={idx}>
              <rect
                x={mid.x - 0.42 * unit}
                y={mid.y - 0.14 * unit}
                width={0.84 * unit}
                height={0.27 * unit}
                rx={0.05 * unit}
                fill="rgba(255,255,255,0.94)"
                stroke="rgba(148,163,184,0.45)"
                strokeWidth={0.015 * unit}
              />
              <text
                x={mid.x}
                y={mid.y + 0.055 * unit}
                textAnchor="middle"
                fontSize={0.18 * unit}
                fontFamily="JetBrains Mono, monospace"
                fill="#0f172a"
                fontWeight={500}
              >
                {len.toFixed(2)}m
              </text>
            </g>
          );
        })}
        {/* Shape name & area label */}
        <text
          x={metrics.center.x}
          y={labelY - 0.06 * unit}
          textAnchor="middle"
          fontSize={0.22 * unit}
          fontFamily="Inter, sans-serif"
          fill={stroke}
          fontWeight={700}
          style={haloStyle}
        >
          {shape.label}
        </text>
        <text
          x={metrics.center.x}
          y={labelY + 0.21 * unit}
          textAnchor="middle"
          fontSize={0.19 * unit}
          fontFamily="JetBrains Mono, monospace"
          fill="#334155"
          fontWeight={600}
          style={haloStyle}
        >
          {isAdd ? '' : '−'}
          {formatArea(metrics.rawAreaM2, areaUnit)}
        </text>
      </g>
    );
  };

  return (
    <svg
      viewBox={`${minX} ${minY} ${vbWidth} ${vbHeight}`}
      className={`w-full h-full bg-[#faf9f6] border border-stone-200 rounded-lg ${className}`}
      role="img"
      aria-label="Floor plan diagram snapshot"
    >
      <defs>
        <pattern
          id="snapshot-cutout-hatch"
          patternUnits="userSpaceOnUse"
          width={0.35 * unit}
          height={0.35 * unit}
          patternTransform="rotate(45)"
        >
          <rect width={0.35 * unit} height={0.35 * unit} fill="rgba(185, 28, 28, 0.08)" />
          <line
            x1="0"
            y1="0"
            x2="0"
            y2={0.35 * unit}
            stroke="rgba(185, 28, 28, 0.35)"
            strokeWidth={0.07 * unit}
          />
        </pattern>
      </defs>

      {/* Subtle 1m metric grid */}
      <g stroke="#e7e3da" strokeWidth={0.018 * unit}>
        {Array.from({ length: gxEnd - gxStart + 1 }, (_, i) => gxStart + i).map((gx) => (
          <line key={`vx-${gx}`} x1={gx} y1={minY} x2={gx} y2={minY + vbHeight} />
        ))}
        {Array.from({ length: gyEnd - gyStart + 1 }, (_, i) => gyStart + i).map((gy) => (
          <line key={`hy-${gy}`} x1={minX} y1={gy} x2={minX + vbWidth} y2={gy} />
        ))}
      </g>

      {addShapes.map(renderShape)}
      {cutouts.map(renderShape)}

      {shapes.length === 0 && (
        <text
          x={minX + vbWidth / 2}
          y={minY + vbHeight / 2}
          textAnchor="middle"
          fontSize={0.35 * unit}
          fill="#94a3b8"
        >
          No shapes drawn yet
        </text>
      )}
    </svg>
  );
};

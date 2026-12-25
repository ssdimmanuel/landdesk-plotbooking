import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Filter,
  LayoutGrid,
  Map as MapIcon,
  Maximize2,
  Star,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AreaUnit, Layout, Plot } from '../types';
import {
  formatArea,
  formatCountdown,
  formatINRShort,
  getEffectiveStatus,
} from '../utils/format';

interface InteractiveLayoutMapProps {
  layout: Layout;
  plots: Plot[];
  selectedPlotIds: string[];
  sessionId: string;
  nowMs: number;
  areaUnit: AreaUnit;
  onAreaUnitChange: (unit: AreaUnit) => void;
  onTogglePlot: (plot: Plot) => void;
  onClearSelection: () => void;
}

function shortFacing(facing: string): string {
  const map: Record<string, string> = {
    East: 'E',
    West: 'W',
    North: 'N',
    South: 'S',
    'North-East': 'NE',
    'North-West': 'NW',
    'South-East': 'SE',
    'South-West': 'SW',
  };
  return map[facing] ?? facing;
}

export function InteractiveLayoutMap({
  layout,
  plots,
  selectedPlotIds,
  sessionId,
  nowMs,
  areaUnit,
  onAreaUnitChange,
  onTogglePlot,
  onClearSelection,
}: InteractiveLayoutMapProps) {
  const selectedSet = useMemo(() => new Set(selectedPlotIds), [selectedPlotIds]);
  const [viewMode, setViewMode] = useState<'map' | 'grid'>('map');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const [hoveredPlot, setHoveredPlot] = useState<Plot | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'available'>('ALL');
  const [facingFilter, setFacingFilter] = useState<string>('ALL');
  const [cornerOnly, setCornerOnly] = useState(false);

  // Reset filters when switching to a different layout
  useEffect(() => {
    setStatusFilter('ALL');
    setFacingFilter('ALL');
    setCornerOnly(false);
  }, [layout.id]);

  const facingOptions = useMemo(() => {
    const order = [
      'East',
      'North',
      'West',
      'South',
      'North-East',
      'North-West',
      'South-East',
      'South-West',
    ];
    const counts = new Map<string, number>();
    for (const p of plots) {
      counts.set(p.facing, (counts.get(p.facing) ?? 0) + 1);
    }
    return order
      .filter((f) => (counts.get(f) ?? 0) > 0)
      .map((f) => ({ facing: f, count: counts.get(f) ?? 0 }));
  }, [plots]);

  const filteredPlots = useMemo(() => {
    return plots.filter((p) => {
      const effStatus = getEffectiveStatus(p, nowMs);
      if (statusFilter === 'available' && effStatus !== 'available') return false;
      if (facingFilter !== 'ALL' && p.facing !== facingFilter) return false;
      if (cornerOnly && !p.is_corner) return false;
      return true;
    });
  }, [plots, statusFilter, facingFilter, cornerOnly, nowMs]);

  const hasActiveFilters =
    statusFilter !== 'ALL' || facingFilter !== 'ALL' || cornerOnly;

  const matchingPlotIds = useMemo(
    () => new Set(filteredPlots.map((p) => p.id)),
    [filteredPlots]
  );

  const stats = useMemo(() => {
    let available = 0;
    let held = 0;
    let booked = 0;
    let blocked = 0;
    plots.forEach((p) => {
      const s = getEffectiveStatus(p, nowMs);
      if (s === 'available') available++;
      else if (s === 'held') held++;
      else if (s === 'booked') booked++;
      else blocked++;
    });
    return { available, held, booked, blocked };
  }, [plots, nowMs]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.14 : -0.14;
    setZoom((z) => Math.min(2.4, Math.max(0.75, Number((z + delta).toFixed(2)))));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-plot-node="true"]')) return;
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging || !dragStartRef.current) return;
    setPan({
      x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.y),
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-[24px] border border-stone-200/85 bg-white shadow-[0_1px_2px_rgba(28,25,23,0.03),0_8px_24px_rgba(28,25,23,0.04)]">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/75 bg-white/95 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-stone-400">
            <Filter className="h-3.5 w-3.5" />
          </span>

          <button
            type="button"
            onClick={() => setStatusFilter((s) => (s === 'ALL' ? 'available' : 'ALL'))}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
              statusFilter === 'available'
                ? 'bg-amber-700 text-white shadow-2xs'
                : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
            }`}
          >
            Available ({stats.available})
          </button>

          <select
            value={facingFilter}
            onChange={(e) => setFacingFilter(e.target.value)}
            aria-label="Filter by facing"
            className="rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-bold text-stone-700 outline-none focus:border-amber-700"
          >
            <option value="ALL">All Facings ({plots.length})</option>
            {facingOptions.map((opt) => (
              <option key={opt.facing} value={opt.facing}>
                {opt.facing} Facing ({opt.count})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setCornerOnly((c) => !c)}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition ${
              cornerOnly
                ? 'bg-amber-500 text-stone-950 shadow-2xs'
                : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
            }`}
          >
            <Star className="h-3 w-3" />
            Corner
          </button>

          {selectedPlotIds.length > 0 && (
            <button
              type="button"
              onClick={onClearSelection}
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-950 ring-1 ring-amber-300/80 transition hover:bg-amber-200"
            >
              <span>{selectedPlotIds.length} Selected</span>
              <span className="text-amber-700">× Clear</span>
            </button>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setFacingFilter('ALL');
                setCornerOnly(false);
              }}
              className="rounded-full px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-50 hover:underline"
            >
              Showing {filteredPlots.length}/{plots.length} • Reset
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Unit Switcher */}
          <div className="flex rounded-full border border-stone-200 bg-white p-0.5 text-[11px] font-bold">
            {(['sqft', 'cents', 'sqyd'] as AreaUnit[]).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => onAreaUnitChange(u)}
                className={`rounded-full px-2.5 py-1 transition ${
                  areaUnit === u
                    ? 'bg-amber-700 text-white'
                    : 'text-stone-500 hover:text-stone-900'
                }`}
              >
                {u === 'sqft' ? 'sq.ft' : u === 'cents' ? 'Cents' : 'sq.yd'}
              </button>
            ))}
          </div>

          {/* Map / Grid Toggle */}
          <div className="flex rounded-full border border-stone-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                viewMode === 'map'
                  ? 'bg-stone-800 text-white'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              <MapIcon className="h-3 w-3" />
              Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                viewMode === 'grid'
                  ? 'bg-stone-800 text-white'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              <LayoutGrid className="h-3 w-3" />
              Grid
            </button>
          </div>
        </div>
      </div>

      {/* Main View Area */}
      {viewMode === 'grid' ? (
        filteredPlots.length === 0 ? (
          <div className="flex h-[320px] flex-col items-center justify-center bg-[#F5F2EB] p-8 text-center">
            <Compass className="h-9 w-9 text-stone-400" />
            <p className="mt-2 font-display text-sm font-bold text-stone-800">
              No plots match the selected filters
            </p>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setFacingFilter('ALL');
                setCornerOnly(false);
              }}
              className="mt-3 rounded-full bg-amber-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-amber-800"
            >
              Reset Filters
            </button>
          </div>
        ) : (
        <div className="grid max-h-[580px] grid-cols-2 gap-3 overflow-y-auto bg-[#F5F2EB] p-4 sm:grid-cols-3 md:grid-cols-4">
          {filteredPlots.map((plot) => {
            const effStatus = getEffectiveStatus(plot, nowMs);
            const isHeldByMe = effStatus === 'held' && plot.held_by_session === sessionId;
            const isSelected = selectedSet.has(plot.id);

            return (
              <button
                key={plot.id}
                type="button"
                onClick={() => onTogglePlot(plot)}
                className={`flex flex-col rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5 hover:shadow-md ${
                  isSelected
                    ? 'border-amber-700 ring-2 ring-amber-600/30 bg-amber-50/40'
                    : effStatus === 'available'
                      ? 'border-emerald-200 bg-white hover:border-emerald-400'
                      : effStatus === 'booked'
                        ? 'border-rose-200 bg-rose-50/50'
                        : isHeldByMe
                          ? 'border-blue-300 bg-blue-50/70'
                          : effStatus === 'held'
                            ? 'border-amber-300 bg-amber-50/70'
                            : 'border-slate-200 bg-slate-100/70'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-base font-extrabold text-stone-900">
                    #{plot.plot_number}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      effStatus === 'available'
                        ? 'bg-emerald-100 text-emerald-800'
                        : isHeldByMe
                          ? 'bg-blue-600 text-white'
                          : effStatus === 'held'
                            ? 'bg-amber-200 text-amber-900'
                            : effStatus === 'booked'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {isHeldByMe
                      ? formatCountdown(plot.hold_expires_at, nowMs)
                      : effStatus === 'held'
                        ? formatCountdown(plot.hold_expires_at, nowMs)
                        : effStatus}
                  </span>
                </div>
                <div className="mt-1.5 text-xs font-medium text-stone-600">
                  {formatArea(plot.area_sqft, areaUnit)} • {plot.dimensions}
                </div>
                <div className="mt-0.5 flex items-center justify-between text-[11px] text-stone-500">
                  <span>{plot.facing}</span>
                  {plot.is_corner && (
                    <span className="font-bold text-amber-700">★ Corner</span>
                  )}
                </div>
                <div className="mt-2.5 border-t border-stone-100 pt-2 font-display text-sm font-extrabold text-[#0B3B2E]">
                  {formatINRShort(plot.total_price)}
                </div>
              </button>
            );
          })}
        </div>
        )
      ) : (
        <div
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className={`relative h-[510px] w-full select-none overflow-hidden bg-[#F3EFE6] sm:h-[590px] ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {/* Architectural drafting dot grid */}
          <div
            className="pointer-events-none absolute inset-0 opacity-50"
            style={{
              backgroundImage: 'radial-gradient(circle, #c8c1b2 1px, transparent 1px)',
              backgroundSize: '22px 22px',
            }}
          />

          {/* Floating Glass Compass Rose (Top-Right) */}
          <div className="glass-hud pointer-events-none absolute right-4 top-4 z-10 flex flex-col items-center rounded-2xl px-3 py-2">
            <span className="text-[10px] font-extrabold tracking-widest text-stone-800">N</span>
            <Compass className="h-5 w-5 text-amber-700" />
          </div>

          {/* Floating Glass Hover Inspection Pill (Top-Left) */}
          {hoveredPlot && (
            <div className="glass-hud animate-fade-up pointer-events-none absolute left-4 top-4 z-10 rounded-2xl px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-extrabold text-stone-900">
                  Plot #{hoveredPlot.plot_number}
                </span>
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-600">
                  Block {hoveredPlot.block}
                </span>
                {hoveredPlot.is_corner && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                    ★ CORNER
                  </span>
                )}
              </div>
              <div className="mt-1 flex items-center gap-2.5 text-xs text-stone-600">
                <span className="font-semibold">
                  {formatArea(hoveredPlot.area_sqft, areaUnit)}
                </span>
                <span className="text-stone-300">|</span>
                <span>{hoveredPlot.dimensions}</span>
                <span className="text-stone-300">|</span>
                <span>{hoveredPlot.facing}</span>
                <span className="text-stone-300">|</span>
                <span className="font-display font-extrabold tabular-nums text-amber-800">
                  {formatINRShort(hoveredPlot.total_price)}
                </span>
              </div>
            </div>
          )}

          {/* Floating Glass Zoom HUD (Bottom-Right) */}
          <div className="glass-hud absolute bottom-4 right-4 z-10 flex items-center rounded-full p-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.2).toFixed(2))))}
              className="rounded-full p-2 text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
              title="Zoom Out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="min-w-[46px] text-center font-mono text-[11px] font-bold text-stone-700">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.2).toFixed(2))))}
              className="rounded-full p-2 text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
              title="Zoom In"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={resetView}
              className="ml-0.5 rounded-full border-l border-stone-200 p-2 text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
              title="Reset View"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Interactive SVG Masterplan */}
          <div
            className="flex h-full w-full items-center justify-center p-2"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
              transition: isDragging ? 'none' : 'transform 130ms ease-out',
            }}
          >
            <svg
              viewBox={`0 0 ${layout.svg_width} ${layout.svg_height}`}
              className="h-full max-h-full w-full max-w-full"
            >
              <defs>
                <filter id="plotShadow" x="-10%" y="-10%" width="120%" height="125%">
                  <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#1c1917" floodOpacity="0.08" />
                </filter>
                <filter id="selectedGlow" x="-15%" y="-15%" width="130%" height="130%">
                  <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#0B3B2E" floodOpacity="0.28" />
                </filter>
                <linearGradient id="roadGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#334155" />
                  <stop offset="50%" stopColor="#1E293B" />
                  <stop offset="100%" stopColor="#334155" />
                </linearGradient>
                <linearGradient id="parkGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#DCFCE7" />
                  <stop offset="100%" stopColor="#BBF7D0" />
                </linearGradient>
                <pattern
                  id="bookedHatch"
                  width="8"
                  height="8"
                  patternTransform="rotate(45 0 0)"
                  patternUnits="userSpaceOnUse"
                >
                  <line x1="0" y1="0" x2="0" y2="8" stroke="#fda4af" strokeWidth="2" />
                </pattern>
              </defs>

              {/* Masterplan Outer Architectural Compound Wall */}
              <rect
                x="18"
                y="22"
                width={layout.svg_width - 36}
                height={layout.svg_height - 40}
                rx="18"
                fill="#FFFFFF"
                stroke="#D6CFC2"
                strokeWidth="3"
              />
              <rect
                x="24"
                y="28"
                width={layout.svg_width - 48}
                height={layout.svg_height - 52}
                rx="14"
                fill="#FCFBF8"
                stroke="#E7E2D8"
                strokeWidth="1"
                strokeDasharray="6 4"
              />

              {/* Infrastructure Features */}
              {layout.features.map((feat, i) => {
                if (feat.type === 'road') {
                  return (
                    <g key={`feat-${i}`}>
                      {/* Sidewalk/curb */}
                      <rect
                        x={feat.x - 2}
                        y={feat.y - 2}
                        width={feat.width + 4}
                        height={feat.height + 4}
                        rx="6"
                        fill="#CBD5E1"
                      />
                      <rect
                        x={feat.x}
                        y={feat.y}
                        width={feat.width}
                        height={feat.height}
                        rx="4"
                        fill="url(#roadGrad)"
                      />
                      {feat.vertical ? (
                        <line
                          x1={feat.x + feat.width / 2}
                          y1={feat.y + 10}
                          x2={feat.x + feat.width / 2}
                          y2={feat.y + feat.height - 10}
                          stroke="#94A3B8"
                          strokeWidth="1.5"
                          strokeDasharray="8 8"
                        />
                      ) : (
                        <line
                          x1={feat.x + 14}
                          y1={feat.y + feat.height / 2}
                          x2={feat.x + feat.width - 14}
                          y2={feat.y + feat.height / 2}
                          stroke="#94A3B8"
                          strokeWidth="1.5"
                          strokeDasharray="10 10"
                        />
                      )}
                      <text
                        x={feat.x + feat.width / 2}
                        y={feat.y + feat.height / 2 + 3.5}
                        textAnchor="middle"
                        fill="#F1F5F9"
                        fontSize="9.5"
                        fontWeight="700"
                        letterSpacing="1.6"
                        transform={
                          feat.vertical
                            ? `rotate(-90 ${feat.x + feat.width / 2} ${feat.y + feat.height / 2})`
                            : undefined
                        }
                      >
                        {feat.label}
                      </text>
                    </g>
                  );
                }

                if (feat.type === 'park') {
                  return (
                    <g key={`feat-${i}`}>
                      <rect
                        x={feat.x}
                        y={feat.y}
                        width={feat.width}
                        height={feat.height}
                        rx="12"
                        fill="url(#parkGrad)"
                        stroke="#86EFAC"
                        strokeWidth="2"
                      />
                      {/* Walking path oval */}
                      <ellipse
                        cx={feat.x + feat.width / 2}
                        cy={feat.y + feat.height / 2}
                        rx={feat.width * 0.36}
                        ry={feat.height * 0.34}
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="3"
                        strokeDasharray="4 3"
                        opacity="0.7"
                      />
                      {/* Decorative tree canopies */}
                      <circle cx={feat.x + 26} cy={feat.y + 28} r="13" fill="#4ADE80" opacity="0.65" />
                      <circle cx={feat.x + feat.width - 26} cy={feat.y + feat.height - 28} r="15" fill="#4ADE80" opacity="0.65" />
                      <circle cx={feat.x + feat.width - 30} cy={feat.y + 30} r="10" fill="#22C55E" opacity="0.5" />
                      <circle cx={feat.x + 30} cy={feat.y + feat.height - 26} r="11" fill="#22C55E" opacity="0.45" />
                      <text
                        x={feat.x + feat.width / 2}
                        y={feat.y + feat.height / 2 + 4}
                        textAnchor="middle"
                        fill="#14532D"
                        fontSize="10.5"
                        fontWeight="800"
                        letterSpacing="0.5"
                      >
                        {feat.label}
                      </text>
                    </g>
                  );
                }

                if (feat.type === 'amenity') {
                  return (
                    <g key={`feat-${i}`}>
                      <rect
                        x={feat.x}
                        y={feat.y}
                        width={feat.width}
                        height={feat.height}
                        rx="12"
                        fill="#E0F2FE"
                        stroke="#7DD3FC"
                        strokeWidth="2"
                      />
                      <rect
                        x={feat.x + 10}
                        y={feat.y + 10}
                        width={feat.width - 20}
                        height={feat.height - 20}
                        rx="7"
                        fill="#BAE6FD"
                        opacity="0.45"
                      />
                      <text
                        x={feat.x + feat.width / 2}
                        y={feat.y + feat.height / 2 + 4}
                        textAnchor="middle"
                        fill="#0C4A6E"
                        fontSize="10.5"
                        fontWeight="800"
                      >
                        {feat.label}
                      </text>
                    </g>
                  );
                }

                if (feat.type === 'cad_path' && feat.d) {
                  return (
                    <path
                      key={`feat-${i}`}
                      d={feat.d}
                      fill={feat.fill || 'none'}
                      stroke={feat.stroke || '#475569'}
                      strokeWidth={feat.strokeWidth || 1.4}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  );
                }

                if (feat.type === 'cad_text') {
                  return (
                    <text
                      key={`feat-${i}`}
                      x={feat.x}
                      y={feat.y}
                      textAnchor="middle"
                      fill="#334155"
                      fontSize={feat.fontSize || 10}
                      fontWeight="700"
                      letterSpacing="0.8"
                    >
                      {feat.label}
                    </text>
                  );
                }

                return (
                  <g key={`feat-${i}`}>
                    <rect
                      x={feat.x}
                      y={feat.y}
                      width={feat.width}
                      height={feat.height}
                      rx="6"
                      fill="#C89B3C"
                      stroke="#FEF3C7"
                      strokeWidth="1.5"
                    />
                    <text
                      x={feat.x + feat.width / 2}
                      y={feat.y + feat.height / 2 + 3.5}
                      textAnchor="middle"
                      fill="#1C1917"
                      fontSize="9"
                      fontWeight="800"
                      letterSpacing="0.9"
                    >
                      {feat.label}
                    </text>
                  </g>
                );
              })}

              {/* Interactive Plots */}
              {plots.map((plot) => {
                const effStatus = getEffectiveStatus(plot, nowMs);
                const isHeldByMe = effStatus === 'held' && plot.held_by_session === sessionId;
                const isSelected = selectedSet.has(plot.id);
                const isHovered = hoveredPlot?.id === plot.id;
                const isDimmed = !matchingPlotIds.has(plot.id);

                let fill = '#ECFDF5';
                let stroke = '#10B981';
                let textColor = '#064E3B';
                let subColor = '#047857';

                if (effStatus === 'booked') {
                  fill = '#FFF1F2';
                  stroke = '#F43F5E';
                  textColor = '#881337';
                  subColor = '#BE123C';
                } else if (effStatus === 'blocked') {
                  fill = '#E2E8F0';
                  stroke = '#94A3B8';
                  textColor = '#475569';
                  subColor = '#64748B';
                } else if (isHeldByMe) {
                  fill = '#EFF6FF';
                  stroke = '#2563EB';
                  textColor = '#1E3A8A';
                  subColor = '#1D4ED8';
                } else if (effStatus === 'held') {
                  fill = '#FFFBEB';
                  stroke = '#F59E0B';
                  textColor = '#78350F';
                  subColor = '#B45309';
                }

                const cx = plot.svg_x + plot.svg_width / 2;
                const cy = plot.svg_y + plot.svg_height / 2;
                const dense = plot.svg_width < 66 || plot.svg_height < 68;
                const compact = !dense && (plot.svg_width < 88 || plot.svg_height < 92);

                return (
                  <g
                    key={plot.id}
                    data-plot-node="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTogglePlot(plot);
                    }}
                    onMouseEnter={() => setHoveredPlot(plot)}
                    onMouseLeave={() => setHoveredPlot(null)}
                    className="cursor-pointer transition-opacity duration-200"
                    opacity={isDimmed ? 0.22 : 1}
                    filter={isSelected || isHovered ? 'url(#selectedGlow)' : 'url(#plotShadow)'}
                  >
                    {/* Active hold outer halo */}
                    {isHeldByMe &&
                      (plot.svg_points ? (
                        <polygon
                          points={plot.svg_points}
                          fill="none"
                          stroke="#3B82F6"
                          strokeWidth="4"
                          strokeDasharray="5 3"
                        />
                      ) : (
                        <rect
                          x={plot.svg_x - 3}
                          y={plot.svg_y - 3}
                          width={plot.svg_width + 6}
                          height={plot.svg_height + 6}
                          rx="9"
                          fill="none"
                          stroke="#3B82F6"
                          strokeWidth="2.5"
                          strokeDasharray="4 3"
                        />
                      ))}

                    {plot.svg_points ? (
                      <polygon
                        points={plot.svg_points}
                        fill={fill}
                        stroke={isSelected ? '#0f172a' : stroke}
                        strokeWidth={isSelected ? 3.5 : isHovered ? 2.5 : 1.75}
                        strokeLinejoin="round"
                      />
                    ) : (
                      <rect
                        x={plot.svg_x}
                        y={plot.svg_y}
                        width={plot.svg_width}
                        height={plot.svg_height}
                        rx="8"
                        fill={fill}
                        stroke={isSelected ? '#0f172a' : stroke}
                        strokeWidth={isSelected ? 3.5 : isHovered ? 2.5 : 1.75}
                      />
                    )}

                    {effStatus === 'booked' &&
                      (plot.svg_points ? (
                        <polygon
                          points={plot.svg_points}
                          fill="url(#bookedHatch)"
                          opacity="0.4"
                        />
                      ) : (
                        <rect
                          x={plot.svg_x}
                          y={plot.svg_y}
                          width={plot.svg_width}
                          height={plot.svg_height}
                          rx="8"
                          fill="url(#bookedHatch)"
                          opacity="0.4"
                        />
                      ))}

                    {/* Selected toggle checkmark badge */}
                    {isSelected && (
                      <g>
                        <circle
                          cx={plot.svg_x + 9}
                          cy={plot.svg_y + 9}
                          r={dense ? '5.5' : '7'}
                          fill="#B45309"
                          stroke="#FFFFFF"
                          strokeWidth="1.5"
                        />
                        <text
                          x={plot.svg_x + 9}
                          y={plot.svg_y + (dense ? 11.5 : 12)}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize={dense ? '7' : '9'}
                          fontWeight="900"
                        >
                          ✓
                        </text>
                      </g>
                    )}

                    {/* Top-left Facing mini-tag */}
                    {!dense && !isSelected && (
                      <text
                        x={plot.svg_x + 7}
                        y={plot.svg_y + 13}
                        fill={subColor}
                        fontSize="8"
                        fontWeight="800"
                        opacity="0.7"
                      >
                        {shortFacing(plot.facing)}
                      </text>
                    )}

                    {/* Top-right Corner gold badge */}
                    {plot.is_corner && (
                      <circle
                        cx={plot.svg_x + plot.svg_width - (dense ? 6 : 9)}
                        cy={plot.svg_y + (dense ? 7 : 10)}
                        r={dense ? '3' : '4.5'}
                        fill="#D97706"
                        stroke="#FFFFFF"
                        strokeWidth="1"
                      />
                    )}

                    {/* Plot Number */}
                    <text
                      x={cx}
                      y={cy - (dense ? 3 : compact ? 4 : 8)}
                      textAnchor="middle"
                      fill={textColor}
                      fontSize={dense ? '9.5' : compact ? '12.5' : '15'}
                      fontWeight="800"
                    >
                      #{plot.plot_number}
                    </text>

                    {/* Area */}
                    <text
                      x={cx}
                      y={cy + (dense ? 7 : compact ? 9 : 8)}
                      textAnchor="middle"
                      fill={subColor}
                      fontSize={dense ? '7' : compact ? '9' : '10'}
                      fontWeight="600"
                    >
                      {areaUnit === 'sqft'
                        ? `${plot.area_sqft} sft`
                        : areaUnit === 'cents'
                          ? `${(plot.area_sqft / 435.6).toFixed(1)} ct`
                          : `${Math.round(plot.area_sqft / 9)} syd`}
                    </text>

                    {/* Bottom Status / Price / Countdown */}
                    <text
                      x={cx}
                      y={cy + (dense ? 16 : compact ? 22 : 24)}
                      textAnchor="middle"
                      fill={textColor}
                      fontSize={dense ? '7' : '9'}
                      fontWeight="800"
                    >
                      {effStatus === 'booked'
                        ? 'SOLD'
                        : effStatus === 'blocked'
                          ? 'RESERVED'
                          : effStatus === 'held'
                            ? `${isHeldByMe ? 'LOCKED' : 'HELD'} ${formatCountdown(plot.hold_expires_at, nowMs)}`
                            : formatINRShort(plot.total_price)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      {/* Bottom Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200/80 bg-white px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-semibold text-stone-700">
            <span className="h-3.5 w-3.5 rounded-md border-2 border-emerald-500 bg-emerald-50" />
            Available ({stats.available})
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-stone-700">
            <span className="h-3.5 w-3.5 rounded-md border-2 border-blue-600 bg-blue-50" />
            Your Lock
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-stone-700">
            <span className="h-3.5 w-3.5 rounded-md border-2 border-amber-500 bg-amber-50" />
            Held ({stats.held})
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-stone-700">
            <span className="h-3.5 w-3.5 rounded-md border-2 border-rose-500 bg-rose-50" />
            Booked ({stats.booked})
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-stone-700">
            <span className="h-3.5 w-3.5 rounded-md border-2 border-slate-400 bg-slate-200" />
            Reserved ({stats.blocked})
          </span>
        </div>
        <span className="hidden text-[11px] font-medium text-stone-400 sm:inline">
          Click plots to toggle select multiple • Scroll to zoom • Drag to pan
        </span>
      </div>
    </div>
  );
}

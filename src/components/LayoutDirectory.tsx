import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BadgeCheck,
  Building,
  Lock,
  MapPin,
  Search,
  Sparkles,
} from 'lucide-react';
import { Layout, Plot } from '../types';
import { formatINRShort, getEffectiveStatus } from '../utils/format';

interface LayoutDirectoryProps {
  layouts: Layout[];
  plots: Plot[];
  nowMs: number;
  onSelectLayout: (layoutId: string) => void;
}

export function LayoutDirectory({
  layouts,
  plots,
  nowMs,
  onSelectLayout,
}: LayoutDirectoryProps) {
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState<string>('ALL');

  const cities = useMemo(
    () => Array.from(new Set(layouts.map((l) => l.city))).sort(),
    [layouts]
  );

  const filteredLayouts = useMemo(() => {
    return layouts.filter((layout) => {
      const matchesCity = cityFilter === 'ALL' || layout.city === cityFilter;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        layout.name.toLowerCase().includes(q) ||
        layout.location.toLowerCase().includes(q) ||
        layout.city.toLowerCase().includes(q) ||
        layout.rera_number.toLowerCase().includes(q);
      return matchesCity && matchesSearch;
    });
  }, [layouts, cityFilter, search]);

  const totals = useMemo(() => {
    const available = plots.filter((p) => getEffectiveStatus(p, nowMs) === 'available').length;
    const held = plots.filter((p) => getEffectiveStatus(p, nowMs) === 'held').length;
    return { totalLayouts: layouts.length, totalPlots: plots.length, available, held };
  }, [layouts, plots, nowMs]);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 lg:px-8">
      {/* Architectural Gallery Editorial Header (No heavy dark box) */}
      <section className="animate-fade-up flex flex-col justify-between gap-8 border-b border-stone-200/80 pb-9 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-200/90 bg-white px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-amber-800 shadow-2xs">
            <Lock className="h-3 w-3 text-amber-700" />
            Atomic Live Plot Reservation
          </div>
          <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-stone-900 sm:text-5xl">
            Curated Plotted Estates,{' '}
            <span className="font-editorial font-normal italic text-amber-700">
              Reserved Live.
            </span>
          </h1>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-stone-600">
            Explore DTCP, CMDA &amp; RERA-approved residential layouts with interactive masterplans.
            Lock your preferred plot exclusively for 5 minutes with zero double-booking.
          </p>
        </div>

        {/* Crisp Architectural Metric Strip */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <div className="min-w-[106px] rounded-2xl border border-stone-200/80 bg-white px-4 py-3.5 shadow-2xs">
            <div className="text-[10px] font-bold uppercase tracking-widest text-stone-400">
              Layouts
            </div>
            <div className="mt-1 font-display text-2xl font-extrabold tabular-nums text-stone-900">
              {totals.totalLayouts}
            </div>
          </div>
          <div className="min-w-[106px] rounded-2xl border border-stone-200/80 bg-white px-4 py-3.5 shadow-2xs">
            <div className="text-[10px] font-bold uppercase tracking-widest text-stone-400">
              Open Plots
            </div>
            <div className="mt-1 font-display text-2xl font-extrabold tabular-nums text-amber-700">
              {totals.available}
            </div>
          </div>
          <div className="min-w-[106px] rounded-2xl border border-stone-200/80 bg-white px-4 py-3.5 shadow-2xs">
            <div className="text-[10px] font-bold uppercase tracking-widest text-stone-400">
              Live Holds
            </div>
            <div className="mt-1 font-display text-2xl font-extrabold tabular-nums text-stone-900">
              {totals.held}
            </div>
          </div>
        </div>
      </section>

      {/* Airbnb-style Unified Floating Filter Bar */}
      <div className="mt-7 flex flex-col gap-3 rounded-2xl border border-stone-200/80 bg-white p-2.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by layout name, locality, city, or RERA number..."
            className="w-full rounded-xl bg-transparent py-2 pl-10 pr-4 text-sm text-stone-900 placeholder:text-stone-400 outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-stone-100 pt-2 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
          <button
            type="button"
            onClick={() => setCityFilter('ALL')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              cityFilter === 'ALL'
                ? 'bg-stone-900 text-white shadow-2xs'
                : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
            }`}
          >
            All ({layouts.length})
          </button>
          {cities.map((city) => (
            <button
              key={city}
              type="button"
              onClick={() => setCityFilter(city)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                cityFilter === city
                  ? 'bg-stone-900 text-white shadow-2xs'
                  : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
              }`}
            >
              {city}
            </button>
          ))}
        </div>
      </div>

      {/* Architectural Gallery Layout Cards */}
      {filteredLayouts.length === 0 ? (
        <div className="mt-12 rounded-3xl border border-dashed border-stone-300 bg-white p-14 text-center">
          <Building className="mx-auto h-10 w-10 text-stone-400" />
          <h3 className="mt-3 font-display text-lg font-bold text-stone-900">
            No matching layouts found
          </h3>
          <p className="mt-1 text-sm text-stone-500">
            Try clearing your search or selecting another city.
          </p>
        </div>
      ) : (
        <div className="mt-8 grid gap-7 md:grid-cols-2 lg:grid-cols-3">
          {filteredLayouts.map((layout, idx) => {
            const layoutPlots = plots.filter((p) => p.layout_id === layout.id);
            const availableCount = layoutPlots.filter(
              (p) => getEffectiveStatus(p, nowMs) === 'available'
            ).length;
            const heldCount = layoutPlots.filter(
              (p) => getEffectiveStatus(p, nowMs) === 'held'
            ).length;
            const bookedCount = layoutPlots.filter(
              (p) => getEffectiveStatus(p, nowMs) === 'booked'
            ).length;
            const totalCount = layoutPlots.length;
            const minPrice = layoutPlots.length
              ? Math.min(...layoutPlots.map((p) => p.total_price))
              : layout.base_price_per_sqft * 1200;
            const soldPct = totalCount > 0 ? Math.round((bookedCount / totalCount) * 100) : 0;

            return (
              <article
                key={layout.id}
                onClick={() => onSelectLayout(layout.id)}
                style={{ animationDelay: `${idx * 45}ms` }}
                className="gallery-card animate-fade-up group flex cursor-pointer flex-col overflow-hidden rounded-[24px]"
              >
                {/* Clean Architectural Header Strip (Warm Pearl + Subtle Drafting Dots) */}
                <div className="relative border-b border-stone-100 bg-[#FAF8F4] px-6 pb-5 pt-5">
                  <div
                    className="pointer-events-none absolute inset-0 opacity-35"
                    style={{
                      backgroundImage: 'radial-gradient(#d6cfc2 1px, transparent 1px)',
                      backgroundSize: '16px 16px',
                    }}
                  />
                  <div className="relative flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-200/90 bg-white px-2.5 py-1 text-[10.5px] font-bold text-stone-700 shadow-2xs">
                      <BadgeCheck className="h-3.5 w-3.5 text-amber-700" />
                      {layout.approval_type}
                    </span>
                    <span className="rounded-full bg-amber-100/80 px-2.5 py-1 font-mono text-[10.5px] font-bold text-amber-900">
                      {layout.total_acres} Acres
                    </span>
                  </div>

                  <h2 className="relative mt-4 font-display text-[21px] font-extrabold tracking-tight text-stone-900 transition-colors group-hover:text-amber-800">
                    {layout.name}
                  </h2>
                  <p className="relative mt-1.5 flex items-start gap-1.5 text-xs text-stone-500">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                    <span className="line-clamp-1">
                      {layout.location}, {layout.city}
                    </span>
                  </p>
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col p-6">
                  <p className="line-clamp-2 text-[13px] leading-relaxed text-stone-600">
                    {layout.description}
                  </p>

                  {/* 3-Column Editorial Spec Strip */}
                  <div className="mt-5 grid grid-cols-3 divide-x divide-stone-100 rounded-2xl border border-stone-100 bg-[#FAF8F4]/70 py-3">
                    <div className="px-3">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                        From
                      </div>
                      <div className="mt-0.5 font-display text-[15px] font-extrabold tabular-nums text-stone-900">
                        {formatINRShort(minPrice)}
                      </div>
                    </div>
                    <div className="px-3">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                        Rate
                      </div>
                      <div className="mt-0.5 font-mono text-[13px] font-bold text-stone-800">
                        ₹{layout.base_price_per_sqft.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className="px-3">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                        Open
                      </div>
                      <div className="mt-0.5 font-display text-[15px] font-extrabold tabular-nums text-amber-700">
                        {availableCount}
                        <span className="text-[11px] font-medium text-stone-400">/{totalCount}</span>
                      </div>
                    </div>
                  </div>

                  {/* Minimal Availability Bar */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-[11px] font-medium text-stone-500">
                      <span>
                        {heldCount > 0 ? (
                          <span className="font-semibold text-amber-700">
                            {heldCount} currently held live
                          </span>
                        ) : (
                          `${soldPct}% booked`
                        )}
                      </span>
                      <span className="font-mono text-[10.5px] text-stone-400">
                        {layout.rera_number}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                      <div
                        className="h-full rounded-full bg-amber-600 transition-all duration-500"
                        style={{
                          width: `${totalCount ? ((bookedCount + heldCount) / totalCount) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Subtle Amenities */}
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {layout.amenities.slice(0, 3).map((amenity) => (
                      <span
                        key={amenity}
                        className="inline-flex items-center gap-1 rounded-full border border-stone-200/70 bg-white px-2.5 py-0.5 text-[11px] font-medium text-stone-600"
                      >
                        <Sparkles className="h-2.5 w-2.5 text-amber-600" />
                        {amenity}
                      </span>
                    ))}
                    {layout.amenities.length > 3 && (
                      <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold text-stone-500">
                        +{layout.amenities.length - 3}
                      </span>
                    )}
                  </div>

                  {/* Tactile Gallery CTA */}
                  <div className="mt-auto pt-5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectLayout(layout.id);
                      }}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 px-4 py-3 text-[13.5px] font-bold text-white shadow-2xs transition duration-200 group-hover:bg-amber-700"
                    >
                      Explore Interactive Masterplan
                      <ArrowUpRight className="h-4 w-4 text-amber-300 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

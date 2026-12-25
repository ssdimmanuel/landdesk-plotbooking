import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileCode2,
  FileText,
  Grid,
  IndianRupee,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { CadUnit, ParsedDxfResult, parseDxfFile } from '../lib/dxfImporter';
import {
  Booking,
  BulkRateUpdateInput,
  EditPlotDetailsInput,
  Layout,
  NewLayoutInput,
  Plot,
  PlotFacing,
} from '../types';
import {
  formatCountdown,
  formatINR,
  formatINRShort,
  getEffectiveStatus,
} from '../utils/format';

interface AdminDashboardProps {
  layouts: Layout[];
  plots: Plot[];
  bookings: Booking[];
  nowMs: number;
  onUpdatePlot: (
    plotId: string,
    newStatus?: 'available' | 'blocked',
    newPricePerSqft?: number
  ) => Promise<void>;
  onEditPlotDetails: (
    input: EditPlotDetailsInput
  ) => Promise<{ success: boolean; error?: string }>;
  onBulkUpdateRate: (
    input: BulkRateUpdateInput
  ) => Promise<{ success: boolean; updated_count?: number; error?: string }>;
  onCancelBooking: (bookingId: string) => Promise<void>;
  onCreateLayout: (input: NewLayoutInput) => Promise<{ success: boolean; error?: string }>;
  onSetLayoutStatus: (layoutId: string, status: Layout['status']) => Promise<void>;
  onOpenReceipt: (booking: Booking) => void;
  onViewLayoutMap: (layoutId: string) => void;
}

export function AdminDashboard({
  layouts,
  plots,
  bookings,
  nowMs,
  onUpdatePlot,
  onEditPlotDetails,
  onBulkUpdateRate,
  onCancelBooking,
  onCreateLayout,
  onSetLayoutStatus,
  onOpenReceipt,
  onViewLayoutMap,
}: AdminDashboardProps) {
  const [section, setSection] = useState<'layouts' | 'inventory' | 'bookings' | 'archived'>(
    'layouts'
  );
  const activeLayouts = useMemo(
    () => layouts.filter((l) => l.status !== 'archived'),
    [layouts]
  );
  const archivedLayouts = useMemo(
    () => layouts.filter((l) => l.status === 'archived'),
    [layouts]
  );
  const [selectedLayoutId, setSelectedLayoutId] = useState<string>(
    activeLayouts[0]?.id ?? layouts[0]?.id ?? ''
  );
  const [searchBooking, setSearchBooking] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Inline Plot Editor state
  const [editingPlotId, setEditingPlotId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditPlotDetailsInput | null>(null);
  const [savingPlot, setSavingPlot] = useState(false);
  const [inventoryNotice, setInventoryNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Bulk Rate Revision state
  const [showBulkBar, setShowBulkBar] = useState(false);
  const [bulkMode, setBulkMode] = useState<'adjust' | 'set_flat'>('adjust');
  const [bulkAmount, setBulkAmount] = useState('150');
  const [bulkOnlyAvailable, setBulkOnlyAvailable] = useState(true);
  const [bulkBusy, setBulkBusy] = useState(false);

  const ALL_FACINGS: PlotFacing[] = [
    'East',
    'North',
    'West',
    'South',
    'North-East',
    'North-West',
    'South-East',
    'South-West',
  ];

  const startEditPlot = (plot: Plot) => {
    setInventoryNotice(null);
    setEditingPlotId(plot.id);
    setEditDraft({
      plotId: plot.id,
      area_sqft: plot.area_sqft,
      dimensions: plot.dimensions,
      facing: plot.facing,
      is_corner: plot.is_corner,
      road_width_ft: plot.road_width_ft,
      price_per_sqft: plot.price_per_sqft,
      block: plot.block,
    });
  };

  const handleSavePlotEdit = async () => {
    if (!editDraft) return;
    setSavingPlot(true);
    setInventoryNotice(null);
    const res = await onEditPlotDetails(editDraft);
    if (!res.success) {
      setInventoryNotice({ type: 'err', text: res.error ?? 'Failed to update plot.' });
    } else {
      setEditingPlotId(null);
      setEditDraft(null);
      setInventoryNotice({ type: 'ok', text: 'Plot details & price updated live.' });
    }
    setSavingPlot(false);
  };

  const handleApplyBulkRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLayoutId) return;
    setBulkBusy(true);
    setInventoryNotice(null);
    const res = await onBulkUpdateRate({
      layoutId: activeLayoutId,
      mode: bulkMode,
      amount: Number(bulkAmount),
      onlyAvailable: bulkOnlyAvailable,
    });
    if (!res.success) {
      setInventoryNotice({ type: 'err', text: res.error ?? 'Bulk update failed.' });
    } else {
      setInventoryNotice({
        type: 'ok',
        text: `Updated rates on ${res.updated_count ?? 0} plot(s).`,
      });
      setShowBulkBar(false);
    }
    setBulkBusy(false);
  };

  // Create layout form state (Chennai, Tamil Nadu defaults)
  const [form, setForm] = useState<NewLayoutInput>({
    name: '',
    developer_name: 'Stone & Acres Plot Developers',
    location: '',
    city: 'Chennai',
    state: 'Tamil Nadu',
    approval_type: 'DTCP & TNRERA Approved',
    rera_number: 'TN/01/Layout/0512/2026',
    total_acres: 5.5,
    base_price_per_sqft: 3200,
    description:
      'DTCP & TNRERA approved gated residential layout in Chennai with 33 ft blacktop roads, sweet potable groundwater, park, and 24/7 security.',
    amenities: [
      '33 ft Blacktop Road',
      'Sweet Potable Water',
      'Solar Street Lights',
      '24x7 Security',
    ],
    rows: 2,
    cols: 6,
    defaultAreaSqft: 1200,
    defaultDimensions: "30' × 40'",
    prefix: 'SA',
  });
  const [creating, setCreating] = useState(false);
  const [createErr, setCreateErr] = useState<string | null>(null);
  const [createMode, setCreateMode] = useState<'dxf' | 'grid'>('dxf');
  const [dxfRawText, setDxfRawText] = useState<string | null>(null);
  const [dxfFileName, setDxfFileName] = useState<string>('');
  const [cadUnit, setCadUnit] = useState<CadUnit>('feet');
  const [selectedPlotLayer, setSelectedPlotLayer] = useState<string>('');
  const [parsedDxf, setParsedDxf] = useState<ParsedDxfResult | null>(null);

  const reparseDxf = (
    raw: string,
    unit: CadUnit,
    layerOverride: string | undefined,
    basePrice: number
  ) => {
    try {
      const result = parseDxfFile(raw, {
        cadUnit: unit,
        plotLayer: layerOverride || undefined,
        basePricePerSqft: basePrice,
      });
      setParsedDxf(result);
      if (!layerOverride) {
        setSelectedPlotLayer(result.recommendedPlotLayer);
      }
      setCreateErr(null);
    } catch (err) {
      setParsedDxf(null);
      setCreateErr(err instanceof Error ? err.message : 'Failed to parse DXF file.');
    }
  };

  const handleDxfFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.dwf') || lower.endsWith('.dwfx')) {
      setCreateErr(
        'Autodesk .dwf/.dwfx is a proprietary binary format. In AutoCAD/ZWCAD, use "Save As -> AutoCAD DXF (.dxf)" and upload the .dxf file here for instant browser rendering.'
      );
      return;
    }
    const text = await file.text();
    setDxfFileName(file.name);
    setDxfRawText(text);
    reparseDxf(text, cadUnit, undefined, form.base_price_per_sqft);
  };

  const handleLoadSampleDxf = async (
    fileName = 'soul-park-google-map-layout.dxf',
    defaultName = 'Soul Park Enclave'
  ) => {
    try {
      const res = await fetch(`/${fileName}`);
      const text = await res.text();
      setDxfFileName(fileName);
      setDxfRawText(text);
      reparseDxf(text, 'feet', undefined, form.base_price_per_sqft);
      if (!form.name) {
        setForm((f) => ({
          ...f,
          name: defaultName,
          location: 'OMR Kelambakkam - Vandalur Road, Chennai',
          city: 'Chennai',
          state: 'Tamil Nadu',
          total_acres: 5.0,
        }));
      }
    } catch {
      setCreateErr('Could not load DXF file.');
    }
  };

  const activeLayoutId = selectedLayoutId || layouts[0]?.id || '';

  const kpis = useMemo(() => {
    const available = plots.filter((p) => getEffectiveStatus(p, nowMs) === 'available').length;
    const held = plots.filter((p) => getEffectiveStatus(p, nowMs) === 'held').length;
    const confirmedBookings = bookings.filter((b) => b.status === 'confirmed');
    const bookedValue = confirmedBookings.reduce((sum, b) => sum + b.total_price, 0);
    return {
      totalPlots: plots.length,
      available,
      held,
      confirmedCount: confirmedBookings.length,
      bookedValue,
    };
  }, [plots, bookings, nowMs]);

  const layoutPlots = useMemo(
    () => plots.filter((p) => p.layout_id === activeLayoutId),
    [plots, activeLayoutId]
  );

  const filteredBookings = useMemo(() => {
    const q = searchBooking.trim().toLowerCase();
    return bookings.filter((b) => {
      if (!q) return true;
      const layout = layouts.find((l) => l.id === b.layout_id);
      const plot = plots.find((p) => p.id === b.plot_id);
      return (
        b.booking_ref.toLowerCase().includes(q) ||
        b.customer_name.toLowerCase().includes(q) ||
        b.customer_phone.toLowerCase().includes(q) ||
        (layout?.name.toLowerCase().includes(q) ?? false) ||
        (plot?.plot_number.toLowerCase().includes(q) ?? false)
      );
    });
  }, [bookings, layouts, plots, searchBooking]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createMode === 'dxf' && (!parsedDxf || parsedDxf.plots.length === 0)) {
      setCreateErr('Please upload a .dxf file with at least one detected plot polygon (or switch to Quick Auto-Grid).');
      return;
    }
    setCreating(true);
    setCreateErr(null);
    const payload: NewLayoutInput =
      createMode === 'dxf' && parsedDxf
        ? {
            ...form,
            customSvgWidth: parsedDxf.svgWidth,
            customSvgHeight: parsedDxf.svgHeight,
            customFeatures: parsedDxf.features,
            customPlots: parsedDxf.plots.map((p) => ({
              ...p,
              price_per_sqft: Math.round(form.base_price_per_sqft * (p.is_corner ? 1.08 : 1)),
            })),
          }
        : form;

    const res = await onCreateLayout(payload);
    if (!res.success) {
      setCreateErr(res.error ?? 'Failed to create layout.');
    } else {
      setShowCreateModal(false);
      setForm((f) => ({ ...f, name: '', location: '' }));
      setDxfRawText(null);
      setDxfFileName('');
      setParsedDxf(null);
    }
    setCreating(false);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-stone-900 sm:text-3xl">
            Promoter Admin Dashboard
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Manage layouts, release active holds or bookings, and update live plot pricing.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-700 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-amber-800"
        >
          <Plus className="h-4 w-4 text-amber-200" />
          Add New Layout
        </button>
      </div>

      {/* KPI Cards */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            Available Inventory
            <Layers className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-stone-900">
            {kpis.available}{' '}
            <span className="text-sm font-medium text-stone-400">/ {kpis.totalPlots}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            Active 5-Min Holds
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-amber-600">
            {kpis.held}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            Confirmed Bookings
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-emerald-900">
            {kpis.confirmedCount}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            Total Booked Value
            <IndianRupee className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-stone-900">
            {formatINRShort(kpis.bookedValue)}
          </div>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-stone-200">
        {(
          [
            { id: 'layouts', label: `Layouts (${activeLayouts.length})` },
            { id: 'inventory', label: 'Plots & Inventory' },
            { id: 'bookings', label: `Bookings Register (${bookings.length})` },
            { id: 'archived', label: `Archived Projects (${archivedLayouts.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              section === tab.id
                ? 'border-amber-700 text-amber-900'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Section 1: Plot Inventory Table + Inline Editor + Bulk Rate Bar */}
      {section === 'inventory' && (
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 px-5 py-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
                Select Layout:
              </label>
              <select
                value={activeLayoutId}
                onChange={(e) => {
                  setSelectedLayoutId(e.target.value);
                  setEditingPlotId(null);
                  setEditDraft(null);
                  setInventoryNotice(null);
                }}
                className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-sm font-semibold text-stone-800 outline-none focus:border-amber-700"
              >
                {layouts.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.city}){l.status === 'archived' ? ' [Archived]' : ''}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setShowBulkBar((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                  showBulkBar
                    ? 'border-amber-700 bg-amber-700 text-white'
                    : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" />
                Bulk Update Rates
              </button>
            </div>
            {activeLayoutId && (
              <button
                type="button"
                onClick={() => onViewLayoutMap(activeLayoutId)}
                className="text-xs font-semibold text-amber-800 hover:underline"
              >
                View Interactive Map →
              </button>
            )}
          </div>

          {/* Bulk Rate Revision Bar */}
          {showBulkBar && (
            <form
              onSubmit={handleApplyBulkRate}
              className="flex flex-wrap items-end gap-3 border-b border-amber-200 bg-[#FBF6EC] px-5 py-3.5"
            >
              <div>
                <label className="block text-[11px] font-bold text-stone-600">Action</label>
                <select
                  value={bulkMode}
                  onChange={(e) => setBulkMode(e.target.value as 'adjust' | 'set_flat')}
                  className="mt-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800"
                >
                  <option value="adjust">Adjust by ±₹ / sq.ft</option>
                  <option value="set_flat">Set Flat ₹ / sq.ft</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-stone-600">
                  {bulkMode === 'adjust' ? 'Change (e.g. 150 or -100)' : 'New Rate (₹/sq.ft)'}
                </label>
                <input
                  type="number"
                  required
                  value={bulkAmount}
                  onChange={(e) => setBulkAmount(e.target.value)}
                  className="mt-1 w-36 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-stone-900 outline-none focus:border-amber-700"
                />
              </div>
              <label className="flex cursor-pointer items-center gap-1.5 pb-1.5 text-xs font-semibold text-stone-700">
                <input
                  type="checkbox"
                  checked={bulkOnlyAvailable}
                  onChange={(e) => setBulkOnlyAvailable(e.target.checked)}
                  className="h-4 w-4 rounded accent-amber-700"
                />
                Available plots only (skip booked)
              </label>
              <button
                type="submit"
                disabled={bulkBusy}
                className="rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-60"
              >
                {bulkBusy ? 'Applying...' : 'Apply Rate Update'}
              </button>
            </form>
          )}

          {/* Notice Banner */}
          {inventoryNotice && (
            <div
              className={`flex items-center justify-between border-b px-5 py-2.5 text-xs font-semibold ${
                inventoryNotice.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <span>{inventoryNotice.text}</span>
              <button
                type="button"
                onClick={() => setInventoryNotice(null)}
                className="text-current opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-stone-50 text-xs font-semibold uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-5 py-3">Plot #</th>
                  <th className="px-4 py-3">Area &amp; Dim</th>
                  <th className="px-4 py-3">Facing &amp; Road</th>
                  <th className="px-4 py-3">Rate / sq.ft</th>
                  <th className="px-4 py-3">Total Price</th>
                  <th className="px-4 py-3">Live Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {layoutPlots.map((plot) => {
                  const effStatus = getEffectiveStatus(plot, nowMs);
                  const isEditing = editingPlotId === plot.id && editDraft !== null;

                  if (isEditing && editDraft) {
                    const previewTotal = Math.round(
                      (Number(editDraft.area_sqft) || 0) * (Number(editDraft.price_per_sqft) || 0)
                    );
                    return (
                      <tr key={plot.id} className="bg-amber-50/50">
                        <td className="px-5 py-3">
                          <div className="font-bold text-stone-900">#{plot.plot_number}</div>
                          <input
                            type="text"
                            value={editDraft.block}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, block: e.target.value })
                            }
                            aria-label="Block"
                            placeholder="Blk"
                            className="mt-1 w-14 rounded border border-stone-300 bg-white px-1.5 py-0.5 text-[11px] font-semibold"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min={100}
                            value={editDraft.area_sqft}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, area_sqft: Number(e.target.value) })
                            }
                            aria-label="Area sq.ft"
                            className="w-24 rounded border border-stone-300 bg-white px-2 py-1 font-mono text-xs font-bold"
                          />
                          <input
                            type="text"
                            value={editDraft.dimensions}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, dimensions: e.target.value })
                            }
                            aria-label="Dimensions"
                            placeholder="30' × 40'"
                            className="mt-1 block w-24 rounded border border-stone-300 bg-white px-2 py-0.5 text-[11px]"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={editDraft.facing}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                facing: e.target.value as PlotFacing,
                              })
                            }
                            aria-label="Facing"
                            className="rounded border border-stone-300 bg-white px-2 py-1 text-xs font-semibold"
                          >
                            {ALL_FACINGS.map((f) => (
                              <option key={f} value={f}>
                                {f}
                              </option>
                            ))}
                          </select>
                          <div className="mt-1 flex items-center gap-2 text-[11px]">
                            <label className="inline-flex items-center gap-1 font-semibold text-stone-700">
                              <input
                                type="checkbox"
                                checked={editDraft.is_corner}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, is_corner: e.target.checked })
                                }
                                className="accent-amber-700"
                              />
                              Corner
                            </label>
                            <input
                              type="number"
                              min={10}
                              value={editDraft.road_width_ft}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  road_width_ft: Number(e.target.value),
                                })
                              }
                              aria-label="Road width ft"
                              className="w-12 rounded border border-stone-300 bg-white px-1 py-0.5 font-mono text-[11px]"
                            />
                            <span className="text-stone-400">ft</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="relative">
                            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-stone-400">
                              ₹
                            </span>
                            <input
                              type="number"
                              min={100}
                              step={50}
                              value={editDraft.price_per_sqft}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  price_per_sqft: Number(e.target.value),
                                })
                              }
                              aria-label="Rate per sq.ft"
                              className="w-24 rounded border border-amber-400 bg-white py-1 pl-5 pr-2 font-mono text-xs font-bold text-stone-900 outline-none focus:border-amber-700"
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-display text-xs font-extrabold text-amber-900">
                            {formatINRShort(previewTotal)}
                          </div>
                          <div className="text-[10px] text-stone-500">Auto-calculated</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                            Editing
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={savingPlot}
                              onClick={handleSavePlotEdit}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-700 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-60"
                            >
                              <Check className="h-3.5 w-3.5" />
                              {savingPlot ? 'Saving...' : 'Save'}
                            </button>
                            <button
                              type="button"
                              disabled={savingPlot}
                              onClick={() => {
                                setEditingPlotId(null);
                                setEditDraft(null);
                              }}
                              className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-500 hover:bg-stone-100"
                              title="Cancel"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={plot.id} className="hover:bg-stone-50/60">
                      <td className="px-5 py-3 font-bold text-stone-900">
                        #{plot.plot_number}{' '}
                        <span className="text-xs font-normal text-stone-400">
                          (Blk {plot.block})
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-700">
                        <div className="font-semibold">
                          {plot.area_sqft.toLocaleString('en-IN')} sq.ft
                        </div>
                        <div className="text-stone-400">{plot.dimensions}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-700">
                        <div>
                          {plot.facing}
                          {plot.is_corner && (
                            <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              Corner
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-stone-400">{plot.road_width_ft} ft Rd</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-stone-800">
                        ₹{plot.price_per_sqft.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 font-semibold text-stone-900">
                        {formatINRShort(plot.total_price)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${
                            effStatus === 'available'
                              ? 'bg-emerald-100 text-emerald-800'
                              : effStatus === 'held'
                                ? 'bg-amber-100 text-amber-800'
                                : effStatus === 'booked'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {effStatus}
                          {effStatus === 'held' &&
                            ` (${formatCountdown(plot.hold_expires_at, nowMs)})`}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditPlot(plot)}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                          {effStatus !== 'available' && (
                            <button
                              type="button"
                              onClick={() => onUpdatePlot(plot.id, 'available')}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                            >
                              <Unlock className="h-3 w-3" />
                              Release
                            </button>
                          )}
                          {effStatus === 'available' && (
                            <button
                              type="button"
                              onClick={() => onUpdatePlot(plot.id, 'blocked')}
                              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-600 hover:bg-stone-100"
                            >
                              Reserve
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section 2: Bookings Register */}
      {section === 'bookings' && (
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white shadow-xs">
          <div className="border-b border-stone-200 px-5 py-4">
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={searchBooking}
                onChange={(e) => setSearchBooking(e.target.value)}
                placeholder="Search by booking ref, buyer name, phone, plot..."
                className="w-full rounded-lg border border-stone-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-stone-50 text-xs font-semibold uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-5 py-3">Ref &amp; Date</th>
                  <th className="px-4 py-3">Layout &amp; Plot</th>
                  <th className="px-4 py-3">Buyer</th>
                  <th className="px-4 py-3">Value / Token</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredBookings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-stone-500">
                      No bookings found.
                    </td>
                  </tr>
                ) : (
                  filteredBookings.map((b) => {
                    const layout = layouts.find((l) => l.id === b.layout_id);
                    const plot = plots.find((p) => p.id === b.plot_id);
                    return (
                      <tr key={b.id} className="hover:bg-stone-50/60">
                        <td className="px-5 py-3">
                          <div className="font-mono text-xs font-bold text-stone-900">
                            {b.booking_ref}
                          </div>
                          <div className="text-[11px] text-stone-400">
                            {new Date(b.created_at).toLocaleDateString('en-IN')}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-semibold text-stone-900">
                            {layout?.name ?? 'Unknown Layout'}
                          </div>
                          <div className="text-stone-500">
                            Plot #{plot?.plot_number ?? '?'} • {plot?.area_sqft ?? 0} sq.ft
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-semibold text-stone-900">{b.customer_name}</div>
                          <div className="text-stone-500">{b.customer_phone}</div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-bold text-stone-900">
                            {formatINR(b.total_price)}
                          </div>
                          <div className="text-emerald-700">
                            Token: {formatINR(b.token_amount)}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${
                              b.status === 'confirmed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-stone-200 text-stone-600'
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenReceipt(b)}
                              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              Receipt
                            </button>
                            {b.status === 'confirmed' && (
                              <button
                                type="button"
                                onClick={() => onCancelBooking(b.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Cancel &amp; Release
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section 3: Active Layouts List */}
      {section === 'layouts' && (
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {activeLayouts.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
              No active layouts. Create a new layout or restore one from Archived Projects.
            </div>
          ) : (
            activeLayouts.map((l) => {
              const lp = plots.filter((p) => p.layout_id === l.id);
              const open = lp.filter((p) => getEffectiveStatus(p, nowMs) === 'available').length;
              return (
                <div
                  key={l.id}
                  className="flex flex-col rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold text-stone-900">{l.name}</h3>
                      <p className="text-xs text-stone-500">
                        {l.location}, {l.city}
                      </p>
                    </div>
                    <Building2 className="h-5 w-5 shrink-0 text-amber-700" />
                  </div>
                  <div className="mt-3 text-xs text-stone-600">
                    <div>Approval: {l.approval_type}</div>
                    <div className="font-mono text-[11px] text-stone-400">
                      RERA: {l.rera_number}
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3 text-xs">
                    <span className="font-bold text-emerald-800">
                      {open} / {lp.length} Available
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onViewLayoutMap(l.id)}
                        className="font-semibold text-stone-700 hover:text-amber-800 hover:underline"
                      >
                        Open Map →
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetLayoutStatus(l.id, 'archived')}
                        title="Archive project"
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-semibold text-stone-600 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        Archive
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Section 4: Archived Projects */}
      {section === 'archived' && (
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {archivedLayouts.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
              <Archive className="mx-auto h-9 w-9 text-stone-400" />
              <div className="mt-2 font-display text-base font-bold text-stone-800">
                No Archived Projects
              </div>
              <p className="mt-1 text-xs text-stone-500">
                Projects you archive from the Layouts tab will appear here and be hidden from
                buyers.
              </p>
            </div>
          ) : (
            archivedLayouts.map((l) => {
              const lp = plots.filter((p) => p.layout_id === l.id);
              const booked = lp.filter((p) => getEffectiveStatus(p, nowMs) === 'booked').length;
              return (
                <div
                  key={l.id}
                  className="flex flex-col rounded-2xl border border-stone-200 bg-stone-50/80 p-5 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-lg font-bold text-stone-800">{l.name}</h3>
                        <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-bold uppercase text-stone-600">
                          Archived
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-stone-500">
                        {l.location}, {l.city}
                      </p>
                    </div>
                    <Archive className="h-5 w-5 shrink-0 text-stone-400" />
                  </div>
                  <div className="mt-3 text-xs text-stone-600">
                    <div>Approval: {l.approval_type}</div>
                    <div className="font-mono text-[11px] text-stone-400">
                      RERA: {l.rera_number}
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-stone-200/80 pt-3 text-xs">
                    <span className="font-semibold text-stone-600">
                      {booked} / {lp.length} Booked
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onViewLayoutMap(l.id)}
                        className="font-semibold text-stone-600 hover:text-stone-900 hover:underline"
                      >
                        View Map
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetLayoutStatus(l.id, 'active')}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-700 px-2.5 py-1 text-xs font-bold text-white transition hover:bg-amber-800"
                      >
                        <ArchiveRestore className="h-3.5 w-3.5" />
                        Restore
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Create New Layout Modal (DXF CAD Import + Auto-Grid) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-extrabold text-slate-900">
                  Add New Layout
                </h2>
                <p className="text-xs text-slate-500">
                  Upload an AutoCAD .dxf drawing for instant interactive plot polygons, or generate a quick grid.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setCreateMode('dxf')}
                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition ${
                  createMode === 'dxf'
                    ? 'bg-amber-700 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <FileCode2 className="h-4 w-4 text-amber-200" />
                Upload AutoCAD .DXF
              </button>
              <button
                type="button"
                onClick={() => setCreateMode('grid')}
                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition ${
                  createMode === 'grid'
                    ? 'bg-amber-700 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Grid className="h-4 w-4 text-amber-200" />
                Quick Auto-Grid
              </button>
            </div>

            {createErr && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
                {createErr}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-3">
              {/* DXF Upload & Live Blueprint Preview */}
              {createMode === 'dxf' && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-amber-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-amber-800">
                      <Upload className="h-3.5 w-3.5 text-amber-200" />
                      {dxfFileName ? 'Change .DXF File' : 'Choose .DXF File'}
                      <input
                        type="file"
                        accept=".dxf,.dwf,.dwfx"
                        onChange={handleDxfFileChange}
                        className="hidden"
                      />
                    </label>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleLoadSampleDxf('soul-park-google-map-layout.dxf', 'Soul Park Enclave')
                        }
                        className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                      >
                        Load Soul Park .DXF (74 Plots)
                      </button>
                      <a
                        href="/soul-park-google-map-layout.dxf"
                        download
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download .DXF
                      </a>
                    </div>
                  </div>

                  {dxfFileName && parsedDxf && (
                    <div className="mt-3 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-slate-700">
                          {dxfFileName} • {parsedDxf.entityCount} CAD entities
                        </span>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                          {parsedDxf.plots.length} Clickable Plots Detected
                        </span>
                      </div>

                      {/* CAD Unit & Plot Layer selectors */}
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500">
                            CAD Drawing Units
                          </label>
                          <select
                            value={cadUnit}
                            onChange={(e) => {
                              const nextUnit = e.target.value as CadUnit;
                              setCadUnit(nextUnit);
                              if (dxfRawText) {
                                reparseDxf(
                                  dxfRawText,
                                  nextUnit,
                                  selectedPlotLayer,
                                  form.base_price_per_sqft
                                );
                              }
                            }}
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                          >
                            <option value="feet">Feet (1 unit = 1 ft)</option>
                            <option value="meters">Meters (1 unit = 1 m)</option>
                            <option value="inches">Inches (1 unit = 1 in)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500">
                            Plot Polygons Layer
                          </label>
                          <select
                            value={selectedPlotLayer}
                            onChange={(e) => {
                              const nextLayer = e.target.value;
                              setSelectedPlotLayer(nextLayer);
                              if (dxfRawText) {
                                reparseDxf(
                                  dxfRawText,
                                  cadUnit,
                                  nextLayer,
                                  form.base_price_per_sqft
                                );
                              }
                            }}
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                          >
                            <option value="ALL">All Closed Polylines</option>
                            {parsedDxf.layers.map((layer) => (
                              <option key={layer} value={layer}>
                                Layer: {layer}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Live SVG Blueprint Preview */}
                      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-2">
                        <svg
                          viewBox={`0 0 ${parsedDxf.svgWidth} ${parsedDxf.svgHeight}`}
                          className="max-h-56 w-full"
                        >
                          {parsedDxf.features.map((f, idx) =>
                            f.type === 'cad_path' && f.d ? (
                              <path
                                key={idx}
                                d={f.d}
                                fill={f.fill || 'none'}
                                stroke={f.stroke || '#475569'}
                                strokeWidth={f.strokeWidth || 1.4}
                              />
                            ) : f.type === 'cad_text' ? (
                              <text
                                key={idx}
                                x={f.x}
                                y={f.y}
                                textAnchor="middle"
                                fill="#334155"
                                fontSize={f.fontSize || 10}
                                fontWeight="700"
                              >
                                {f.label}
                              </text>
                            ) : null
                          )}
                          {parsedDxf.plots.map((p, idx) => (
                            <g key={idx}>
                              <polygon
                                points={p.svg_points}
                                fill="#ECFDF5"
                                stroke="#10B981"
                                strokeWidth="2"
                              />
                              <text
                                x={p.svg_x + p.svg_width / 2}
                                y={p.svg_y + p.svg_height / 2}
                                textAnchor="middle"
                                fill="#065F46"
                                fontSize="12"
                                fontWeight="800"
                              >
                                #{p.plot_number}
                              </text>
                              <text
                                x={p.svg_x + p.svg_width / 2}
                                y={p.svg_y + p.svg_height / 2 + 13}
                                textAnchor="middle"
                                fill="#047857"
                                fontSize="9"
                                fontWeight="600"
                              >
                                {p.area_sqft} sft
                              </text>
                            </g>
                          ))}
                        </svg>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-stone-700">
                    Layout Name *
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Stone & Acres OMR Greens"
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-amber-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700">
                    Developer Name *
                  </label>
                  <input
                    required
                    value={form.developer_name}
                    onChange={(e) => setForm({ ...form, developer_name: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-stone-700">Location *</label>
                  <input
                    required
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="e.g. OMR Kelambakkam / GST Road Chengalpattu"
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-amber-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700">City *</label>
                  <input
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700">Approval</label>
                  <input
                    value={form.approval_type}
                    onChange={(e) => setForm({ ...form, approval_type: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700">RERA No.</label>
                  <input
                    value={form.rera_number}
                    onChange={(e) => setForm({ ...form, rera_number: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700">
                    Base ₹ / sq.ft
                  </label>
                  <input
                    type="number"
                    required
                    value={form.base_price_per_sqft}
                    onChange={(e) =>
                      setForm({ ...form, base_price_per_sqft: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              {createMode === 'grid' && (
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <div className="text-xs font-bold text-slate-700">
                    Auto-Generated Interactive Plot Grid ({form.rows * form.cols} Plots)
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500">
                        Rows (2–4)
                      </label>
                      <input
                        type="number"
                        min={2}
                        max={4}
                        value={form.rows}
                        onChange={(e) => setForm({ ...form, rows: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500">
                        Cols (3–8)
                      </label>
                      <input
                        type="number"
                        min={3}
                        max={8}
                        value={form.cols}
                        onChange={(e) => setForm({ ...form, cols: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500">
                        Area (sq.ft)
                      </label>
                      <input
                        type="number"
                        value={form.defaultAreaSqft}
                        onChange={(e) =>
                          setForm({ ...form, defaultAreaSqft: Number(e.target.value) })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500">
                        Plot Prefix
                      </label>
                      <input
                        value={form.prefix}
                        onChange={(e) => setForm({ ...form, prefix: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold text-stone-600 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-amber-700 px-5 py-2 text-sm font-bold text-white hover:bg-amber-800 disabled:opacity-60"
                >
                  {creating ? 'Creating Layout...' : 'Create Layout'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

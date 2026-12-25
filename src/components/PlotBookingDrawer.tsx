import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Compass,
  IndianRupee,
  Lock,
  Maximize,
  Route,
  ShieldAlert,
  Sparkles,
  Star,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import { AreaUnit, Booking, Layout, Plot } from '../types';
import {
  formatCountdown,
  formatINR,
  formatINRShort,
  getEffectiveStatus,
} from '../utils/format';

interface PlotBookingDrawerProps {
  layout: Layout;
  selectedPlots: Plot[];
  sessionId: string;
  nowMs: number;
  areaUnit: AreaUnit;
  onRemoveSelected: (plotId: string) => void;
  onClearSelection: () => void;
  onHoldPlots: (plotIds: string[]) => Promise<{ success: boolean; error?: string }>;
  onReleaseHolds: (plotIds: string[]) => Promise<void>;
  onConfirmBookings: (input: {
    plotIds: string[];
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    customerAddress: string;
    idProofLast4: string;
    tokenAmount: number;
    notes: string;
  }) => Promise<{ success: boolean; bookings?: Booking[]; error?: string }>;
}

const TOKEN_PRESETS = [25000, 50000, 100000, 200000];

export function PlotBookingDrawer({
  layout,
  selectedPlots,
  sessionId,
  nowMs,
  onRemoveSelected,
  onClearSelection,
  onHoldPlots,
  onReleaseHolds,
  onConfirmBookings,
}: PlotBookingDrawerProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [idProofLast4, setIdProofLast4] = useState('');
  const [tokenAmount, setTokenAmount] = useState('50000');
  const [notes, setNotes] = useState('');
  const [bookedByAdmin, setBookedByAdmin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectionKey = selectedPlots.map((p) => p.id).join(',');

  useEffect(() => {
    setErrorMsg(null);
  }, [selectionKey]);

  // Empty state — no plots selected
  if (selectedPlots.length === 0) {
    return (
      <div className="flex h-full flex-col justify-between rounded-3xl border border-stone-200/90 bg-white p-6 shadow-sm">
        <div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 ring-1 ring-amber-200/80">
            <Compass className="h-6 w-6" />
          </div>
          <h3 className="mt-4 font-display text-xl font-extrabold text-stone-900">
            Select One or Multiple Plots
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-stone-500">
            Click plots on the masterplan to <strong>toggle select</strong> one or multiple plots
            together (ideal when booking adjacent plots on behalf of a buyer).
          </p>

          <div className="mt-6 space-y-3 rounded-2xl border border-stone-100 bg-stone-50 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
              How Multi-Plot Atomic Locking Works
            </div>
            {[
              {
                step: '01',
                title: 'Toggle Select Plots',
                desc: 'Click to select or deselect any number of plots on the map or grid.',
              },
              {
                step: '02',
                title: '5-Minute Atomic Batch Hold',
                desc: 'Locks all selected plots together in Postgres so no one else can grab them.',
              },
              {
                step: '03',
                title: 'Confirm & Combined Receipt',
                desc: 'Single buyer form confirms all held plots with one PDF & WhatsApp receipt.',
              },
            ].map((item) => (
              <div key={item.step} className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-700 font-mono text-[10px] font-bold text-white">
                  {item.step}
                </span>
                <div>
                  <div className="text-xs font-bold text-stone-900">{item.title}</div>
                  <div className="text-[11px] text-stone-500">{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 border-t border-stone-100 pt-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
            Layout Amenities
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {layout.amenities.map((a) => (
              <span
                key={a}
                className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-medium text-stone-700"
              >
                <Sparkles className="h-2.5 w-2.5 text-amber-700" />
                {a}
              </span>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const isMulti = selectedPlots.length > 1;
  const singlePlot = selectedPlots[0];

  // Classify selected plots
  const availablePlots = selectedPlots.filter(
    (p) => getEffectiveStatus(p, nowMs) === 'available'
  );
  const heldByMePlots = selectedPlots.filter(
    (p) => getEffectiveStatus(p, nowMs) === 'held' && p.held_by_session === sessionId
  );
  const heldByOtherPlots = selectedPlots.filter(
    (p) => getEffectiveStatus(p, nowMs) === 'held' && p.held_by_session !== sessionId
  );
  const bookedPlots = selectedPlots.filter((p) => getEffectiveStatus(p, nowMs) === 'booked');
  const blockedPlots = selectedPlots.filter((p) => getEffectiveStatus(p, nowMs) === 'blocked');

  const lockablePlots = [...availablePlots, ...heldByMePlots];
  const unavailablePlots = [...heldByOtherPlots, ...bookedPlots, ...blockedPlots];
  const allSelectedHeldByMe =
    selectedPlots.length > 0 && heldByMePlots.length === selectedPlots.length;
  const needsHoldCount = availablePlots.length;

  const totalAreaSqft = selectedPlots.reduce((sum, p) => sum + p.area_sqft, 0);
  const totalConsideration = selectedPlots.reduce((sum, p) => sum + p.total_price, 0);

  // Earliest hold expiry among plots held by this user
  const earliestExpiry = heldByMePlots
    .map((p) => p.hold_expires_at)
    .filter((d): d is string => Boolean(d))
    .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())[0] ?? null;

  const remainingSec = earliestExpiry
    ? Math.max(0, Math.floor((new Date(earliestExpiry).getTime() - nowMs) / 1000))
    : 0;
  const progressPct = Math.min(100, (remainingSec / 300) * 100);

  const handleAcquireHold = async () => {
    setBusy(true);
    setErrorMsg(null);
    const res = await onHoldPlots(lockablePlots.map((p) => p.id));
    if (!res.success) {
      setErrorMsg(res.error ?? 'Could not acquire hold on selected plots.');
    }
    setBusy(false);
  };

  const handleReleaseAll = async () => {
    setBusy(true);
    setErrorMsg(null);
    await onReleaseHolds(heldByMePlots.map((p) => p.id));
    setBusy(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    const finalNotes = bookedByAdmin
      ? `[Booked by Admin on behalf of buyer] ${notes}`.trim()
      : notes;

    const res = await onConfirmBookings({
      plotIds: heldByMePlots.map((p) => p.id),
      customerName,
      customerPhone,
      customerEmail,
      customerAddress,
      idProofLast4,
      tokenAmount: Number(tokenAmount) || 0,
      notes: finalNotes,
    });
    if (!res.success) {
      setErrorMsg(res.error ?? 'Booking confirmation failed.');
    } else {
      setCustomerName('');
      setCustomerPhone('');
      setCustomerEmail('');
      setCustomerAddress('');
      setIdProofLast4('');
      setNotes('');
      setBookedByAdmin(false);
    }
    setBusy(false);
  };

  const singleEffStatus = getEffectiveStatus(singlePlot, nowMs);
  const currentStep = allSelectedHeldByMe ? 3 : needsHoldCount > 0 ? 2 : 1;

  return (
    <div className="animate-fade-up flex flex-col overflow-hidden rounded-[24px] border border-stone-200/85 bg-white shadow-[0_1px_2px_rgba(28,25,23,0.03),0_8px_24px_rgba(28,25,23,0.04)]">
      {/* Guided 3-Step Micro-Stepper */}
      <div className="grid grid-cols-3 border-b border-stone-100 bg-white px-4 py-2.5 text-[10.5px] font-bold">
        {[
          { n: 1, label: 'Select' },
          { n: 2, label: 'Hold 5m' },
          { n: 3, label: 'Confirm' },
        ].map((st) => {
          const done = currentStep > st.n;
          const active = currentStep === st.n;
          return (
            <div key={st.n} className="flex items-center justify-center gap-1.5">
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px] transition ${
                  done
                    ? 'bg-emerald-600 text-white'
                    : active
                      ? 'bg-amber-700 text-white shadow-2xs'
                      : 'bg-stone-100 text-stone-400'
                }`}
              >
                {done ? '✓' : st.n}
              </span>
              <span
                className={
                  active ? 'text-stone-900' : done ? 'text-emerald-700' : 'text-stone-400'
                }
              >
                {st.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Header Card */}
      <div className="border-b border-stone-100 bg-[#FAF8F4] px-5 py-5">
        {isMulti ? (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-xl font-extrabold tracking-tight text-stone-900">
                    {selectedPlots.length} Plots Selected
                  </h3>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                    Bulk Booking
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-medium text-stone-500">{layout.name}</p>
              </div>
              <button
                type="button"
                onClick={onClearSelection}
                className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-bold text-stone-600 hover:bg-stone-100"
              >
                Clear All
              </button>
            </div>

            {/* Selected Plot Chips List */}
            <div className="mt-3 max-h-40 space-y-1.5 overflow-y-auto pr-1">
              {selectedPlots.map((p) => {
                const st = getEffectiveStatus(p, nowMs);
                const mine = st === 'held' && p.held_by_session === sessionId;
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-stone-200/80 bg-white px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-display font-extrabold text-stone-900">
                        #{p.plot_number}
                      </span>
                      <span className="text-stone-500">
                        {p.area_sqft.toLocaleString('en-IN')} sft • {p.facing}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          st === 'available'
                            ? 'bg-emerald-100 text-emerald-800'
                            : mine
                              ? 'bg-blue-600 text-white'
                              : st === 'held'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {mine ? 'Locked' : st}
                      </span>
                      <span className="font-mono font-bold text-stone-700">
                        {formatINRShort(p.total_price)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveSelected(p.id)}
                        title={`Remove Plot #${p.plot_number}`}
                        className="rounded-full p-0.5 text-stone-400 hover:bg-stone-100 hover:text-stone-800"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Combined Area + Price */}
            <div className="mt-3 flex items-center justify-between rounded-2xl border border-amber-200/90 bg-[#FBF6EC] px-4 py-3.5 text-stone-900">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                  Combined Consideration
                </div>
                <div className="mt-0.5 font-display text-xl font-extrabold tracking-tight text-stone-900">
                  {formatINR(totalConsideration)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Combined Area
                </div>
                <div className="mt-0.5 font-mono text-xs font-bold text-amber-800">
                  {totalAreaSqft.toLocaleString('en-IN')} sq.ft
                </div>
                <div className="text-[10px] text-stone-500">
                  {(totalAreaSqft / 435.6).toFixed(2)} Cents
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-2xl font-extrabold tracking-tight text-stone-900">
                    Plot #{singlePlot.plot_number}
                  </h3>
                  <span className="rounded-full bg-stone-200/80 px-2.5 py-0.5 text-[11px] font-bold text-stone-700">
                    Block {singlePlot.block}
                  </span>
                  {singlePlot.is_corner && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
                      <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                      Corner
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs font-medium text-stone-500">{layout.name}</p>
              </div>

              <button
                type="button"
                onClick={onClearSelection}
                title="Deselect plot"
                className="rounded-full p-1 text-stone-400 hover:bg-stone-200/70 hover:text-stone-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-stone-200/80 bg-white p-3">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  <Maximize className="h-3 w-3" />
                  Area ({singlePlot.dimensions})
                </div>
                <div className="mt-1 font-display text-sm font-extrabold text-stone-900">
                  {singlePlot.area_sqft.toLocaleString('en-IN')} sq.ft
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-stone-500">
                  {(singlePlot.area_sqft / 435.6).toFixed(2)} Cents •{' '}
                  {Math.round(singlePlot.area_sqft / 9)} sq.yd
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200/80 bg-white p-3">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  <Compass className="h-3 w-3" />
                  Facing &amp; Approach
                </div>
                <div className="mt-1 font-display text-sm font-extrabold text-stone-900">
                  {singlePlot.facing} Facing
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-stone-500">
                  <Route className="h-3 w-3 text-amber-700" />
                  {singlePlot.road_width_ft} ft Wide Road
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between rounded-2xl border border-amber-200/90 bg-[#FBF6EC] px-4 py-3.5 text-stone-900">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                  Total Consideration
                </div>
                <div className="mt-0.5 font-display text-xl font-extrabold tracking-tight text-stone-900">
                  {formatINR(singlePlot.total_price)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Rate / sq.ft
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold text-amber-800">
                  ₹{singlePlot.price_per_sqft.toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Action Body */}
      <div className="p-5">
        {errorMsg && (
          <div className="mb-4 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Warning if any selected plot is unavailable (booked / blocked / held by other) */}
        {unavailablePlots.length > 0 && (
          <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
            <div className="flex items-center gap-1.5 font-bold">
              {!isMulti && singleEffStatus === 'booked' ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-rose-600" />
                  Plot #{singlePlot.plot_number} is Already Sold
                </>
              ) : !isMulti && singleEffStatus === 'blocked' ? (
                <>
                  <ShieldAlert className="h-4 w-4 text-slate-600" />
                  Plot #{singlePlot.plot_number} is Promoter Reserved
                </>
              ) : !isMulti && heldByOtherPlots.length === 1 ? (
                <>
                  <Clock className="h-4 w-4 text-amber-600" />
                  Locked by Another Buyer ({formatCountdown(singlePlot.hold_expires_at, nowMs)})
                </>
              ) : (
                <>
                  <AlertTriangle className="h-4 w-4 text-amber-700" />
                  {unavailablePlots.length} selected plot(s) cannot be booked
                </>
              )}
            </div>
            {isMulti && (
              <p className="mt-1 text-[11px] text-amber-800">
                Deselect unavailable plot(s) ({unavailablePlots.map((p) => `#${p.plot_number}`).join(', ')})
                to lock &amp; book the remaining {lockablePlots.length} available plot(s).
              </p>
            )}
          </div>
        )}

        {/* Case A: All selected plots are lockable, and at least one still needs a hold */}
        {unavailablePlots.length === 0 && needsHoldCount > 0 && (
          <div>
            <div className="flex items-start gap-2.5 rounded-2xl border border-stone-200 bg-stone-50 p-3.5 text-xs leading-relaxed text-stone-700">
              <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>
                Placing a <strong>5-minute exclusive hold</strong> atomically locks{' '}
                {isMulti
                  ? `all ${selectedPlots.length} selected plots`
                  : `Plot #${singlePlot.plot_number}`}{' '}
                in Postgres so no other user can book them while you enter buyer details.
              </span>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleAcquireHold}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-700 px-4 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-amber-800 disabled:opacity-60"
            >
              <Lock className="h-4 w-4 text-amber-200" />
              {busy
                ? 'Acquiring Atomic Lock...'
                : isMulti
                  ? `Lock & Hold All ${selectedPlots.length} Plots (5 Min)`
                  : 'Lock & Hold Plot for 5 Minutes'}
            </button>
          </div>
        )}

        {/* Case B: All selected plots are actively held by THIS user -> Countdown + Booking Form */}
        {allSelectedHeldByMe && (
          <div>
            <div className="animate-hold-pulse rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50 p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-950">
                  <Lock className="h-3.5 w-3.5 text-blue-600" />
                  {isMulti
                    ? `${heldByMePlots.length} Plots Locked for You`
                    : 'Exclusively Held for You'}
                </span>
                <span className="rounded-lg bg-blue-600 px-2.5 py-1 font-mono text-sm font-extrabold text-white shadow-2xs">
                  {formatCountdown(earliestExpiry, nowMs)}
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-blue-200/80">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-blue-800">
                <span>Protected against double booking</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleReleaseAll}
                  className="inline-flex items-center gap-1 font-bold underline hover:text-blue-950"
                >
                  <Unlock className="h-3 w-3" />
                  {isMulti ? 'Release All' : 'Release'}
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              {/* Admin Booking On Behalf Toggle */}
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700">
                <input
                  type="checkbox"
                  checked={bookedByAdmin}
                  onChange={(e) => setBookedByAdmin(e.target.checked)}
                  className="h-4 w-4 rounded accent-amber-700"
                />
                <UserCheck className="h-3.5 w-3.5 text-amber-700" />
                Admin booking on behalf of buyer
              </label>

              <div>
                <label className="block text-xs font-bold text-stone-700">
                  Buyer Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Arun Kumar Reddy"
                  className="mt-1 w-full rounded-xl border border-stone-200 bg-[#FAF8F5]/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-amber-700 focus:bg-white focus:ring-2 focus:ring-amber-700/15"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-stone-700">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-[#FAF8F5]/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-amber-700 focus:bg-white focus:ring-2 focus:ring-amber-700/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700">Email Address</label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="arun@example.com"
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-[#FAF8F5]/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-amber-700 focus:bg-white focus:ring-2 focus:ring-amber-700/15"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700">
                  {isMulti ? 'Total Token Amount for All Plots (₹)' : 'Booking Token Amount (₹)'}
                </label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {TOKEN_PRESETS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTokenAmount(String(amt))}
                      className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                        Number(tokenAmount) === amt
                          ? 'bg-amber-700 text-white'
                          : 'border border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                      }`}
                    >
                      ₹{(amt / 1000).toFixed(0)}k
                    </button>
                  ))}
                </div>
                <div className="relative mt-2">
                  <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={tokenAmount}
                    onChange={(e) => setTokenAmount(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5]/60 py-2 pl-8 pr-3 font-mono text-sm font-semibold outline-none focus:border-amber-700 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-stone-700">City / Address</label>
                  <input
                    type="text"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="Adyar, Chennai"
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-[#FAF8F5]/60 px-3 py-2 text-sm outline-none focus:border-amber-700 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700">
                    PAN / Aadhaar (Last 4)
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={idProofLast4}
                    onChange={(e) => setIdProofLast4(e.target.value)}
                    placeholder="4821"
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-[#FAF8F5]/60 px-3 py-2 font-mono text-sm outline-none focus:border-amber-700 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700">Notes (Optional)</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Loan preference, site visit timing..."
                  className="mt-1 w-full rounded-xl border border-stone-200 bg-[#FAF8F5]/60 px-3 py-2 text-sm outline-none focus:border-amber-700 focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-700 px-4 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-amber-800 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4 text-amber-200" />
                {busy
                  ? 'Confirming Booking...'
                  : isMulti
                    ? `Confirm Booking • All ${heldByMePlots.length} Plots`
                    : `Confirm Booking • Plot #${singlePlot.plot_number}`}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

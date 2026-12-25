import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BadgeCheck, MapPin } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { BookingReceiptModal } from './components/BookingReceiptModal';
import { InteractiveLayoutMap } from './components/InteractiveLayoutMap';
import { LayoutDirectory } from './components/LayoutDirectory';
import { Navbar } from './components/Navbar';
import { PlotBookingDrawer } from './components/PlotBookingDrawer';
import { SupabaseSetupModal } from './components/SupabaseSetupModal';
import {
  adminBulkUpdateRate,
  adminCancelBooking,
  adminCreateLayout,
  adminEditPlotDetails,
  adminSetLayoutStatus,
  adminUpdatePlot,
  confirmPlotsBookingBatch,
  fetchAllData,
  holdPlotsBatch,
  releasePlotsHoldBatch,
  resetLocalDemoData,
  subscribeToChanges,
} from './lib/dataService';
import {
  AreaUnit,
  Booking,
  BulkRateUpdateInput,
  EditPlotDetailsInput,
  Layout,
  NewLayoutInput,
  Plot,
} from './types';
import { getEffectiveStatus, getOrCreateSessionId } from './utils/format';

export function App() {
  const [sessionId] = useState(() => getOrCreateSessionId());
  const [activeTab, setActiveTab] = useState<'portal' | 'admin'>('portal');
  const [selectedLayoutId, setSelectedLayoutId] = useState<string | null>(null);
  const [selectedPlotIds, setSelectedPlotIds] = useState<string[]>([]);
  const [areaUnit, setAreaUnit] = useState<AreaUnit>('sqft');
  const [showSetupModal, setShowSetupModal] = useState(false);

  const [layouts, setLayouts] = useState<Layout[]>([]);
  const [plots, setPlots] = useState<Plot[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [receiptBookings, setReceiptBookings] = useState<Booking[]>([]);

  const loadData = useCallback(async () => {
    try {
      const data = await fetchAllData();
      setLayouts(data.layouts);
      setPlots(data.plots);
      setBookings(data.bookings);
    } catch (err) {
      console.error('Failed to load plot booking data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const unsubscribe = subscribeToChanges(() => {
      loadData();
    });
    return unsubscribe;
  }, [loadData]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const selectedLayout = useMemo(
    () => layouts.find((l) => l.id === selectedLayoutId) ?? null,
    [layouts, selectedLayoutId]
  );

  const selectedLayoutPlots = useMemo(
    () => plots.filter((p) => p.layout_id === selectedLayoutId),
    [plots, selectedLayoutId]
  );

  const selectedPlots = useMemo(() => {
    const idSet = new Set(selectedPlotIds);
    return selectedLayoutPlots.filter((p) => idSet.has(p.id));
  }, [selectedLayoutPlots, selectedPlotIds]);

  const activeHoldCount = useMemo(
    () => plots.filter((p) => getEffectiveStatus(p, nowMs) === 'held').length,
    [plots, nowMs]
  );

  const myActiveHold = useMemo(
    () =>
      plots.find(
        (p) => getEffectiveStatus(p, nowMs) === 'held' && p.held_by_session === sessionId
      ) ?? null,
    [plots, nowMs, sessionId]
  );

  const handleTogglePlot = (plot: Plot) => {
    setSelectedPlotIds((prev) =>
      prev.includes(plot.id) ? prev.filter((id) => id !== plot.id) : [...prev, plot.id]
    );
  };

  const handleHoldPlots = async (plotIds: string[]) => {
    const res = await holdPlotsBatch(plotIds, sessionId, 5);
    await loadData();
    return res;
  };

  const handleReleaseHolds = async (plotIds: string[]) => {
    await releasePlotsHoldBatch(plotIds, sessionId);
    await loadData();
  };

  const handleConfirmBookings = async (input: {
    plotIds: string[];
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    customerAddress: string;
    idProofLast4: string;
    tokenAmount: number;
    notes: string;
  }) => {
    const res = await confirmPlotsBookingBatch({
      ...input,
      sessionId,
    });
    await loadData();
    if (res.success && res.bookings && res.bookings.length > 0) {
      setReceiptBookings(res.bookings);
      setSelectedPlotIds([]);
    }
    return res;
  };

  const handleAdminUpdatePlot = async (
    plotId: string,
    newStatus?: 'available' | 'blocked',
    newPricePerSqft?: number
  ) => {
    await adminUpdatePlot(plotId, newStatus, newPricePerSqft);
    await loadData();
  };

  const handleAdminCancelBooking = async (bookingId: string) => {
    await adminCancelBooking(bookingId);
    await loadData();
  };

  const handleAdminCreateLayout = async (input: NewLayoutInput) => {
    const res = await adminCreateLayout(input);
    await loadData();
    return res;
  };

  const handleAdminSetLayoutStatus = async (layoutId: string, status: Layout['status']) => {
    await adminSetLayoutStatus(layoutId, status);
    await loadData();
  };

  const handleAdminEditPlotDetails = async (input: EditPlotDetailsInput) => {
    const res = await adminEditPlotDetails(input);
    await loadData();
    return res;
  };

  const handleAdminBulkUpdateRate = async (input: BulkRateUpdateInput) => {
    const res = await adminBulkUpdateRate(input);
    await loadData();
    return res;
  };

  const publicLayouts = useMemo(
    () => layouts.filter((l) => l.status !== 'archived'),
    [layouts]
  );

  const publicPlots = useMemo(() => {
    const activeIds = new Set(publicLayouts.map((l) => l.id));
    return plots.filter((p) => activeIds.has(p.layout_id));
  }, [plots, publicLayouts]);

  const receiptLayout =
    receiptBookings.length > 0
      ? layouts.find((l) => l.id === receiptBookings[0].layout_id) ?? null
      : null;
  const receiptPlots = useMemo(() => {
    if (receiptBookings.length === 0) return [];
    return receiptBookings
      .map((b) => plots.find((p) => p.id === b.plot_id))
      .filter((p): p is Plot => Boolean(p));
  }, [receiptBookings, plots]);

  return (
    <div className="min-h-screen bg-[#F7F5F2] text-stone-900">
      <Navbar
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          if (tab === 'portal') {
            setSelectedLayoutId(null);
            setSelectedPlotIds([]);
          }
        }}
        onOpenSetup={() => setShowSetupModal(true)}
        activeHoldCount={activeHoldCount}
        myActiveHold={myActiveHold}
        nowMs={nowMs}
        onJumpToHold={(plot) => {
          setActiveTab('portal');
          setSelectedLayoutId(plot.layout_id);
          const myLayoutHolds = plots
            .filter(
              (p) =>
                p.layout_id === plot.layout_id &&
                getEffectiveStatus(p, nowMs) === 'held' &&
                p.held_by_session === sessionId
            )
            .map((p) => p.id);
          setSelectedPlotIds(myLayoutHolds.length > 0 ? myLayoutHolds : [plot.id]);
        }}
      />

      {loading ? (
        <div className="flex h-[65vh] items-center justify-center">
          <div className="text-center">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-amber-100 border-t-amber-700" />
            <p className="mt-3 text-sm font-semibold text-stone-500">
              Syncing live layouts from Supabase...
            </p>
          </div>
        </div>
      ) : activeTab === 'admin' ? (
        <AdminDashboard
          layouts={layouts}
          plots={plots}
          bookings={bookings}
          nowMs={nowMs}
          onUpdatePlot={handleAdminUpdatePlot}
          onEditPlotDetails={handleAdminEditPlotDetails}
          onBulkUpdateRate={handleAdminBulkUpdateRate}
          onCancelBooking={handleAdminCancelBooking}
          onCreateLayout={handleAdminCreateLayout}
          onSetLayoutStatus={handleAdminSetLayoutStatus}
          onOpenReceipt={(b) => setReceiptBookings([b])}
          onViewLayoutMap={(layoutId) => {
            setSelectedLayoutId(layoutId);
            setSelectedPlotIds([]);
            setActiveTab('portal');
          }}
        />
      ) : selectedLayout ? (
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {/* Architectural Layout Header Strip */}
          <div className="animate-fade-up mb-6 flex flex-wrap items-end justify-between gap-4 rounded-[22px] border border-stone-200/85 bg-white px-6 py-5 shadow-[0_1px_2px_rgba(28,25,23,0.03),0_6px_18px_rgba(28,25,23,0.03)]">
            <div>
              <button
                type="button"
                onClick={() => {
                  setSelectedLayoutId(null);
                  setSelectedPlotIds([]);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 hover:text-amber-950 hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                All Plotted Layouts
              </button>
              <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl font-extrabold tracking-tight text-stone-900">
                  {selectedLayout.name}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 ring-1 ring-amber-200/80">
                  <BadgeCheck className="h-3.5 w-3.5 text-amber-700" />
                  {selectedLayout.approval_type}
                </span>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                <MapPin className="h-3.5 w-3.5 text-amber-700" />
                <span>
                  {selectedLayout.location}, {selectedLayout.city}
                </span>
                <span className="text-stone-300">•</span>
                <span>RERA:</span>
                <span className="font-mono font-semibold text-stone-700">
                  {selectedLayout.rera_number}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-3 text-right">
              <div className="rounded-xl bg-stone-50 px-3.5 py-2 ring-1 ring-stone-200/70">
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  Base Rate
                </div>
                <div className="font-mono text-sm font-extrabold text-stone-900">
                  ₹{selectedLayout.base_price_per_sqft.toLocaleString('en-IN')}/sqft
                </div>
              </div>
              <div className="rounded-xl bg-stone-50 px-3.5 py-2 ring-1 ring-stone-200/70">
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  Extent
                </div>
                <div className="font-display text-sm font-extrabold text-stone-900">
                  {selectedLayout.total_acres} Acres
                </div>
              </div>
            </div>
          </div>

          {/* Map + Booking Drawer Split */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <InteractiveLayoutMap
                layout={selectedLayout}
                plots={selectedLayoutPlots}
                selectedPlotIds={selectedPlotIds}
                sessionId={sessionId}
                nowMs={nowMs}
                areaUnit={areaUnit}
                onAreaUnitChange={setAreaUnit}
                onTogglePlot={handleTogglePlot}
                onClearSelection={() => setSelectedPlotIds([])}
              />
            </div>

            <div className="lg:col-span-4">
              <PlotBookingDrawer
                layout={selectedLayout}
                selectedPlots={selectedPlots}
                sessionId={sessionId}
                nowMs={nowMs}
                areaUnit={areaUnit}
                onRemoveSelected={(plotId) =>
                  setSelectedPlotIds((prev) => prev.filter((id) => id !== plotId))
                }
                onClearSelection={() => setSelectedPlotIds([])}
                onHoldPlots={handleHoldPlots}
                onReleaseHolds={handleReleaseHolds}
                onConfirmBookings={handleConfirmBookings}
              />
            </div>
          </div>
        </main>
      ) : (
        <LayoutDirectory
          layouts={publicLayouts}
          plots={publicPlots}
          nowMs={nowMs}
          onSelectLayout={(id) => {
            setSelectedLayoutId(id);
            setSelectedPlotIds([]);
          }}
        />
      )}

      {receiptBookings.length > 0 && receiptLayout && receiptPlots.length > 0 && (
        <BookingReceiptModal
          bookings={receiptBookings}
          layout={receiptLayout}
          plots={receiptPlots}
          onClose={() => setReceiptBookings([])}
        />
      )}

      {showSetupModal && (
        <SupabaseSetupModal
          onClose={() => setShowSetupModal(false)}
          onResetDemo={async () => {
            await resetLocalDemoData();
            await loadData();
          }}
        />
      )}
    </div>
  );
}

export default App;

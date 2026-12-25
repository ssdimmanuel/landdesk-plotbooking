import { SEED_BOOKINGS, SEED_LAYOUTS, SEED_PLOTS } from '../data/seedData';
import {
  BatchBookingResult,
  BatchHoldResult,
  Booking,
  BookingResult,
  BulkRateUpdateInput,
  ConfirmBatchBookingInput,
  ConfirmBookingInput,
  EditPlotDetailsInput,
  HoldResult,
  Layout,
  LayoutFeature,
  NewLayoutInput,
  Plot,
} from '../types';
import { isSupabaseConfigured, supabase } from './supabase';

const STORAGE_KEY = 'bhoomiplot_local_store_v1';
const CHANNEL_NAME = 'bhoomiplot_realtime_sync';

interface LocalStore {
  layouts: Layout[];
  plots: Plot[];
  bookings: Booking[];
}

function readLocalStore(): LocalStore {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      return JSON.parse(raw) as LocalStore;
    } catch {
      // fall through to seed
    }
  }
  const initial: LocalStore = {
    layouts: SEED_LAYOUTS,
    plots: SEED_PLOTS,
    bookings: SEED_BOOKINGS,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
  return initial;
}

function writeLocalStore(store: LocalStore): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  if (typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage({ type: 'SYNC', ts: Date.now() });
    ch.close();
  }
}

async function withAtomicLocalLock<T>(fn: (store: LocalStore) => T): Promise<T> {
  const execute = () => {
    const store = readLocalStore();
    const now = Date.now();
    let expired = false;
    store.plots = store.plots.map((p) => {
      if (p.status === 'held' && p.hold_expires_at && new Date(p.hold_expires_at).getTime() <= now) {
        expired = true;
        return {
          ...p,
          status: 'available',
          held_by_session: null,
          hold_token: null,
          hold_expires_at: null,
          updated_at: new Date().toISOString(),
        };
      }
      return p;
    });
    const result = fn(store);
    writeLocalStore(store);
    if (expired) {
      // already persisted via writeLocalStore
    }
    return result;
  };

  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request('bhoomiplot_atomic_tx', async () => execute());
  }
  return execute();
}

export async function fetchAllData(): Promise<{
  layouts: Layout[];
  plots: Plot[];
  bookings: Booking[];
}> {
  if (isSupabaseConfigured && supabase) {
    await supabase.rpc('plbk_release_expired_holds');

    const [layoutsRes, plotsRes, bookingsRes] = await Promise.all([
      supabase.from('plbk_layouts').select('*').order('created_at', { ascending: true }),
      supabase.from('plbk_plots').select('*').order('plot_number', { ascending: true }),
      supabase.from('plbk_bookings').select('*').order('created_at', { ascending: false }),
    ]);

    if (layoutsRes.error) throw layoutsRes.error;
    if (plotsRes.error) throw plotsRes.error;
    if (bookingsRes.error) throw bookingsRes.error;

    return {
      layouts: (layoutsRes.data ?? []) as Layout[],
      plots: (plotsRes.data ?? []).map((p) => ({
        ...p,
        area_sqft: Number(p.area_sqft),
        price_per_sqft: Number(p.price_per_sqft),
        total_price: Number(p.total_price),
        svg_x: Number(p.svg_x),
        svg_y: Number(p.svg_y),
        svg_width: Number(p.svg_width),
        svg_height: Number(p.svg_height),
      })) as Plot[],
      bookings: (bookingsRes.data ?? []).map((b) => ({
        ...b,
        token_amount: Number(b.token_amount),
        total_price: Number(b.total_price),
      })) as Booking[],
    };
  }

  return withAtomicLocalLock((store) => ({
    layouts: [...store.layouts],
    plots: [...store.plots],
    bookings: [...store.bookings].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    ),
  }));
}

export function subscribeToChanges(onChange: () => void): () => void {
  if (isSupabaseConfigured && supabase) {
    const channel = supabase
      .channel('bhoomiplot-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'plbk_plots' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'plbk_layouts' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'plbk_bookings' }, onChange)
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }

  const handleStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) onChange();
  };
  window.addEventListener('storage', handleStorage);

  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel(CHANNEL_NAME);
    bc.onmessage = () => onChange();
  }

  return () => {
    window.removeEventListener('storage', handleStorage);
    bc?.close();
  };
}

export async function holdPlot(
  plotId: string,
  sessionId: string,
  holdMinutes = 5
): Promise<HoldResult> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('plbk_hold_plot', {
      p_plot_id: plotId,
      p_session_id: sessionId,
      p_hold_minutes: holdMinutes,
    });
    if (error) {
      return { success: false, error: error.message };
    }
    return data as HoldResult;
  }

  return withAtomicLocalLock((store): HoldResult => {
    const idx = store.plots.findIndex((p) => p.id === plotId);
    if (idx === -1) return { success: false, error: 'Plot not found.' };

    const plot = store.plots[idx];
    const now = Date.now();

    if (plot.status === 'booked') {
      return { success: false, error: 'This plot has already been booked by another buyer.' };
    }
    if (plot.status === 'blocked') {
      return { success: false, error: 'This plot is reserved by the promoter.' };
    }
    if (
      plot.status === 'held' &&
      plot.hold_expires_at &&
      new Date(plot.hold_expires_at).getTime() > now &&
      plot.held_by_session !== sessionId
    ) {
      return {
        success: false,
        error: 'Plot is currently held by another buyer. Please choose another plot or wait for the timer.',
        hold_expires_at: plot.hold_expires_at,
      };
    }

    const token =
      plot.status === 'held' && plot.held_by_session === sessionId && plot.hold_token
        ? plot.hold_token
        : crypto.randomUUID();
    const expires = new Date(now + holdMinutes * 60 * 1000).toISOString();

    const updated: Plot = {
      ...plot,
      status: 'held',
      held_by_session: sessionId,
      hold_token: token,
      hold_expires_at: expires,
      updated_at: new Date().toISOString(),
    };
    store.plots[idx] = updated;

    return {
      success: true,
      hold_token: token,
      hold_expires_at: expires,
      plot: updated,
    };
  });
}

export async function releasePlotHold(
  plotId: string,
  sessionId: string,
  holdToken?: string | null
): Promise<HoldResult> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('plbk_release_plot_hold', {
      p_plot_id: plotId,
      p_session_id: sessionId,
      p_hold_token: holdToken ?? null,
    });
    if (error) return { success: false, error: error.message };
    return data as HoldResult;
  }

  return withAtomicLocalLock((store): HoldResult => {
    const idx = store.plots.findIndex((p) => p.id === plotId);
    if (idx === -1) return { success: false, error: 'Plot not found.' };
    const plot = store.plots[idx];

    if (plot.status !== 'held') return { success: true, plot };
    if (
      plot.held_by_session !== sessionId &&
      plot.hold_expires_at &&
      new Date(plot.hold_expires_at).getTime() > Date.now()
    ) {
      return { success: false, error: 'You do not own the active hold on this plot.' };
    }

    const updated: Plot = {
      ...plot,
      status: 'available',
      held_by_session: null,
      hold_token: null,
      hold_expires_at: null,
      updated_at: new Date().toISOString(),
    };
    store.plots[idx] = updated;
    return { success: true, plot: updated };
  });
}

export async function confirmPlotBooking(input: ConfirmBookingInput): Promise<BookingResult> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('plbk_confirm_plot_booking', {
      p_plot_id: input.plotId,
      p_session_id: input.sessionId,
      p_hold_token: input.holdToken,
      p_customer_name: input.customerName,
      p_customer_phone: input.customerPhone,
      p_customer_email: input.customerEmail,
      p_customer_address: input.customerAddress,
      p_id_proof_last4: input.idProofLast4,
      p_token_amount: input.tokenAmount,
      p_notes: input.notes,
    });
    if (error) return { success: false, error: error.message };
    return data as BookingResult;
  }

  return withAtomicLocalLock((store): BookingResult => {
    if (input.customerName.trim().length < 2) {
      return { success: false, error: 'Customer name is required.' };
    }
    if (input.customerPhone.replace(/\D/g, '').length < 10) {
      return { success: false, error: 'Valid 10-digit mobile number is required.' };
    }

    const idx = store.plots.findIndex((p) => p.id === input.plotId);
    if (idx === -1) return { success: false, error: 'Plot not found.' };
    const plot = store.plots[idx];

    if (plot.status === 'booked') {
      return { success: false, error: 'This plot is already booked.' };
    }
    if (
      plot.status !== 'held' ||
      plot.held_by_session !== input.sessionId ||
      plot.hold_token !== input.holdToken
    ) {
      return {
        success: false,
        error: 'Your hold on this plot is no longer valid. Please hold the plot again.',
      };
    }
    if (!plot.hold_expires_at || new Date(plot.hold_expires_at).getTime() <= Date.now()) {
      store.plots[idx] = {
        ...plot,
        status: 'available',
        held_by_session: null,
        hold_token: null,
        hold_expires_at: null,
      };
      return {
        success: false,
        error: 'Your 5-minute hold expired before confirmation. Please hold the plot again.',
      };
    }

    const ref = `BP-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const booking: Booking = {
      id: crypto.randomUUID(),
      booking_ref: ref,
      layout_id: plot.layout_id,
      plot_id: plot.id,
      customer_name: input.customerName.trim(),
      customer_phone: input.customerPhone.trim(),
      customer_email: input.customerEmail.trim(),
      customer_address: input.customerAddress.trim(),
      id_proof_last4: input.idProofLast4.trim(),
      token_amount: Math.max(0, Number(input.tokenAmount) || 0),
      total_price: plot.total_price,
      notes: input.notes.trim(),
      status: 'confirmed',
      created_at: new Date().toISOString(),
    };

    const updatedPlot: Plot = {
      ...plot,
      status: 'booked',
      held_by_session: null,
      hold_token: null,
      hold_expires_at: null,
      updated_at: new Date().toISOString(),
    };

    store.plots[idx] = updatedPlot;
    store.bookings.unshift(booking);

    return { success: true, booking, plot: updatedPlot };
  });
}

export async function adminUpdatePlot(
  plotId: string,
  newStatus?: 'available' | 'blocked',
  newPricePerSqft?: number
): Promise<{ success: boolean; error?: string }> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('plbk_admin_update_plot', {
      p_plot_id: plotId,
      p_new_status: newStatus ?? null,
      p_new_price_per_sqft: newPricePerSqft ?? null,
    });
    if (error) return { success: false, error: error.message };
    return data as { success: boolean; error?: string };
  }

  return withAtomicLocalLock((store) => {
    const idx = store.plots.findIndex((p) => p.id === plotId);
    if (idx === -1) return { success: false, error: 'Plot not found.' };
    const plot = store.plots[idx];

    if (newStatus && plot.status === 'booked') {
      store.bookings = store.bookings.map((b) =>
        b.plot_id === plotId && b.status === 'confirmed' ? { ...b, status: 'cancelled' } : b
      );
    }

    const nextPrice = newPricePerSqft ?? plot.price_per_sqft;
    store.plots[idx] = {
      ...plot,
      status: newStatus ?? plot.status,
      price_per_sqft: nextPrice,
      total_price: Math.round(plot.area_sqft * nextPrice),
      held_by_session: newStatus ? null : plot.held_by_session,
      hold_token: newStatus ? null : plot.hold_token,
      hold_expires_at: newStatus ? null : plot.hold_expires_at,
      updated_at: new Date().toISOString(),
    };
    return { success: true };
  });
}

export async function adminCancelBooking(
  bookingId: string
): Promise<{ success: boolean; error?: string }> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('plbk_admin_cancel_booking', {
      p_booking_id: bookingId,
    });
    if (error) return { success: false, error: error.message };
    return data as { success: boolean; error?: string };
  }

  return withAtomicLocalLock((store) => {
    const bIdx = store.bookings.findIndex((b) => b.id === bookingId);
    if (bIdx === -1) return { success: false, error: 'Booking not found.' };
    const booking = store.bookings[bIdx];
    store.bookings[bIdx] = { ...booking, status: 'cancelled' };

    const pIdx = store.plots.findIndex((p) => p.id === booking.plot_id);
    if (pIdx !== -1) {
      store.plots[pIdx] = {
        ...store.plots[pIdx],
        status: 'available',
        held_by_session: null,
        hold_token: null,
        hold_expires_at: null,
        updated_at: new Date().toISOString(),
      };
    }
    return { success: true };
  });
}

export async function adminEditPlotDetails(
  input: EditPlotDetailsInput
): Promise<{ success: boolean; error?: string }> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('plbk_admin_edit_plot_details', {
      p_plot_id: input.plotId,
      p_area_sqft: input.area_sqft,
      p_dimensions: input.dimensions,
      p_facing: input.facing,
      p_is_corner: input.is_corner,
      p_road_width_ft: input.road_width_ft,
      p_price_per_sqft: input.price_per_sqft,
      p_block: input.block,
    });
    if (error) return { success: false, error: error.message };
    return data as { success: boolean; error?: string };
  }

  return withAtomicLocalLock((store) => {
    const idx = store.plots.findIndex((p) => p.id === input.plotId);
    if (idx === -1) return { success: false, error: 'Plot not found.' };
    const existing = store.plots[idx];
    store.plots[idx] = {
      ...existing,
      area_sqft: input.area_sqft,
      dimensions: input.dimensions.trim() || existing.dimensions,
      facing: input.facing,
      is_corner: input.is_corner,
      road_width_ft: Math.max(10, input.road_width_ft),
      price_per_sqft: input.price_per_sqft,
      block: input.block.trim() || existing.block,
      total_price: Math.round(input.area_sqft * input.price_per_sqft),
      updated_at: new Date().toISOString(),
    };
    return { success: true };
  });
}

export async function adminBulkUpdateRate(
  input: BulkRateUpdateInput
): Promise<{ success: boolean; updated_count?: number; error?: string }> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('plbk_admin_bulk_update_rate', {
      p_layout_id: input.layoutId,
      p_mode: input.mode,
      p_amount: input.amount,
      p_only_available: input.onlyAvailable,
    });
    if (error) return { success: false, error: error.message };
    return data as { success: boolean; updated_count?: number; error?: string };
  }

  return withAtomicLocalLock((store) => {
    let updated = 0;
    store.plots = store.plots.map((p) => {
      if (p.layout_id !== input.layoutId) return p;
      if (input.onlyAvailable && p.status !== 'available') return p;
      const nextRate =
        input.mode === 'adjust'
          ? Math.max(100, p.price_per_sqft + input.amount)
          : input.amount;
      updated++;
      return {
        ...p,
        price_per_sqft: nextRate,
        total_price: Math.round(p.area_sqft * nextRate),
        updated_at: new Date().toISOString(),
      };
    });
    const layoutPlots = store.plots.filter((p) => p.layout_id === input.layoutId);
    if (layoutPlots.length > 0) {
      const minRate = Math.min(...layoutPlots.map((p) => p.price_per_sqft));
      store.layouts = store.layouts.map((l) =>
        l.id === input.layoutId ? { ...l, base_price_per_sqft: minRate } : l
      );
    }
    return { success: true, updated_count: updated };
  });
}

export async function adminSetLayoutStatus(
  layoutId: string,
  status: Layout['status']
): Promise<{ success: boolean; error?: string }> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('plbk_admin_set_layout_status', {
      p_layout_id: layoutId,
      p_status: status,
    });
    if (error) return { success: false, error: error.message };
    return data as { success: boolean; error?: string };
  }

  return withAtomicLocalLock((store) => {
    const idx = store.layouts.findIndex((l) => l.id === layoutId);
    if (idx === -1) return { success: false, error: 'Layout not found.' };
    store.layouts[idx] = { ...store.layouts[idx], status };
    return { success: true };
  });
}

export async function adminCreateLayout(
  input: NewLayoutInput
): Promise<{ success: boolean; layout?: Layout; error?: string }> {
  const slug =
    input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') +
    '-' +
    Math.random().toString(36).slice(2, 6);

  const svgWidth = input.customSvgWidth ?? 960;
  const rows = Math.max(2, Math.min(4, input.rows));
  const cols = Math.max(3, Math.min(8, input.cols));
  const roadY = 265;
  const svgHeight = input.customSvgHeight ?? (rows > 2 ? 640 : 560);

  const features: LayoutFeature[] =
    input.customFeatures && input.customFeatures.length > 0
      ? input.customFeatures
      : [
          { type: 'road', x: 30, y: roadY, width: 900, height: 50, label: '40 FT MAIN AVENUE ROAD' },
          {
            type: 'road',
            x: 30,
            y: svgHeight - 55,
            width: 900,
            height: 40,
            label: 'MAIN APPROACH HIGHWAY',
          },
          { type: 'entrance', x: 438, y: svgHeight - 68, width: 84, height: 22, label: 'MAIN ARCH' },
        ];

  const generatedPlots: Omit<Plot, 'id' | 'layout_id' | 'total_price' | 'updated_at'>[] = [];

  if (input.customPlots && input.customPlots.length > 0) {
    for (const cp of input.customPlots) {
      generatedPlots.push({
        plot_number: cp.plot_number,
        block: cp.block,
        area_sqft: cp.area_sqft,
        dimensions: cp.dimensions,
        facing: cp.facing,
        is_corner: cp.is_corner,
        road_width_ft: cp.road_width_ft,
        price_per_sqft: cp.price_per_sqft,
        status: 'available',
        hold_expires_at: null,
        held_by_session: null,
        hold_token: null,
        svg_x: cp.svg_x,
        svg_y: cp.svg_y,
        svg_width: cp.svg_width,
        svg_height: cp.svg_height,
        svg_points: cp.svg_points ?? null,
      });
    }
  } else {
    const usableWidth = 870;
    const gap = 8;
    const plotW = Math.floor((usableWidth - gap * (cols - 1)) / cols);
    const topRows = Math.ceil(rows / 2);
    const bottomRows = rows - topRows;
    const topPlotH = Math.floor((roadY - 70 - gap * (topRows - 1)) / topRows);
    const bottomPlotH = Math.floor(
      (svgHeight - 75 - (roadY + 62) - gap * Math.max(0, bottomRows - 1)) / Math.max(1, bottomRows)
    );

    let counter = 1;

    for (let r = 0; r < rows; r++) {
      const isTop = r < topRows;
      const y = isTop
        ? 55 + r * (topPlotH + gap)
        : roadY + 62 + (r - topRows) * (bottomPlotH + gap);
      const h = isTop ? topPlotH : bottomPlotH;

      for (let c = 0; c < cols; c++) {
        const x = 45 + c * (plotW + gap);
        const isCorner = c === 0 || c === cols - 1;
        const facing: Plot['facing'] = isTop
          ? isCorner && c === cols - 1
            ? 'South-East'
            : 'South'
          : isCorner && c === cols - 1
            ? 'North-East'
            : 'North';
        const price = Math.round(input.base_price_per_sqft * (isCorner ? 1.08 : 1));

        generatedPlots.push({
          plot_number: input.prefix ? `${input.prefix}-${counter}` : `${counter}`,
          block: isTop ? 'A' : 'B',
          area_sqft: input.defaultAreaSqft,
          dimensions: input.defaultDimensions,
          facing,
          is_corner: isCorner,
          road_width_ft: 40,
          price_per_sqft: price,
          status: 'available',
          hold_expires_at: null,
          held_by_session: null,
          hold_token: null,
          svg_x: x,
          svg_y: y,
          svg_width: plotW,
          svg_height: h,
          svg_points: null,
        });
        counter++;
      }
    }
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('plbk_admin_create_layout', {
      p_layout: {
        name: input.name,
        slug,
        developer_name: input.developer_name,
        location: input.location,
        city: input.city,
        state: input.state,
        approval_type: input.approval_type,
        rera_number: input.rera_number,
        total_acres: input.total_acres,
        base_price_per_sqft: input.base_price_per_sqft,
        description: input.description,
        amenities: input.amenities,
        svg_width: svgWidth,
        svg_height: svgHeight,
        features,
        status: 'active',
      },
      p_plots: generatedPlots,
    });
    if (error) return { success: false, error: error.message };
    return data as { success: boolean; layout?: Layout; error?: string };
  }

  return withAtomicLocalLock((store) => {
    const layoutId = crypto.randomUUID();
    const layout: Layout = {
      id: layoutId,
      name: input.name,
      slug,
      developer_name: input.developer_name,
      location: input.location,
      city: input.city,
      state: input.state,
      approval_type: input.approval_type,
      rera_number: input.rera_number,
      total_acres: input.total_acres,
      base_price_per_sqft: input.base_price_per_sqft,
      description: input.description,
      amenities: input.amenities,
      svg_width: svgWidth,
      svg_height: svgHeight,
      features,
      status: 'active',
      created_at: new Date().toISOString(),
    };

    const plots: Plot[] = generatedPlots.map((p) => ({
      ...p,
      id: crypto.randomUUID(),
      layout_id: layoutId,
      total_price: Math.round(p.area_sqft * p.price_per_sqft),
      updated_at: new Date().toISOString(),
    }));

    store.layouts.push(layout);
    store.plots.push(...plots);
    return { success: true, layout };
  });
}

export async function holdPlotsBatch(
  plotIds: string[],
  sessionId: string,
  holdMinutes = 5
): Promise<BatchHoldResult> {
  const uniqueIds = Array.from(new Set(plotIds));
  if (uniqueIds.length === 0) return { success: false, error: 'No plots selected.' };

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('plbk_hold_plots_batch', {
      p_plot_ids: uniqueIds,
      p_session_id: sessionId,
      p_hold_minutes: holdMinutes,
    });
    if (error) return { success: false, error: error.message };
    return data as BatchHoldResult;
  }

  return withAtomicLocalLock((store): BatchHoldResult => {
    const now = Date.now();
    const targets: Plot[] = [];
    for (const id of uniqueIds) {
      const plot = store.plots.find((p) => p.id === id);
      if (!plot) return { success: false, error: 'One or more selected plots were not found.' };
      if (plot.status === 'booked') {
        return { success: false, error: `Plot #${plot.plot_number} has already been booked.` };
      }
      if (plot.status === 'blocked') {
        return { success: false, error: `Plot #${plot.plot_number} is reserved by the promoter.` };
      }
      if (
        plot.status === 'held' &&
        plot.hold_expires_at &&
        new Date(plot.hold_expires_at).getTime() > now &&
        plot.held_by_session !== sessionId
      ) {
        return {
          success: false,
          error: `Plot #${plot.plot_number} is currently held by another buyer.`,
        };
      }
      targets.push(plot);
    }

    const expires = new Date(now + holdMinutes * 60 * 1000).toISOString();
    const updatedPlots: Plot[] = [];
    for (const plot of targets) {
      const idx = store.plots.findIndex((p) => p.id === plot.id);
      const token =
        plot.status === 'held' && plot.held_by_session === sessionId && plot.hold_token
          ? plot.hold_token
          : crypto.randomUUID();
      const updated: Plot = {
        ...plot,
        status: 'held',
        held_by_session: sessionId,
        hold_token: token,
        hold_expires_at: expires,
        updated_at: new Date().toISOString(),
      };
      store.plots[idx] = updated;
      updatedPlots.push(updated);
    }

    return { success: true, hold_expires_at: expires, plots: updatedPlots };
  });
}

export async function releasePlotsHoldBatch(
  plotIds: string[],
  sessionId: string
): Promise<{ success: boolean; error?: string }> {
  const uniqueIds = Array.from(new Set(plotIds));
  if (uniqueIds.length === 0) return { success: true };

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('plbk_release_plots_hold_batch', {
      p_plot_ids: uniqueIds,
      p_session_id: sessionId,
    });
    if (error) return { success: false, error: error.message };
    return data as { success: boolean; error?: string };
  }

  return withAtomicLocalLock((store) => {
    const now = Date.now();
    store.plots = store.plots.map((p) => {
      if (
        uniqueIds.includes(p.id) &&
        p.status === 'held' &&
        (p.held_by_session === sessionId ||
          !p.hold_expires_at ||
          new Date(p.hold_expires_at).getTime() <= now)
      ) {
        return {
          ...p,
          status: 'available',
          held_by_session: null,
          hold_token: null,
          hold_expires_at: null,
          updated_at: new Date().toISOString(),
        };
      }
      return p;
    });
    return { success: true };
  });
}

export async function confirmPlotsBookingBatch(
  input: ConfirmBatchBookingInput
): Promise<BatchBookingResult> {
  const uniqueIds = Array.from(new Set(input.plotIds));
  if (uniqueIds.length === 0) return { success: false, error: 'No plots selected.' };

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('plbk_confirm_plots_booking_batch', {
      p_plot_ids: uniqueIds,
      p_session_id: input.sessionId,
      p_customer_name: input.customerName,
      p_customer_phone: input.customerPhone,
      p_customer_email: input.customerEmail,
      p_customer_address: input.customerAddress,
      p_id_proof_last4: input.idProofLast4,
      p_token_amount: input.tokenAmount,
      p_notes: input.notes,
    });
    if (error) return { success: false, error: error.message };
    return data as BatchBookingResult;
  }

  return withAtomicLocalLock((store): BatchBookingResult => {
    if (input.customerName.trim().length < 2) {
      return { success: false, error: 'Customer name is required.' };
    }
    if (input.customerPhone.replace(/\D/g, '').length < 10) {
      return { success: false, error: 'Valid 10-digit mobile number is required.' };
    }

    const now = Date.now();
    const targets: Plot[] = [];
    for (const id of uniqueIds) {
      const plot = store.plots.find((p) => p.id === id);
      if (!plot) return { success: false, error: 'One or more plots were not found.' };
      if (plot.status === 'booked') {
        return { success: false, error: `Plot #${plot.plot_number} is already booked.` };
      }
      if (plot.status !== 'held' || plot.held_by_session !== input.sessionId) {
        return {
          success: false,
          error: `Your hold on Plot #${plot.plot_number} is no longer active.`,
        };
      }
      if (!plot.hold_expires_at || new Date(plot.hold_expires_at).getTime() <= now) {
        return {
          success: false,
          error: `Your hold on Plot #${plot.plot_number} expired before confirmation.`,
        };
      }
      targets.push(plot);
    }

    const perPlotToken = Math.round(
      Math.max(0, Number(input.tokenAmount) || 0) / targets.length
    );
    const createdBookings: Booking[] = [];
    const updatedPlots: Plot[] = [];

    for (const plot of targets) {
      const ref = `BP-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const booking: Booking = {
        id: crypto.randomUUID(),
        booking_ref: ref,
        layout_id: plot.layout_id,
        plot_id: plot.id,
        customer_name: input.customerName.trim(),
        customer_phone: input.customerPhone.trim(),
        customer_email: input.customerEmail.trim(),
        customer_address: input.customerAddress.trim(),
        id_proof_last4: input.idProofLast4.trim(),
        token_amount: perPlotToken,
        total_price: plot.total_price,
        notes: input.notes.trim(),
        status: 'confirmed',
        created_at: new Date().toISOString(),
      };
      const idx = store.plots.findIndex((p) => p.id === plot.id);
      const updatedPlot: Plot = {
        ...plot,
        status: 'booked',
        held_by_session: null,
        hold_token: null,
        hold_expires_at: null,
        updated_at: new Date().toISOString(),
      };
      store.plots[idx] = updatedPlot;
      store.bookings.unshift(booking);
      createdBookings.push(booking);
      updatedPlots.push(updatedPlot);
    }

    return { success: true, bookings: createdBookings, plots: updatedPlots };
  });
}

export async function resetLocalDemoData(): Promise<void> {
  if (isSupabaseConfigured) return;
  localStorage.removeItem(STORAGE_KEY);
  readLocalStore();
  if (typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage({ type: 'SYNC', ts: Date.now() });
    ch.close();
  }
}

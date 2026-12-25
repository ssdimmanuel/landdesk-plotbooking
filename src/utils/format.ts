import { AreaUnit, Booking, Layout, Plot } from '../types';

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatINRShort(amount: number): string {
  if (amount >= 10000000) {
    return `₹${(amount / 10000000).toFixed(2)} Cr`;
  }
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(2)} L`;
  }
  return formatINR(amount);
}

export function formatArea(areaSqft: number, unit: AreaUnit): string {
  if (unit === 'cents') {
    const cents = areaSqft / 435.6;
    return `${cents.toFixed(2)} Cents`;
  }
  if (unit === 'sqyd') {
    const sqyd = areaSqft / 9;
    return `${Math.round(sqyd)} sq.yd`;
  }
  return `${areaSqft.toLocaleString('en-IN')} sq.ft`;
}

export function formatCountdown(expiresAt: string | null, nowMs: number): string {
  if (!expiresAt) return '00:00';
  const diffSec = Math.max(0, Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function isHoldActive(plot: Plot, nowMs: number): boolean {
  if (plot.status !== 'held' || !plot.hold_expires_at) return false;
  return new Date(plot.hold_expires_at).getTime() > nowMs;
}

export function getEffectiveStatus(plot: Plot, nowMs: number): Plot['status'] {
  if (plot.status === 'held' && !isHoldActive(plot, nowMs)) {
    return 'available';
  }
  return plot.status;
}

export function getOrCreateSessionId(): string {
  const key = 'bhoomiplot_session_id';
  let id = sessionStorage.getItem(key);
  if (!id) {
    id = `sess_${crypto.randomUUID()}`;
    sessionStorage.setItem(key, id);
  }
  return id;
}

export function buildMultiWhatsAppUrl(
  bookings: Booking[],
  layout: Layout,
  plots: Plot[]
): string {
  const totalValue = bookings.reduce((s, b) => s + b.total_price, 0);
  const totalToken = bookings.reduce((s, b) => s + b.token_amount, 0);
  const totalArea = plots.reduce((s, p) => s + p.area_sqft, 0);
  const first = bookings[0];

  const plotLines = plots.map(
    (p, idx) =>
      `• Plot #${p.plot_number} (Blk ${p.block}) — ${p.area_sqft.toLocaleString('en-IN')} sq.ft | ${p.facing}${p.is_corner ? ' Corner' : ''} | ${formatINR(p.total_price)} [Ref: ${bookings[idx]?.booking_ref ?? ''}]`
  );

  const text = [
    `*Plot Booking Confirmation — ${layout.name}*`,
    `Developer: ${layout.developer_name}`,
    `Location: ${layout.location}, ${layout.city}`,
    `Approval: ${layout.approval_type} (${layout.rera_number})`,
    ``,
    `*Booked Plots (${plots.length})*`,
    ...plotLines,
    ``,
    `*Combined Summary*`,
    `• Total Area: ${totalArea.toLocaleString('en-IN')} sq.ft (${(totalArea / 435.6).toFixed(2)} Cents)`,
    `• Total Value: *${formatINR(totalValue)}*`,
    `• Token Amount: ${formatINR(totalToken)}`,
    ``,
    `*Buyer Details*`,
    `• Name: ${first?.customer_name ?? ''}`,
    `• Phone: ${first?.customer_phone ?? ''}`,
    first?.customer_email ? `• Email: ${first.customer_email}` : '',
    `• Booked On: ${new Date(first?.created_at ?? Date.now()).toLocaleString('en-IN')}`,
  ]
    .filter(Boolean)
    .join('\n');

  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildWhatsAppUrl(booking: Booking, layout: Layout, plot: Plot): string {
  const text = [
    `*Plot Booking Confirmation — ${layout.name}*`,
    `Booking Ref: *${booking.booking_ref}*`,
    `Developer: ${layout.developer_name}`,
    `Location: ${layout.location}, ${layout.city}`,
    `Approval: ${layout.approval_type} (${layout.rera_number})`,
    ``,
    `*Plot Details*`,
    `• Plot No: *${plot.plot_number}* (Block ${plot.block})`,
    `• Area: ${plot.area_sqft.toLocaleString('en-IN')} sq.ft (${(plot.area_sqft / 435.6).toFixed(2)} Cents / ${Math.round(plot.area_sqft / 9)} sq.yd)`,
    `• Dimensions: ${plot.dimensions} | Facing: ${plot.facing}${plot.is_corner ? ' (Corner)' : ''}`,
    `• Total Value: *${formatINR(booking.total_price)}*`,
    `• Token Amount: ${formatINR(booking.token_amount)}`,
    ``,
    `*Buyer Details*`,
    `• Name: ${booking.customer_name}`,
    `• Phone: ${booking.customer_phone}`,
    booking.customer_email ? `• Email: ${booking.customer_email}` : '',
    `• Booked On: ${new Date(booking.created_at).toLocaleString('en-IN')}`,
  ]
    .filter(Boolean)
    .join('\n');

  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

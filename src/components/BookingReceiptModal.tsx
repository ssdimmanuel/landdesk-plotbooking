import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  MessageCircle,
  Printer,
  X,
} from 'lucide-react';
import { Booking, Layout, Plot } from '../types';
import { buildMultiWhatsAppUrl, buildWhatsAppUrl, formatINR } from '../utils/format';

interface BookingReceiptModalProps {
  bookings: Booking[];
  layout: Layout;
  plots: Plot[];
  onClose: () => void;
}

export function BookingReceiptModal({
  bookings,
  layout,
  plots,
  onClose,
}: BookingReceiptModalProps) {
  const primary = bookings[0];
  if (!primary) return null;

  const isMulti = bookings.length > 1;
  const totalValue = bookings.reduce((sum, b) => sum + b.total_price, 0);
  const totalToken = bookings.reduce((sum, b) => sum + b.token_amount, 0);
  const totalArea = plots.reduce((sum, p) => sum + p.area_sqft, 0);

  const whatsAppUrl = isMulti
    ? buildMultiWhatsAppUrl(bookings, layout, plots)
    : buildWhatsAppUrl(primary, layout, plots[0]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-4 backdrop-blur-xs">
      <div
        id="printable-receipt"
        className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-stone-200 bg-white shadow-2xl"
      >
        {/* Top Banner */}
        <div className="flex items-start justify-between border-b border-stone-200 border-t-4 border-t-amber-700 bg-[#F4EFE6] px-6 py-5 text-stone-900">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-700 text-amber-50">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-lg font-extrabold text-stone-900">
                  {isMulti
                    ? `Combined Plot Booking Receipt (${bookings.length} Plots)`
                    : 'Plot Booking Receipt'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Confirmed
                </span>
              </div>
              <p className="text-xs font-medium text-stone-600">{layout.developer_name}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="no-print rounded-lg p-1.5 text-stone-500 transition hover:bg-white hover:text-stone-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Receipt Body */}
        <div className="space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                {isMulti ? 'Booking References' : 'Booking Reference'}
              </div>
              <div className="font-mono text-base font-extrabold text-stone-900 sm:text-lg">
                {bookings.map((b) => b.booking_ref).join(' • ')}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                Date &amp; Time
              </div>
              <div className="text-sm font-semibold text-stone-800">
                {new Date(primary.created_at).toLocaleString('en-IN', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </div>
            </div>
          </div>

          {/* Layout & Plot Specs */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-stone-200 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Layout Details
              </div>
              <div className="mt-1 font-display text-base font-bold text-stone-900">
                {layout.name}
              </div>
              <div className="mt-1 text-xs text-stone-600">
                {layout.location}, {layout.city}, {layout.state}
              </div>
              <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                <BadgeCheck className="h-3.5 w-3.5 text-amber-700" />
                {layout.approval_type}
              </div>
              <div className="mt-1 font-mono text-[11px] text-stone-500">
                RERA: {layout.rera_number}
              </div>
            </div>

            <div className="rounded-xl border border-stone-200 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                {isMulti ? `Booked Plots (${plots.length})` : 'Plot Specification'}
              </div>
              {isMulti ? (
                <div className="mt-2 space-y-1.5 text-xs">
                  {plots.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between border-b border-stone-100 pb-1 last:border-0"
                    >
                      <span className="font-bold text-stone-900">
                        Plot #{p.plot_number} (Blk {p.block})
                      </span>
                      <span className="text-stone-600">
                        {p.area_sqft.toLocaleString('en-IN')} sft • {formatINR(p.total_price)}
                      </span>
                    </div>
                  ))}
                  <div className="pt-1 font-semibold text-amber-800">
                    Total Area: {totalArea.toLocaleString('en-IN')} sq.ft (
                    {(totalArea / 435.6).toFixed(2)} Cents)
                  </div>
                </div>
              ) : (
                plots[0] && (
                  <>
                    <div className="mt-1 font-display text-base font-bold text-stone-900">
                      Plot #{plots[0].plot_number} (Block {plots[0].block})
                    </div>
                    <dl className="mt-2 space-y-1 text-xs">
                      <div className="flex justify-between">
                        <dt className="text-stone-500">Area:</dt>
                        <dd className="font-semibold text-stone-800">
                          {plots[0].area_sqft.toLocaleString('en-IN')} sq.ft (
                          {(plots[0].area_sqft / 435.6).toFixed(2)} Cents)
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-stone-500">Dimensions:</dt>
                        <dd className="font-semibold text-stone-800">{plots[0].dimensions}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-stone-500">Facing / Road:</dt>
                        <dd className="font-semibold text-stone-800">
                          {plots[0].facing} • {plots[0].road_width_ft} ft
                          {plots[0].is_corner ? ' (Corner)' : ''}
                        </dd>
                      </div>
                    </dl>
                  </>
                )
              )}
            </div>
          </div>

          {/* Buyer Details */}
          <div className="rounded-xl border border-stone-200 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
              Buyer Information
            </div>
            <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
              <div>
                <span className="text-stone-500">Name: </span>
                <span className="font-semibold text-stone-900">{primary.customer_name}</span>
              </div>
              <div>
                <span className="text-stone-500">Mobile: </span>
                <span className="font-semibold text-stone-900">{primary.customer_phone}</span>
              </div>
              {primary.customer_email && (
                <div>
                  <span className="text-stone-500">Email: </span>
                  <span className="font-semibold text-stone-900">{primary.customer_email}</span>
                </div>
              )}
              {primary.id_proof_last4 && (
                <div>
                  <span className="text-stone-500">ID Last 4: </span>
                  <span className="font-mono font-semibold text-stone-900">
                    XXXX-{primary.id_proof_last4}
                  </span>
                </div>
              )}
              {primary.customer_address && (
                <div className="sm:col-span-2">
                  <span className="text-stone-500">Address: </span>
                  <span className="font-semibold text-stone-900">{primary.customer_address}</span>
                </div>
              )}
            </div>
          </div>

          {/* Financial Summary */}
          <div className="rounded-xl bg-stone-50 p-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-stone-600">Total Plot Consideration</span>
              <span className="font-display text-lg font-extrabold text-stone-900">
                {formatINR(totalValue)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-stone-200 pt-2 text-sm">
              <span className="text-stone-600">Booking Token / Advance Committed</span>
              <span className="font-bold text-amber-800">{formatINR(totalToken)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-xs text-stone-500">
              <span>Balance Payable at Agreement / Registration</span>
              <span className="font-semibold text-stone-700">
                {formatINR(Math.max(0, totalValue - totalToken))}
              </span>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-stone-400">
            This is a system-generated provisional booking confirmation from Stone &amp; Acres Plot
            Developers. Final allotment is subject to token realization and execution of the Sale
            Agreement with {layout.developer_name}.
          </p>

          {/* Actions */}
          <div className="no-print flex flex-wrap items-center justify-end gap-3 border-t border-stone-200 pt-4">
            <a
              href={whatsAppUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1EBE5D]"
            >
              <MessageCircle className="h-4 w-4" />
              Share on WhatsApp
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-700 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-amber-800"
            >
              <Printer className="h-4 w-4 text-amber-200" />
              Print / Save PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

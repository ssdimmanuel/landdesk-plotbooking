import { Database, RefreshCw, Wifi, X } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';

interface SupabaseSetupModalProps {
  onClose: () => void;
  onResetDemo: () => Promise<void>;
}

export function SupabaseSetupModal({ onClose, onResetDemo }: SupabaseSetupModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            {isSupabaseConfigured ? (
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <Wifi className="h-5 w-5" />
              </div>
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <Database className="h-5 w-5" />
              </div>
            )}
            <div>
              <h2 className="font-display text-lg font-extrabold text-stone-900">
                {isSupabaseConfigured ? 'Connected to Supabase Live' : 'Local Multi-Tab Demo Mode'}
              </h2>
              <p className="text-xs text-stone-500">
                {isSupabaseConfigured
                  ? 'Postgres FOR UPDATE row locks + Realtime active'
                  : 'Web Locks + BroadcastChannel atomic sync across browser tabs'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs leading-relaxed text-stone-600">
          {!isSupabaseConfigured ? (
            <>
              <p>
                You can test concurrent multi-user locking right now by{' '}
                <strong>opening this app in two browser tabs side by side</strong> and holding the
                same plot.
              </p>
              <div className="rounded-xl bg-stone-50 p-3.5">
                <div className="font-bold text-stone-800">
                  Connect Production Supabase Postgres (3 Steps):
                </div>
                <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                  <li>
                    Run <code className="rounded bg-stone-200 px-1">supabase/migrations/001_initial_schema.sql</code>{' '}
                    and <code className="rounded bg-stone-200 px-1">supabase/seed.sql</code> in your
                    Supabase SQL Editor.
                  </li>
                  <li>
                    Copy <code className="rounded bg-stone-200 px-1">.env.example</code> to{' '}
                    <code className="rounded bg-stone-200 px-1">.env</code> and paste your{' '}
                    <code className="rounded bg-stone-200 px-1">VITE_SUPABASE_URL</code> and{' '}
                    <code className="rounded bg-stone-200 px-1">VITE_SUPABASE_PUBLISHABLE_KEY</code>.
                  </li>
                  <li>Restart the Vite dev server to switch automatically to Supabase Live.</li>
                </ol>
              </div>
            </>
          ) : (
            <p>
              Your app is connected to Supabase Postgres. All plot holds and bookings execute
              inside atomic <code className="rounded bg-stone-100 px-1">SELECT ... FOR UPDATE</code>{' '}
              RPCs and broadcast live updates to all connected buyers via Supabase Realtime.
            </p>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-stone-100 pt-4">
          {!isSupabaseConfigured ? (
            <button
              type="button"
              onClick={async () => {
                await onResetDemo();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reset Demo Data
            </button>
          ) : (
            <div />
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-amber-700 px-4 py-2 text-xs font-bold text-white hover:bg-amber-800"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

import { Building2, Clock, Database, Layers, ShieldCheck } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';
import { Plot } from '../types';
import { formatCountdown } from '../utils/format';

interface NavbarProps {
  activeTab: 'portal' | 'admin';
  onTabChange: (tab: 'portal' | 'admin') => void;
  onOpenSetup: () => void;
  activeHoldCount: number;
  myActiveHold: Plot | null;
  nowMs: number;
  onJumpToHold: (plot: Plot) => void;
}

export function Navbar({
  activeTab,
  onTabChange,
  onOpenSetup,
  activeHoldCount,
  myActiveHold,
  nowMs,
  onJumpToHold,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-stone-200/75 bg-white/82 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand Monogram */}
        <button
          type="button"
          onClick={() => onTabChange('portal')}
          className="group flex items-center gap-3 text-left"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-900 text-amber-300 shadow-xs ring-1 ring-stone-900/10 transition duration-200 group-hover:bg-amber-700 group-hover:text-white">
            <Building2 className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-[17px] font-extrabold tracking-tight text-stone-900">
                Stone <span className="text-amber-700">&amp;</span> Acres
              </span>
              <span className="hidden rounded-full border border-amber-200/80 bg-amber-50/80 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-widest text-amber-800 sm:inline-block">
                Chennai
              </span>
            </div>
            <div className="text-[11px] font-medium text-stone-500">
              Plot Developers
            </div>
          </div>
        </button>

        {/* Center / Right Controls */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {myActiveHold && (
            <button
              type="button"
              onClick={() => onJumpToHold(myActiveHold)}
              className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50/90 px-3 py-1.5 text-xs font-bold text-blue-900 transition hover:bg-blue-100"
            >
              <Clock className="h-3.5 w-3.5 text-blue-600" />
              <span className="hidden sm:inline">Plot #{myActiveHold.plot_number}</span>
              <span className="rounded-full bg-blue-600 px-2 py-0.5 font-mono text-[10.5px] text-white">
                {formatCountdown(myActiveHold.hold_expires_at, nowMs)}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSetup}
            title="Live database & realtime status"
            className="hidden items-center gap-2 rounded-full border border-stone-200/80 bg-stone-50/80 px-3 py-1.5 text-[11.5px] font-semibold text-stone-600 transition hover:border-stone-300 hover:bg-white md:inline-flex"
          >
            {isSupabaseConfigured ? (
              <>
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                Live Sync
              </>
            ) : (
              <>
                <Database className="h-3.5 w-3.5 text-amber-600" />
                Local Demo
              </>
            )}
          </button>

          {/* Apple-style Segmented Control */}
          <nav className="flex rounded-full border border-stone-200/80 bg-stone-100/80 p-1">
            <button
              type="button"
              onClick={() => onTabChange('portal')}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:text-[13px] ${
                activeTab === 'portal'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              <Layers className="h-3.5 w-3.5 text-amber-700" />
              Layouts
            </button>
            <button
              type="button"
              onClick={() => onTabChange('admin')}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:text-[13px] ${
                activeTab === 'admin'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5 text-amber-700" />
              Admin
              {activeHoldCount > 0 && (
                <span className="ml-0.5 rounded-full bg-amber-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                  {activeHoldCount}
                </span>
              )}
            </button>
          </nav>
        </div>
      </div>
    </header>
  );
}

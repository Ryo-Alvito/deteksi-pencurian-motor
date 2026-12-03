'use client';

import { AlertTriangle, Bike, Eye, ShieldAlert, ShieldCheck, Timer, User } from 'lucide-react';
import { WARNING_BANNER_TEXT } from '@/lib/config';
import { formatTimer } from '@/lib/zoneLogic';
import type { SecurityStatus } from '@/types/detection';

interface StatusPanelProps {
  status: SecurityStatus;
  redElapsedSec: number;
  redMissingSec: number;
  redLimitSec: number;
  gracePeriodSec: number;
  personCount: number;
  motorcycleCount: number;
}

const STATUS_STYLE: Record<
  SecurityStatus,
  { badge: string; label: string; desc: string }
> = {
  AMAN: {
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    label: 'AMAN',
    desc: 'Tidak ada orang di Zona Biru maupun Zona Merah.',
  },
  PANTAU: {
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    label: 'PANTAU',
    desc: 'Seseorang terdeteksi di Zona Biru (area sekitar motor).',
  },
  WASPADA: {
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    label: 'WASPADA',
    desc: 'Seseorang berada di dalam Zona Merah. Menghitung durasi...',
  },
  BAHAYA: {
    badge: 'bg-red-600/25 text-red-200 border-red-500 animate-pulse',
    label: 'BAHAYA',
    desc: 'Batas waktu Zona Merah tercapai! Alarm & Telegram aktif.',
  },
};

export function StatusPanel({
  status,
  redElapsedSec,
  redMissingSec,
  redLimitSec,
  gracePeriodSec,
  personCount,
  motorcycleCount,
}: StatusPanelProps) {
  const meta = STATUS_STYLE[status];
  const progressPct = Math.min(100, (redElapsedSec / Math.max(1, redLimitSec)) * 100);
  const showBanner = status === 'WASPADA' || status === 'BAHAYA';

  return (
    <section className="space-y-3">
      {showBanner && (
        <div
          role="alert"
          className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-semibold ${
            status === 'BAHAYA'
              ? 'border-red-500 bg-red-950/70 text-red-100 animate-pulse'
              : 'border-amber-500/70 bg-amber-950/60 text-amber-100'
          }`}
        >
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{WARNING_BANNER_TEXT}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Status Keamanan
            </span>
            {status === 'AMAN' && <ShieldCheck className="h-4 w-4 text-emerald-400" />}
            {status === 'PANTAU' && <Eye className="h-4 w-4 text-sky-400" />}
            {status === 'WASPADA' && <AlertTriangle className="h-4 w-4 text-amber-400" />}
            {status === 'BAHAYA' && <ShieldAlert className="h-4 w-4 text-red-400" />}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span
              className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-sm font-bold ${meta.badge}`}
            >
              {meta.label}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">{meta.desc}</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Timer Zona Merah
            </span>
            <Timer className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono">
            <span className="text-2xl font-bold tabular-nums text-slate-100">
              {formatTimer(redElapsedSec)}
            </span>
            <span className="text-xs text-slate-400">/ {formatTimer(redLimitSec)}</span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-all duration-200 ${
                status === 'BAHAYA' ? 'bg-red-500' : 'bg-amber-400'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
          {redMissingSec > 0 && redElapsedSec > 0 && (
            <p className="mt-1.5 text-[11px] text-amber-300">
              Grace period: {(Math.max(0, gracePeriodSec - redMissingSec)).toFixed(1)}d
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Objek Terdeteksi
          </span>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
              <User className="h-4 w-4 text-sky-400" />
              <div>
                <div className="font-mono text-lg font-bold leading-none tabular-nums">
                  {personCount}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">Person</div>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
              <Bike className="h-4 w-4 text-emerald-400" />
              <div>
                <div className="font-mono text-lg font-bold leading-none tabular-nums">
                  {motorcycleCount}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">Motorcycle</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

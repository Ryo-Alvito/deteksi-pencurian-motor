'use client';

import { Activity, Play, RefreshCw, RotateCcw, Square, Trash2 } from 'lucide-react';
import { DEMO_RED_DURATION_SEC, PROD_RED_DURATION_SEC } from '@/lib/config';
import type { ActivityLogItem, ZoneEditMode } from '@/types/detection';

interface ControlPanelProps {
  isMonitoring: boolean;
  modelReady: boolean;
  modelStatusText: string;
  fps: number;
  telegramConfigured: boolean | null;
  cameras: { deviceId: string; label: string }[];
  selectedDeviceId: string;
  onSelectCamera: (deviceId: string) => void;
  onRefreshCameras: () => void;
  redLimitSec: number;
  onRedLimitChange: (seconds: number) => void;
  confidence: number;
  onConfidenceChange: (value: number) => void;
  zoneEditMode: ZoneEditMode;
  onZoneEditModeChange: (mode: ZoneEditMode) => void;
  onResetZones: () => void;
  onToggleMonitoring: () => void;
  logs: ActivityLogItem[];
  onClearLogs: () => void;
}

const LOG_COLOR: Record<ActivityLogItem['level'], string> = {
  info: 'text-sky-300 border-sky-500/30',
  warn: 'text-amber-300 border-amber-500/30',
  danger: 'text-red-300 border-red-500/40',
  error: 'text-rose-300 border-rose-500/40',
};

export function ControlPanel({
  isMonitoring,
  modelReady,
  modelStatusText,
  fps,
  telegramConfigured,
  cameras,
  selectedDeviceId,
  onSelectCamera,
  onRefreshCameras,
  redLimitSec,
  onRedLimitChange,
  confidence,
  onConfidenceChange,
  zoneEditMode,
  onZoneEditModeChange,
  onResetZones,
  onToggleMonitoring,
  logs,
  onClearLogs,
}: ControlPanelProps) {
  return (
    <aside className="flex flex-col gap-4">
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-4">
        <button
          type="button"
          onClick={onToggleMonitoring}
          disabled={!modelReady && !isMonitoring}
          className={`flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
            isMonitoring
              ? 'bg-red-600 text-white hover:bg-red-500'
              : 'bg-emerald-600 text-white hover:bg-emerald-500'
          }`}
        >
          {isMonitoring ? (
            <>
              <Square className="h-4 w-4" />
              Hentikan Pemantauan
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              Mulai Pemantauan
            </>
          )}
        </button>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="camera-select" className="font-medium text-slate-300">
              Pilih Kamera
            </label>
            <button
              type="button"
              onClick={onRefreshCameras}
              title="Muat ulang daftar kamera"
              className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-200"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
          <select
            id="camera-select"
            value={selectedDeviceId}
            onChange={(e) => onSelectCamera(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
          >
            <option value="">Kamera Default (Otomatis)</option>
            {cameras.map((cam) => (
              <option key={cam.deviceId} value={cam.deviceId}>
                {cam.label}
              </option>
            ))}
          </select>
          {cameras.length === 0 && (
            <p className="text-[11px] text-slate-500">
              Daftar kamera muncul otomatis setelah izin kamera diberikan.
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
            <div className="text-slate-400">Model AI</div>
            <div className="mt-0.5 truncate font-medium text-slate-200">{modelStatusText}</div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
            <div className="text-slate-400">Performa & Telegram</div>
            <div className="mt-0.5 flex items-center justify-between font-mono font-semibold">
              <span className="text-emerald-300">{fps} FPS</span>
              <span
                className={
                  telegramConfigured === true
                    ? 'text-sky-300'
                    : telegramConfigured === false
                      ? 'text-amber-300'
                      : 'text-slate-400'
                }
              >
                {telegramConfigured === true
                  ? 'TG Siap'
                  : telegramConfigured === false
                    ? 'TG Off'
                    : 'TG ...'}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-300">Batas Waktu Zona Merah</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onRedLimitChange(PROD_RED_DURATION_SEC)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                redLimitSec === PROD_RED_DURATION_SEC
                  ? 'border-sky-500 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-600'
              }`}
            >
              Produksi (300d)
            </button>
            <button
              type="button"
              onClick={() => onRedLimitChange(DEMO_RED_DURATION_SEC)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                redLimitSec === DEMO_RED_DURATION_SEC
                  ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                  : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-600'
              }`}
            >
              Mode Demo (10d)
            </button>
          </div>
          <label className="flex items-center justify-between gap-2 text-xs text-slate-400">
            <span>Durasi Kustom (detik)</span>
            <input
              type="number"
              min={3}
              max={3600}
              value={redLimitSec}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (Number.isFinite(parsed) && parsed >= 3) {
                  onRedLimitChange(Math.min(3600, Math.round(parsed)));
                }
              }}
              className="w-24 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-right font-mono text-slate-100"
            />
          </label>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">Confidence Minimum</span>
            <span className="font-mono text-slate-200">{Math.round(confidence * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.3}
            max={0.85}
            step={0.05}
            value={confidence}
            onChange={(e) => onConfidenceChange(Number(e.target.value))}
            className="w-full accent-sky-500"
          />
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-300">Pengaturan Zona (ROI Manual)</div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onZoneEditModeChange(zoneEditMode === 'blue' ? 'none' : 'blue')}
              className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                zoneEditMode === 'blue'
                  ? 'border-blue-400 bg-blue-500/25 text-blue-100'
                  : 'border-slate-700 bg-slate-950/60 text-blue-300 hover:border-blue-500/50'
              }`}
            >
              Zona Biru
            </button>
            <button
              type="button"
              onClick={() => onZoneEditModeChange(zoneEditMode === 'red' ? 'none' : 'red')}
              className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                zoneEditMode === 'red'
                  ? 'border-red-400 bg-red-500/25 text-red-100'
                  : 'border-slate-700 bg-slate-950/60 text-red-300 hover:border-red-500/50'
              }`}
            >
              Zona Merah
            </button>
            <button
              type="button"
              onClick={onResetZones}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-950/60 px-2 py-1.5 text-xs text-slate-300 hover:border-slate-600"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
          {zoneEditMode !== 'none' && (
            <p className="text-[11px] text-amber-300">
              Klik dan tarik langsung pada layar kamera untuk mengatur{' '}
              {zoneEditMode === 'blue' ? 'Zona Biru' : 'Zona Merah'}.
            </p>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Activity className="h-4 w-4 text-sky-400" />
            Log Aktivitas
          </div>
          {logs.length > 0 && (
            <button
              type="button"
              onClick={onClearLogs}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Bersihkan
            </button>
          )}
        </div>

        <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500">
              Belum ada kejadian tercatat. Tekan &quot;Mulai Pemantauan&quot; untuk memulai.
            </p>
          ) : (
            logs.map((item) => (
              <div
                key={item.id}
                className={`rounded-lg border bg-slate-950/60 px-3 py-2 text-xs ${LOG_COLOR[item.level]}`}
              >
                <div className="font-mono text-[10px] text-slate-400">{item.timestamp}</div>
                <div className="mt-0.5 leading-snug">{item.message}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </aside>
  );
}

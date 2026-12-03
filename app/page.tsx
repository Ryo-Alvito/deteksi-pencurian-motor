'use client';

import { useCallback, useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { CameraMonitor } from '@/components/CameraMonitor';
import { ControlPanel } from '@/components/ControlPanel';
import { StatusPanel } from '@/components/StatusPanel';
import { unlockAlarmAudio } from '@/lib/alarmAudio';
import {
  DEFAULT_CONFIDENCE_THRESHOLD,
  DEFAULT_ZONES,
  DEMO_RED_DURATION_SEC,
  RED_ZONE_GRACE_PERIOD_SEC,
} from '@/lib/config';
import { INITIAL_TRACKER_STATE, type ZoneTrackerState } from '@/lib/zoneLogic';
import type { ActivityLogItem, ZoneConfig, ZoneEditMode } from '@/types/detection';

async function listAvailableCameras(): Promise<{ deviceId: string; label: string }[] | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return null;
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'videoinput' && d.deviceId !== '')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Kamera ${idx + 1}`,
      }));
  } catch {
    return null;
  }
}

export default function HomePage() {
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [modelReady, setModelReady] = useState(false);
  const [modelStatusText, setModelStatusText] = useState('Menyiapkan...');
  const [fps, setFps] = useState(0);
  const [telegramConfigured, setTelegramConfigured] = useState<boolean | null>(null);

  const [zones, setZones] = useState<ZoneConfig>(DEFAULT_ZONES);
  const [zoneEditMode, setZoneEditMode] = useState<ZoneEditMode>('none');
  const [redLimitSec, setRedLimitSec] = useState(DEMO_RED_DURATION_SEC);
  const [confidence, setConfidence] = useState(DEFAULT_CONFIDENCE_THRESHOLD);
  const [cameras, setCameras] = useState<{ deviceId: string; label: string }[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');

  const [tracker, setTracker] = useState<ZoneTrackerState>(INITIAL_TRACKER_STATE);
  const [counts, setCounts] = useState({ person: 0, motorcycle: 0 });
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);

  const applyCameras = useCallback((videoInputs: { deviceId: string; label: string }[] | null) => {
    if (!videoInputs) return;
    setCameras(videoInputs);
    setSelectedDeviceId((prev) =>
      prev && !videoInputs.some((cam) => cam.deviceId === prev) ? '' : prev,
    );
  }, []);

  const refreshCameras = useCallback(async () => {
    applyCameras(await listAvailableCameras());
  }, [applyCameras]);

  useEffect(() => {
    fetch('/api/telegram')
      .then((res) => res.json() as Promise<{ configured?: boolean }>)
      .then((data) => setTelegramConfigured(Boolean(data.configured)))
      .catch(() => setTelegramConfigured(false));
  }, []);

  useEffect(() => {
    let active = true;
    const syncCameras = () => {
      void listAvailableCameras().then((list) => {
        if (active) applyCameras(list);
      });
    };

    syncCameras();
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices?.addEventListener) {
      return () => {
        active = false;
      };
    }
    mediaDevices.addEventListener('devicechange', syncCameras);
    return () => {
      active = false;
      mediaDevices.removeEventListener('devicechange', syncCameras);
    };
  }, [applyCameras]);

  const addLog = useCallback((level: ActivityLogItem['level'], message: string) => {
    const timestamp = new Date().toLocaleTimeString('id-ID', { hour12: false });
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setLogs((prev) => [{ id, timestamp, level, message }, ...prev].slice(0, 40));
  }, []);

  const handleModelState = useCallback((ready: boolean, statusText: string) => {
    setModelReady(ready);
    setModelStatusText(statusText);
  }, []);

  const handleTrackerUpdate = useCallback(
    (state: ZoneTrackerState, nextCounts: { person: number; motorcycle: number }) => {
      setTracker(state);
      setCounts(nextCounts);
    },
    [],
  );

  const handleToggleMonitoring = () => {
    // Unlock Web Audio API inside direct user click event (browser autoplay policy)
    unlockAlarmAudio();
    setIsMonitoring((prev) => {
      if (prev) {
        addLog('info', 'Pemantauan dihentikan.');
      }
      return !prev;
    });
  };

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-slate-100 sm:text-lg">
              Deteksi Dini Pencurian Sepeda Motor
            </h1>
            <p className="text-xs text-slate-400">
              SSD-MobileNetV3 (TFLite Client-Side) · Zona Biru &amp; Zona Merah · Telegram Alert
            </p>
          </div>
        </div>
      </header>

      <StatusPanel
        status={tracker.status}
        redElapsedSec={tracker.redElapsedSec}
        redMissingSec={tracker.redMissingSec}
        redLimitSec={redLimitSec}
        gracePeriodSec={RED_ZONE_GRACE_PERIOD_SEC}
        personCount={counts.person}
        motorcycleCount={counts.motorcycle}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <CameraMonitor
            isMonitoring={isMonitoring}
            selectedDeviceId={selectedDeviceId}
            zones={zones}
            zoneEditMode={zoneEditMode}
            redLimitSec={redLimitSec}
            confidence={confidence}
            onZonesChange={setZones}
            onZoneEditModeDone={() => setZoneEditMode('none')}
            onModelState={handleModelState}
            onFps={setFps}
            onTrackerUpdate={handleTrackerUpdate}
            onCameraStarted={refreshCameras}
            onLog={addLog}
          />
        </div>
        <ControlPanel
          isMonitoring={isMonitoring}
          modelReady={modelReady}
          modelStatusText={modelStatusText}
          fps={fps}
          telegramConfigured={telegramConfigured}
          cameras={cameras}
          selectedDeviceId={selectedDeviceId}
          onSelectCamera={setSelectedDeviceId}
          onRefreshCameras={refreshCameras}
          redLimitSec={redLimitSec}
          onRedLimitChange={setRedLimitSec}
          confidence={confidence}
          onConfidenceChange={setConfidence}
          zoneEditMode={zoneEditMode}
          onZoneEditModeChange={setZoneEditMode}
          onResetZones={() => {
            setZones(DEFAULT_ZONES);
            setZoneEditMode('none');
            addLog('info', 'Zona Biru dan Zona Merah dikembalikan ke posisi default.');
          }}
          onToggleMonitoring={handleToggleMonitoring}
          logs={logs}
          onClearLogs={() => setLogs([])}
        />
      </div>
    </main>
  );
}

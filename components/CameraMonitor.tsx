'use client';

import { useEffect, useRef, useState } from 'react';
import { CameraOff } from 'lucide-react';
import { stopAlarm, startAlarm } from '@/lib/alarmAudio';
import { RED_ZONE_GRACE_PERIOD_SEC } from '@/lib/config';
import { detectObjects, loadTfliteDetector } from '@/lib/detector';
import {
  INITIAL_TRACKER_STATE,
  getBottomCenter,
  normalizeZoneRect,
  stepZoneState,
  type Point,
  type ZoneTrackerState,
} from '@/lib/zoneLogic';
import type {
  ActivityLogItem,
  Detection,
  ZoneConfig,
  ZoneEditMode,
  ZoneRect,
} from '@/types/detection';

interface CameraMonitorProps {
  isMonitoring: boolean;
  selectedDeviceId: string;
  zones: ZoneConfig;
  zoneEditMode: ZoneEditMode;
  redLimitSec: number;
  confidence: number;
  onZonesChange: (next: ZoneConfig) => void;
  onZoneEditModeDone: () => void;
  onModelState: (ready: boolean, statusText: string) => void;
  onFps: (fps: number) => void;
  onTrackerUpdate: (
    state: ZoneTrackerState,
    counts: { person: number; motorcycle: number },
  ) => void;
  onCameraStarted?: () => void;
  onLog: (level: ActivityLogItem['level'], message: string) => void;
}

function drawZone(
  ctx: CanvasRenderingContext2D,
  zone: ZoneRect,
  width: number,
  height: number,
  label: string,
  strokeColor: string,
  fillColor: string,
  lineWidth: number,
) {
  const x = zone.x * width;
  const y = zone.y * height;
  const w = zone.width * width;
  const h = zone.height * height;

  ctx.save();
  ctx.fillStyle = fillColor;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = lineWidth;
  ctx.strokeRect(x, y, w, h);

  ctx.font = 'bold 12px sans-serif';
  const textW = ctx.measureText(label).width;
  ctx.fillStyle = strokeColor;
  ctx.fillRect(x, Math.max(0, y - 20), textW + 12, 20);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, x + 6, Math.max(14, y - 6));
  ctx.restore();
}

function drawDetections(
  ctx: CanvasRenderingContext2D,
  detections: Detection[],
  width: number,
  height: number,
) {
  for (const det of detections) {
    const x = det.bbox[0] * width;
    const y = det.bbox[1] * height;
    const w = det.bbox[2] * width;
    const h = det.bbox[3] * height;
    const isPerson = det.class === 'person';
    const color = isPerson ? '#fbbf24' : '#34d399';
    const label = `${det.class} ${Math.round(det.score * 100)}%`;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, w, h);

    ctx.font = 'bold 12px sans-serif';
    const textW = ctx.measureText(label).width;
    ctx.fillStyle = color;
    ctx.fillRect(x, Math.max(0, y - 20), textW + 10, 20);
    ctx.fillStyle = '#0f172a';
    ctx.fillText(label, x + 5, Math.max(14, y - 6));

    if (isPerson) {
      const bc = getBottomCenter(det.bbox);
      ctx.beginPath();
      ctx.arc(bc.x * width, bc.y * height, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#f97316';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function CameraMonitor({
  isMonitoring,
  selectedDeviceId,
  zones,
  zoneEditMode,
  redLimitSec,
  confidence,
  onZonesChange,
  onZoneEditModeDone,
  onModelState,
  onFps,
  onTrackerUpdate,
  onCameraStarted,
  onLog,
}: CameraMonitorProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const zonesRef = useRef(zones);
  const zoneEditModeRef = useRef(zoneEditMode);
  const redLimitRef = useRef(redLimitSec);
  const confidenceRef = useRef(confidence);
  const onLogRef = useRef(onLog);
  const onFpsRef = useRef(onFps);
  const onTrackerUpdateRef = useRef(onTrackerUpdate);
  const onCameraStartedRef = useRef(onCameraStarted);

  const detectionsRef = useRef<Detection[]>([]);
  const trackerRef = useRef<ZoneTrackerState>(INITIAL_TRACKER_STATE);
  const isInferringRef = useRef(false);
  const lastInferMsRef = useRef(0);
  const fpsCounterRef = useRef({ frames: 0, since: 0 });
  const blueZoneNotifiedRef = useRef(false);
  const redZoneAlertSentRef = useRef(false);
  const dragStartRef = useRef<Point | null>(null);
  const dragCurrentRef = useRef<Point | null>(null);

  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    zonesRef.current = zones;
  }, [zones]);
  useEffect(() => {
    zoneEditModeRef.current = zoneEditMode;
  }, [zoneEditMode]);
  useEffect(() => {
    redLimitRef.current = redLimitSec;
  }, [redLimitSec]);
  useEffect(() => {
    confidenceRef.current = confidence;
  }, [confidence]);
  useEffect(() => {
    onLogRef.current = onLog;
    onFpsRef.current = onFps;
    onTrackerUpdateRef.current = onTrackerUpdate;
    onCameraStartedRef.current = onCameraStarted;
  }, [onLog, onFps, onTrackerUpdate, onCameraStarted]);

  // Load SSD-MobileNetV3 TFLite model once on mount
  useEffect(() => {
    let active = true;
    onModelState(false, 'Memuat model TFLite...');
    loadTfliteDetector()
      .then(() => {
        if (!active) return;
        onModelState(true, 'SSD-MobileNetV3 TFLite');
        onLogRef.current('info', 'Model SSD-MobileNetV3 (TFLite) siap digunakan.');
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Gagal memuat model.';
        onModelState(false, 'Gagal memuat model');
        onLogRef.current('error', `Gagal memuat model TFLite: ${msg}`);
      });
    return () => {
      active = false;
    };
  }, [onModelState]);

  // Draw static preview zones when camera is idle
  useEffect(() => {
    if (isMonitoring) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = 640;
    canvas.height = 480;
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawZone(ctx, zones.blue, canvas.width, canvas.height, 'ZONA BIRU', '#3b82f6', 'rgba(59,130,246,0.10)', 2);
    drawZone(ctx, zones.red, canvas.width, canvas.height, 'ZONA MERAH', '#ef4444', 'rgba(239,68,68,0.12)', 2);

    if (dragStartRef.current && dragCurrentRef.current && zoneEditMode !== 'none') {
      const draft = normalizeZoneRect(dragStartRef.current, dragCurrentRef.current);
      drawZone(
        ctx,
        draft,
        canvas.width,
        canvas.height,
        zoneEditMode === 'blue' ? 'ATUR ZONA BIRU' : 'ATUR ZONA MERAH',
        zoneEditMode === 'blue' ? '#60a5fa' : '#f87171',
        'rgba(255,255,255,0.08)',
        2,
      );
    }
  }, [isMonitoring, zones, zoneEditMode]);

  // Manage webcam stream, requestAnimationFrame rendering, and inference loop
  useEffect(() => {
    if (!isMonitoring) return;

    let cancelled = false;
    let rafId = 0;
    let stream: MediaStream | null = null;
    const videoEl = videoRef.current;

    trackerRef.current = INITIAL_TRACKER_STATE;
    detectionsRef.current = [];
    isInferringRef.current = false;
    lastInferMsRef.current = 0;
    fpsCounterRef.current = { frames: 0, since: performance.now() };
    blueZoneNotifiedRef.current = false;
    redZoneAlertSentRef.current = false;

    const notifyTelegram = async (
      message: string,
      imageBase64: string | undefined,
      okLog: string,
    ) => {
      try {
        const res = await fetch('/api/telegram', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message, imageBase64 }),
        });
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (cancelled) return;
        if (!res.ok || !data.ok) {
          onLogRef.current('error', `Telegram gagal: ${data.error || `HTTP ${res.status}`}`);
        } else {
          onLogRef.current('info', okLog);
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Koneksi gagal';
        onLogRef.current('error', `Telegram error: ${msg}`);
      }
    };

    const renderFrame = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (video.videoWidth > 0 && video.videoHeight > 0) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      }

      const isDanger = trackerRef.current.status === 'BAHAYA';
      drawZone(
        ctx,
        zonesRef.current.blue,
        canvas.width,
        canvas.height,
        'ZONA BIRU',
        '#3b82f6',
        'rgba(59, 130, 246, 0.10)',
        2.5,
      );
      drawZone(
        ctx,
        zonesRef.current.red,
        canvas.width,
        canvas.height,
        'ZONA MERAH',
        isDanger ? '#ef4444' : '#f87171',
        isDanger ? 'rgba(239, 68, 68, 0.28)' : 'rgba(239, 68, 68, 0.12)',
        isDanger ? 4.5 : 2.5,
      );

      drawDetections(ctx, detectionsRef.current, canvas.width, canvas.height);

      if (
        dragStartRef.current &&
        dragCurrentRef.current &&
        zoneEditModeRef.current !== 'none'
      ) {
        const draft = normalizeZoneRect(dragStartRef.current, dragCurrentRef.current);
        drawZone(
          ctx,
          draft,
          canvas.width,
          canvas.height,
          zoneEditModeRef.current === 'blue' ? 'ATUR ZONA BIRU' : 'ATUR ZONA MERAH',
          zoneEditModeRef.current === 'blue' ? '#60a5fa' : '#f87171',
          'rgba(255, 255, 255, 0.10)',
          2,
        );
      }

      if (!isInferringRef.current && video.readyState >= 2 && video.videoWidth > 0) {
        isInferringRef.current = true;
        void detectObjects(video, confidenceRef.current)
          .then((detections) => {
            if (cancelled) return;
            const now = performance.now();
            const dt =
              lastInferMsRef.current > 0
                ? Math.min((now - lastInferMsRef.current) / 1000, 1.0)
                : 0;
            lastInferMsRef.current = now;

            fpsCounterRef.current.frames += 1;
            const fpsElapsed = now - fpsCounterRef.current.since;
            if (fpsElapsed >= 1000) {
              onFpsRef.current(
                Math.round((fpsCounterRef.current.frames * 1000) / fpsElapsed),
              );
              fpsCounterRef.current = { frames: 0, since: now };
            }

            detectionsRef.current = detections;
            const prev = trackerRef.current;
            const next = stepZoneState(
              prev,
              detections,
              zonesRef.current,
              dt,
              redLimitRef.current,
              RED_ZONE_GRACE_PERIOD_SEC,
            );
            trackerRef.current = next;

            const person = detections.filter((d) => d.class === 'person').length;
            const motorcycle = detections.filter((d) => d.class === 'motorcycle').length;
            onTrackerUpdateRef.current(next, { person, motorcycle });

            if (next.personInBlue && !blueZoneNotifiedRef.current) {
              blueZoneNotifiedRef.current = true;
              onLogRef.current('info', 'Orang masuk Zona Biru (PANTAU).');
              void notifyTelegram(
                'PANTAU: Seseorang terdeteksi memasuki Zona Biru di sekitar sepeda motor.',
                undefined,
                'Info awal Zona Biru terkirim ke Telegram.',
              );
            } else if (!next.personInBlue && !next.personInRed) {
              blueZoneNotifiedRef.current = false;
            }

            if (!prev.personInRed && next.personInRed) {
              onLogRef.current('warn', 'Orang memasuki Zona Merah — timer WASPADA berjalan.');
            }

            if (next.status === 'BAHAYA') {
              startAlarm();
              if (!redZoneAlertSentRef.current) {
                redZoneAlertSentRef.current = true;
                onLogRef.current(
                  'danger',
                  'BAHAYA! Batas waktu Zona Merah tercapai. Alarm aktif.',
                );
                const snapshot = canvasRef.current?.toDataURL('image/jpeg', 0.85);
                void notifyTelegram(
                  'BAHAYA! Seseorang berada di Zona Merah melebihi batas waktu. Waspada pencurian sepeda motor!',
                  snapshot,
                  'Snapshot bukti & peringatan BAHAYA terkirim ke Telegram.',
                );
              }
            } else {
              stopAlarm();
              if (
                next.redElapsedSec === 0 &&
                (prev.status === 'WASPADA' || prev.status === 'BAHAYA')
              ) {
                onLogRef.current(
                  'info',
                  'Orang keluar dari Zona Merah melewati grace period. Timer di-reset.',
                );
              }
              if (next.redElapsedSec === 0) {
                redZoneAlertSentRef.current = false;
              }
            }
          })
          .catch((err) => {
            if (cancelled) return;
            const msg = err instanceof Error ? err.message : 'Inferensi gagal.';
            onLogRef.current('error', `Error deteksi: ${msg}`);
          })
          .finally(() => {
            isInferringRef.current = false;
          });
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    navigator.mediaDevices
      .getUserMedia({
        video: selectedDeviceId
          ? { deviceId: { exact: selectedDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      .then(async (mediaStream) => {
        if (cancelled) {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = mediaStream;
        const video = videoRef.current;
        if (!video) return;
        setCameraError(null);
        video.srcObject = mediaStream;
        await video.play();
        onCameraStartedRef.current?.();
        onLogRef.current('info', 'Kamera aktif. Pemantauan dimulai.');
        rafId = window.requestAnimationFrame(renderFrame);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg =
          err instanceof Error ? err.message : 'Izin kamera ditolak atau kamera tidak tersedia.';
        setCameraError(msg);
        onLogRef.current('error', `Kamera error: ${msg}`);
      });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
      if (videoEl) {
        videoEl.srcObject = null;
      }
      stopAlarm();
      onFpsRef.current(0);
      onTrackerUpdateRef.current(INITIAL_TRACKER_STATE, { person: 0, motorcycle: 0 });
    };
  }, [isMonitoring, selectedDeviceId]);

  const toNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (zoneEditMode === 'none') return;
    const pt = toNormalizedPoint(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = pt;
    dragCurrentRef.current = pt;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current || zoneEditMode === 'none') return;
    const pt = toNormalizedPoint(e);
    if (pt) {
      dragCurrentRef.current = pt;
    }
  };

  const handlePointerUp = () => {
    if (!dragStartRef.current || !dragCurrentRef.current || zoneEditMode === 'none') return;
    const updatedRect = normalizeZoneRect(dragStartRef.current, dragCurrentRef.current);
    const updatedZones: ZoneConfig =
      zoneEditMode === 'blue'
        ? { ...zones, blue: updatedRect }
        : { ...zones, red: updatedRect };

    dragStartRef.current = null;
    dragCurrentRef.current = null;
    onZonesChange(updatedZones);
    onLog(
      'info',
      zoneEditMode === 'blue' ? 'Area Zona Biru diperbarui.' : 'Area Zona Merah diperbarui.',
    );
    onZoneEditModeDone();
  };

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
      <video ref={videoRef} playsInline muted className="hidden" />
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`block aspect-video w-full object-contain ${
          zoneEditMode !== 'none' ? 'cursor-crosshair' : 'cursor-default'
        }`}
      />

      {!isMonitoring && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-slate-950/55 text-center px-6">
          <CameraOff className="h-10 w-10 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-200">Kamera Belum Aktif</p>
          <p className="mt-1 text-xs text-slate-400">
            Tekan &quot;Mulai Pemantauan&quot; untuk mengaktifkan kamera dan deteksi SSD-MobileNetV3.
          </p>
        </div>
      )}

      {isMonitoring && cameraError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-950/80 px-6 text-center">
          <p className="text-sm font-semibold text-red-100">Gagal Mengakses Kamera</p>
          <p className="mt-1 text-xs text-red-200">{cameraError}</p>
        </div>
      )}
    </div>
  );
}

import type { Detection, SecurityStatus, ZoneConfig, ZoneRect } from '@/types/detection';

export interface Point {
  x: number;
  y: number;
}

export interface ZoneTrackerState {
  status: SecurityStatus;
  redElapsedSec: number;
  redMissingSec: number;
  personInBlue: boolean;
  personInRed: boolean;
}

export const INITIAL_TRACKER_STATE: ZoneTrackerState = {
  status: 'AMAN',
  redElapsedSec: 0,
  redMissingSec: 0,
  personInBlue: false,
  personInRed: false,
};

export function getBottomCenter(bbox: [number, number, number, number]): Point {
  return {
    x: bbox[0] + bbox[2] / 2,
    y: bbox[1] + bbox[3],
  };
}

export function isPointInZone(point: Point, zone: ZoneRect): boolean {
  return (
    point.x >= zone.x &&
    point.x <= zone.x + zone.width &&
    point.y >= zone.y &&
    point.y <= zone.y + zone.height
  );
}

export function normalizeZoneRect(start: Point, end: Point): ZoneRect {
  const minSize = 0.05;
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const x1 = clamp(start.x);
  const y1 = clamp(start.y);
  const x2 = clamp(end.x);
  const y2 = clamp(end.y);

  let x = Math.min(x1, x2);
  let y = Math.min(y1, y2);
  let width = Math.abs(x2 - x1);
  let height = Math.abs(y2 - y1);

  if (width < minSize) {
    width = minSize;
    x = Math.min(x, 1 - minSize);
  }
  if (height < minSize) {
    height = minSize;
    y = Math.min(y, 1 - minSize);
  }

  return { x, y, width, height };
}

export function stepZoneState(
  prev: ZoneTrackerState,
  detections: Detection[],
  zones: ZoneConfig,
  deltaSec: number,
  redLimitSec: number,
  gracePeriodSec: number,
): ZoneTrackerState {
  const dt = Math.max(0, deltaSec);
  const personCenters = detections
    .filter((d) => d.class === 'person')
    .map((d) => getBottomCenter(d.bbox));

  const personInRed = personCenters.some((pt) => isPointInZone(pt, zones.red));
  const personInBlue = personCenters.some((pt) => isPointInZone(pt, zones.blue));

  if (personInRed) {
    const redElapsedSec = prev.redElapsedSec + dt;
    return {
      status: redElapsedSec >= redLimitSec ? 'BAHAYA' : 'WASPADA',
      redElapsedSec,
      redMissingSec: 0,
      personInBlue,
      personInRed: true,
    };
  }

  // Anti-flicker grace period: keep Red Zone timer if person disappears briefly
  if (prev.redElapsedSec > 0) {
    const redMissingSec = prev.redMissingSec + dt;
    if (redMissingSec < gracePeriodSec) {
      return {
        status: prev.redElapsedSec >= redLimitSec ? 'BAHAYA' : 'WASPADA',
        redElapsedSec: prev.redElapsedSec,
        redMissingSec,
        personInBlue,
        personInRed: false,
      };
    }
  }

  return {
    status: personInBlue ? 'PANTAU' : 'AMAN',
    redElapsedSec: 0,
    redMissingSec: 0,
    personInBlue,
    personInRed: false,
  };
}

export function formatTimer(totalSeconds: number): string {
  const whole = Math.max(0, Math.floor(totalSeconds));
  const minutes = String(Math.floor(whole / 60)).padStart(2, '0');
  const seconds = String(whole % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

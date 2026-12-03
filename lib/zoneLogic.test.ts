import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_TRACKER_STATE,
  formatTimer,
  getBottomCenter,
  isPointInZone,
  normalizeZoneRect,
  stepZoneState,
} from './zoneLogic.ts';
import type { Detection, ZoneConfig } from '../types/detection.ts';

const ZONES: ZoneConfig = {
  blue: { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
  red: { x: 0.3, y: 0.3, width: 0.4, height: 0.4 },
};

const personAt = (cx: number, by: number): Detection => ({
  class: 'person',
  score: 0.9,
  bbox: [cx - 0.05, by - 0.2, 0.1, 0.2],
});

const motorcycleInRed: Detection = {
  class: 'motorcycle',
  score: 0.92,
  bbox: [0.35, 0.35, 0.3, 0.3],
};

describe('zoneLogic', () => {
  it('computes bottom-center and checks zone bounds', () => {
    const pt = getBottomCenter([0.4, 0.2, 0.2, 0.4]);
    assert.ok(Math.abs(pt.x - 0.5) < 1e-9);
    assert.ok(Math.abs(pt.y - 0.6) < 1e-9);
    assert.equal(isPointInZone(pt, ZONES.red), true);
    assert.equal(isPointInZone({ x: 0.15, y: 0.5 }, ZONES.red), false);
    assert.equal(isPointInZone({ x: 0.15, y: 0.5 }, ZONES.blue), true);
  });

  it('ignores motorcycle-only detections and transitions AMAN -> PANTAU -> WASPADA -> BAHAYA', () => {
    let state = stepZoneState(INITIAL_TRACKER_STATE, [motorcycleInRed], ZONES, 1, 10, 4);
    assert.equal(state.status, 'AMAN');
    assert.equal(state.redElapsedSec, 0);

    state = stepZoneState(state, [motorcycleInRed, personAt(0.2, 0.5)], ZONES, 1, 10, 4);
    assert.equal(state.status, 'PANTAU');
    assert.equal(state.personInBlue, true);

    state = stepZoneState(state, [motorcycleInRed, personAt(0.5, 0.5)], ZONES, 3, 10, 4);
    assert.equal(state.status, 'WASPADA');
    assert.equal(state.redElapsedSec, 3);

    // Grace period preserves elapsed time on brief flicker (< 4s)
    state = stepZoneState(state, [motorcycleInRed], ZONES, 2, 10, 4);
    assert.equal(state.status, 'WASPADA');
    assert.equal(state.redElapsedSec, 3);
    assert.equal(state.redMissingSec, 2);

    // Person returns and hits 10s demo limit
    state = stepZoneState(state, [personAt(0.5, 0.5)], ZONES, 7, 10, 4);
    assert.equal(state.status, 'BAHAYA');
    assert.equal(state.redElapsedSec, 10);

    // Missing >= 4s resets timer back to 0 and status to AMAN
    state = stepZoneState(state, [], ZONES, 4, 10, 4);
    assert.equal(state.status, 'AMAN');
    assert.equal(state.redElapsedSec, 0);
  });

  it('supports production 300s threshold and formats MM:SS timer', () => {
    let state = stepZoneState(INITIAL_TRACKER_STATE, [personAt(0.5, 0.5)], ZONES, 299, 300, 4);
    assert.equal(state.status, 'WASPADA');
    state = stepZoneState(state, [personAt(0.5, 0.5)], ZONES, 1, 300, 4);
    assert.equal(state.status, 'BAHAYA');
    assert.equal(formatTimer(0), '00:00');
    assert.equal(formatTimer(300), '05:00');
    assert.equal(formatTimer(75.9), '01:15');
  });

  it('clamps normalized zone rect within [0, 1] with minimum size', () => {
    const rect = normalizeZoneRect({ x: 0.99, y: 0.99 }, { x: 1.2, y: 1.2 });
    assert.equal(rect.width, 0.05);
    assert.equal(rect.height, 0.05);
    assert.ok(rect.x + rect.width <= 1);
    assert.ok(rect.y + rect.height <= 1);
  });
});

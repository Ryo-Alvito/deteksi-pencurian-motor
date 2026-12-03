export type DetectedClass = 'person' | 'motorcycle';

export interface Detection {
  class: DetectedClass;
  score: number;
  /** Normalized [x, y, width, height] coordinates in [0..1] */
  bbox: [number, number, number, number];
}

export interface ZoneRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ZoneConfig {
  blue: ZoneRect;
  red: ZoneRect;
}

export type SecurityStatus = 'AMAN' | 'PANTAU' | 'WASPADA' | 'BAHAYA';

export type ZoneEditMode = 'none' | 'blue' | 'red';

export interface ActivityLogItem {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'danger' | 'error';
  message: string;
}

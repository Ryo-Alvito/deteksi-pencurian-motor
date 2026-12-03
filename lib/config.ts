import type { DetectedClass, ZoneConfig } from '@/types/detection';

export const DEFAULT_ZONES: ZoneConfig = {
  blue: { x: 0.12, y: 0.12, width: 0.76, height: 0.78 },
  red: { x: 0.28, y: 0.26, width: 0.44, height: 0.54 },
};

export const DEFAULT_CONFIDENCE_THRESHOLD = 0.5;
export const RED_ZONE_GRACE_PERIOD_SEC = 4;
export const DEMO_RED_DURATION_SEC = 10;
export const PROD_RED_DURATION_SEC = 300;

export const MODEL_URL = '/models/ssd_mobilenet_v3_large_coco.tflite';
export const TFLITE_WASM_PATH = '/tflite/';
export const MODEL_INPUT_SIZE = 320;

// 0-indexed MSCOCO classes used by ssd_mobilenet_v3_large_coco_2020_01_14/model.tflite
export const TARGET_CLASS_INDEX: Record<number, DetectedClass> = {
  0: 'person',
  3: 'motorcycle',
};

export const WARNING_BANNER_TEXT = 'Waspada! Segera cek sepeda motor Anda';

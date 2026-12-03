import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tfliteWasmDir = path.join(appRoot, 'node_modules', '@tensorflow', 'tfjs-tflite', 'wasm');
const tflitePublic = path.join(appRoot, 'public', 'tflite');
const modelsSourceDir = path.resolve(appRoot, '..', 'ssd_mobilenet_v3_large_coco_2020_01_14');
const modelsPublicDir = path.join(appRoot, 'public', 'models');

function copyIfNeeded(src, dest) {
  if (!fs.existsSync(src)) return;
  const srcStat = fs.statSync(src);
  if (fs.existsSync(dest) && fs.statSync(dest).size === srcStat.size) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

if (fs.existsSync(tfliteWasmDir)) {
  fs.mkdirSync(tflitePublic, { recursive: true });
  for (const file of fs.readdirSync(tfliteWasmDir)) {
    if (file.startsWith('tflite_web')) {
      copyIfNeeded(path.join(tfliteWasmDir, file), path.join(tflitePublic, file));
    }
  }
}

copyIfNeeded(
  path.join(modelsSourceDir, 'model.tflite'),
  path.join(modelsPublicDir, 'ssd_mobilenet_v3_large_coco.tflite'),
);
copyIfNeeded(
  path.join(modelsSourceDir, 'model.config.json'),
  path.join(modelsPublicDir, 'model.config.json'),
);

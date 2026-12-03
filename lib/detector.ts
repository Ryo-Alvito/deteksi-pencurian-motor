import type * as TfCore from '@tensorflow/tfjs-core';
import type * as TfLite from '@tensorflow/tfjs-tflite';
import { MODEL_INPUT_SIZE, MODEL_URL, TARGET_CLASS_INDEX, TFLITE_WASM_PATH } from '@/lib/config';
import type { Detection } from '@/types/detection';

interface LoadedRuntime {
  tf: typeof TfCore;
  model: TfLite.TFLiteModel;
}

let runtimePromise: Promise<LoadedRuntime> | null = null;

export async function loadTfliteDetector(): Promise<void> {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      const [tf, , tflite] = await Promise.all([
        import('@tensorflow/tfjs-core'),
        import('@tensorflow/tfjs-backend-cpu'),
        // Load self-contained ESM bundle because dist/index.js omits tflite_web_api_client
        import('@tensorflow/tfjs-tflite/dist/tf-tflite.fesm.js'),
      ]);

      tflite.setWasmPath(TFLITE_WASM_PATH);
      await tf.setBackend('cpu');
      await tf.ready();

      const model = await tflite.loadTFLiteModel(MODEL_URL, { numThreads: 1 });
      return { tf, model };
    })().catch((err) => {
      runtimePromise = null;
      throw err;
    });
  }

  await runtimePromise;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export async function detectObjects(
  source: HTMLVideoElement,
  minConfidence: number,
): Promise<Detection[]> {
  if (!runtimePromise) {
    await loadTfliteDetector();
  }
  const { tf, model } = await runtimePromise!;

  const inputTensor = tf.tidy(() => {
    const pixels = tf.browser.fromPixels(source);
    const resized = tf.image.resizeBilinear(pixels, [MODEL_INPUT_SIZE, MODEL_INPUT_SIZE]);
    return tf.expandDims(tf.cast(resized, 'int32'), 0);
  });

  let outputs: TfCore.Tensor | TfCore.Tensor[] | TfCore.NamedTensorMap | null = null;

  try {
    outputs = model.predict(inputTensor);
    const map = outputs as TfCore.NamedTensorMap;
    const keys = Object.keys(map);

    const boxesTensor = map['TFLite_Detection_PostProcess'] ?? map[keys[0]];
    const classesTensor = map['TFLite_Detection_PostProcess:1'] ?? map[keys[1]];
    const scoresTensor = map['TFLite_Detection_PostProcess:2'] ?? map[keys[2]];
    const countTensor = map['TFLite_Detection_PostProcess:3'] ?? map[keys[3]];

    const [boxes, classes, scores, countArr] = await Promise.all([
      boxesTensor.data(),
      classesTensor.data(),
      scoresTensor.data(),
      countTensor.data(),
    ]);

    const numDetections = Math.min(Math.round(countArr[0] ?? 0), scores.length);
    const results: Detection[] = [];

    for (let i = 0; i < numDetections; i += 1) {
      const score = scores[i];
      if (score < minConfidence) continue;

      const classId = Math.round(classes[i]);
      const targetClass = TARGET_CLASS_INDEX[classId];
      if (!targetClass) continue;

      const offset = i * 4;
      const ymin = clamp01(boxes[offset]);
      const xmin = clamp01(boxes[offset + 1]);
      const ymax = clamp01(boxes[offset + 2]);
      const xmax = clamp01(boxes[offset + 3]);

      const width = Math.max(0, xmax - xmin);
      const height = Math.max(0, ymax - ymin);
      if (width <= 0 || height <= 0) continue;

      results.push({
        class: targetClass,
        score,
        bbox: [xmin, ymin, width, height],
      });
    }

    return results;
  } finally {
    inputTensor.dispose();
    if (outputs) {
      if (Array.isArray(outputs)) {
        outputs.forEach((t) => t.dispose());
      } else if ('dispose' in outputs && typeof outputs.dispose === 'function') {
        outputs.dispose();
      } else {
        Object.values(outputs).forEach((t) => t.dispose());
      }
    }
  }
}

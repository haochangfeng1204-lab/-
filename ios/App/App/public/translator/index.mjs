import { BergamotEngine } from './bergamot.mjs';

const modelPath = "https://huggingface.co/midudev/firefox-translations/resolve/6f6acd72c26975a06a8e61b72d1fbacbd184c23f/";
const runtimePath = new URL('./', import.meta.url).href;
const pairs = new Map([
  ['en', ['en', 'zh']],
  ['en-zh', ['en', 'zh']],
  ['zh', ['zh', 'en']],
  ['zh-en', ['zh', 'en']],
]);

let engine;
let residentSource;
let progressListener;
let pending = Promise.resolve();

function report(event) {
  progressListener?.(event);
}

function disposeEngine() {
  engine?.dispose();
  engine = undefined;
  residentSource = undefined;
}

async function run(text, source, target, onProgress) {
  if (residentSource !== source) disposeEngine();
  progressListener = onProgress;
  if (!engine) {
    const instance = new BergamotEngine({
      modelPath,
      runtimePath,
      onProgress(event) {
        if (engine !== instance) return;
        report(event);
        if (event.status === 'ready') report({ status: 'translating' });
      },
    });
    engine = instance;
    residentSource = source;
  }

  try {
    const [translation] = await engine.translate(source, target, [text], { html: false });
    if (typeof translation !== 'string' || !translation.trim()) {
      throw new Error('设备未生成译文。');
    }
    report({ status: 'done', progress: 100 });
    return translation.trim();
  } catch (error) {
    disposeEngine();
    throw error;
  } finally {
    progressListener = undefined;
  }
}

export async function translateOnDevice(text, direction, onProgress) {
  const pair = pairs.get(direction);
  if (!pair) throw new RangeError('不支持这个翻译方向。');
  if (typeof text !== 'string' || !text.trim()) throw new TypeError('请输入要翻译的文字。');
  if (typeof Worker !== 'function' || typeof Blob !== 'function' ||
      typeof URL.createObjectURL !== 'function' || typeof WebAssembly !== 'object') {
    const error = new Error('此浏览器无法运行设备端翻译。');
    error.code = 'unsupported-browser';
    throw error;
  }

  // One active Worker avoids retaining two large WASM heaps on small devices.
  // Preserve request order even when callers change direction during a download.
  const result = pending.then(() => run(text.trim(), ...pair, onProgress));
  pending = result.then(() => undefined, () => undefined);
  return result;
}

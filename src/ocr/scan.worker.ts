import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { align, scale, width } from './align';
import { checkDigitShape, normalize } from './glyph';
import { recognize, type Scan } from './recognize';
import layout from './layout.json';

env.wasm.numThreads = 1;
env.wasm.wasmPaths = { wasm: new URL(wasm, self.location.href).href };

function glyphReader(alphabet: string) {
  const canvas = new OffscreenCanvas(64, 64);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const samples: { char: string; shape: Float32Array }[] = [];
  function addSample(char: string) {
    const data = ctx.getImageData(0, 0, 64, 64).data;
    const mask = Uint8Array.from({ length: 4096 }, (_, i) => (data[4 * i + 3]! > 96 ? 1 : 0));
    samples.push({ char, shape: normalize(mask, 64, true) });
  }
  for (const font of ['48px sans-serif', 'bold 48px sans-serif', '48px serif']) {
    ctx.font = font;
    for (const char of alphabet) {
      ctx.clearRect(0, 0, 64, 64);
      ctx.fillText(char, 3, 49);
      addSample(char);
    }
  }
  if (alphabet.includes('К')) {
    // Ръкописна К с наклонен ствол и извито долно рамо.
    ctx.lineWidth = 6;
    for (const slant of [0, 6]) {
      ctx.clearRect(0, 0, 64, 64);
      ctx.beginPath();
      ctx.moveTo(10 + slant, 6);
      ctx.lineTo(10, 56);
      ctx.moveTo(34, 6);
      ctx.lineTo(10 + slant / 2, 34);
      ctx.quadraticCurveTo(35, 36, 40, 56);
      ctx.stroke();
      addSample('К');
    }
  }
  return (pixels: Float32Array) => {
    let best = { char: '', score: 0 };
    for (const { char, shape } of samples) {
      let common = 0,
        total = 0;
      for (let i = 0; i < 784; i++) {
        common += Math.min(pixels[i]!, shape[i]!);
        total += pixels[i]! + shape[i]!;
      }
      if (2 * common > best.score * total) best = { char, score: (2 * common) / total };
    }
    return best;
  };
}

async function crop(preview: Uint8Array, start: number, end: number) {
  const height = (end - start) * scale;
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d')!;
  const pixels = ctx.createImageData(width, height);
  for (let i = 0; i < height * width; i++) {
    const value = preview[start * scale * width + i]!;
    pixels.data[i * 4] = pixels.data[i * 4 + 1] = pixels.data[i * 4 + 2] = value;
    pixels.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.91 });
}

interface Input {
  file: File;
  model: string;
  materials: { id: string; name: string }[];
}

async function scan({ file, model, materials }: Input): Promise<Scan> {
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  const sha256 = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
  const photo = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const factor = Math.min(1, 2700 / Math.max(photo.width, photo.height));
  const canvas = new OffscreenCanvas(Math.round(photo.width * factor), Math.round(photo.height * factor));
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
  photo.close();
  const { preview, ink } = await align(ctx.getImageData(0, 0, canvas.width, canvas.height));
  canvas.width = canvas.height = 1;
  const letters = glyphReader('АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЬЮЯD');
  const digits = glyphReader('0123456789');
  const session = await InferenceSession.create(model, { executionProviders: ['wasm'] });
  try {
    const result = await recognize(
      ink,
      scale,
      async (pixels, letter) => {
        if (letter) return letters(pixels[0]!);
        // Усредняваме прогнозите при три размера, за да намалим грешките при тънки цифри.
        const scores = new Array<number>(10).fill(0);
        for (const variant of pixels.slice(1)) {
          const input = new Tensor('float32', variant, [1, 1, 28, 28]);
          const output = await session.run({ [session.inputNames[0]!]: input });
          const logits = output[session.outputNames[0]!]!.data as Float32Array;
          const max = Math.max(...logits);
          const sum = logits.reduce((acc, n) => acc + Math.exp(n - max), 0);
          logits.forEach((v, i) => {
            scores[i] = scores[i]! + Math.exp(v - max) / sum / (pixels.length - 1);
          });
        }
        const max = Math.max(...scores);
        const char = String(scores.indexOf(max));
        const alternative = checkDigitShape(pixels[0]!, char);
        if (alternative !== char) return { char: alternative, score: Math.min(max, 0.7) };
        const shape = digits(pixels[0]!);
        // Сходството с печатен знак е само допълнителен ориентир при спорна прогноза.
        if (shape.char !== char && shape.score > 0.72 && max < 0.9) {
          return { char: shape.char, score: Math.min(shape.score, max) };
        }
        return { char, score: Math.min(max, 1) };
      },
      materials
    );
    const previews = [await crop(preview, 18, 33)];
    for (let i = 0; i < 6; i++) {
      const y = layout.top + layout.pitch * i;
      previews.push(await crop(preview, y, y + layout.pitch));
    }
    return { ...result, sha256, previews };
  } finally {
    await session.release();
  }
}

self.onmessage = async (event: MessageEvent<Input>) => {
  try {
    self.postMessage(await scan(event.data));
  } catch (error) {
    const reason = error instanceof Error ? error.message : '';
    self.postMessage({ error: ['markers', 'template'].includes(reason) ? reason : 'scan' });
  }
};

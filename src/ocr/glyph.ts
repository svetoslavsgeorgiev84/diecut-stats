// Изрязва празните полета, запазва пропорциите и центрира по център на тежестта.
export function normalize(data: Uint8Array, width: number, letter = false, size = 20) {
  let left = width,
    right = 0,
    top = data.length,
    bottom = 0,
    sx = 0,
    sy = 0,
    count = 0;
  data.forEach((value, i) => {
    if (!value) return;
    const x = i % width,
      y = Math.floor(i / width);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    sx += x;
    sy += y;
    count++;
  });
  const result = new Float32Array(784);
  if (!count) return result;
  const scale = size / Math.max(right - left + 1, bottom - top + 1);
  const dx = letter ? 20 / (right - left + 1) : scale;
  const dy = letter ? 20 / (bottom - top + 1) : scale;
  const cx = letter ? (left + right) / 2 : sx / count;
  const cy = letter ? (top + bottom) / 2 : sy / count;
  for (let y = 0; y < 28; y++)
    for (let x = 0; x < 28; x++) {
      let v = 0;
      for (const ox of [-0.25, 0.25])
        for (const oy of [-0.25, 0.25]) {
          const px = Math.round(cx + (x + ox - 13.5) / dx);
          const py = Math.round(cy + (y + oy - 13.5) / dy);
          if (px >= left && px <= right && py >= top && py <= bottom && data[py * width + px]) v += 0.25;
        }
      result[y * 28 + x] = v;
    }
  return result;
}

// Дебелината на химикала често е под един пиксел след намаляването до 28×28.
// Добавяме поле около знака, за да запазим и щрихите по краищата.
export function thicken(data: Uint8Array, width: number, radius: number) {
  const stride = width + 2 * radius;
  const mask = new Uint8Array(stride * (data.length / width + 2 * radius));
  data.forEach((value, i) => {
    if (!value) return;
    const center = (Math.floor(i / width) + radius) * stride + i % width + radius;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy <= radius * radius) mask[center + dy * stride + dx] = 1;
      }
    }
  });
  return { mask, stride };
}

export function inkBox(ink: Uint8Array, stride: number, scale: number, rect: number[], offset: number) {
  const x = Math.round(rect[0]! * scale),
    y = Math.round((rect[1]! + offset) * scale);
  const w = Math.round(rect[2]! * scale),
    h = Math.round(rect[3]! * scale);
  // Перспективната корекция не отстранява извиването на хартията.
  // Търсим двойка срещуположни рамки, без да преминаваме в съседна клетка.
  function shift(vertical: boolean, cross: number) {
    const length = (vertical ? h : w) - 6;
    const step = vertical ? stride : 1;
    const axis = vertical ? 1 : stride;
    const span = vertical ? w : h;
    const radius = Math.floor((vertical ? w : h) * 0.48);
    let best = 0.32;
    let move = 0;
    const strength = new Float32Array(span + 2 * radius + 1);
    for (let d = -radius; d <= span + radius; d++) {
      const start = y * stride + x + (cross + 3) * step + d * axis;
      let n = 0;
      for (let i = 0; i < length; i++) {
        if (ink[start + i * step]) n++;
      }
      strength[d + radius] = n / length;
    }
    // Съседните клетки понякога са само на няколко пиксела една от друга.
    // Не приемаме двойка, която оставя още една цяла рамка от вътрешната страна.
    for (let d = -radius; d <= radius; d++) {
      const start = d + radius;
      const end = start + span;
      const a = strength[start]!, b = strength[end]!;
      let inside = 0;
      for (let gap = 3; gap <= 6; gap++) {
        inside = Math.max(inside, strength[start + gap]!, strength[end - gap]!);
      }
      const score = (a + b + Math.min(a, b)) / 3 - 0.003 * Math.abs(d) - Math.max(0, inside - 0.65);
      if (score > best) {
        best = score;
        move = d;
      }
    }
    return move;
  }
  const dy = shift(false, shift(true, 0));
  const dx = shift(true, dy);
  const margin = 2;
  const left = x + dx + margin,
    top = y + shift(false, dx) + margin;
  const width = w - 2 * margin,
    height = h - 2 * margin;
  const data = new Uint8Array(width * height);
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const at = (top + j) * stride + left + i;
      if (ink[at] && (ink[at - 1] || ink[at + 1] || ink[at - stride] || ink[at + stride])) {
        data[j * width + i] = 1;
      }
    }
  // Премахваме отделените фрагменти от рамката, но пазим щрихи,
  // които стигат от вътрешността на полето до ръба.
  const parts: number[][] = [];
  let largest = 0;
  for (let start = 0; start < data.length; start++) {
    if (!data[start]) continue;
    const queue = [start];
    data[start] = 0;
    let interior = false;
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i]!;
      const x = at % width;
      const y = Math.floor(at / width);
      if (x >= 3 && x < width - 3 && y >= 3 && y < height - 3) interior = true;
      for (let dx = -1; dx <= 1; dx++) {
        if (x + dx < 0 || x + dx >= width) continue;
        for (let dy = -1; dy <= 1; dy++) {
          const next = at + dy * width + dx;
          if (!data[next]) continue;
          data[next] = 0;
          queue.push(next);
        }
      }
    }
    if (interior) {
      parts.push(queue);
      largest = Math.max(largest, queue.length);
    }
  }
  let count = 0;
  for (const part of parts) {
    if (part.length < largest * 0.06 && part.some((at) => at % width < 2 || at % width >= width - 2)) continue;
    for (const at of part) data[at] = 1;
    count += part.length;
  }
  return { data, width, ratio: count / data.length };
}

// Допълнителна проверка на нормализирания контур (20×20 в поле 28×28).
// При разминаване с модела винаги се изисква сверяване със снимката.
export function checkDigitShape(pixels: Float32Array, digit: string): string {
  if (digit !== '5' && digit !== '7') return digit;
  function density(x: number, y: number, w: number, h: number) {
    let ink = 0;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) ink += pixels[(y + j + 4) * 28 + x + i + 4]!;
    }
    return ink / (w * h);
  }
  const left = density(0, 4, 5, 5);
  const right = density(15, 4, 5, 5);
  // Отворена деветка с горна примка и опашка вдясно, без горната черта на петицата.
  if (left > 0.4 && right > 0.15 && density(15, 0, 5, 3) < 0.25 && density(16, 10, 4, 6) > 0.4) {
    return '9';
  }
  // Две дъги на тройката, без напречна черта вляво.
  if (digit === '7' && right > 0.4 && left > 0.1 && density(0, 8, 6, 5) < 0.1 && density(0, 17, 7, 3) > 0.4) {
    return '3';
  }
  return digit;
}

import cvModule from '@techstark/opencv-js';
import jsQR from 'jsqr';
import layout from './layout.json';

type CV = typeof cvModule;
type Mat = InstanceType<CV['Mat']>;
type Point = { x: number; y: number };
export const scale = 8;
export const width = layout.width * scale;
const height = layout.height * scale;

function findMarkers(cv: CV, gray: Mat): Point[] {
  const binary = new cv.Mat();
  const contours = new cv.MatVector();
  const tree = new cv.Mat();
  const size = Math.max(gray.rows, gray.cols);
  const candidates: Point[] = [];
  try {
    cv.adaptiveThreshold(
      gray,
      binary,
      255,
      cv.ADAPTIVE_THRESH_MEAN_C,
      cv.THRESH_BINARY_INV,
      Math.floor(size / 48) * 2 + 1,
      15
    );
    cv.findContours(binary, contours, tree, cv.RETR_TREE, cv.CHAIN_APPROX_SIMPLE);
    const child = (i: number) => tree.data32S[i * 4 + 2] ?? -1;
    for (let i = 0; i < contours.size(); i++) {
      const hole = child(i);
      if (hole < 0 || child(hole) < 0) continue;
      const outer = contours.get(i);
      const inner = contours.get(hole);
      const dot = contours.get(child(hole));
      try {
        const rect = cv.boundingRect(outer);
        const area = cv.contourArea(outer);
        const white = cv.contourArea(inner) / area;
        const black = cv.contourArea(dot) / area;
        if (
          rect.width < size * 0.009 ||
          rect.width > size * 0.055 ||
          rect.width / rect.height < 0.48 ||
          rect.width / rect.height > 2 ||
          area < rect.width * rect.height * 0.44 ||
          white < 0.19 ||
          white > 0.55 ||
          black < 0.012 ||
          black > 0.145
        )
          continue;
        const m = cv.moments(outer, false);
        candidates.push({ x: m.m10 / m.m00, y: m.m01 / m.m00 });
      } finally {
        outer.delete();
        inner.delete();
        dot.delete();
      }
    }
  } finally {
    binary.delete();
    contours.delete();
    tree.delete();
  }
  if (candidates.length < 4) throw Error('markers');
  // Четирите външни знака обграждат QR кода и всички полета.
  const mean = (axis: keyof Point) => candidates.reduce((n, p) => n + p[axis], 0) / candidates.length;
  const cx = mean('x'),
    cy = mean('y');
  const radius = (p: Point) => Math.hypot(p.x - cx, p.y - cy);
  const angle = (p: Point) => Math.atan2(p.y - cy, p.x - cx);
  const corners = candidates
    .sort((a, b) => radius(b) - radius(a))
    .slice(0, 4)
    .sort((a, b) => angle(a) - angle(b));
  const edge = (i: number) => {
    const a = corners[i]!,
      b = corners[(i + 1) % 4]!;
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  if (Math.min(edge(0), edge(1), edge(2), edge(3)) < size * 0.23) throw Error('markers');
  if (edge(0) + edge(2) < edge(1) + edge(3)) corners.push(corners.shift()!);
  return corners;
}

// Квадратите на QR кода също имат вложени контури. След изправянето проверяваме
// черния център, белия пръстен и рамката на всеки маркер в действителния им размер.
function validMarkers(paper: Mat) {
  return layout.markers.every(([x, y]) => {
    const center = y! * scale * width + x! * scale;
    let correct = 0;
    for (const step of [1, -1, width, -width]) {
      const mean = (a: number, b: number) => {
        let sum = 0;
        for (let i = a; i <= b; i++) sum += paper.data[center + step * i]!;
        return sum / (b - a + 1);
      };
      const white = mean(10, 13);
      if (white > Math.max(mean(0, 4), mean(19, 24)) + 38 && mean(31, 35) > mean(19, 24) + 38) correct++;
    }
    return correct >= 3;
  });
}

function readCode(gray: Mat): string | undefined {
  const side = 32 * scale;
  const pixels = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const value = gray.data[(y + 3 * scale) * width + x + 248 * scale]!;
      const i = 4 * (y * side + x);
      pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
      pixels[i + 3] = 255;
    }
  return jsQR(pixels, side, side, { inversionAttempts: 'dontInvert' })?.data;
}

export async function align(image: ImageData) {
  const cv = await cvModule;
  const rgba = cv.matFromImageData(image);
  const gray = new cv.Mat();
  const paper = new cv.Mat();
  const target = cv.matFromArray(
    4,
    1,
    cv.CV_32FC2,
    layout.markers.flat().map((n) => n * scale)
  );
  try {
    cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
    const corners = findMarkers(cv, gray);
    for (let i = 0; i < 2; i++) {
      const from = cv.matFromArray(
        4,
        1,
        cv.CV_32FC2,
        corners.flatMap((p) => [p.x, p.y])
      );
      const transform = cv.getPerspectiveTransform(from, target);
      try {
        cv.warpPerspective(gray, paper, transform, new cv.Size(width, height));
      } finally {
        from.delete();
        transform.delete();
      }
      if (!validMarkers(paper)) throw Error('markers');
      if (readCode(paper) === layout.code) {
        const preview = new Uint8Array(paper.data);
        cv.adaptiveThreshold(paper, gray, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY_INV, 19, 12);
        return { preview, ink: new Uint8Array(gray.data) };
      }
      corners.push(...corners.splice(0, 2));
    }
    throw Error('template');
  } finally {
    rgba.delete();
    gray.delete();
    paper.delete();
    target.delete();
  }
}

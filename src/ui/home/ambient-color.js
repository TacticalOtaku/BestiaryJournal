export const DEFAULT_GLOW_DARK = { r: 168, g: 174, b: 190, a: 0.11 };
export const DEFAULT_GLOW_LIGHT = { r: 140, g: 128, b: 108, a: 0.12 };

const SAMPLE_SIZE = 20;
const colorCache = new Map();
const pendingLoads = new Map();
let sampleCtx = null;

function getSampleContext() {
  if (sampleCtx) return sampleCtx;
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE_SIZE;
  canvas.height = SAMPLE_SIZE;
  sampleCtx = canvas.getContext("2d", { willReadFrequently: true });
  return sampleCtx;
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) return { h: 0, s: 0, l };

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: h / 6, s, l };
}

function hueToRgb(p, q, t) {
  let tn = t;
  if (tn < 0) tn += 1;
  if (tn > 1) tn -= 1;
  if (tn < 1 / 6) return p + (q - p) * 6 * tn;
  if (tn < 1 / 2) return q;
  if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
  return p;
}

function hslToRgb(h, s, l) {
  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v };
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(hueToRgb(p, q, h + 1 / 3) * 255),
    g: Math.round(hueToRgb(p, q, h) * 255),
    b: Math.round(hueToRgb(p, q, h - 1 / 3) * 255),
  };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function getCachedCoverGlowColor(src) {
  return src ? (colorCache.get(src) ?? null) : null;
}

export function loadCoverGlowColor(src) {
  if (!src || typeof Image === "undefined") return Promise.resolve(null);
  if (colorCache.has(src)) return Promise.resolve(colorCache.get(src));
  if (pendingLoads.has(src)) return pendingLoads.get(src);

  const pending = new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    if (/^https?:/i.test(src)) img.crossOrigin = "anonymous";
    const finish = (color) => {
      pendingLoads.delete(src);
      resolve(color);
    };
    img.onload = () => finish(extractCoverGlowColor(img, src));
    img.onerror = () => {
      colorCache.set(src, null);
      finish(null);
    };
    img.src = src;
  });
  pendingLoads.set(src, pending);
  return pending;
}

/**
 * Sample the central area of a cover artwork and return an atmospheric RGB tint
 * suitable for the top ambient backdrop gradient, or `null` when unavailable/monochrome.
 */
export function extractCoverGlowColor(imgEl, src) {
  if (!src || !imgEl || !imgEl.complete || !imgEl.naturalWidth) return null;
  if (colorCache.has(src)) return colorCache.get(src);

  const ctx = getSampleContext();
  if (!ctx) return null;

  try {
    ctx.clearRect(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    ctx.drawImage(imgEl, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    const { data } = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);

    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let totalW = 0;

    for (let y = 3; y <= 16; y += 1) {
      for (let x = 3; x <= 16; x += 1) {
        const idx = (y * SAMPLE_SIZE + x) * 4;
        const a = data[idx + 3];
        if (a < 128) continue;

        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const { s, l } = rgbToHsl(r, g, b);
        if (l < 0.08 || l > 0.92) continue;

        const w = Math.pow(s, 1.6) * (1 - Math.abs(l - 0.5) * 1.4);
        if (w <= 0.01) continue;

        sumR += r * w;
        sumG += g * w;
        sumB += b * w;
        totalW += w;
      }
    }

    if (totalW < 0.05) {
      colorCache.set(src, null);
      return null;
    }

    const avgHsl = rgbToHsl(sumR / totalW, sumG / totalW, sumB / totalW);
    const result = hslToRgb(avgHsl.h, clamp(avgHsl.s, 0.55, 0.88), clamp(avgHsl.l, 0.5, 0.66));
    colorCache.set(src, result);
    return result;
  } catch {
    colorCache.set(src, null);
    return null;
  }
}

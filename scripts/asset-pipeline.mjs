#!/usr/bin/env node
/**
 * Arcade Zero · Asset processing
 * Zero npm dependencies (uses Node.js + ffmpeg + cwebp + bundled png-codec.mjs).
 *
 * Subcommands:
 *   chroma  <in> <out>   Exterior flood-fill chroma-key + 2-pass anti-fringe despill + glass protection
 *   slice   <in> <out>   Connected-component frame slicing + anchor packing + co-warped normal/emissive
 *   normal  <in> <out>   High-relief pixel-aligned tangent-space Normal Map derivation from RGBA PNG
 *   tile    <in> <out>   Seamless horizontal parallax/road tile edge-blending
 *   webp    <path>       Batch compress PNG/JPG -> WebP (lossless for *_normal, Q=89 for albedo)
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decodePNG, encodePNG } from './png-codec.mjs';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (const a of argv) {
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq >= 0) flags[a.slice(2, eq)] = a.slice(eq + 1);
      else flags[a.slice(2)] = true;
    } else {
      pos.push(a);
    }
  }
  return { pos, flags };
}

function loadImageRGBA(srcPath, targetW = null, targetH = null) {
  if (!targetW && !targetH && srcPath.toLowerCase().endsWith('.png')) {
    try {
      return decodePNG(fs.readFileSync(srcPath));
    } catch {
      // Fallback to ffmpeg for non-standard PNG color types (palette/grayscale/16-bit)
    }
  }
  const tmpPng = path.join(
    os.tmpdir(),
    `a25d_${process.pid}_${Math.floor(Math.random() * 1e6)}.png`
  );
  const args = ['-y', '-v', 'error', '-i', srcPath];
  if (targetW && targetH) {
    args.push('-vf', `scale=${targetW}:${targetH}:flags=lanczos`);
  }
  args.push('-pix_fmt', 'rgba', tmpPng);
  execFileSync('ffmpeg', args);
  const decoded = decodePNG(fs.readFileSync(tmpPng));
  fs.unlinkSync(tmpPng);
  return decoded;
}

function saveImageRGBA(filePath, width, height, data) {
  fs.mkdirSync(path.dirname(path.resolve(filePath)), { recursive: true });
  fs.writeFileSync(filePath, encodePNG(width, height, data, 4));
  console.log(`✓ ${filePath} (${width}x${height})`);
}

/**
 * Exterior flood-fill chroma key with optional interior-pocket protection (for glass domes/windshields)
 * and 2-pass anti-fringe despill.
 */
export function chromaKey(
  img,
  keyColor = 'green',
  {
    borderThreshold = 80,
    interiorThreshold = 122,
    interiorPockets = true,
    despillGlass = false,
    despillAll = false,
  } = {}
) {
  const { width: w, height: h, data } = img;
  const out = new Uint8Array(data);
  const visited = new Uint8Array(w * h);
  const isBg = new Uint8Array(w * h);

  const keyScore = (idx) => {
    const p = idx * 4;
    const r = out[p], g = out[p + 1], b = out[p + 2];
    return keyColor === 'green' ? g - Math.max(r, b) : Math.min(r, b) - g;
  };

  const isBorderMatch = (idx) => {
    const p = idx * 4;
    const r = out[p], g = out[p + 1], b = out[p + 2];
    if (keyColor === 'green') return g - Math.max(r, b) > borderThreshold && g > 118;
    return Math.min(r, b) - g > borderThreshold && r > 115 && b > 115;
  };

  const isStrongInterior = (idx) => {
    const p = idx * 4;
    const r = out[p], g = out[p + 1], b = out[p + 2];
    if (keyColor === 'green') {
      return g - Math.max(r, b) > interiorThreshold && g > 175 && r < 95 && b < 95;
    }
    return Math.min(r, b) - g > interiorThreshold && r > 175 && b > 175 && g < 85;
  };

  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  const enqueue = (idx) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    isBg[idx] = 1;
    queue[tail++] = idx;
  };

  for (let x = 0; x < w; x++) {
    if (keyScore(x) > borderThreshold) enqueue(x);
    const bot = (h - 1) * w + x;
    if (keyScore(bot) > borderThreshold) enqueue(bot);
  }
  for (let y = 0; y < h; y++) {
    const left = y * w;
    if (keyScore(left) > borderThreshold) enqueue(left);
    const right = y * w + (w - 1);
    if (keyScore(right) > borderThreshold) enqueue(right);
  }
  if (interiorPockets) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (!visited[idx] && isStrongInterior(idx)) enqueue(idx);
      }
    }
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    const nbs = [
      cx > 0 ? cur - 1 : -1,
      cx < w - 1 ? cur + 1 : -1,
      cy > 0 ? cur - w : -1,
      cy < h - 1 ? cur + w : -1,
    ];
    for (const ni of nbs) {
      if (ni >= 0 && !visited[ni] && isBorderMatch(ni)) enqueue(ni);
    }
  }

  for (let i = 0; i < w * h; i++) {
    if (isBg[i]) {
      const p = i * 4;
      out[p] = 0;
      out[p + 1] = 0;
      out[p + 2] = 0;
      out[p + 3] = 0;
    }
  }

  // 2-pass anti-fringe edge despill
  for (let pass = 0; pass < 2; pass++) {
    const prevA = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) prevA[i] = out[i * 4 + 3];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (prevA[idx] === 0) continue;
        let touchesBg = false;
        for (let dy = -1; dy <= 1 && !touchesBg; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (prevA[(y + dy) * w + (x + dx)] < 120) {
              touchesBg = true;
              break;
            }
          }
        }
        if (!touchesBg) continue;
        const p = idx * 4;
        const r = out[p], g = out[p + 1], b = out[p + 2];
        const score = keyColor === 'green' ? g - Math.max(r, b) : Math.min(r, b) - g;
        if (score > 68) {
          out[p + 3] = 0;
        } else if (score > 12) {
          const spill = clamp((score - 12) / 56, 0, 1);
          if (keyColor === 'green') {
            out[p + 1] = Math.round(g - spill * (g - Math.max(r, b)));
          } else {
            const avg = Math.round((r + b) * 0.5);
            out[p] = Math.round(r - spill * (avg - g) * 0.7);
            out[p + 2] = Math.round(b - spill * (avg - g) * 0.7);
          }
          if (score > 36) out[p + 3] = Math.round(out[p + 3] * (1 - spill * 0.65));
        }
      }
    }
  }

  // Optional global studio-bounce despill for non-green / non-magenta subjects (e.g. red/white/purple cars)
  if (despillAll) {
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      if (out[p + 3] === 0) continue;
      const r = out[p], g = out[p + 1], b = out[p + 2];
      if (keyColor === 'green') {
        const maxRB = Math.max(r, b);
        if (g > maxRB) out[p + 1] = Math.round(maxRB + (g - maxRB) * 0.08);
      } else {
        const minRB = Math.min(r, b);
        if (minRB > g + 36 && Math.abs(r - b) < 55) {
          const excess = (r + b) * 0.5 - g;
          out[p] = Math.round(r - excess * 0.65);
          out[p + 2] = Math.round(b - excess * 0.65);
        }
      }
    }
  }

  // Optional green-to-sky-cyan neutralizer for intact cockpit canopies / windshields
  if (despillGlass && keyColor === 'green') {
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      if (out[p + 3] < 20) continue;
      const r = out[p], g = out[p + 1], b = out[p + 2];
      const gExcess = g - Math.max(r, b);
      if (gExcess > 24 && g > 110) {
        out[p] = clamp(Math.round(r + gExcess * 0.35), 0, 255);
        out[p + 1] = clamp(Math.round(g - gExcess * 0.42), 0, 255);
        out[p + 2] = clamp(Math.round(b + gExcess * 0.72), 0, 255);
      }
    }
  }

  return { width: w, height: h, data: out };
}

/**
 * Connected-component clustering for clean frame slicing without cutting overlapping weapons/sparks.
 */
function findFrameBoxes(rgba, w, h, expectedCols, expectedRows = 1) {
  const visited = new Uint8Array(w * h);
  const comps = [];
  const q = new Int32Array(w * h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (visited[idx] || rgba[idx * 4 + 3] < 32) continue;
      let head = 0, tail = 0;
      q[tail++] = idx;
      visited[idx] = 1;
      let minX = x, maxX = x, minY = y, maxY = y, area = 0;
      while (head < tail) {
        const cur = q[head++];
        const cx = cur % w;
        const cy = (cur - cx) / w;
        area++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        const nbs = [
          cx > 0 ? cur - 1 : -1,
          cx < w - 1 ? cur + 1 : -1,
          cy > 0 ? cur - w : -1,
          cy < h - 1 ? cur + w : -1,
        ];
        for (const ni of nbs) {
          if (ni >= 0 && !visited[ni] && rgba[ni * 4 + 3] >= 32) {
            visited[ni] = 1;
            q[tail++] = ni;
          }
        }
      }
      if (area >= 60) {
        comps.push({
          minX, maxX, minY, maxY, area,
          cx: (minX + maxX) * 0.5,
          cy: (minY + maxY) * 0.5,
        });
      }
    }
  }

  // Group components into row bands and horizontal slots
  const rowH = h / expectedRows;
  const colW = w / expectedCols;
  const boxes = [];

  for (let r = 0; r < expectedRows; r++) {
    const rTop = r * rowH;
    const rBot = (r + 1) * rowH;
    const rowComps = comps.filter((c) => c.cy >= rTop && c.cy < rBot);
    for (let c = 0; c < expectedCols; c++) {
      const slotCenter = (c + 0.5) * colW;
      const inSlot = rowComps.filter(
        (comp) => Math.abs(comp.cx - slotCenter) <= colW * 0.52
      );
      if (inSlot.length === 0) {
        boxes.push({
          minX: Math.floor(c * colW),
          maxX: Math.floor((c + 1) * colW) - 1,
          minY: Math.floor(rTop),
          maxY: Math.floor(rBot) - 1,
          empty: true,
        });
      } else {
        // Keep largest cluster + any nearby detached bits (muzzle flash, sparks, eyes)
        let minX = w, maxX = 0, minY = h, maxY = 0;
        for (const comp of inSlot) {
          if (comp.minX < minX) minX = comp.minX;
          if (comp.maxX > maxX) maxX = comp.maxX;
          if (comp.minY < minY) minY = comp.minY;
          if (comp.maxY > maxY) maxY = comp.maxY;
        }
        boxes.push({ minX, maxX, minY, maxY, empty: false });
      }
    }
  }
  return boxes;
}

function blitBoxScaled(
  srcData,
  srcW,
  box,
  dstData,
  dstW,
  dstH,
  cellX,
  cellY,
  cellSize,
  anchor = 'bottom',
  padRatio = 0.05,
  bottomPadPx = 1
) {
  if (box.empty) return;
  const bw = Math.max(1, box.maxX - box.minX + 1);
  const bh = Math.max(1, box.maxY - box.minY + 1);
  const usableW = cellSize * (1 - padRatio * 2);
  const usableH = anchor === 'bottom' ? cellSize * (1 - padRatio) - bottomPadPx : cellSize * (1 - padRatio * 2);
  const scale = Math.min(usableW / bw, usableH / bh);
  const outW = Math.max(1, Math.round(bw * scale));
  const outH = Math.max(1, Math.round(bh * scale));
  const ox = cellX + Math.round((cellSize - outW) * 0.5);
  // Zero-Bottom-Pad Grounding Law: flush-align bottommost opaque pixels to cellBottom - bottomPadPx (default 1px)
  // so foreground roadside props, buildings & fighters NEVER float above the ground plane!
  const oy =
    anchor === 'bottom'
      ? cellY + cellSize - bottomPadPx - outH
      : cellY + Math.round((cellSize - outH) * 0.5);

  for (let y = 0; y < outH; y++) {
    const sy = clamp(box.minY + (y + 0.5) / scale, box.minY, box.maxY);
    const y0 = Math.floor(sy);
    const y1 = Math.min(box.maxY, y0 + 1);
    const fy = sy - y0;
    const dy = oy + y;
    if (dy < 0 || dy >= dstH) continue;
    for (let x = 0; x < outW; x++) {
      const sx = clamp(box.minX + (x + 0.5) / scale, box.minX, box.maxX);
      const x0 = Math.floor(sx);
      const x1 = Math.min(box.maxX, x0 + 1);
      const fx = sx - x0;
      const dx = ox + x;
      if (dx < 0 || dx >= dstW) continue;
      const p00 = (y0 * srcW + x0) * 4;
      const p10 = (y0 * srcW + x1) * 4;
      const p01 = (y1 * srcW + x0) * 4;
      const p11 = (y1 * srcW + x1) * 4;
      const dp = (dy * dstW + dx) * 4;
      // Premultiplied-alpha bilinear filtering: prevents transparent chroma-green/magenta RGB bleeding into edges!
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;
      const a00 = srcData[p00 + 3], a10 = srcData[p10 + 3], a01 = srcData[p01 + 3], a11 = srcData[p11 + 3];
      const outA = w00 * a00 + w10 * a10 + w01 * a01 + w11 * a11;
      dstData[dp + 3] = Math.round(outA);
      if (outA > 1) {
        const pw00 = w00 * a00, pw10 = w10 * a10, pw01 = w01 * a01, pw11 = w11 * a11;
        const invA = 1 / outA;
        dstData[dp]     = Math.round((srcData[p00]     * pw00 + srcData[p10]     * pw10 + srcData[p01]     * pw01 + srcData[p11]     * pw11) * invA);
        dstData[dp + 1] = Math.round((srcData[p00 + 1] * pw00 + srcData[p10 + 1] * pw10 + srcData[p01 + 1] * pw01 + srcData[p11 + 1] * pw11) * invA);
        dstData[dp + 2] = Math.round((srcData[p00 + 2] * pw00 + srcData[p10 + 2] * pw10 + srcData[p01 + 2] * pw01 + srcData[p11 + 2] * pw11) * invA);
      }
    }
  }
}

/**
 * Derive high-relief tangent-space Normal Map from any RGBA image using
 * luminance Sobel + alpha-edge pillow bevel inflation.
 */
export function deriveNormalMap(img, { strength = 2.6, bevel = 0.45 } = {}) {
  const { width: w, height: h, data } = img;
  const luma = new Float32Array(w * h);
  const alpha = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    alpha[i] = data[p + 3] / 255;
    luma[i] = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255;
  }

  // Approximate alpha-edge gradient for smooth 3D rounded silhouette bevels
  const out = new Uint8Array(w * h * 4);
  const sampleL = (x, y) => luma[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];
  const sampleA = (x, y) => alpha[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      if (alpha[idx] < 0.04) {
        out[p] = 128;
        out[p + 1] = 128;
        out[p + 2] = 255;
        out[p + 3] = 0;
        continue;
      }
      const dxL =
        sampleL(x + 1, y - 1) + 2 * sampleL(x + 1, y) + sampleL(x + 1, y + 1) -
        (sampleL(x - 1, y - 1) + 2 * sampleL(x - 1, y) + sampleL(x - 1, y + 1));
      const dyL =
        sampleL(x - 1, y + 1) + 2 * sampleL(x, y + 1) + sampleL(x + 1, y + 1) -
        (sampleL(x - 1, y - 1) + 2 * sampleL(x, y - 1) + sampleL(x + 1, y - 1));

      const r = 4;
      const dxA = sampleA(x + r, y) - sampleA(x - r, y);
      const dyA = sampleA(x, y + r) - sampleA(x, y - r);

      const nx = -dxL * strength - dxA * bevel * 3.0;
      const ny = dyL * strength + dyA * bevel * 3.0; // OpenGL +Y up
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      out[p] = clamp(Math.round((nx / len * 0.5 + 0.5) * 255), 0, 255);
      out[p + 1] = clamp(Math.round((ny / len * 0.5 + 0.5) * 255), 0, 255);
      out[p + 2] = clamp(Math.round((nz / len * 0.5 + 0.5) * 255), 0, 255);
      out[p + 3] = data[p + 3];
    }
  }
  return { width: w, height: h, data: out };
}

/**
 * Extract glowing highlights (headlights, neon, thrusters, laser eyes) into an Emissive mask.
 */
export function deriveEmissiveMask(img, threshold = 228) {
  const { width: w, height: h, data } = img;
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    if (data[p + 3] < 40) continue;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
    if (maxC >= threshold && sat > 0.28) {
      const boost = clamp((maxC - threshold) / (255 - threshold), 0, 1);
      out[p] = Math.round(r * (0.45 + 0.55 * boost));
      out[p + 1] = Math.round(g * (0.45 + 0.55 * boost));
      out[p + 2] = Math.round(b * (0.45 + 0.55 * boost));
      out[p + 3] = 255;
    }
  }
  return { width: w, height: h, data: out };
}

/**
 * Horizontal seamless wrap by premultiplied-alpha feather-blending left & right margins.
 * Premultiplied blending guarantees transparent sky/chroma RGB NEVER bleeds into solid edges!
 */
export function makeSeamlessHorizontal(img, blendRatio = 0.14) {
  const { width: w, height: h, data } = img;
  const out = new Uint8Array(data);
  const bw = Math.max(4, Math.floor(w * blendRatio));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < bw; x++) {
      const t = x / bw; // 0 at edge, 1 inside
      const smooth = t * t * (3 - 2 * t);
      const pL = (y * w + x) * 4;
      const pR = (y * w + (w - bw + x)) * 4;
      const aL = data[pL + 3];
      const aR = data[pR + 3];
      const wR = 1 - smooth;
      const wL = smooth;
      const outA = aR * wR + aL * wL;
      out[pL + 3] = Math.round(outA);
      if (outA > 1) {
        const pwR = wR * aR;
        const pwL = wL * aL;
        const inv = 1 / outA;
        out[pL]     = Math.round((data[pR]     * pwR + data[pL]     * pwL) * inv);
        out[pL + 1] = Math.round((data[pR + 1] * pwR + data[pL + 1] * pwL) * inv);
        out[pL + 2] = Math.round((data[pR + 2] * pwR + data[pL + 2] * pwL) * inv);
      } else {
        out[pL] = 0;
        out[pL + 1] = 0;
        out[pL + 2] = 0;
      }
    }
  }
  return { width: w, height: h, data: out };
}

function compressWebp(targetPath, quality = 89, normalLossless = true) {
  const files = [];
  const walk = (p) => {
    const stat = fs.statSync(p);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(p)) {
        if (entry === 'raw' || entry.startsWith('.')) continue;
        walk(path.join(p, entry));
      }
    } else if (/\.(png|jpg|jpeg)$/i.test(p)) {
      files.push(p);
    }
  };
  walk(targetPath);

  let beforeBytes = 0;
  let afterBytes = 0;
  for (const f of files) {
    const outPath = f.replace(/\.(png|jpg|jpeg)$/i, '.webp');
    const isNormal = normalLossless && /_normal\.(png|jpg|jpeg)$/i.test(f);
    const args = isNormal ? ['-quiet', '-lossless', '-m', '5', f, '-o', outPath] : ['-quiet', '-q', String(quality), '-m', '5', f, '-o', outPath];
    execFileSync('cwebp', args);
    const b0 = fs.statSync(f).size;
    const b1 = fs.statSync(outPath).size;
    beforeBytes += b0;
    afterBytes += b1;
    console.log(
      `✓ ${path.basename(outPath)} (${(b0 / 1024).toFixed(0)}KB -> ${(b1 / 1024).toFixed(0)}KB${isNormal ? ' lossless' : ''})`
    );
  }
  const pct = beforeBytes > 0 ? ((1 - afterBytes / beforeBytes) * 100).toFixed(1) : '0.0';
  console.log(
    `Total: ${files.length} files | ${(beforeBytes / 1048576).toFixed(2)} MB -> ${(afterBytes / 1048576).toFixed(2)} MB (-${pct}%)`
  );
}

function printHelp() {
  console.log(`Arcade Zero · Asset tools

Usage:
  node asset-pipeline.mjs chroma <in> <out> [--key=green|magenta] [--no-interior] [--despill-glass] [--despill-all] [--width=W --height=H]
  node asset-pipeline.mjs slice  <in> <out> --cols=N [--rows=1] [--cell=256] [--key=green|magenta] [--no-interior] [--despill-glass] [--despill-all] [--anchor=bottom|center] [--bottom-pad=1] [--normal-in=path --normal-out=path] [--emissive-out=path]
  node asset-pipeline.mjs normal <in> <out> [--strength=2.6] [--bevel=0.45]
  node asset-pipeline.mjs tile   <in> <out> [--width=1536 --height=768] [--blend=0.14]
  node asset-pipeline.mjs webp   <dirOrFile> [--quality=89] [--no-normal-lossless]`);
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === '--help' || cmd === '-h') {
    printHelp();
    process.exit(0);
  }
  const { pos, flags } = parseArgs(rest);

  if (cmd === 'chroma') {
    const [src, dst] = pos;
    if (!src || !dst) throw new Error('chroma requires <in> <out>');
    const img = loadImageRGBA(src, flags.width ? +flags.width : null, flags.height ? +flags.height : null);
    const keyed = chromaKey(img, flags.key || 'green', {
      interiorPockets: !flags['no-interior'],
      despillGlass: Boolean(flags['despill-glass']),
      despillAll: Boolean(flags['despill-all']),
    });
    saveImageRGBA(dst, keyed.width, keyed.height, keyed.data);
  } else if (cmd === 'slice') {
    const [src, dst] = pos;
    const cols = +(flags.cols || 4);
    const rows = +(flags.rows || 1);
    const cell = +(flags.cell || 256);
    if (!src || !dst) throw new Error('slice requires <in> <out>');

    const raw = loadImageRGBA(src);
    const keyed = chromaKey(raw, flags.key || 'green', {
      interiorPockets: !flags['no-interior'],
      despillGlass: Boolean(flags['despill-glass']),
      despillAll: Boolean(flags['despill-all']),
    });
    const boxes = findFrameBoxes(keyed.data, keyed.width, keyed.height, cols, rows);
    const outW = cols * cell;
    const outH = rows * cell;
    const sheet = new Uint8Array(outW * outH * 4);
    const anchor = flags.anchor || 'bottom';
    const bottomPadPx = flags['bottom-pad'] !== undefined ? +flags['bottom-pad'] : 1;

    boxes.forEach((box, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      blitBoxScaled(keyed.data, keyed.width, box, sheet, outW, outH, c * cell, r * cell, cell, anchor, 0.05, bottomPadPx);
    });
    saveImageRGBA(dst, outW, outH, sheet);

    if (flags['normal-out']) {
      if (flags['normal-in']) {
        const nRaw = loadImageRGBA(flags['normal-in'], keyed.width, keyed.height);
        // Copy alpha from keyed albedo so normal edges match pixel-for-pixel
        for (let i = 0; i < keyed.width * keyed.height; i++) nRaw.data[i * 4 + 3] = keyed.data[i * 4 + 3];
        const nSheet = new Uint8Array(outW * outH * 4);
        for (let i = 0; i < outW * outH; i++) {
          nSheet[i * 4] = 128;
          nSheet[i * 4 + 1] = 128;
          nSheet[i * 4 + 2] = 255;
        }
        boxes.forEach((box, idx) => {
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          blitBoxScaled(nRaw.data, keyed.width, box, nSheet, outW, outH, c * cell, r * cell, cell, anchor, 0.05, bottomPadPx);
        });
        saveImageRGBA(flags['normal-out'], outW, outH, nSheet);
      } else {
        const derived = deriveNormalMap({ width: outW, height: outH, data: sheet });
        saveImageRGBA(flags['normal-out'], derived.width, derived.height, derived.data);
      }
    }

    if (flags['emissive-out']) {
      const em = deriveEmissiveMask({ width: outW, height: outH, data: sheet });
      saveImageRGBA(flags['emissive-out'], em.width, em.height, em.data);
    }
  } else if (cmd === 'normal') {
    const [src, dst] = pos;
    if (!src || !dst) throw new Error('normal requires <in> <out>');
    const img = loadImageRGBA(src);
    const nrm = deriveNormalMap(img, {
      strength: flags.strength ? +flags.strength : 2.6,
      bevel: flags.bevel ? +flags.bevel : 0.45,
    });
    saveImageRGBA(dst, nrm.width, nrm.height, nrm.data);
  } else if (cmd === 'tile') {
    const [src, dst] = pos;
    if (!src || !dst) throw new Error('tile requires <in> <out>');
    const img = loadImageRGBA(src, flags.width ? +flags.width : null, flags.height ? +flags.height : null);
    const tiled = makeSeamlessHorizontal(img, flags.blend ? +flags.blend : 0.14);
    saveImageRGBA(dst, tiled.width, tiled.height, tiled.data);
  } else if (cmd === 'webp') {
    const [target] = pos;
    if (!target) throw new Error('webp requires <dirOrFile>');
    compressWebp(target, flags.quality ? +flags.quality : 89, !flags['no-normal-lossless']);
  } else {
    throw new Error(`Unknown subcommand: ${cmd}`);
  }
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isEntry) {
  try {
    main();
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

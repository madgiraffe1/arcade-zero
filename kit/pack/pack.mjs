#!/usr/bin/env node
/** Arcade Zero · Concurrent atlas packer.
 * Reads assets.spec.json and streams RGBA through FFmpeg and cwebp.
 * Run from the game directory with node kit/pack/pack.mjs --spec=assets.spec.json. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function parseCli(argv) {
  const flags = {};
  for (const a of argv) {
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq >= 0) flags[a.slice(2, eq)] = a.slice(eq + 1);
      else flags[a.slice(2)] = true;
    }
  }
  return flags;
}

function runFfmpegProbeDims(srcPath) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffprobe', [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height',
      '-of', 'csv=p=0',
      srcPath,
    ]);
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error(`ffprobe failed (${srcPath}): ${err}`));
      const [w, h] = out.trim().split(',').map(Number);
      resolve({ width: w, height: h });
    });
  });
}

/**
 * Streams raw RGBA directly from ffmpeg into memory (zero temp PNG, zero JS zlib decode!)
 */
async function loadRawRGBA(srcPath, targetW = null, targetH = null, crop = null, nearest = false) {
  let width = targetW;
  let height = targetH;
  if (!width || !height) {
    const probed = await runFfmpegProbeDims(srcPath);
    width = targetW || probed.width;
    height = targetH || probed.height;
  }
  const args = ['-v', 'error', '-i', srcPath];
  const filters = [];
  if (crop) filters.push(`crop=${crop.w}:${crop.h}:${crop.x}:${crop.y}`);
  if (targetW && targetH) filters.push(`scale=${targetW}:${targetH}:flags=${nearest ? 'neighbor' : 'lanczos'}`);
  if (filters.length > 0) args.push('-vf', filters.join(','));
  args.push('-f', 'rawvideo', '-pix_fmt', 'rgba', '-');

  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', args);
    const chunks = [];
    let err = '';
    p.stdout.on('data', (d) => chunks.push(d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error(`ffmpeg decode failed (${srcPath}): ${err}`));
      const buf = Buffer.concat(chunks);
      const expected = width * height * 4;
      if (buf.length !== expected) {
        return reject(new Error(`RGBA size mismatch for ${srcPath}: got ${buf.length}, expected ${expected} (${width}x${height})`));
      }
      resolve({ width, height, data: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) });
    });
  });
}

/**
 * Pipes raw RGBA via 60-byte Netpbm P7 PAM header straight into `cwebp` stdin (ZERO temp files, ZERO PNG encode!).
 */
function saveWebpViaPam(outPath, width, height, rgba, { quality = 89, lossless = false, method = 4 } = {}) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const header = Buffer.from(
    `P7\nWIDTH ${width}\nHEIGHT ${height}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`,
    'ascii'
  );
  const args = lossless
    ? ['-quiet', '-lossless', '-m', String(method), '-o', outPath, '--', '-']
    : ['-quiet', '-q', String(quality), '-m', String(method), '-o', outPath, '--', '-'];

  return new Promise((resolve, reject) => {
    const p = spawn('cwebp', args);
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error(`cwebp failed (${outPath}): ${err}`));
      const kb = fs.statSync(outPath).size / 1024;
      resolve(kb);
    });
    p.stdin.write(header);
    p.stdin.end(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength));
  });
}

/**
 * Exterior + strict interior-pocket chroma-key with zero-RGB-on-clear & multi-pass anti-fringe despill.
 */
export function chromaKeyClean(
  img,
  keyColor = 'green',
  { borderThreshold = 68, strictSeed = true, globalDespill = false, despillGlass = false } = {}
) {
  const { width: w, height: h, data } = img;
  const visited = new Uint8Array(w * h);
  const q = new Int32Array(w * h);
  let head = 0, tail = 0;

  const isBorder = (idx) => {
    const p = idx * 4;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    if (keyColor === 'green') return g - Math.max(r, b) > borderThreshold && g > 115;
    return Math.min(r, b) - g > borderThreshold && r > 115 && b > 115;
  };
  const isInteriorSeed = (idx) => {
    const p = idx * 4;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    if (keyColor === 'green') {
      return strictSeed
        ? (g > 208 && r < 72 && b < 72)
        : (g > 170 && g - Math.max(r, b) > 92 && r < 105 && b < 105);
    }
    return strictSeed
      ? (r > 212 && b > 212 && g < 62)
      : (r > 180 && b > 180 && g < 85 && Math.min(r, b) - g > 92);
  };
  const isInteriorExpand = (idx) => {
    const p = idx * 4;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    if (keyColor === 'green') return g - Math.max(r, b) > 46 && g > 108;
    return Math.min(r, b) - g > 46 && r > 108 && b > 108;
  };

  const enq = (idx) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    q[tail++] = idx;
  };

  // Seed 4 outer frame borders
  for (let x = 0; x < w; x++) {
    if (isBorder(x)) enq(x);
    const bot = (h - 1) * w + x;
    if (isBorder(bot)) enq(bot);
  }
  for (let y = 0; y < h; y++) {
    const l = y * w;
    if (isBorder(l)) enq(l);
    const r = y * w + (w - 1);
    if (isBorder(r)) enq(r);
  }
  while (head < tail) {
    const cur = q[head++];
    const cp = cur * 4;
    data[cp] = 0; data[cp + 1] = 0; data[cp + 2] = 0; data[cp + 3] = 0;
    const cx = cur % w;
    const cy = (cur - cx) / w;
    if (cx > 0 && !visited[cur - 1] && isBorder(cur - 1)) enq(cur - 1);
    if (cx < w - 1 && !visited[cur + 1] && isBorder(cur + 1)) enq(cur + 1);
    if (cy > 0 && !visited[cur - w] && isBorder(cur - w)) enq(cur - w);
    if (cy < h - 1 && !visited[cur + w] && isBorder(cur + w)) enq(cur + w);
  }

  // BFS clear enclosed pure-chroma pockets
  head = 0; tail = 0;
  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3] > 0 && isInteriorSeed(i)) enq(i);
  }
  while (head < tail) {
    const cur = q[head++];
    const cp = cur * 4;
    data[cp] = 0; data[cp + 1] = 0; data[cp + 2] = 0; data[cp + 3] = 0;
    const cx = cur % w;
    const cy = (cur - cx) / w;
    if (cx > 0 && data[(cur - 1) * 4 + 3] > 0 && !visited[cur - 1] && isInteriorExpand(cur - 1)) enq(cur - 1);
    if (cx < w - 1 && data[(cur + 1) * 4 + 3] > 0 && !visited[cur + 1] && isInteriorExpand(cur + 1)) enq(cur + 1);
    if (cy > 0 && data[(cur - w) * 4 + 3] > 0 && !visited[cur - w] && isInteriorExpand(cur - w)) enq(cur - w);
    if (cy < h - 1 && data[(cur + w) * 4 + 3] > 0 && !visited[cur + w] && isInteriorExpand(cur + w)) enq(cur + w);
  }

  // 3-pass border despill + strict zero-RGB-on-clear
  for (let pass = 0; pass < 3; pass++) {
    const prevA = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) prevA[i] = data[i * 4 + 3];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const p = i * 4;
        if (prevA[i] === 0) {
          data[p] = 0; data[p + 1] = 0; data[p + 2] = 0;
          continue;
        }
        const nearTrans =
          prevA[i - 1] < 24 || prevA[i + 1] < 24 || prevA[i - w] < 24 || prevA[i + w] < 24;
        if (!nearTrans && !globalDespill) continue;
        const r = data[p], g = data[p + 1], b = data[p + 2];
        if (keyColor === 'green') {
          const dom = g - Math.max(r, b);
          if (nearTrans && dom > 18) {
            if (dom > 52 && prevA[i] < 235) {
              data[p] = 0; data[p + 1] = 0; data[p + 2] = 0; data[p + 3] = 0;
            } else {
              data[p + 1] = Math.min(g, Math.max(r, b));
            }
          } else if (globalDespill && dom > 16) {
            data[p + 1] = Math.min(g, Math.max(r, b) + 4);
          }
        } else {
          const dom = Math.min(r, b) - g;
          if (nearTrans && dom > 18) {
            if (dom > 52 && prevA[i] < 235) {
              data[p] = 0; data[p + 1] = 0; data[p + 2] = 0; data[p + 3] = 0;
            } else {
              const cap = Math.min(255, g + 16);
              data[p] = Math.min(r, cap);
              data[p + 2] = Math.min(b, cap);
            }
          } else if (globalDespill && dom > 22) {
            const cap = Math.min(255, g + 20);
            data[p] = Math.min(r, cap);
            data[p + 2] = Math.min(b, cap);
          }
        }
      }
    }
  }

  if (despillGlass && keyColor === 'green') {
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      if (data[p + 3] < 20) continue;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const ge = g - Math.max(r, b);
      if (ge > 24 && g > 110) {
        data[p] = clamp(Math.round(r + ge * 0.35), 0, 255);
        data[p + 1] = clamp(Math.round(g - ge * 0.42), 0, 255);
        data[p + 2] = clamp(Math.round(b + ge * 0.72), 0, 255);
      }
    }
  }
}

/**
 * Harmonizes black-floor ink levels across independently generated AI sheets
 * so outlines never drift into washed-out grey on one sheet and jet-black on another!
 */
function normalizeInkBlackFloor(img, targetBlack = 10) {
  const { width: w, height: h, data } = img;
  const hist = new Uint32Array(256);
  let opaqueCnt = 0;
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    if (data[p + 3] < 200) continue;
    const lum = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
    hist[lum]++;
    opaqueCnt++;
  }
  if (opaqueCnt < 100) return;
  let acc = 0;
  let p2 = 0;
  for (let l = 0; l < 256; l++) {
    acc += hist[l];
    if (acc >= opaqueCnt * 0.025) {
      p2 = l;
      break;
    }
  }
  // Only lift/ground shadows gently if dark ink drifted above targetBlack + 8
  if (p2 <= targetBlack + 8) return;
  const shift = Math.min(18, p2 - targetBlack);
  const scale = 255 / (255 - shift);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    if (data[p + 3] < 8) continue;
    data[p] = clamp(Math.round((data[p] - shift) * scale), 0, 255);
    data[p + 1] = clamp(Math.round((data[p + 1] - shift) * scale), 0, 255);
    data[p + 2] = clamp(Math.round((data[p + 2] - shift) * scale), 0, 255);
  }
}

/**
 * Premultiplied-alpha seamless horizontal tiling (zero chroma cloud bleed!).
 */
function makeSeamlessHorizontal(img, blendPx = 64) {
  const { width: w, height: h, data } = img;
  const bw = Math.min(Math.floor(w * 0.25), Math.max(8, blendPx));
  const src = new Uint8Array(data);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < bw; x++) {
      const t = x / bw;
      const s = t * t * (3 - 2 * t);
      const pL = (y * w + x) * 4;
      const pR = (y * w + (w - bw + x)) * 4;
      const aL = src[pL + 3];
      const aR = src[pR + 3];
      const outA = aR * (1 - s) + aL * s;
      data[pL + 3] = Math.round(outA);
      if (outA > 1) {
        const wR = (1 - s) * aR;
        const wL = s * aL;
        const inv = 1 / outA;
        data[pL] = Math.round((src[pR] * wR + src[pL] * wL) * inv);
        data[pL + 1] = Math.round((src[pR + 1] * wR + src[pL + 1] * wL) * inv);
        data[pL + 2] = Math.round((src[pR + 2] * wR + src[pL + 2] * wL) * inv);
      } else {
        data[pL] = 0; data[pL + 1] = 0; data[pL + 2] = 0;
      }
    }
  }
}

/**
 * Premultiplied-alpha bilinear grid cell normalizer with Zero-Bottom-Pad Grounding Law!
 */
function packGridSheet(srcImg, cols, rows, cellW, cellH, { bottomPad = 2, sidePad = 10, topPad = 8, align = 'bottom', colSplits = null, rowSplits = null, nearest = false } = {}) {
  const outW = cols * cellW;
  const outH = rows * cellH;
  const out = new Uint8Array(outW * outH * 4);
  const srcCW = srcImg.width / cols;
  const srcCH = srcImg.height / rows;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const sx0 = colSplits ? Math.floor(colSplits[col] * srcImg.width) : Math.floor(col * srcCW);
      const sy0 = rowSplits ? Math.floor(rowSplits[row] * srcImg.height) : Math.floor(row * srcCH);
      const sx1 = colSplits ? Math.floor(colSplits[col + 1] * srcImg.width) : Math.floor((col + 1) * srcCW);
      const sy1 = rowSplits ? Math.floor(rowSplits[row + 1] * srcImg.height) : Math.floor((row + 1) * srcCH);

      let minX = sx1, minY = sy1, maxX = sx0, maxY = sy0;
      for (let y = sy0; y < sy1; y++) {
        for (let x = sx0; x < sx1; x++) {
          if (srcImg.data[(y * srcImg.width + x) * 4 + 3] > 28) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX <= minX || maxY <= minY) continue;

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const availW = cellW - sidePad * 2;
      const availH = cellH - topPad - bottomPad;
      const scale = Math.min(availW / bw, availH / bh);
      const dw = Math.max(1, Math.round(bw * scale));
      const dh = Math.max(1, Math.round(bh * scale));

      const dstOffX = col * cellW + Math.round((cellW - dw) * 0.5);
      const dstOffY = align === 'bottom'
        ? row * cellH + (cellH - bottomPad - dh)
        : row * cellH + Math.round((cellH - dh) * 0.5);

      for (let dy = 0; dy < dh; dy++) {
        const fy = minY + ((dy + 0.5) / dh) * bh - 0.5;
        const y0 = clamp(Math.floor(fy), minY, maxY);
        const y1 = clamp(y0 + 1, minY, maxY);
        const wy = fy - y0;
        for (let dx = 0; dx < dw; dx++) {
          const fx = minX + ((dx + 0.5) / dw) * bw - 0.5;
          const op = ((dstOffY + dy) * outW + (dstOffX + dx)) * 4;
          if (nearest) {
            const nx = clamp(Math.round(fx), minX, maxX);
            const ny = clamp(Math.round(fy), minY, maxY);
            const sp = (ny * srcImg.width + nx) * 4;
            if (srcImg.data[sp + 3] < 128) continue;
            out[op] = srcImg.data[sp];
            out[op + 1] = srcImg.data[sp + 1];
            out[op + 2] = srcImg.data[sp + 2];
            out[op + 3] = 255;
            continue;
          }
          const x0 = clamp(Math.floor(fx), minX, maxX);
          const x1 = clamp(x0 + 1, minX, maxX);
          const wx = fx - x0;

          const p00 = (y0 * srcImg.width + x0) * 4;
          const p10 = (y0 * srcImg.width + x1) * 4;
          const p01 = (y1 * srcImg.width + x0) * 4;
          const p11 = (y1 * srcImg.width + x1) * 4;

          const w00 = (1 - wx) * (1 - wy);
          const w10 = wx * (1 - wy);
          const w01 = (1 - wx) * wy;
          const w11 = wx * wy;

          const a00 = srcImg.data[p00 + 3] / 255;
          const a10 = srcImg.data[p10 + 3] / 255;
          const a01 = srcImg.data[p01 + 3] / 255;
          const a11 = srcImg.data[p11 + 3] / 255;
          const a = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
          if (a < 0.015) continue;

          const pr = srcImg.data[p00] * a00 * w00 + srcImg.data[p10] * a10 * w10 + srcImg.data[p01] * a01 * w01 + srcImg.data[p11] * a11 * w11;
          const pg = srcImg.data[p00 + 1] * a00 * w00 + srcImg.data[p10 + 1] * a10 * w10 + srcImg.data[p01 + 1] * a01 * w01 + srcImg.data[p11 + 1] * a11 * w11;
          const pb = srcImg.data[p00 + 2] * a00 * w00 + srcImg.data[p10 + 2] * a10 * w10 + srcImg.data[p01 + 2] * a01 * w01 + srcImg.data[p11 + 2] * a11 * w11;

          out[op] = clamp(Math.round(pr / a), 0, 255);
          out[op + 1] = clamp(Math.round(pg / a), 0, 255);
          out[op + 2] = clamp(Math.round(pb / a), 0, 255);
          out[op + 3] = clamp(Math.round(a * 255), 0, 255);
        }
      }
    }
  }
  return { width: outW, height: outH, data: out };
}

/**
 * Extracts a 1/4-resolution Emissive Glow Mask for bloom.
 * Strictly targets high-saturation glowing energy blades/reactors/visors while ignoring matte gold armor!
 */
function extractQuarterEmissive(img) {
  const { width: w, height: h, data } = img;
  const qw = Math.max(16, Math.round(w / 4));
  const qh = Math.max(16, Math.round(h / 4));
  const out = new Uint8Array(qw * qh * 4);

  for (let qy = 0; qy < qh; qy++) {
    for (let qx = 0; qx < qw; qx++) {
      let rAcc = 0, gAcc = 0, bAcc = 0, wAcc = 0;
      for (let dy = 0; dy < 4; dy++) {
        const sy = Math.min(h - 1, qy * 4 + dy);
        for (let dx = 0; dx < 4; dx++) {
          const sx = Math.min(w - 1, qx * 4 + dx);
          const p = (sy * w + sx) * 4;
          if (data[p + 3] < 40) continue;
          const r = data[p], g = data[p + 1], b = data[p + 2];
          const mx = Math.max(r, g, b);
          const mn = Math.min(r, g, b);
          const sat = mx > 1 ? (mx - mn) / mx : 0;
          // High-energy cyan plasma, glowing green emitter, vivid laser yellow/orange core, violet energy
          const isCyan = b > 215 && g > 190 && r < 165 && sat > 0.34;
          const isGreen = g > 215 && r < 125 && b < 125 && sat > 0.45;
          const isCoreWhiteHot = mx > 246 && mn > 195 && sat < 0.25 && (b > 225 || r > 248);
          const isViolet = r > 195 && b > 218 && g < 125 && sat > 0.40;
          const isLaserYellow = r > 245 && g > 228 && b < 105 && sat > 0.56;
          if (isCyan || isGreen || isViolet || isLaserYellow || (isCoreWhiteHot && b > 235)) {
            rAcc += r; gAcc += g; bAcc += b; wAcc += 1;
          }
        }
      }
      if (wAcc > 0) {
        const op = (qy * qw + qx) * 4;
        const boost = Math.min(1, wAcc / 5);
        out[op] = clamp(Math.round((rAcc / wAcc) * boost), 0, 255);
        out[op + 1] = clamp(Math.round((gAcc / wAcc) * boost), 0, 255);
        out[op + 2] = clamp(Math.round((bAcc / wAcc) * boost), 0, 255);
        out[op + 3] = clamp(Math.round(boost * 255), 0, 255);
      }
    }
  }
  return { width: qw, height: qh, data: out };
}

/**
 * Built-in Deterministic Pixel Preflight Audit:
 * Measures remaining chroma-spill edge pixels and bottom-pad air gap on grounded cells!
 */
function auditPackedSheet(img, keyColor, grid) {
  const { width: w, height: h, data } = img;
  let edgePx = 0;
  let spillPx = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const p = i * 4;
      if (data[p + 3] < 32) continue;
      const nearTrans =
        data[(i - 1) * 4 + 3] < 20 || data[(i + 1) * 4 + 3] < 20 ||
        data[(i - w) * 4 + 3] < 20 || data[(i + w) * 4 + 3] < 20;
      if (!nearTrans) continue;
      edgePx++;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const isSpill = keyColor === 'green'
        ? (g - Math.max(r, b) > 55 && g > 130)
        : (Math.min(r, b) - g > 55 && r > 130 && b > 130);
      if (isSpill) spillPx++;
    }
  }

  let maxBottomGapRatio = 0;
  if (grid && grid.align === 'bottom') {
    const cw = w / grid.cols;
    const ch = h / grid.rows;
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        let maxY = -1;
        for (let y = row * ch; y < (row + 1) * ch; y++) {
          for (let x = col * cw; x < (col + 1) * cw; x++) {
            if (data[(y * w + x) * 4 + 3] > 32) maxY = y;
          }
        }
        if (maxY >= 0) {
          const gap = ((row + 1) * ch - 1 - maxY) / ch;
          if (gap > maxBottomGapRatio) maxBottomGapRatio = gap;
        }
      }
    }
  }

  return {
    spillPct: edgePx > 0 ? (spillPx / edgePx) * 100 : 0,
    maxBottomGapPct: maxBottomGapRatio * 100,
  };
}

async function processOneAsset(item, specDir, outDir) {
  const srcPath = path.isAbsolute(item.src) ? item.src : path.resolve(specDir, item.src);
  const t0 = performance.now();
  const img = await loadRawRGBA(srcPath, item.width || null, item.height || null, item.crop || null, Boolean(item.pixelArt));

  if (item.chroma) {
    chromaKeyClean(img, item.chroma.key || 'green', {
      borderThreshold: item.chroma.tolerance ?? 68,
      strictSeed: item.chroma.strictSeed ?? true,
      globalDespill: item.chroma.globalDespill ?? false,
      despillGlass: item.chroma.despillGlass ?? false,
    });
  }

  if (item.normalizeInk !== false) {
    normalizeInkBlackFloor(img, 10);
  }

  if (item.seamlessX) {
    makeSeamlessHorizontal(img, typeof item.seamlessX === 'number' ? item.seamlessX : 68);
  }

  let finalImg = img;
  if (item.grid) {
    finalImg = packGridSheet(img, item.grid.cols, item.grid.rows, item.grid.cellW, item.grid.cellH, {
      bottomPad: item.grid.bottomPad ?? 2,
      sidePad: item.grid.sidePad ?? 10,
      topPad: item.grid.topPad ?? 8,
      align: item.grid.align ?? 'bottom',
      colSplits: item.grid.colSplits ?? null,
      rowSplits: item.grid.rowSplits ?? null,
      nearest: Boolean(item.pixelArt),
    });
  }
  // Optional authentic 16-bit SNES / Octopath pixel-grid lock: downsample by integer factor then crisp nearest-upscale!
  if (item.pixelize && item.pixelize > 1) {
    const f = item.pixelize;
    const { width: w, height: h, data } = finalImg;
    const out = new Uint8Array(w * h * 4);
    for (let by = 0; by < h; by += f) {
      for (let bx = 0; bx < w; bx += f) {
        const sy = Math.min(h - 1, by + (f >> 1));
        const sx = Math.min(w - 1, bx + (f >> 1));
        const sp = (sy * w + sx) * 4;
        const a = data[sp + 3] >= 128 ? 255 : 0;
        const r = a ? data[sp] : 0;
        const g = a ? data[sp + 1] : 0;
        const b = a ? data[sp + 2] : 0;
        for (let dy = 0; dy < f && by + dy < h; dy++) {
          for (let dx = 0; dx < f && bx + dx < w; dx++) {
            const dp = ((by + dy) * w + (bx + dx)) * 4;
            out[dp] = r; out[dp + 1] = g; out[dp + 2] = b; out[dp + 3] = a;
          }
        }
      }
    }
    finalImg = { width: w, height: h, data: out };
  }

  const outPath = path.join(outDir, item.out);
  const kb = await saveWebpViaPam(outPath, finalImg.width, finalImg.height, finalImg.data, {
    quality: item.quality ?? 89,
    lossless: Boolean(item.lossless),
    method: 4,
  });

  const outputs = [{ file: item.out, w: finalImg.width, h: finalImg.height, kb }];

  if (item.emissiveOut) {
    const em = extractQuarterEmissive(finalImg);
    const ekb = await saveWebpViaPam(path.join(outDir, item.emissiveOut), em.width, em.height, em.data, {
      quality: 88,
      lossless: false,
      method: 4,
    });
    outputs.push({ file: item.emissiveOut, w: em.width, h: em.height, kb: ekb });
  }

  const audit = item.chroma ? auditPackedSheet(finalImg, item.chroma.key || 'green', item.grid) : null;
  const ms = performance.now() - t0;
  return { id: item.id, outputs, audit, ms };
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const idx = next++;
      results[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return results;
}

async function main() {
  const flags = parseCli(process.argv.slice(2));
  if (!flags.spec) {
    console.error('Usage: node pack.mjs --spec=<path/to/assets.spec.json>');
    process.exit(1);
  }
  const tStart = performance.now();
  const specPath = path.resolve(flags.spec);
  const specDir = path.dirname(specPath);
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const outDir = path.resolve(specDir, spec.outDir);
  fs.mkdirSync(outDir, { recursive: true });

  // Clean obsolete *_normal.webp files if purgeOldNormals is enabled!
  if (spec.purgeOldNormals) {
    for (const f of fs.readdirSync(outDir)) {
      if (f.endsWith('_normal.webp') || f.endsWith('_specular.webp')) {
        fs.unlinkSync(path.join(outDir, f));
      }
    }
  }

  const concurrency = Math.max(2, Math.min(os.cpus().length, 8));
  const results = await runPool(spec.assets, concurrency, (item) => processOneAsset(item, specDir, outDir));

  let totalKb = 0;
  let auditFailed = false;
  const manifestAssets = {};

  for (const r of results) {
    manifestAssets[r.id] = r.outputs[0].file;
    if (r.outputs[1]) manifestAssets[`${r.id}Emissive`] = r.outputs[1].file;
    for (const o of r.outputs) {
      totalKb += o.kb;
      console.log(`  ✓ ${o.file.padEnd(28)} ${o.w}x${o.h}  ${o.kb.toFixed(1).padStart(6)} KB  (${r.ms.toFixed(0)}ms)`);
    }
    if (r.audit) {
      const spillOk = r.audit.spillPct <= 0.65;
      const gapOk = r.audit.maxBottomGapPct <= 3.5;
      if (!spillOk || !gapOk) {
        auditFailed = true;
        console.error(`  ✗ AUDIT FAIL [${r.id}]: spill=${r.audit.spillPct.toFixed(2)}% bottomGap=${r.audit.maxBottomGapPct.toFixed(2)}%`);
      } else {
        console.log(`    [pixel-audit PASS] spill=${r.audit.spillPct.toFixed(2)}% bottomGap=${r.audit.maxBottomGapPct.toFixed(2)}%`);
      }
    }
  }

  if (spec.manifest) {
    const manifestOut = {
      ...spec.manifest,
      pipelineVersion: 2,
      assets: { ...(spec.manifest.assets || {}), ...manifestAssets },
    };
    fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifestOut, null, 2));
  }

  const elapsedMs = performance.now() - tStart;
  console.log(`\nDone in ${elapsedMs.toFixed(0)}ms (${concurrency} workers) | Total: ${(totalKb / 1024).toFixed(2)} MB`);
  if (auditFailed && !flags['allow-warnings']) {
    process.exit(2);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

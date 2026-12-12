#!/usr/bin/env node
/** Technical checks and real screenshots. Follow references/visual-review.md for art sign-off. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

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

function measureDirBudgets(distDir) {
  let jsBytes = 0;
  let cssBytes = 0;
  let assetBytes = 0;
  const walk = (d) => {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p);
      else if (f.endsWith('.js')) jsBytes += st.size;
      else if (f.endsWith('.css')) cssBytes += st.size;
      else assetBytes += st.size;
    }
  };
  walk(distDir);
  return {
    jsKB: Number((jsBytes / 1024).toFixed(1)),
    cssKB: Number((cssBytes / 1024).toFixed(1)),
    assetMB: Number((assetBytes / 1048576).toFixed(2)),
    totalMB: Number(((jsBytes + cssBytes + assetBytes) / 1048576).toFixed(2)),
  };
}

// Both functions below execute in the page, so keep them free of Node dependencies.
function collectErrors() {
  const issues = window.__arcadeIssues = [];
  window.addEventListener('error', e => {
    const src = e.target?.src || e.target?.href;
    if (src || e.message) issues.push(src || e.message);
  }, true);
  window.addEventListener('unhandledrejection', e => issues.push(String(e.reason)));
  const original = console.error;
  console.error = (...args) => { issues.push(args.map(String).join(' ')); original.apply(console, args); };
}

function probe(protectedAreas) {
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible' &&
    el.checkVisibility({ checkOpacity: true, visibilityProperty: true });
  const elements = selector => [...document.querySelectorAll(selector)].filter(visible);
  const forbidden = /\b(X-RAY|DYNAMIC LIGHT|DRAW CALLS|STAGE 1 \/ 2|FPS\s*:)/i;
  const demoLeaks = elements('body *').filter(el => !el.children.length && forbidden.test(el.textContent))
    .map(el => el.textContent.trim());
  const legacy = [
    '.hud-top-left', '.hud-top-right', '.hud-bottom-left', '.hud-bottom-right',
    '.bh-left', '.bh-right', '.bh-weapon-banner', '.bh-dialogue',
    '.battle-party-panel', '.battle-timeline-wrap', '.battle-command-area', '.enemy-plate',
    '.world-party-strip', '.world-compass', '.world-location-banner', '.world-top-right',
    '.nd-cluster-left', '.nd-cluster-center', '.nd-cluster-right', '.nk-top-bar', '.nk-bottom-bar',
  ];
  const selector = document.querySelector('[data-arcade-hud]') ? '[data-arcade-hud]' : legacy.join(',');
  const bounds = el => ({ id: el.id || el.classList[0] || el.tagName, ...el.getBoundingClientRect().toJSON() });
  const modal = elements('[role="dialog"][aria-modal="true"]').at(-1);
  const panels = elements(selector).filter(el => !modal || modal.contains(el)).map(bounds);
  const focus = modal ? [] : elements('[data-arcade-focus]').map(bounds);
  if (!modal) for (const layer of elements('[data-arcade-scene]')) {
    for (const box of layer.arcadeFocusBoxes()) {
      const rect = new DOMRect(box.x, box.y, box.width, box.height);
      focus.push({ id: box.id, ...rect.toJSON() });
    }
  }
  // Optional percentages for older games which only draw actors inside the canvas.
  for (const [i, [x, y, w, h]] of (modal ? [] : protectedAreas).entries()) {
    const rect = new DOMRect(x * innerWidth / 100, y * innerHeight / 100, w * innerWidth / 100, h * innerHeight / 100);
    focus.push({ id: 'region-' + (i + 1), ...rect.toJSON() });
  }
  const overlaps = [];
  for (const [index, a] of panels.entries()) {
    if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1)
      overlaps.push('CLIP:' + a.id);
    for (const b of [...panels.slice(index + 1), ...focus]) {
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 2 && h > 2) overlaps.push((focus.includes(b) ? 'OCCLUDED:' : 'OVERLAP:') + a.id + '+' + b.id);
    }
  }
  for (const el of elements('[data-hud-fit]')) {
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
      overlaps.push('OVERFLOW:' + bounds(el).id);
  }
  const brokenImgs = [...document.images].filter(im => !im.complete || !im.naturalWidth).map(im => im.src);
  const errors = [...window.__arcadeIssues, ...performance.getEntriesByType('resource')
    .filter(r => r.responseStatus >= 400 && !r.name.endsWith('/favicon.ico'))
    .map(r => r.responseStatus + ' ' + r.name)];
  return {
    vw: innerWidth, vh: innerHeight, panels, focus, overlaps, demoLeaks, brokenImgs, errors,
    stats: window.__ARCADE_STATS__ ?? null, collision: window.__ARCADE_COLLISION__?.audit?.() ?? null,
    machine: document.querySelector('[data-machine]')?.dataset.machine ?? null,
    pose: document.querySelector('[data-pose]')?.dataset.pose ?? null,
    artReview: 'pending',
  };
}

async function capture(config, initPage, inspect) {
  const fs = await import('node:fs');
  const task = await taskSpace(config.space || 'Arcade visual review');
  const page = task.page('p1');
  const report = [];
  const { identifier } = await page.cdp('Page.addScriptToEvaluateOnNewDocument', {
    source: '(' + initPage.toString() + ')()',
  });
  try {
    if (config.fresh) {
      await page.cdp('Network.enable');
      await page.cdp('Network.setCacheDisabled', { cacheDisabled: true });
    }
    for (const [width, height] of config.views) {
      await page.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      for (const route of config.routes) {
        const [path, delay = '900', keys, expected] = route.split('|');
        await page.goto(config.baseUrl + path);
        const waitVisible = sel => page.waitForFunction(
          q => !!document.querySelector(q)?.checkVisibility({ checkOpacity: true, visibilityProperty: true }), sel, { timeout: 4000 });
        let stateError;
        try {
          if (delay === 'auto') {
            await page.waitForFunction(() => window.__ARCADE_STATS__ ||
              [...document.querySelectorAll('[data-arcade-ready]')].some(el => el.checkVisibility({ checkOpacity: true, visibilityProperty: true })),
              undefined, { timeout: 5000 });
          } else await page.waitForTimeout(Number(delay));
          for (const key of keys ? keys.split('+') : []) {
            if (key.startsWith('@')) await waitVisible(key.slice(1));
            else if (/^\d+$/.test(key)) await page.waitForTimeout(Number(key));
            else await page.keyboard.press(key);
          }
          await page.evaluate(async () => { await document.fonts.ready; });
          if (expected) await waitVisible(expected);
        } catch (error) {
          stateError = 'Route not ready ' + route + ' (' + error.message + ')';
        }
        const result = await page.evaluate(inspect, config.protectedAreas);
        if (stateError) result.errors.push(stateError);
        const name = path.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'root';
        const shotPath = config.out + '/' + String(report.length + 1).padStart(2, '0') + '_' + width + 'x' + height + '_' + name + '.png';
        await page.screenshot({ path: shotPath });
        // A short pose can finish between the selector check and image capture.
        if (expected?.includes('data-pose')) {
          const stillVisible = await page.evaluate(sel =>
            !!document.querySelector(sel)?.checkVisibility({ checkOpacity: true, visibilityProperty: true }), expected);
          if (!result.pose || !stillVisible) result.errors.push('Unstable pose during capture: ' + expected);
        }
        report.push({ route, shotPath, ...result });
        fs.writeFileSync(config.file, JSON.stringify(report, null, 2));
      }
    }
  } finally {
    if (config.fresh) {
      await page.cdp('Network.setCacheDisabled', { cacheDisabled: false });
      await page.cdp('Network.disable');
    }
    await page.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    await page.cdp('Emulation.clearDeviceMetricsOverride');
    if (!config.space) await task.finish({ keep: [] });
  }
}

function main() {
  const flags = parseCli(process.argv.slice(2));
  const out = path.resolve(flags.out || '/tmp/arcade_preflight');
  const config = {
    out, file: path.join(out, 'preflight_report.json'),
    space: Number(flags.space) || null, fresh: Boolean(flags.fresh),
    baseUrl: (flags.url || 'http://127.0.0.1:5176').replace(/\/$/, ''),
    protectedAreas: flags.protect ? flags.protect.split(',').map(area => area.split(':').map(Number)) : [],
    routes: (flags.routes || '/').split(',').map(r => r.trim()).filter(Boolean),
    views: (flags.views || '1280x720,960x540').split(',').map(v => v.toLowerCase().split('x').map(Number)),
  };
  if (!config.routes.length || config.views.some(v => v.length !== 2 || v.some(n => !Number.isInteger(n) || n <= 0)))
    throw Error('Expected --views=1280x720,960x540 and at least one route');
  if (config.protectedAreas.some(a => a.length !== 4 || !a.every(Number.isFinite) || a[2] <= 0 || a[3] <= 0))
    throw Error('Expected --protect=x:y:width:height in viewport percentages');
  fs.mkdirSync(out, { recursive: true });
  fs.rmSync(config.file, { force: true });
  const failures = [], warnings = [];
  const budget = (key, value, limit, label) => {
    const max = Number(flags[key] ?? limit);
    if (value > max) (flags.strict || flags[key] ? failures : warnings).push(`${label} ${value} > ${max}`);
  };
  const bundle = flags.dist ? measureDirBudgets(path.resolve(flags.dist)) : null;
  if (bundle) {
    budget('max-js-kb', bundle.jsKB, 140, 'JS KB');
    budget('max-asset-mb', bundle.assetMB, 3.8, 'Non-code MB');
  }
  const script = `const runAudit = ${capture};
await runAudit(${JSON.stringify(config)}, ${collectErrors}, ${probe});`;
  execFileSync('ego-browser', ['nodejs'], { input: script, stdio: ['pipe', 'ignore', 'inherit'] });
  const report = JSON.parse(fs.readFileSync(config.file, 'utf8'));
  if (report.length !== config.routes.length * config.views.length) failures.push('Missing captures');
  for (const r of report) {
    const id = `${r.vw}x${r.vh} ${r.route}`;
    const fail = reason => failures.push(`${id}  ${reason}`);
    console.log(`${id} | HUD ${r.panels.length} | protected ${r.focus.length} | ${path.basename(r.shotPath)}`);
    for (const error of [...r.errors, ...r.overlaps, ...r.brokenImgs]) fail(error);
    if (!r.route.includes('dev=1')) r.demoLeaks.forEach(fail);
    if (!r.panels.length) (flags['require-hud'] ? failures : warnings).push(id + '  No HUD bounds measured');
    if (!r.focus.length && flags['require-focus']) fail('No protected region measured');
    if (r.stats) {
      budget('max-draws', r.stats.drawCalls, 16, id + ' Draw calls');
      budget('max-vram-mb', r.stats.vramMB, 36, id + ' Texture MB');
    } else if (flags['require-stats']) fail('Missing renderer telemetry');
    const c = r.collision;
    if (c?.active) {
      if (!c.boxCount) fail('No solid obstacles');
      if (!c.spawnClear) fail('Spawn obstructed');
      if (!c.allWallsSolid) fail('Wall crossing ' + c.failedWalls.join(', '));
    } else if (flags['require-collision'] && r.route.includes('mode=world')) fail('Missing active collision audit');
  }
  if (flags['require-collision'] && !report.some(r => r.collision?.active)) failures.push('No active collision scene sampled');
  const summary = { bundle, failures, warnings, technical: failures.length ? 'failed' : 'passed', artReview: 'pending' };
  fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(summary, null, 2));
  for (const msg of warnings) console.warn('Warning:', msg);
  for (const msg of failures) console.error('Failed:', msg);
  console.log(`Technical review ${summary.technical}. Inspect screenshots using references/visual-review.md.`);
  if (failures.length) process.exitCode = 1;
}

main();

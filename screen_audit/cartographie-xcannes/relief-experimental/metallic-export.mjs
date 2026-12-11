import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { projectWorldMapPoint } from '../../../Xcannes-/src/components/home/world-map/projections.mjs';

// Arguments : GeoJSON coastline Natural Earth v5.1.2 et entrée JS locale de Playwright.
const [coastFile, browserModule] = process.argv.slice(2);
const { chromium } = (await import(pathToFileURL(browserModule))).default;
const original = new URL('silver-premium-relief.html', import.meta.url);
const lines = JSON.parse(readFileSync(coastFile)).features.flatMap(({ geometry }) =>
  geometry.type === 'MultiLineString' ? geometry.coordinates : [geometry.coordinates],
);
const fmt = n => +n.toFixed(2);

function simplify(points) {
  if (points.length < 3) return points;
  const [x, y] = points[0];
  const [endX, endY] = points.at(-1);
  const dx = endX - x,
    dy = endY - y;
  const length = dx * dx + dy * dy;
  let furthest = 0.29,
    split = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    const t = length ? Math.max(0, Math.min(1, ((px - x) * dx + (py - y) * dy) / length)) : 0;
    const dist = Math.hypot(px - x - t * dx, py - y - t * dy);
    if (dist > furthest) {
      furthest = dist;
      split = i;
    }
  }
  return split
    ? [...simplify(points.slice(0, split + 1)).slice(0, -1), ...simplify(points.slice(split))]
    : [points[0], points.at(-1)];
}

const bands = [[], [], []];
for (const line of lines) {
  let run = [],
    length = 0;
  function finish() {
    if (length >= 5 && run.length > 1) {
      const [x, y] = run[0],
        [ex, ey] = run.at(-1);
      const along =
        Math.sin(x * 0.067 + y * 0.052 + Math.sin(y * 0.064)) * 0.55 + Math.cos(x * 0.033 - y * 0.09) * 0.45;
      const direction = (ex - x - (ey - y)) / Math.max(1, Math.hypot(ex - x, ey - y));
      const score = along + direction * 0.28;
      if (score > 0.02) {
        const band = score > 0.89 ? 2 : score > 0.31 ? 1 : 0;
        bands[band].push({
          score: score + length * 0.035,
          path:
            'M' +
            simplify(run)
              .map(([px, py]) => fmt(px) + ' ' + fmt(py))
              .join('L'),
        });
      }
    }
    run = [];
    length = 0;
  }
  for (const [lon, lat] of line) {
    if (lat < -58 || lat > 84) {
      finish();
      continue;
    }
    const { x, y } = projectWorldMapPoint(lat, lon);
    const point = [x, y];
    const prev = run.at(-1);
    if (prev) {
      const step = Math.hypot(x - prev[0], y - prev[1]);
      if (step > 60) finish();
      else if (length + step > 10 && length >= 2.2) {
        finish();
        run.push(prev);
        length = step;
      } else length += step;
    }
    run.push(point);
  }
  finish();
}

const coast =
  '<g data-layer="metallic-coast" fill="none" stroke="#DCE2E7" stroke-linecap="round" stroke-linejoin="round">' +
  bands
    .map(
      (runs, i) =>
        '<path d="' +
        runs
          .sort((a, b) => b.score - a.score)
          .slice(0, [95, 120, 65][i])
          .map(r => r.path)
          .join('') +
        '" stroke-width="' +
        [0.49, 0.59, 0.72][i] +
        '" opacity="' +
        [0.16, 0.29, 0.46][i] +
        '"/>',
    )
    .join('') +
  '</g>';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 660 }, deviceScaleFactor: 3 });
  await page.goto(original.href);
  const { a, definitions, dot } = await page.evaluate(() => ({
    a: document.querySelector('[data-variant="original"] .map').outerHTML,
    definitions: document.querySelector('svg.shared').outerHTML,
    dot: document.querySelector('[data-variant="original"] [data-layer="world-map-base"] path').outerHTML,
  }));
  const mask =
    '<mask id="metallic-dots" maskUnits="userSpaceOnUse" x="0" y="0" width="720" height="360">' +
    dot.replace(/stroke="[^"]+"/, 'stroke="white"') +
    '</mask>';
  // Champs elliptiques locaux, à transition radiale, sans motif périodique.
  const patches = [
    [207, 117, 74, 38, '#929CA6', 0.26, -20],
    [180, 87, 62, 30, '#F2F4F6', 0.24, -24],
    [279, 230, 42, 53, '#929CA6', 0.23, -29],
    [249, 210, 29, 50, '#F2F4F6', 0.24, -20],
    [389, 182, 43, 55, '#F2F4F6', 0.24, 18],
    [426, 212, 31, 47, '#929CA6', 0.25, 22],
    [474, 123, 55, 29, '#F2F4F6', 0.21, -24],
    [543, 143, 79, 37, '#929CA6', 0.25, 24],
    [579, 101, 55, 31, '#F2F4F6', 0.27, 23],
    [572, 243, 42, 24, '#F2F4F6', 0.22, -23],
    [631, 279, 31, 25, '#929CA6', 0.24, 19],
    [609, 265, 40, 21, '#F2F4F6', 0.24, -18],
  ];
  const tones = patches
    .map(
      ([, , , , color, opacity], i) =>
        '<radialGradient id="metal-tone-' +
        i +
        '"><stop stop-color="' +
        color +
        '" stop-opacity="' +
        opacity +
        '"/><stop offset="1" stop-color="' +
        color +
        '" stop-opacity="0"/></radialGradient>',
    )
    .join('');
  const terrain =
    '<g data-layer="metallic-terrain" mask="url(#metallic-dots)"><rect width="720" height="360" fill="url(#silver-light-0)"/>' +
    patches
      .map(
        ([x, y, rx, ry, , , angle], i) =>
          '<ellipse cx="' +
          x +
          '" cy="' +
          y +
          '" rx="' +
          rx +
          '" ry="' +
          ry +
          '" transform="rotate(' +
          angle +
          ' ' +
          x +
          ' ' +
          y +
          ')" fill="url(#metal-tone-' +
          i +
          ')"/>',
      )
      .join('') +
    '</g>';
  const defs = '<defs>' + mask + tones + '</defs>';
  assert.equal((dot.match(/M/g) ?? []).length > 0, true);
  const d = a.replace(/<g data-layer="world-map-base">.*?<\/g>/s, defs + terrain + coast);
  assert.notEqual(d, a);
  assert.equal(d.includes(dot.replace(/stroke="[^"]+"/, 'stroke="white"')), true);
  const html = (body, mode) =>
    '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#0b0f10;color:#e2e8f0;font:650 15px system-ui}.shared{position:absolute;width:0;height:0}.map{display:block;width:390px;height:195px}h2{font:inherit;margin:0;height:32px;padding:8px 12px;box-sizing:border-box}section+section{margin-top:16px}' +
    (mode === 'land' ? '.map-network{display:none}' : '') +
    '</style>' +
    definitions +
    '<main>' +
    body +
    '</main>';
  const panel = (title, svg) => '<section><h2>' + title + '</h2>' + svg + '</section>';
  for (const [mode, suffix] of [
    ['land', 'cartographie-seule'],
    ['network', 'reseau-complet-statique'],
  ]) {
    await page.setContent(
      html(panel('A — Silver Premium Original', a) + panel('D — Silver Premium Metallic Relief', d), mode),
    );
    const sizes = await page
      .locator('svg.map')
      .evaluateAll(maps => maps.map(svg => [svg.clientWidth, svg.clientHeight]));
    assert.deepEqual(sizes, [
      [390, 195],
      [390, 195],
    ]);
    await page
      .locator('main')
      .screenshot({ path: new URL('metallic-' + suffix + '.png', import.meta.url).pathname, scale: 'device' });
  }
  const clip = svg => html(svg, 'network');
  if (process.env.VERIFY_METALLIC_A) {
    for (const mode of ['land', 'network']) {
      await page.setContent(html(a, mode));
      await page.locator('svg.map').screenshot({ path: '/tmp/metallic-A-' + mode + '.png' });
    }
  }
  const samples = [[], []];
  for (let i = 0; i < 5; i++)
    for (const index of [i % 2, 1 - (i % 2)]) {
      await page.goto('data:text/html;charset=utf-8,' + encodeURIComponent(clip([a, d][index])));
      await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length);
      samples[index].push(
        await page.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0].startTime),
      );
    }
  console.log(
    JSON.stringify({
      paths: bands.map((b, i) => Math.min(b.length, [95, 120, 65][i])),
      fcp: samples,
      variants: [a, d].map(svg => ({
        bytes: Buffer.byteLength(svg),
        gzip: gzipSync(svg, { level: 9 }).length,
        elements: (svg.match(/<[a-z][^>]*>/g) ?? []).length,
      })),
    }),
  );
} finally {
  await browser.close();
}

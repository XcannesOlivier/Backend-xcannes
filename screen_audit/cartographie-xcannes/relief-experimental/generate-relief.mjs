import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import {
  NETWORK_CORE_RATIO,
  NETWORK_PALETTE,
  NETWORK_REFERENCE_WIDTH,
  WORLD_MAP_STYLE,
  WORLD_MAP_VIEW_BOX,
  networkHaloStops,
} from '../../../Xcannes-/src/components/home/world-map/config.mjs';
import {
  projectNetworkNodes,
  visibleNetworkNodes,
} from '../../../Xcannes-/src/components/home/world-map/network-layout.mjs';

const source = new URL('../../../Xcannes-/src/components/home/world-map/', import.meta.url);
const readData = file => JSON.parse(readFileSync(new URL(file, source), 'utf8'));
const land = readData('silver-premium-dots.json');
const nodes = readData('network-render-data.json');
const routes = readData('network-route-render-data.json');
const { dotDiameter, dotSpacing, gradient } = WORLD_MAP_STYLE;
const { value: viewBox } = WORLD_MAP_VIEW_BOX;
const spacing = Math.round(dotSpacing * 100);

const finishes = [
  { id: 'original', letter: 'A', name: 'Silver Premium Original', detail: 'Dégradé argenté du Hero.' },
  {
    id: 'relief',
    letter: 'B',
    name: 'Silver Premium Relief',
    detail: 'Quelques côtes accrochent la lumière. Les ombres intérieures restent légères.',
    min: -4,
    max: 2,
    shadow: 2.6,
    base: 1.1,
    edge: 5.2,
    broad: 1.9,
  },
  {
    id: 'cinematic',
    letter: 'C',
    name: 'Silver Premium Cinematic',
    detail: 'Reflets côtiers plus présents et ombres plus profondes.',
    min: -7,
    max: 3,
    shadow: 4.7,
    base: 2,
    edge: 8.2,
    broad: 2.5,
  },
];

const parseRuns = path => {
  const tokens = [...path.matchAll(/M([\d.]+) ([\d.]+)h([\d.]+)/g)];
  assert.equal(tokens.map(token => token[0]).join(''), path);
  return tokens.map(([, x, y, length]) => {
    // Travail en centièmes d’unité SVG pour conserver la grille au chiffre près.
    const count = (Math.round(Number(length) * 100) + spacing / 2) / spacing;
    assert.ok(Number.isInteger(count) && count > 0);
    return { x: Math.round(Number(x) * 100), y: Math.round(Number(y) * 100), count };
  });
};

const runs = parseRuns(land.path);
assert.equal(
  runs.reduce((sum, run) => sum + run.count, 0),
  land.pointCount,
);
assert.equal(land.pointCount, 8007);

const originX = Math.min(...runs.map(run => run.x));
const originY = Math.min(...runs.map(run => run.y));
const columns = (Math.max(...runs.map(run => run.x + spacing * (run.count - 1))) - originX) / spacing + 1;
const rows = (Math.max(...runs.map(run => run.y)) - originY) / spacing + 1;
const margin = 16;
const pitch = columns + margin * 2;
const gridRows = rows + margin * 2;
const index = (column, row) => (row + margin) * pitch + column + margin;
const landMask = new Float32Array(pitch * gridRows);

for (const run of runs) {
  const column = (run.x - originX) / spacing;
  const row = (run.y - originY) / spacing;
  assert.ok(Number.isInteger(column) && Number.isInteger(row));
  for (let offset = 0; offset < run.count; offset++) {
    const cell = index(column + offset, row);
    assert.equal(landMask[cell], 0);
    landMask[cell] = 1;
  }
}

function smoothMask(sigma) {
  const radius = Math.ceil(sigma * 3);
  const weights = Array.from({ length: 2 * radius + 1 }, (_, i) => Math.exp(-((i - radius) ** 2) / (2 * sigma ** 2)));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const buffer = new Float32Array(landMask.length);
  const result = new Float32Array(landMask.length);
  for (let row = 0; row < gridRows; row++) {
    for (let column = radius; column < pitch - radius; column++) {
      const cell = row * pitch + column;
      buffer[cell] = weights.reduce((sum, weight, i) => sum + landMask[cell + i - radius] * weight, 0) / total;
    }
  }
  for (let row = radius; row < gridRows - radius; row++) {
    for (let column = 0; column < pitch; column++) {
      const cell = row * pitch + column;
      result[cell] = weights.reduce((sum, weight, i) => sum + buffer[cell + (i - radius) * pitch] * weight, 0) / total;
    }
  }
  return result;
}

const shoreline = smoothMask(1.7);
const interior = smoothMask(4);
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const smoothstep = (min, max, value) => {
  const t = clamp((value - min) / (max - min));
  return t * t * (3 - 2 * t);
};

function shadeAt(finish, column, row) {
  const x = (originX + column * spacing) / 100;
  const y = (originY + row * spacing) / 100;
  const cell = index(column, row);
  const coast = smoothstep(0.08, 0.43, 1 - shoreline[cell]);
  const coastSlope = shoreline[index(column + 2, row + 2)] - shoreline[index(column - 2, row - 2)];
  const direction = smoothstep(-0.04, 0.55, coastSlope);
  const varyingRim = 0.73 + 0.27 * Math.sin(x * 0.033 + y * 0.024 + Math.sin(y * 0.028));
  const interiorSlope = interior[index(column + 3, row + 3)] - interior[index(column - 3, row - 3)];
  const broadReflection = smoothstep(0.09, 0.62, interiorSlope);
  const shadowField =
    0.53 +
    0.21 * Math.cos(x * 0.023 + y * 0.05 + Math.sin(x * 0.013)) +
    0.17 * Math.sin(x * 0.047 - y * 0.017) +
    0.09 * Math.cos(x * 0.013 + y * 0.062);
  const shade =
    -finish.base -
    finish.shadow * shadowField +
    coast * (0.45 + finish.edge * direction * varyingRim) +
    finish.broad * broadReflection;
  return clamp(Math.round(shade), finish.min, finish.max);
}

function splitRuns(finish) {
  const paths = new Map();
  for (const { x, y, count } of runs) {
    const column = (x - originX) / spacing;
    const row = (y - originY) / spacing;
    let first = 0;
    let shade = shadeAt(finish, column, row);
    for (let offset = 1; offset <= count; offset++) {
      const next = offset < count ? shadeAt(finish, column + offset, row) : null;
      if (next === shade) continue;
      if (!paths.has(shade)) paths.set(shade, []);
      const start = (x + first * spacing) / 100;
      const length = ((offset - first) * spacing - spacing / 2) / 100;
      paths.get(shade).push('M' + start + ' ' + y / 100 + 'h' + length);
      first = offset;
      shade = next;
    }
  }

  const grouped = [...paths].sort(([a], [b]) => a - b).map(([shade, sections]) => [shade, sections.join('')]);
  const sortRuns = (a, b) => a.y - b.y || a.x - b.x;
  const pointKeys = allRuns =>
    allRuns
      .sort(sortRuns)
      .flatMap(({ x, y, count }) =>
        Array.from({ length: count }, (_, offset) => String(x + offset * spacing) + ',' + y),
      );
  assert.deepEqual(pointKeys(grouped.flatMap(([, path]) => parseRuns(path))), pointKeys([...runs]));
  return grouped;
}

const pathSets = [[[0, land.path]], ...finishes.slice(1).map(splitRuns)];
const shadeId = level => (level < 0 ? `silver-shadow-${-level}` : `silver-light-${level}`);
const spot = ({ offset, color, opacity }) =>
  `<stop offset="${offset}" stop-color="${color}" stop-opacity="${opacity}"/>`;

function brightSilver(color, amount) {
  const goal = [244, 246, 248];
  const channels = [1, 3, 5].map(pos => Number.parseInt(color.slice(pos, pos + 2), 16));
  return (
    '#' +
    channels
      .map((channel, i) =>
        Math.round(channel + (goal[i] - channel) * amount)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

function silverGradient(shade) {
  const { x1, y1, x2, y2, stops } = gradient;
  const adjusted = stops.map(({ offset, color, opacity }) => {
    if (shade === 0) return { offset, color, opacity };
    if (shade < 0) return { offset, color, opacity: +(opacity * (1 + shade * 0.052)).toFixed(5) };
    return {
      offset,
      color: brightSilver(color, shade * 0.09),
      opacity: +(opacity + (1 - opacity) * shade * 0.18).toFixed(5),
    };
  });
  return `<linearGradient id="${shadeId(shade)}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${adjusted.map(spot).join('')}</linearGradient>`;
}

const visible = new Set(visibleNetworkNodes(projectNetworkNodes(), NETWORK_REFERENCE_WIDTH).map(node => node.id));
const display = show => (show ? '' : ' display="none"');
const haloDefs = [1, 2, 3, 4]
  .map(
    level => `<radialGradient id="static-halo-${level}">${networkHaloStops(level).map(spot).join('')}</radialGradient>`,
  )
  .join('');

const routePaths = routes.map(
  ({ id, level, from, to, path, color, strokeWidth, opacity }) =>
    `<path data-route-id="${id}" data-level="${level}" data-from="${from}" data-to="${to}" d="${path}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-opacity="${opacity}" stroke-linecap="round"${display(visible.has(from) && visible.has(to))}/>`,
);
const halos = nodes.map(
  node =>
    `<circle data-node-id="${node.id}" cx="${node.x}" cy="${node.y}" r="${node.haloRadius}" fill="url(#static-halo-${node.level})" opacity="${node.haloOpacity}"${display(visible.has(node.id))}/>`,
);
const cityNodes = nodes.map(({ id, level, x, y, radius, brightness, color }) => {
  const center = `cx="${x}" cy="${y}"`;
  const hubCore =
    level === 1
      ? `<circle ${center} r="${Number((radius * NETWORK_CORE_RATIO).toFixed(5))}" fill="${NETWORK_PALETTE.core}"/>`
      : '';
  return `<g data-node-id="${id}" data-level="${level}" opacity="${brightness}"${display(visible.has(id))}><circle ${center} r="${radius}" fill="${color}"/>${hubCore}</g>`;
});
const network = `<g id="static-network"><g id="network-routes">${routePaths.join('')}</g><g id="network-glows">${halos.join('')}</g><g id="network-nodes">${cityNodes.join('')}</g></g>`;

const allShades = [...new Set(pathSets.flatMap(set => set.map(([shade]) => shade)))];
const silverDefs = allShades.map(silverGradient).join('');
const renderLand = paths =>
  paths
    .map(
      ([shade, path]) =>
        `<path d="${path}" fill="none" stroke="url(#${shadeId(shade)})" stroke-width="${dotDiameter}" stroke-linecap="round" stroke-dasharray="0 ${dotSpacing}"/>`,
    )
    .join('');

const landMarkup = pathSets.map(renderLand);
const maps = finishes
  .map(
    ({ id, letter, name, detail }, i) => `
    <figure data-variant="${id}">
      <svg class="map" xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="390" height="195" role="img" aria-label="${name}">
        <g data-layer="world-map-base">${landMarkup[i]}</g><use class="map-network" href="#static-network"/>
      </svg>
      <figcaption><h2>${letter} · ${name}</h2><p>${detail}</p></figcaption>
    </figure>`,
  )
  .join('');

const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>XCANNES · Relief cartographique</title>
<style>
  :root { color-scheme: dark; color: #e2e8f0; background: #0b0f10; font: 16px/1.5 system-ui, sans-serif; }
  * { box-sizing: border-box; }
  body { margin: 0; }
  main { width: min(1250px, 100%); margin-inline: auto; padding: 3rem clamp(0px, (100vw - 390px) / 2, 18px); }
  header, fieldset { padding-inline: 14px; }
  h1 { margin: 0 0 .85rem; font-size: clamp(1.65rem, 4vw, 2.5rem); letter-spacing: -.035em; }
  fieldset { margin: 0 0 1.7rem; border: 0; display: flex; flex-wrap: wrap; gap: .5rem; }
  label { cursor: pointer; padding: .42rem .85rem; border: 1px solid #434d51; border-radius: .35rem; }
  input:checked + label { background: #dce2e7; border-color: #dce2e7; color: #11181a; }
  input:focus-visible + label { outline: 2px solid #e2e8f0; outline-offset: 3px; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .gallery { display: grid; grid-template-columns: repeat(auto-fit, 390px); justify-content: center; gap: 2.4rem 18px; }
  .scroll { overflow-x: auto; }
  figure { margin: 0; }
  .map { display: block; width: 390px; height: 195px; }
  main:has(#mode-land:checked) .map-network { display: none; }
  figcaption { padding: .45rem 14px 0; }
  h2 { margin: 0; font-size: 1rem; font-weight: 650; }
  p { margin: .25rem 0 0; font-size: .875rem; color: #a8b1b8; }
  .shared { position: absolute; width: 0; height: 0; }
  @media (width < 390px) { .gallery { justify-content: start; width: 390px; } }
</style>
</head>
<body>
<svg class="shared" width="0" height="0" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>${silverDefs}${haloDefs}${network}</defs></svg>
<main>
  <header><h1>Relief cartographique</h1></header>
  <fieldset>
    <legend class="sr-only">Éléments affichés</legend>
    <input class="sr-only" type="radio" name="mode" id="mode-network" checked><label for="mode-network">Réseau complet statique</label>
    <input class="sr-only" type="radio" name="mode" id="mode-land"><label for="mode-land">Cartographie seule</label>
  </fieldset>
  <div class="scroll">
    <section class="gallery" aria-label="Comparatif à 390 pixels">${maps}
    </section>
  </div>
</main>
</body>
</html>
`;

const gzipSize = value => gzipSync(value, { level: 9 }).byteLength;
writeFileSync(new URL('silver-premium-relief.html', import.meta.url), html);
console.table(
  finishes.map(({ id }, index) => ({
    variante: id,
    points: land.pointCount,
    niveaux: pathSets[index].length,
    octetsTraces: Buffer.byteLength(landMarkup[index]),
    octetsGzipTraces: gzipSize(landMarkup[index]),
  })),
);
console.log(
  JSON.stringify({
    html: Buffer.byteLength(html),
    htmlGzip: gzipSize(html),
    shadesShared: allShades.length,
    cityCount: nodes.length,
    visibleCities: nodes.filter(node => visible.has(node.id)).length,
    routes: routes.length,
  }),
);

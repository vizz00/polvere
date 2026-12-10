// Panoramica generale dei bollettini valanghe: una mappa disegnata da noi con i confini
// ufficiali delle micro-zone (EAWS, regions.avalanches.org, CC BY 4.0) colorati col grado del
// bollettino del giorno, più una riga di riepilogo per regione.
import { DANGER, PROBLEMS, bulletinUrl, getJson, getJsonFresh, providerCode, summarizeBulletin, zoneLabel } from './avalanche.js';
import { REGIONS } from './places.js';

const REGION_CODES = ['IT-23', 'IT-21', 'IT-25', 'CH'];
const REGIONS_BASE = 'https://regions.avalanches.org';
const TREND_ARROW = { decreasing: '↘', steady: '→', increasing: '↗' };

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const polysOf = (g) => (g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : []);
const validOn = (p, day) => (!p.start_date || p.start_date <= day) && (!p.end_date || p.end_date > day);
const mostCommon = (list) => {
  const n = new Map();
  list.forEach((x) => n.set(x, (n.get(x) || 0) + 1));
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
};

// Riassume una regione: grado più alto e più basso tra le sue micro-zone, problema più diffuso, tendenza.
export function summarizeRegion(code, geo, bulletins, day) {
  const zones = [];
  for (const f of geo?.features || []) {
    if (!f.geometry || !validOn(f.properties || {}, day)) continue;
    const s = summarizeBulletin(bulletins, f.properties.id);
    if (s && s.max != null) zones.push({ id: f.properties.id, max: s.max, problems: s.problems, tendency: s.tendency?.type || null, geometry: f.geometry });
  }
  if (!zones.length) return null;
  const levels = zones.map((z) => z.max);
  const max = Math.max(...levels);
  const top = zones.filter((z) => z.max === max);
  const problems = mostCommon(top.flatMap((z) => [...new Set(z.problems.map((p) => p.type).filter(Boolean))])).slice(0, 2);
  return {
    code,
    name: REGIONS[code]?.name || code,
    url: REGIONS[code]?.avalancheUrl,
    source: REGIONS[code]?.avalancheSource,
    max,
    min: Math.min(...levels),
    problems: problems.map((k) => PROBLEMS[k] || k),
    tendency: mostCommon(top.map((z) => z.tendency).filter(Boolean))[0] || null,
    zones,
  };
}

const memo = { day: null, at: 0, data: null };

// Scarica geometrie e bollettino di ogni regione. Una regione che non risponde si salta.
export async function loadOverview(day, { force = false } = {}) {
  if (!force && memo.day === day && memo.data && Date.now() - memo.at < 30 * 60 * 1000) return memo.data;
  const regions = (
    await Promise.all(
      REGION_CODES.map(async (code) => {
        try {
          const pc = providerCode(code);
          const [geo, bull] = await Promise.all([
            getJson(`${REGIONS_BASE}/micro-regions/${pc}_micro-regions.geojson.json`),
            getJsonFresh(bulletinUrl(day, pc)).then((j) => j ?? getJsonFresh(bulletinUrl(day, pc, ''))),
          ]);
          return geo && bull ? summarizeRegion(code, geo, bull, day) : null;
        } catch (err) {
          console.warn(err);
          return null;
        }
      }),
    )
  ).filter(Boolean);
  const data = { day, regions };
  memo.day = day;
  memo.at = Date.now();
  memo.data = data;
  return data;
}

// ---------- disegno ----------

const LEVEL_FILL = { 1: '#ccff66', 2: '#ffff00', 3: '#ff9900', 4: '#ff0000', 5: '#b00000' };

// Mappa SVG semplice (niente sfondo di terze parti). Coordinate arrotondate per tenere leggero il disegno.
export function mapSvg(regions, places = []) {
  const pts = regions.flatMap((r) => r.zones.flatMap((z) => polysOf(z.geometry).flatMap((p) => p[0])));
  if (!pts.length) return '';
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
  const W = 360;
  const s = W / ((x1 - x0) * k);
  const H = Math.round((y1 - y0) * s);
  const X = (lon) => ((lon - x0) * k * s).toFixed(1);
  const Y = (lat) => ((y1 - lat) * s).toFixed(1);
  const ring = (r) => {
    let last = '';
    const out = [];
    for (const p of r) {
      const pt = `${X(p[0])},${Y(p[1])}`;
      if (pt !== last) out.push(pt);
      last = pt;
    }
    return out.length > 2 ? `M${out.join('L')}Z` : '';
  };
  const shapes = regions
    .flatMap((r) =>
      r.zones.map((z) => {
        const d = polysOf(z.geometry).flatMap((p) => p.map(ring)).join('');
        const lbl = `${r.name}: grado ${z.max} (${DANGER_LABEL[z.max] || ''})`;
        return `<path d="${d}" fill="${LEVEL_FILL[z.max] || '#555'}" stroke="#0a1530" stroke-width=".5"><title>${esc(lbl)}</title></path>`;
      }),
    )
    .join('');
  const dots = places
    .filter((p) => p.lon >= x0 && p.lon <= x1 && p.lat >= y0 && p.lat <= y1)
    .map((p) => `<circle cx="${X(p.lon)}" cy="${Y(p.lat)}" r="3.2" fill="#fff" stroke="#000" stroke-width="1"><title>${esc(p.name)}</title></circle>`)
    .join('');
  return `<svg class="aval-ov-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mappa del grado di pericolo valanghe per micro-zona">${shapes}${dots}</svg>`;
}
const DANGER_LABEL = Object.fromEntries(Object.values(DANGER).map((d) => [d.level, d.label.toLowerCase()]));

export function overviewSection(ov, places = []) {
  if (!ov) return '<section class="aval-ov"><h2>Panoramica</h2><p class="muted">Carico i bollettini…</p></section>';
  if (!ov.regions.length)
    return '<section class="aval-ov"><h2>Panoramica</h2><p class="muted">Nessun bollettino pubblicato per oggi nelle regioni seguite.</p></section>';
  const rows = [...ov.regions]
    .sort((a, b) => b.max - a.max)
    .map((r) => {
      const arrow = TREND_ARROW[r.tendency] ? `<span class="aval-ov-arrow" aria-hidden="true">${TREND_ARROW[r.tendency]}</span>` : '';
      const range = r.min < r.max ? `<small class="muted">zone da ${r.min} a ${r.max}</small>` : '';
      return `<a class="aval-ov-row" href="${esc(r.url || '#')}" target="_blank" rel="noopener">
        <span class="aval-ov-name"><b>${esc(r.name)}</b>${r.problems.length ? `<small class="muted">${esc(r.problems.join(', '))}</small>` : ''}</span>
        ${range}<span class="dl dl-${r.max}" aria-label="Grado più alto ${r.max}">${r.max}</span>${arrow}
      </a>`;
    })
    .join('');
  return `<section class="aval-ov">
    <h2>Panoramica</h2>
    <div class="aval-ov-map" data-aval-map role="img" aria-label="Mappa del grado di pericolo valanghe per micro-zona"></div>
    <div class="aval-ov-list">${rows}</div>
    <p class="aval-meta">Per ogni regione il grado più alto tra le sue micro-zone. Confini: <a href="https://regions.avalanches.org/" target="_blank" rel="noopener">EAWS</a>, bollettini AINEVA e SLF, licenza CC BY 4.0.</p>
  </section>`;
}

// Mappa con sfondo di terreno (Mapbox Outdoors sul sito vero, OpenTopoMap altrove) e le micro-zone colorate sopra.
export async function mountOverviewMap(root, ov, places = []) {
  const el = root.querySelector('[data-aval-map]');
  if (!el || !ov?.regions?.length || el.dataset.ready) return;
  el.dataset.ready = '1';
  const [{ loadLeaflet }, { MAPBOX_TOKEN }] = await Promise.all([import('./leaflet-loader.js'), import('./addplace.js')]);
  let L;
  try {
    L = await loadLeaflet();
  } catch {
    el.outerHTML = mapSvg(ov.regions, places);
    return;
  }
  if (!el.isConnected) return;
  const map = L.map(el, { zoomControl: true, scrollWheelZoom: false, dragging: !L.Browser.mobile, attributionControl: true });
  const onSite = location.hostname === 'vizz00.github.io';
  (onSite
    ? L.tileLayer(`https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/tiles/512/{z}/{x}/{y}@2x?access_token=${MAPBOX_TOKEN}`, {
        tileSize: 512, zoomOffset: -1, maxZoom: 20,
        attribution: '&copy; <a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noopener">Mapbox</a> &copy; OpenStreetMap',
      })
    : L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        maxZoom: 17,
        attribution: '&copy; OpenStreetMap, <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (CC-BY-SA)',
      })
  ).addTo(map);
  const group = L.featureGroup().addTo(map);
  for (const r of ov.regions) {
    for (const z of r.zones) {
      L.geoJSON({ type: 'Feature', geometry: z.geometry }, {
        style: { color: '#0a1530', weight: 0.8, fillColor: LEVEL_FILL[z.max] || '#555', fillOpacity: 0.62 },
      })
        .bindTooltip(`${r.name}: grado ${z.max} (${DANGER_LABEL[z.max] || ''})`, { sticky: true })
        .addTo(group);
    }
  }
  map.fitBounds(group.getBounds(), { padding: [6, 6] });
  for (const p of places) {
    L.circleMarker([p.lat, p.lon], { radius: 5, color: '#000', weight: 1, fillColor: '#fff', fillOpacity: 1 }).bindTooltip(p.name).addTo(map);
  }
}

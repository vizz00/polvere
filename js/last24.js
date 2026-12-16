// Mappa "Ultime 24 h": quanto è nevicato (e piovuto) nelle ultime 24 ore, su una griglia
// sulle Alpi occidentali. Dati Open-Meteo (ore passate dell'analisi dei modelli): non è
// una misura radar. Il risultato è tenuto in memoria 1 ora per non richiamare il servizio.
import { loadLeaflet } from './leaflet-loader.js';
import { MAPBOX_TOKEN } from './addplace.js';

const LAT0 = 44.2, LAT1 = 47.2, LON0 = 5.8, LON1 = 10.2, STEP = 0.2;
const CACHE_KEY = 'mm-last24-v1';
const CACHE_MS = 60 * 60 * 1000;

export const GRID = (() => {
  const lats = [], lons = [];
  for (let la = LAT1; la >= LAT0 - 1e-9; la -= STEP) lats.push(+la.toFixed(2));
  for (let lo = LON0; lo <= LON1 + 1e-9; lo += STEP) lons.push(+lo.toFixed(2));
  return { lats, lons };
})();

const SNOW = [[0.5, '#d6f4ff'], [2, '#8fe3ff'], [5, '#4aa8ff'], [10, '#7a6cff'], [20, '#c04cff'], [40, '#ff4fb0']];
const RAIN = [[0.5, '#7fb4e8'], [3, '#3d8bd9'], [8, '#2fae6b'], [20, '#f2d33b'], [40, '#f08a24']];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** Somma le ultime 24 ore (fino all'ora `nowIso`, UTC) di una cella. Neve in cm, acqua in mm. */
export function sumLast24(hourly, nowMs) {
  let snow = 0, water = 0;
  for (let i = 0; i < hourly.time.length; i++) {
    const t = Date.parse(hourly.time[i] + 'Z');
    if (t > nowMs || t <= nowMs - 24 * 3600e3) continue;
    snow += hourly.snowfall[i] || 0;
    water += hourly.precipitation[i] || 0;
  }
  return { snow: +snow.toFixed(1), water: +water.toFixed(1) };
}

/** Colore (rgb) di una cella: neve se la neve conta, altrimenti pioggia; null se quasi niente. */
export function cellColor({ snow, water }) {
  const isSnow = snow >= 0.5 && snow * 0.7 >= water * 0.5;
  const ramp = isSnow ? SNOW : RAIN;
  const v = isSnow ? snow : water - snow * 0.7;
  if (!(v >= ramp[0][0])) return null;
  let c = ramp[0][1];
  for (const [t, col] of ramp) if (v >= t) c = col;
  return hex(c);
}

async function fetchGrid() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (c && Date.now() - c.at < CACHE_MS) return c.data;
  } catch { /* si ricarica */ }
  const la = [], lo = [];
  for (const a of GRID.lats) for (const b of GRID.lons) { la.push(a); lo.push(b); }
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + la.join(',') + '&longitude=' + lo.join(',') +
    '&hourly=precipitation,snowfall&past_days=2&forecast_days=1&timezone=GMT';
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  let data = await res.json();
  if (!Array.isArray(data)) data = [data];
  const slim = data.map((d) => ({ hourly: { time: d.hourly.time, precipitation: d.hourly.precipitation, snowfall: d.hourly.snowfall } }));
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data: slim })); } catch { /* troppo grande: pazienza */ }
  return slim;
}

let map = null;

export function unmountLast24() {
  if (map) { map.remove(); map = null; }
}

/** Disegna la mappa dentro `stage`. `places` = posti dell'elenco (pallini). */
export async function mountLast24(stage, { places = [], center, onStatus = () => {} } = {}) {
  unmountLast24();
  stage.innerHTML = '<div class="last24-map"></div><p class="last24-msg">Carico…</p>';
  const el = stage.querySelector('.last24-map');
  const msg = stage.querySelector('.last24-msg');
  let L;
  try { L = await loadLeaflet(); } catch { msg.textContent = 'Mappa non disponibile.'; return; }
  if (!stage.contains(el)) return; // nel frattempo si è cambiato strato
  map = L.map(el, { center: center || [45.92, 7.75], zoom: 8, minZoom: 6, maxZoom: 12 });
  L.tileLayer(`https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/tiles/512/{z}/{x}/{y}@2x?access_token=${MAPBOX_TOKEN}`, {
    tileSize: 512, zoomOffset: -1, maxZoom: 20,
    attribution: '&copy; Mapbox &copy; OpenStreetMap · dati Open-Meteo',
  }).addTo(map);
  const mine = map;
  let data;
  try { data = await fetchGrid(); } catch { if (map === mine) msg.textContent = 'Dati non disponibili. Riprova tra poco.'; return; }
  if (map !== mine) return;
  const { lats, lons } = GRID;
  const cols = lons.length, rows = lats.length;
  const now = Date.now();
  const cells = data.map((d) => sumLast24(d.hourly, now));
  const canvas = document.createElement('canvas');
  canvas.width = cols; canvas.height = rows;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(cols, rows);
  cells.forEach((c, i) => {
    const col = cellColor(c);
    if (!col) return;
    img.data.set([col[0], col[1], col[2], 190], i * 4);
  });
  ctx.putImageData(img, 0, 0);
  const h = STEP / 2;
  L.imageOverlay(canvas.toDataURL(), [[LAT0 - h, LON0 - h], [LAT1 + h, LON1 + h]], { opacity: 0.8, interactive: false }).addTo(map);
  for (const p of places) {
    L.circleMarker([p.lat, p.lon], { radius: 5, color: '#fff', weight: 2, fillColor: '#4aa8ff', fillOpacity: 1 })
      .bindTooltip(p.name, { permanent: true, direction: 'right', offset: [8, 0], className: 'last24-lbl' }).addTo(map);
  }
  map.on('click', (e) => {
    const r = Math.round((LAT1 - e.latlng.lat) / STEP), c = Math.round((e.latlng.lng - LON0) / STEP);
    if (r < 0 || c < 0 || r >= rows || c >= cols) return;
    const v = cells[r * cols + c];
    const t = v.snow >= 0.5 ? `❄ ${v.snow} cm` : v.water >= 0.5 ? `💧 ${v.water} mm` : 'niente';
    L.popup({ closeButton: false }).setLatLng(e.latlng).setContent(`<b>${t}</b><br><small>ultime 24 h</small>`).openOn(map);
  });
  if (cells.some((c) => cellColor(c))) msg.hidden = true;
  else msg.textContent = 'Nelle ultime 24 h non è caduto niente di rilevante.';
  onStatus(new Date(now));
}

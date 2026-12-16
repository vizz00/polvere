// Schermata Radar: mappa Windy inserita (gratis), con previsione che va avanti
// fino a ~10 giorni e il radar delle ultime ore. Pulsanti rapidi per gli strati
// che servono in montagna, ognuno con una spiegazione breve.

const CENTER = [45.92, 7.75]; // tra Cervino e Monte Rosa, se non ci sono preferiti
const ZOOM = 9;
const LAYER_KEY = 'mm-forecast-layer-v2'; // v2: si apre sempre su Neve fresca

// Ogni strato: come lo chiede Windy e la spiegazione breve. I colori sono nella barra di Windy sulla mappa.
const LAYERS = [
  {
    id: 'snow',
    label: 'Neve fresca',
    overlay: 'snowAccu',
    level: 'surface',
    text: 'Neve nuova accumulata nel periodo scelto in basso sulla mappa.',
  },
  {
    id: 'rain',
    label: 'Pioggia/neve',
    overlay: 'rain',
    level: 'surface',
    text: 'Precipitazioni previste ora per ora. Fiocchi: neve. Gocce: pioggia.',
  },
  {
    id: 'wind',
    label: 'Vento 3000 m',
    overlay: 'wind',
    level: '700h',
    text: 'Vento a circa 3000 m (700 hPa), quello delle creste.',
  },
  {
    id: 'gust',
    label: 'Raffiche',
    overlay: 'gust',
    level: 'surface',
    text: 'Punte di vento vicino al suolo, più forti del vento medio. Decidono se gli impianti chiudono e come si sta in vetta.',
  },
  {
    id: 'last24',
    label: 'Ultime 24 h',
    custom: true,
    text: 'Quanto è nevicato (cm) o piovuto (mm) nelle ultime 24 ore. Colori azzurro-viola: neve, più scuro più ne è caduta. Colori blu-giallo: pioggia. Tocca la mappa per il valore. Sono i dati dei modelli meteo riferiti alle ore passate, non una misura radar: per il radar reale vedi "Adesso".',
  },
  {
    id: 'radar',
    label: 'Adesso',
    overlay: 'radar',
    product: 'radar',
    level: 'surface',
    text: 'Precipitazioni di adesso e delle ultime 2 ore, misurate dai radar. Non è una previsione. Nelle valli le montagne possono nascondere quelle basse.',
  },
];

import { mountLast24, unmountLast24 } from './last24.js';

let s = null; // stato della schermata montata

const esc = (t) =>
  String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function readPref(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}
function savePref(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* nessun problema: si torna allo strato predefinito */
  }
}

// Centro della mappa: in mezzo ai miei posti, se sono vicini; altrimenti tra Cervino e Monte Rosa.
function centerFor(fav) {
  if (!fav.length) return CENTER;
  const lat = fav.reduce((a, p) => a + p.lat, 0) / fav.length;
  const lon = fav.reduce((a, p) => a + p.lon, 0) / fav.length;
  const spread = Math.max(...fav.map((p) => Math.hypot(p.lat - lat, p.lon - lon)));
  return spread < 0.6 ? [+lat.toFixed(3), +lon.toFixed(3)] : CENTER;
}

function windyUrl(layer, center) {
  const q = new URLSearchParams({
    type: 'map', location: 'coordinates', lat: String(center[0]), lon: String(center[1]), zoom: String(ZOOM),
    overlay: layer.overlay, product: layer.product || 'ecmwf', level: layer.level,
    metricRain: 'mm', metricTemp: '°C', metricWind: 'km/h', metricSnow: 'cm',
    calendar: 'now', menu: '', message: 'true', marker: '', pressure: '', detail: '', radarRange: '-1',
  });
  return `https://embed.windy.com/embed2.html?${q}`;
}

function template() {
  const chips = LAYERS.map(
    (l) => `<button type="button" class="chip" data-forecast-layer="${l.id}" aria-pressed="false">${esc(l.label)}</button>`
  ).join('');
  return `<section class="radar forecast" aria-label="Previsione e radar">
    <div class="forecast-bar">
      <div class="forecast-chips">${chips}</div>
      <button type="button" class="info-btn" data-forecast-help aria-pressed="false" aria-label="Mostra la spiegazione" title="Spiegazione">ⓘ</button>
      <button type="button" class="info-btn" data-forecast-reset aria-label="Chiudi previsione del punto" title="Chiudi previsione del punto">✕</button>
    </div>
    <p class="info-text" data-forecast-info aria-live="polite" hidden></p>
    <div class="forecast-stage" data-forecast-stage></div>
  </section>`;
}

/**
 * Mostra la mappa dentro `container`. Se è già montata non la ridisegna
 * (l'app ridisegna la pagina a ogni aggiornamento delle previsioni).
 * @param {HTMLElement} container
 * @param {{places: Array}} opts
 */
export function mountRadar(container, { places }) {
  if (s && container.contains(s.root)) return;
  unmountRadar();
  container.innerHTML = template();
  const root = container.querySelector('.radar');
  const saved = readPref(LAYER_KEY, 'snow');
  s = {
    root,
    center: centerFor(places),
    places,
    layer: LAYERS.some((l) => l.id === saved) ? saved : 'snow',
  };
  root.querySelectorAll('[data-forecast-layer]').forEach((b) =>
    b.addEventListener('click', () => setLayer(b.dataset.forecastLayer))
  );
  root.querySelector('[data-forecast-help]').addEventListener('click', (e) => {
    const p = root.querySelector('[data-forecast-info]');
    p.hidden = !p.hidden;
    e.currentTarget.setAttribute('aria-pressed', String(!p.hidden));
  });
  root.querySelector('[data-forecast-reset]').addEventListener('click', () => showWindy());
  showWindy();
}

export function unmountRadar() {
  unmountLast24();
  s = null;
}

function setLayer(id) {
  if (!s || !LAYERS.some((l) => l.id === id)) return;
  s.layer = id;
  savePref(LAYER_KEY, id);
  showWindy();
}

// Crea (o ricrea) la mappa Windy. Ricrearla è anche l'unico modo per chiudere
// il dettaglio del punto che Windy apre quando si tocca la mappa.
function showWindy() {
  const layer = LAYERS.find((l) => l.id === s.layer) || LAYERS[0];
  s.root.querySelectorAll('[data-forecast-layer]').forEach((b) =>
    b.setAttribute('aria-pressed', String(b.dataset.forecastLayer === layer.id))
  );
  s.root.querySelector('[data-forecast-info]').textContent = layer.text;
  const stage = s.root.querySelector('[data-forecast-stage]');
  unmountLast24();
  if (layer.custom) {
    mountLast24(stage, { places: s.places, center: s.center });
    return;
  }
  stage.innerHTML =
    `<iframe title="Mappa Windy: ${esc(layer.label)}" src="${esc(windyUrl(layer, s.center))}" allowfullscreen></iframe>`;
}

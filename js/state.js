// Stato dell'app condiviso tra le schermate: posti, preferenze, dati scaricati e indirizzo aperto.
import { PLACES } from './places.js';
import { overviewBand, cachedBand } from './forecast.js';
import { savePrefs, loadPrefs } from './storage.js';
import { keepPlace } from './myplaces.js';

export const app = document.getElementById('app');

// Prima c'erano solo i preferiti (più un posto "visto" provvisorio): l'elenco dei posti parte da lì.
function withPlaces(prefs) {
  for (const p of PLACES.filter((q) => q.temp)) keepPlace(p.id);
  if (Array.isArray(prefs.places)) return prefs;
  const custom = PLACES.filter((p) => p.custom).map((p) => p.id);
  const next = { ...prefs, places: [...new Set([...prefs.favorites, ...custom])] };
  savePrefs(next);
  return next;
}

export const state = {
  prefs: withPlaces(loadPrefs()),
  forecast: null,
  error: null,
  loading: false,
  aval: null, // bollettini valanghe di oggi/domani
  avalArchive: null, // { day, data } quando si guarda un giorno passato
  info: { chart: false, powder: false, window: false, last24: false }, // spiegazioni aperte con il tasto ⓘ
  menu: false, // menù ⋯ della pagina del posto
  reorder: false, // riordino manuale dei preferiti aperto
  stations: null, // stazioni in tempo reale { data, error, loading, at }
  history: {}, // storia per i grafici: id stazione -> { data, error, loading, at }
  stOpen: null, // stazione con i grafici aperti
  stDays: 3, // periodo scelto: 1, 3, 7 o 30 giorni
};

// Il disegno della pagina sta in app.js: gli altri file lo chiedono da qui.
let draw = () => {};
export const onRender = (fn) => (draw = fn);
export const render = () => draw();

export function route(h = location.hash) {
  const hash = (h || '').replace(/^#/, '') || '/';
  const [path, query = ''] = hash.split('?');
  const params = new URLSearchParams(query);
  const parts = path.split('/').filter(Boolean);
  return { tab: parts[0] || 'panoramica', id: parts[1], params };
}

// Punto temporaneo da un link (es. da Traccia): #/posto/punto?lat=..&lon=..&quota=..&nome=..
// Si vedono le previsioni a quella quota senza salvare niente tra i posti.
export const TEMP_ID = 'punto';

export const placeById = (id) => PLACES.find((p) => p.id === id) || (state.temp?.id === id ? state.temp : null);

export const isFav = (id) => state.prefs.favorites.includes(id);

// I miei posti: tutti quelli cercati o aggiunti (state.prefs.places); quelli con la stella stanno in alto.
export const inList = (id) => state.prefs.places.includes(id);

export const myPlaces = () => {
  const favs = state.prefs.favorites.map(placeById).filter(Boolean);
  const others = state.prefs.places.filter((id) => !isFav(id)).map(placeById).filter(Boolean);
  return [...favs, ...others];
};

export function setPrefs(patch) {
  state.prefs = { ...state.prefs, ...patch };
  savePrefs(state.prefs);
  render();
}

// Riassunto per giorno di un posto a una quota. La quota dell'elenco arriva con la previsione
// di tutti i posti; valle e cima solo aprendo il posto (insieme ai grafici), e intanto
// si usa l'ultima copia salvata di quella quota, se c'è.
export function summaryOf(place, band) {
  if (band === overviewBand(place)) return state.forecast?.byPlace[place.id]?.[band];
  const d = state.detail;
  if (d?.key === `${place.id}|${band}|${place.elevations[band]}` && d.data?.summary) return d.data.summary;
  return cachedBand(place, band)?.summary;
}

// Giorni dei prossimi 3 giorni aperti dall'utente: restano aperti quando la pagina si ridisegna.
export const openDays = new Set();

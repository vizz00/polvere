// Scarica le previsioni Open-Meteo per tutti i posti con UNA sola chiamata (Open-Meteo accetta
// liste di coordinate). Per l'elenco basta una quota per posto (metà, o quella unica):
// valle e cima si scaricano solo quando si apre il posto (loadDetail), così i dati sono un terzo.
import { MODELS, HOURLY_VARS, summarizePoint, totalRange, pointNow, chartSeries } from './snow.js';
import { dailySlr, slrVars, SLR_LEVELS } from './slr.js';
import { cloudGrid, cloudVars, CLOUD_LEVELS } from './clouds.js';

const API = 'https://api.open-meteo.com/v1/forecast';
// Si salva il riassunto per giorno (non la risposta grezza, 3 volte più grande):
// così ci stanno molti posti nello spazio del browser.
const CACHE_KEY = 'mm.forecast.v4';
try {
  localStorage.removeItem('mm.forecast.v3'); // tre quote per posto
  localStorage.removeItem('mm.forecast.v1'); // vecchio formato grezzo
  localStorage.removeItem('mm.forecast.v2'); // vento sempre a 3000 m
} catch {
  /* ignorato */
}
const MAX_AGE_MS = 60 * 60 * 1000; // un'ora
export const FORECAST_DAYS = 10; // panoramica: prossimi 1-5 e 6-10 giorni
export const DETAIL_DAYS = 10; // dettaglio del posto: grafici a 10 giorni (più in là la previsione non serve)
// Giorni passati scaricati insieme alla previsione: servono alle regole dei prossimi 3 giorni
// (neve fresca degli ultimi 3 giorni, giorni secchi prima della nevicata, neve soffice degli ultimi 7).
export const PAST_DAYS = 8;

/** Quota usata nell'elenco Località: metà, o l'unica quota dei posti "casa". */
export const overviewBand = (place) => (place.single ? 'valle' : 'meta');

// ridge: quota della cima, per il vento che forma gli accumuli in cresta.
const ridgeOf = (place) => (place.single ? place.elevations.valle : place.elevations.cima);

function buildPoints(places) {
  // Sempre nello stesso ordine (per id): mettere una stella o riordinare i posti non cambia
  // la richiesta, così la copia salvata resta valida (anche senza rete).
  return [...places]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((place) => {
      const band = overviewBand(place);
      return { placeId: place.id, band, lat: place.lat, lon: place.lon, elev: place.elevations[band], ridge: ridgeOf(place) };
    });
}

// Variabili di riserva: se Open-Meteo va in errore con tutti i livelli del vento
// (succede: "Something went wrong"), si riprova con meno livelli. windAt in snow.js
// usa quello che c'è e in ultimo il vento a 700 hPa.
const FALLBACK_VARS = [
  HOURLY_VARS.filter((v) => !v.includes('600hPa') && !v.includes('750hPa')),
  HOURLY_VARS.filter((v) => !v.includes('600hPa') && !v.includes('750hPa') && !v.startsWith('wind_speed_10m') && !v.startsWith('wind_direction_10m')),
];

export function buildUrl(points, days = FORECAST_DAYS, vars = HOURLY_VARS, pastDays = PAST_DAYS) {
  const q = new URLSearchParams({
    latitude: points.map((p) => p.lat).join(','),
    longitude: points.map((p) => p.lon).join(','),
    elevation: points.map((p) => p.elev).join(','),
    hourly: vars.join(','),
    models: MODELS.map((m) => m.id).join(','),
    forecast_days: String(days),
    past_days: String(pastDays),
    timezone: 'Europe/Rome',
  });
  return `${API}?${q}`;
}

// Separa i giorni passati da quelli di previsione: la panoramica mostra solo da oggi.
function splitPast(point) {
  if (!point) return null;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
  const past = point.days.filter((d) => d.date < today);
  const days = point.days.filter((d) => d.date >= today).slice(0, FORECAST_DAYS);
  return { past, days, total: totalRange(days), ...(point.now || {}) };
}

// Con poco segnale una richiesta può restare appesa a lungo: oltre questo tempo si rinuncia
// e si usa l'ultima copia salvata.
const NET_TIMEOUT_MS = 25000;

async function fetchJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), NET_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    const raw = await res.json().catch(() => null);
    // Errore di Open-Meteo (risposta arrivata): si può riprovare con meno variabili.
    if (!res.ok || raw?.error) {
      const rate = res.status === 429 || /limit|too many/i.test(String(raw?.reason || ''));
      throw Object.assign(new Error(`Open-Meteo: ${raw?.reason || res.status}`), { server: true, rate });
    }
    return raw;
  } finally {
    clearTimeout(timer);
  }
}

/** Scarica la previsione; se Open-Meteo risponde con un errore riprova con meno variabili. */
async function fetchForecast(points, days, pastDays = PAST_DAYS) {
  let lastErr = null;
  for (const vars of [HOURLY_VARS, ...FALLBACK_VARS]) {
    try {
      return await fetchJson(buildUrl(points, days, vars, pastDays));
    } catch (err) {
      lastErr = err;
      // Senza rete (o rete troppo lenta) riprovare non serve: si passa subito alla copia salvata.
      // Se Open-Meteo dice "troppe richieste" meno variabili non aiutano: serve aspettare.
      if (!err.server || err.rate) break;
    }
  }
  throw lastErr;
}

// Riassunto di un punto: giorni (passati e futuri) e situazione "adesso".
const compactPoint = (raw, elev, ridge = elev) =>
  raw ? { days: summarizePoint(raw, elev, MODELS, Math.max(ridge ?? elev, elev)).days, now: pointNow(raw, elev) } : null;

function readCache(key) {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    return c && c.key === key ? c : null;
  } catch {
    return null;
  }
}

// Chiave di un punto: serve a ritrovarlo nella copia salvata anche se l'elenco dei posti è cambiato.
const pointKey = (p) => `${p.placeId}|${p.band}|${p.elev}|${p.ridge}`;

// Copia salvata per i punti richiesti, anche se fatta con un elenco di posti diverso:
// i posti che non c'erano restano vuoti. Null se non c'è nessun punto in comune.
function fromAnyCache(points) {
  let c = null;
  try {
    c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
  } catch {
    return null;
  }
  if (!c?.points || !Array.isArray(c.data)) return null;
  const at = new Map(c.points.map((k, i) => [k, c.data[i]]));
  const data = points.map((p) => at.get(pointKey(p)) ?? null);
  return data.some(Boolean) ? { fetchedAt: c.fetchedAt, data } : null;
}

function writeCache(key, data, points) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ key, fetchedAt: Date.now(), points: points.map(pointKey), data }));
  } catch {
    /* spazio pieno o navigazione privata: si va avanti senza cache */
  }
}

/**
 * Restituisce { fetchedAt, stale, byPlace: { [id]: { [band]: summary } } }.
 * `force` ignora la cache recente. Se la rete non risponde usa l'ultima copia.
 */
export async function loadForecast(places, { force = false } = {}) {
  const points = buildPoints(places);
  const url = buildUrl(points);
  const cached = readCache(url);
  let points2 = null;
  let fetchedAt = null;
  let stale = false;

  if (!force && cached && Date.now() - cached.fetchedAt < MAX_AGE_MS) {
    points2 = cached.data;
    fetchedAt = cached.fetchedAt;
  } else {
    try {
      const raw = await fetchForecast(points, FORECAST_DAYS);
      const list = Array.isArray(raw) ? raw : [raw];
      points2 = points.map((p, i) => compactPoint(list[i], p.elev, p.ridge));
      fetchedAt = Date.now();
      writeCache(url, points2, points);
    } catch (err) {
      // Senza rete: l'ultima copia, anche se fatta prima di aggiungere o togliere un posto.
      const any = cached || fromAnyCache(points);
      if (!any) throw err;
      points2 = any.data;
      fetchedAt = any.fetchedAt;
      stale = true;
    }
  }
  return assemble(points, points2, fetchedAt, stale);
}

/**
 * Ultima previsione salvata, senza rete e di qualsiasi età (null se non c'è).
 * Serve a mostrare subito qualcosa all'apertura mentre si scarica quella nuova.
 */
export function cachedForecast(places) {
  const points = buildPoints(places);
  const any = readCache(buildUrl(points)) || fromAnyCache(points);
  return any ? assemble(points, any.data, any.fetchedAt, false) : null;
}

function assemble(points, points2, fetchedAt, stale) {
  const byPlace = {};
  points.forEach((p, i) => {
    byPlace[p.placeId] ??= {};
    byPlace[p.placeId][p.band] = splitPast(points2[i]);
  });
  return { fetchedAt, stale, byPlace };
}


// ---------- consiglio: molti posti, previsione leggera ----------

const ADVICE_KEY = 'mm.advice.v2';
try {
  localStorage.removeItem('mm.advice.v1'); // copia unica per tutti i posti
} catch {
  /* ignorato */
}
const ADVICE_MAX_AGE_MS = 3 * 60 * 60 * 1000; // tre ore: i posti sono tanti, si scarica di rado
const ADVICE_DAYS = 5;
const ADVICE_PAST = 2;
const ADVICE_CHUNK = 12; // posti per richiesta (indirizzo corto, risposta non enorme)
const ADVICE_TRIES = 3; // tentativi per ogni pezzo, con attesa crescente tra l'uno e l'altro
const ADVICE_WAIT_MS = [2500, 7000];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Chiave di un punto del consiglio: dalle coordinate, non dall'id (un pallino aperto cambia id ma non punto).
const advKey = (p) => `${p.lat},${p.lon},${p.band},${p.elev},${p.ridge}`;

let adviceMemo = null; // { [advKey]: { at, d } }

function readAdviceSaved() {
  if (adviceMemo) return adviceMemo;
  try {
    const s = JSON.parse(localStorage.getItem(ADVICE_KEY) || 'null');
    adviceMemo = s && typeof s === 'object' && !Array.isArray(s) ? s : {};
  } catch {
    adviceMemo = {};
  }
  return adviceMemo;
}

/** Scarica un pezzo di posti; se Open-Meteo è occupato aspetta e riprova. Lancia solo dopo tutti i tentativi. */
async function fetchAdviceChunk(chunk) {
  let lastErr = null;
  for (let t = 0; t < ADVICE_TRIES; t++) {
    try {
      const raw = await fetchForecast(chunk, ADVICE_DAYS, ADVICE_PAST);
      return Array.isArray(raw) ? raw : [raw];
    } catch (err) {
      lastErr = err;
      if (t < ADVICE_TRIES - 1) await sleep(ADVICE_WAIT_MS[t] ?? 7000);
    }
  }
  throw lastErr;
}

/**
 * Previsione leggera (5 giorni, 2 passati) alla quota di metà (o di valle) di molti posti.
 * Restituisce { fetchedAt, stale, missing, byPlace: { [id]: summary } }.
 * Si scarica a pezzi, uno dopo l'altro: un pezzo che fallisce non blocca gli altri, i suoi posti
 * restano con l'ultima copia salvata (anche vecchia) o vuoti (`missing` = quanti). Ogni posto
 * si salva da solo, così alla volta dopo si scaricano solo quelli che mancano.
 */
export async function loadAdviceForecast(places, { force = false } = {}) {
  const points = buildPoints(places);
  const saved = readAdviceSaved();
  const now = Date.now();
  const isFresh = (p) => saved[advKey(p)] && now - saved[advKey(p)].at < ADVICE_MAX_AGE_MS;
  const todo = force ? points : points.filter((p) => !isFresh(p));
  // Un solo posto per coordinate (due posti sullo stesso punto condividono la richiesta).
  const unique = [...new Map(todo.map((p) => [advKey(p), p])).values()].sort((a, b) => a.lat - b.lat || a.lon - b.lon);

  let anyOk = !unique.length;
  let failed = 0;
  for (let i = 0; i < unique.length; i += ADVICE_CHUNK) {
    const chunk = unique.slice(i, i + ADVICE_CHUNK);
    try {
      const list = await fetchAdviceChunk(chunk);
      const at = Date.now();
      chunk.forEach((p, k) => {
        const d = compactPoint(list[k], p.elev, p.ridge);
        if (d) saved[advKey(p)] = { at, d };
      });
      anyOk = true;
    } catch (err) {
      console.error(err);
      failed += chunk.length;
    }
    // Una pausa tra un pezzo e l'altro: Open-Meteo limita le richieste al minuto.
    if (i + ADVICE_CHUNK < unique.length) await sleep(400);
  }

  // Solo i punti ancora in elenco (o scaricati poco fa) restano salvati; il resto del vecchio si butta dopo 3 giorni.
  const keep = Date.now() - 3 * 24 * 3600 * 1000;
  for (const k of Object.keys(saved)) if (saved[k].at < keep) delete saved[k];
  adviceMemo = saved;
  try {
    localStorage.setItem(ADVICE_KEY, JSON.stringify(saved));
  } catch {
    /* spazio pieno: resta in memoria */
  }

  const byPlace = {};
  let oldest = Infinity;
  let missing = 0;
  let stale = false;
  for (const p of points) {
    const e = saved[advKey(p)];
    if (!e) {
      missing++;
      continue;
    }
    byPlace[p.placeId] = splitPast(e.d);
    oldest = Math.min(oldest, e.at);
    if (Date.now() - e.at >= ADVICE_MAX_AGE_MS) stale = true;
  }
  if (!Object.keys(byPlace).length) throw new Error(anyOk ? 'Nessun dato' : 'Open-Meteo non risponde');
  return { fetchedAt: oldest, stale: stale && failed > 0, missing, failed, byPlace };
}

// ---------- dettaglio di un posto: 10 giorni, una sola quota ----------

const DETAIL_KEY = 'mm.detail.v1';
const detailMemo = new Map();

// Riassunti delle quote scaricate aprendo un posto (valle e cima): pochi KB l'uno,
// se ne tengono gli ultimi BAND_KEEP così senza rete si rivedono i posti aperti di recente.
const BAND_KEY = 'mm.bands.v1';
const BAND_KEEP = 12;

let bandsMemo = null; // letto una volta sola: la pagina del posto lo chiede a ogni disegno
function readBands() {
  if (bandsMemo) return bandsMemo;
  try {
    const b = JSON.parse(localStorage.getItem(BAND_KEY) || '[]');
    bandsMemo = Array.isArray(b) ? b : [];
  } catch {
    bandsMemo = [];
  }
  return bandsMemo;
}

function saveBand(key, fetchedAt, data) {
  try {
    const list = [{ key, fetchedAt, data }, ...readBands().filter((e) => e.key !== key)].slice(0, BAND_KEEP);
    bandsMemo = list;
    localStorage.setItem(BAND_KEY, JSON.stringify(list));
  } catch {
    /* spazio pieno: resta solo in memoria */
  }
}

/** Riassunto salvato di una quota non dell'elenco (null se non c'è), di qualsiasi età. */
export function cachedBand(place, band) {
  const key = pointKey({ placeId: place.id, band, elev: place.elevations[band], ridge: ridgeOf(place) });
  const e = readBands().find((x) => x.key === key);
  return e ? { fetchedAt: e.fetchedAt, summary: splitPast(e.data) } : null;
}

/**
 * Serie orarie per i grafici del posto alla quota scelta (cache di un'ora, solo l'ultimo posto).
 * Se la quota non è quella dell'elenco (valle o cima) scarica anche i giorni passati e
 * restituisce `summary`, il riassunto per giorno che l'elenco ha solo per la quota di metà.
 */
export async function loadDetail(place, band, { force = false } = {}) {
  const elev = place.elevations[band];
  const point = { lat: place.lat, lon: place.lon, elev };
  // I grafici partono da adesso: i giorni passati servono solo per il riassunto di valle e cima.
  const extra = band !== overviewBand(place);
  const pastDays = extra ? PAST_DAYS : 0;
  const url = buildUrl([point], DETAIL_DAYS, HOURLY_VARS, pastDays);
  let raw = null;
  let fetchedAt = null;
  let fresh = false;
  const memo = detailMemo.get(url);
  if (!force && memo && Date.now() - memo.fetchedAt < MAX_AGE_MS) ({ data: raw, fetchedAt } = memo);
  if (!raw) {
    let stored = null;
    try {
      stored = JSON.parse(localStorage.getItem(DETAIL_KEY) || 'null');
    } catch {
      /* ignorato */
    }
    if (!force && stored?.key === url && Date.now() - stored.fetchedAt < MAX_AGE_MS) ({ data: raw, fetchedAt } = stored);
    else {
      try {
        raw = await fetchForecast([point], DETAIL_DAYS, pastDays);
        fetchedAt = Date.now();
        fresh = true;
        detailMemo.set(url, { fetchedAt, data: raw });
        try {
          localStorage.setItem(DETAIL_KEY, JSON.stringify({ key: url, fetchedAt, data: raw }));
        } catch {
          /* spazio pieno: resta solo in memoria */
        }
      } catch (err) {
        if (stored?.key !== url) throw err;
        ({ data: raw, fetchedAt } = stored);
      }
    }
  }
  const one = Array.isArray(raw) ? raw[0] : raw;
  const out = { elev, series: chartSeries(one, elev, MODELS) };
  if (extra) {
    const ridge = ridgeOf(place);
    const compact = compactPoint(one, elev, ridge);
    if (fresh) saveBand(pointKey({ placeId: place.id, band, elev, ridge }), fetchedAt, compact);
    out.summary = splitPast(compact);
    out.fetchedAt = fetchedAt;
  }
  return out;
}

// ---------- rapporto neve/acqua (metodo del PDF): profili in quota, solo per il posto aperto ----------

// MeteoSwiss CH2 non dà i livelli in quota, quindi resta fuori.
const SLR_MODELS = MODELS.filter((m) => m.id !== 'meteoswiss_icon_ch2').map((m) => m.id);
const SLR_KEY = 'mm.slr.v1';

function slrUrl(point, levels) {
  const q = new URLSearchParams({
    latitude: String(point.lat),
    longitude: String(point.lon),
    elevation: String(point.elev),
    hourly: slrVars(levels).join(','),
    models: SLR_MODELS.join(','),
    forecast_days: String(DETAIL_DAYS),
    timezone: 'Europe/Rome',
  });
  return `${API}?${q}`;
}

/**
 * { 'AAAA-MM-GG': rapporto } per il posto alla quota scelta (cache di un'ora).
 * Se Open-Meteo non risponde restituisce {}: l'app usa la stima semplice.
 */
export async function loadSlr(place, band, { force = false } = {}) {
  const point = { lat: place.lat, lon: place.lon, elev: place.elevations[band] };
  const key = slrUrl(point, SLR_LEVELS);
  let c = null;
  try {
    c = JSON.parse(localStorage.getItem(SLR_KEY) || 'null');
    if (!force && c?.key === key && Date.now() - c.fetchedAt < MAX_AGE_MS) return c.data;
  } catch {
    /* ignorato */
  }
  // Se va in errore con tutti i livelli si riprova senza 850 e 400 hPa.
  for (const levels of [SLR_LEVELS, [700, 600, 500]]) {
    try {
      const raw = await fetchJson(slrUrl(point, levels));
      const data = dailySlr(Array.isArray(raw) ? raw[0] : raw, point.elev, SLR_MODELS, levels);
      try {
        localStorage.setItem(SLR_KEY, JSON.stringify({ key, fetchedAt: Date.now(), data }));
      } catch {
        /* spazio pieno */
      }
      return data;
    } catch (err) {
      if (!err.server) break; // senza rete riprovare non serve
    }
  }
  // Senza rete: l'ultima copia dello stesso posto, se c'è (altrimenti la stima semplice).
  return c?.key === key ? c.data : {};
}

// ---------- strati di nuvole (quota delle nuvole sopra il posto) ----------

const CLOUD_KEY = 'mm.clouds.v1';

function cloudUrl(point, levels) {
  const q = new URLSearchParams({
    latitude: String(point.lat),
    longitude: String(point.lon),
    elevation: String(point.elev),
    hourly: cloudVars(levels).join(','),
    models: SLR_MODELS.join(','),
    forecast_days: String(DETAIL_DAYS),
    timezone: 'Europe/Rome',
  });
  return `${API}?${q}`;
}

/** { times, layers } a passi di 3 ore per il posto alla quota scelta (cache di un'ora); {times:[],layers:[]} se non c'è. */
export async function loadClouds(place, band, { force = false } = {}) {
  const point = { lat: place.lat, lon: place.lon, elev: place.elevations[band] };
  const key = cloudUrl(point, CLOUD_LEVELS);
  let c = null;
  try {
    c = JSON.parse(localStorage.getItem(CLOUD_KEY) || 'null');
    if (!force && c?.key === key && Date.now() - c.fetchedAt < MAX_AGE_MS) return c.data;
  } catch {
    /* ignorato */
  }
  // Se va in errore con tutti i livelli si riprova con meno.
  for (const levels of [CLOUD_LEVELS, [850, 700, 600, 500]]) {
    try {
      const raw = await fetchJson(cloudUrl(point, levels));
      const data = cloudGrid((Array.isArray(raw) ? raw[0] : raw)?.hourly, SLR_MODELS, levels);
      try {
        localStorage.setItem(CLOUD_KEY, JSON.stringify({ key, fetchedAt: Date.now(), data }));
      } catch {
        /* spazio pieno */
      }
      return data;
    } catch (err) {
      if (!err.server) break;
    }
  }
  return c?.key === key ? c.data : { times: [], layers: [] };
}

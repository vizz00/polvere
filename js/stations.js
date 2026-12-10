// Stazioni meteo in tempo reale: riquadro "Adesso in quota" nella pagina del posto.
// Dati: Dati Meteo Asti (CC BY 2.5 IT), SLF e MeteoSvizzera, letti da un piccolo servizio (worker/stazioni.js).
// (Se STATIONS_URL è vuoto non si scarica nulla.)
export const STATIONS_URL = 'https://crimson-fog-a5fa.riccardovizzolini0.workers.dev/';
const SAMPLE_URL = '';
const MAX_KM = 9; // oltre si rischia di prendere l'altro versante (es. Gornergrat da Cervinia, 12 km)

const rad = (d) => (d * Math.PI) / 180;
export function distKm(a, b) {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export async function loadStations() {
  const url = STATIONS_URL || SAMPLE_URL;
  if (!url) throw new Error('stazioni: indirizzo mancante');
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`stazioni ${r.status}`);
  const j = await r.json();
  return { ...j, example: !STATIONS_URL };
}

// Stazioni vicine al posto: le più alte entro MAX_KM (max 3), più una con la neve al suolo se manca.
export function nearStations(place, stations, now = Date.now()) {
  // Si scartano le stazioni ferme da più di 6 ore (guaste o spente).
  const fresh = (s) => { const m = minutesAgo(s.ts, now); return m != null && m <= 360; };
  const near = stations
    .map((s) => ({ ...s, km: distKm(place, s) }))
    .filter((s) => s.km <= MAX_KM && s.alt >= 1800 && fresh(s));
  const high = [...near].sort((a, b) => b.alt - a.alt).slice(0, 3);
  const withSnow = near.filter((s) => s.snow != null && !high.includes(s)).sort((a, b) => a.km - b.km)[0];
  // In elenco dalla più bassa alla più alta.
  return (withSnow ? [...high, withSnow] : high).sort((a, b) => a.alt - b.alt);
}

// "2026-12-09 17:44:31" (ora locale, Dati Meteo Asti) o ISO in UTC (SLF) -> minuti fa
export function minutesAgo(ts, now = Date.now()) {
  if (/Z$/.test(ts || '')) return Math.round((now - Date.parse(ts)) / 60000);
  const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/.exec(ts || '');
  if (!m) return null;
  return Math.round((now - new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime()) / 60000);
}

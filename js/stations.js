// Stazioni meteo in tempo reale: riquadro "Adesso in quota" nella pagina del posto.
// Dati: Dati Meteo Asti (CC BY 2.5 IT), Centro Funzionale VdA (CC BY 4.0), SLF, ARPA Lombardia, Arpa Piemonte (CC BY 4.0) e MeteoSvizzera, letti da un piccolo servizio (worker/stazioni.js).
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

// Un posto e una stazione di due Paesi diversi stanno quasi sempre in valli diverse (Cervinia / Zermatt): oltre 4 km non vanno abbinati.
const stCountry = (s) => (/^(slf|smn)-/.test(String(s.id)) ? 'CH' : 'IT');
export function sameSide(place, s, km) {
  const r = String(place.region || '');
  if (!r) return true;
  return (r.startsWith('IT') ? 'IT' : 'CH') === stCountry(s) || km <= 4;
}

export async function loadStations() {
  const url = STATIONS_URL || SAMPLE_URL;
  if (!url) throw new Error('stazioni: indirizzo mancante');
  // Altre richieste: "?p=2" altre stazioni SLF, "?p=3" Valle d'Aosta, "?p=4-6" Arpa Piemonte (il Worker gratuito ne legge al massimo ~50 per volta).
  // Se una fallisce o tarda si va avanti senza.
  const more = (p) => fetch(`${url}${url.includes('?') ? '&' : '?'}p=${p}`, { cache: 'no-store', signal: AbortSignal.timeout?.(12000) })
    .then((x) => (x.ok ? x.json() : null))
    .catch(() => null);
  const [r, ...extra] = await Promise.all([fetch(url, { cache: 'no-store' }), more(2), more(3), more(4), more(5), more(6)]);
  if (!r.ok) throw new Error(`stazioni ${r.status}`);
  const j = await r.json();
  const all = [...(j.stations || [])];
  const seen = new Set(all.map((s) => s.id));
  for (const e of extra) {
    for (const s of e?.stations || []) {
      if (seen.has(s.id)) continue; // un Worker non aggiornato risponde uguale: niente doppioni
      seen.add(s.id);
      all.push(s);
    }
  }
  return { ...j, stations: all, example: !STATIONS_URL };
}

// Storia oraria di una stazione: { source, maxDays?, points: [[secondi, temperatura, neve al suolo]] }.
export async function loadHistory(id) {
  const r = await fetch(`${STATIONS_URL}?h=${encodeURIComponent(id)}`);
  if (!r.ok) throw new Error(`storia ${r.status}`);
  const j = await r.json();
  if (!Array.isArray(j.points)) throw new Error('storia: servizio da aggiornare');
  return j;
}

// Stazioni vicine al posto (da 1800 m, da 1500 se misurano la neve): le più alte entro MAX_KM (max 3), più le 2 più vicine con la neve al suolo.
export function nearStations(place, stations, now = Date.now()) {
  // Si scartano le stazioni ferme da più di 6 ore (guaste o spente).
  const fresh = (s) => { const m = minutesAgo(s.ts, now); return m != null && m <= 360; };
  const near = stations
    .map((s) => ({ ...s, km: distKm(place, s) }))
    .filter((s) => s.km <= MAX_KM && (s.alt >= 1800 || (s.alt >= 1500 && s.snow != null)) && fresh(s) && sameSide(place, s, s.km));
  const high = [...near].sort((a, b) => b.alt - a.alt).slice(0, 3);
  const withSnow = near.filter((s) => s.snow != null && !high.includes(s)).sort((a, b) => a.km - b.km).slice(0, 2);
  // In elenco dalla più bassa alla più alta.
  return [...high, ...withSnow].sort((a, b) => a.alt - b.alt);
}

const isFresh = (s, now) => { const m = minutesAgo(s.ts, now); return m != null && m <= 360; };

// Stazioni con una neve al suolo credibile: più del doppio (e almeno 60 cm in più) delle vicine a quota simile
// vuol dire sensore sbagliato o neve accumulata dal vento, comunque non il fondo della zona.
let believed = { list: null, now: 0, out: [] };
export function believableSnow(stations, now = Date.now()) {
  if (believed.list === stations && Math.abs(now - believed.now) < 60000) return believed.out;
  const all = stations.filter((s) => s.snow != null && s.snow > 0 && isFresh(s, now));
  const out = all.filter((s) => {
    const v = all.filter((x) => x !== s && Math.abs(x.alt - s.alt) <= 400 && distKm(s, x) <= 15).map((x) => x.snow).sort((a, b) => a - b);
    if (v.length < 2) return true;
    const m = (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2;
    return !(s.snow > 2 * m && s.snow - m > 60);
  });
  believed = { list: stations, now, out };
  return out;
}

// La stazione con neve al suolo più adatta al posto, per quota e distanza (entro MAX_KM, stesso versante).
// Le letture a 0 si ignorano: di solito sono sensori spazzati dal vento o senza dato.
export function nearestSnow(place, stations, elev, now = Date.now(), { maxDiff = 250 } = {}) {
  return believableSnow(stations, now)
    .map((s) => ({ s, km: distKm(place, s) }))
    .filter((x) => x.km <= MAX_KM && sameSide(place, x.s, x.km) && Math.abs(x.s.alt - elev) <= maxDiff)
    .sort((a, b) => Math.abs(a.s.alt - elev) + a.km * 50 - (Math.abs(b.s.alt - elev) + b.km * 50))[0]?.s || null;
}

// Neve al suolo (fondo) per il posto: la neve cambia molto con la quota, quindi solo stazioni a quota simile.
export function snowDepth(place, stations, elev, now = Date.now()) {
  const s = nearestSnow(place, stations, elev, now);
  return s ? { cm: Math.max(0, Math.round(s.snow)), name: s.n, alt: Math.round(s.alt), km: distKm(place, s) } : null;
}

// Neve caduta nelle ultime 24 ore misurata (aumento della neve al suolo): stazione vicina a quota simile che la fornisce.
// `modelsMax`: neve del modello più nevoso nelle stesse ore. Se nessun modello vede neve, il rialzo viene
// dal vento o dal sensore e non si conta.
export function snowFall24(place, stations, elev, now = Date.now(), modelsMax = null) {
  const c = stations
    .filter((s) => s.s24 != null && isFresh(s, now))
    .map((s) => ({ s, km: distKm(place, s) }))
    .filter((x) => x.km <= MAX_KM && sameSide(place, x.s, x.km) && Math.abs(x.s.alt - elev) <= 400)
    .sort((a, b) => Math.abs(a.s.alt - elev) + a.km * 50 - (Math.abs(b.s.alt - elev) + b.km * 50))[0];
  if (!c) return null;
  const dry = modelsMax != null && modelsMax < 0.5;
  return { cm: dry ? 0 : Math.max(0, Math.round(c.s.s24)), name: c.s.n, alt: Math.round(c.s.alt), km: c.km };
}

// "2026-12-09 17:44:31" (ora locale, Dati Meteo Asti) o ISO in UTC (SLF) -> minuti fa
export function minutesAgo(ts, now = Date.now()) {
  if (/Z$/.test(ts || '')) return Math.round((now - Date.parse(ts)) / 60000);
  const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/.exec(ts || '');
  if (!m) return null;
  return Math.round((now - new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime()) / 60000);
}

// Età leggibile: "adesso", "12 min fa", "4 h fa", "2 g fa".
export function agoText(min) {
  if (min == null) return '';
  if (min < 1) return 'adesso';
  if (min < 60) return `${min} min fa`;
  if (min < 48 * 60) return `${Math.round(min / 60)} h fa`;
  return `${Math.round(min / 1440)} g fa`;
}

// Servizio gratuito (Cloudflare Worker): legge le stazioni di Dati Meteo Asti / Meteo Valle d'Aosta
// e le restituisce all'app in formato compatto, con i permessi (CORS) che il sito originale non dà.
// Dati: Dati Meteo Asti, licenza CC BY 2.5 IT (citare la fonte).
const SORGENTE = 'https://maps.datimeteoasti.it/api/mapStations';
// Rettangolo delle zone che interessano (Valle d'Aosta, Valsesia, Ossola, Gressoney, Cervino).
const AREA = { latMin: 45.55, latMax: 46.65, lonMin: 6.85, lonMax: 8.95 };
const QUOTA_MIN = 1400; // sotto questa quota si tengono solo le stazioni con neve al suolo

const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
};
const cur = (x) => (x && typeof x === 'object' ? num(x.current) : num(x));

export function compatta(json) {
  const out = [];
  for (const s of json?.markers?.data || json?.data || []) {
    const lat = num(s.lat), lon = num(s.long), alt = num(s.altitude);
    if (lat == null || lon == null || alt == null) continue;
    if (lat < AREA.latMin || lat > AREA.latMax || lon < AREA.lonMin || lon > AREA.lonMax) continue;
    const v = s.latest_values || {};
    const snow = cur(v.snow_height);
    if (alt < QUOTA_MIN && snow == null) continue;
    const w = v.wind || {};
    const gust = w.gust_speed_kmh || {};
    out.push({
      id: s.id,
      n: s.name,
      alt,
      lat,
      lon,
      ts: v.system?.timestamp || null, // ora locale della stazione, "AAAA-MM-GG hh:mm:ss"
      t: cur(v.temperature),
      avg: cur(w.avg_speed_kmh), // vento medio km/h
      gust: cur(gust), // raffica km/h
      gmax: num(gust.max?.value), // raffica massima di oggi
      dir: num(gust.direction?.current?.degree), // da dove soffia
      snow, // neve al suolo cm
      rain: num(v.rain?.today), // pioggia di oggi mm
    });
  }
  return out;
}

export default {
  async fetch(req) {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET', 'content-type': 'application/json; charset=utf-8' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    try {
      const r = await fetch(SORGENTE, { cf: { cacheTtl: 60, cacheEverything: true }, headers: { accept: 'application/json' } });
      if (!r.ok) throw new Error(`sorgente ${r.status}`);
      const body = JSON.stringify({ updated: new Date().toISOString(), source: 'Dati Meteo Asti (CC BY 2.5 IT)', stations: compatta(await r.json()) });
      return new Response(body, { headers: { ...cors, 'cache-control': 'public, max-age=60' } });
    } catch (e) {
      return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 502, headers: cors });
    }
  },
};

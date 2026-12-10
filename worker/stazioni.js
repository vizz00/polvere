// Servizio gratuito (Cloudflare Worker): legge le stazioni di Dati Meteo Asti / Meteo Valle d'Aosta
// e le restituisce all'app in formato compatto, con i permessi (CORS) che il sito originale non dà.
// Dati: Dati Meteo Asti (CC BY 2.5 IT), SLF, MeteoSvizzera (dati aperti OGD, citare la fonte).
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

// Stazioni svizzere SLF (IMIS) vicino ai posti: [codice, nome, quota, lat, lon]. Fonte: SLF.
const SLF = [
  ['GOR2', 'Gornergratsee', 2953, 45.9872, 7.7836],
  ['ZER1', 'Platthorn', 3345, 46.0537, 7.7363],
  ['ZER2', 'Triftchumme', 2752, 46.0422, 7.7274],
  ['ANV3', 'Tracuit', 2589, 46.1212, 7.6564],
  ['SPN1', 'Chesselhorn', 2980, 46.2183, 8.0814],
  ['SPN2', 'Ze Seewe', 2620, 46.2294, 8.1176],
  ['BED1', 'Lucendro', 2963, 46.5389, 8.5195],
  ['BED3', 'Cassinello', 2101, 46.4912, 8.5219],
  ['BED4', 'Sabbioni', 2305, 46.5256, 8.4964],
  ['GOM1', 'Chummehorn', 2728, 46.4215, 8.242],
  ['BOG1', 'Martschenspitz', 2688, 46.3283, 8.46],
  ['BOG3', 'Bombögn Wind', 2179, 46.3062, 8.491],
];

// Ultima misura di una stazione SLF (valori ogni 30 minuti; vento in m/s, qui in km/h).
export function slfStazione([code, nome, alt, lat, lon], righe) {
  const r = Array.isArray(righe) ? righe[righe.length - 1] : null;
  if (!r) return null;
  const kmh = (v) => (num(v) == null ? null : Math.round(num(v) * 36) / 10);
  return {
    id: `slf-${code}`,
    n: `${nome} (SLF)`,
    alt,
    lat,
    lon,
    ts: r.measure_date || null, // ISO in UTC
    t: num(r.TA_30MIN_MEAN),
    avg: kmh(r.VW_30MIN_MEAN),
    gust: kmh(r.VW_30MIN_MAX),
    gmax: null,
    dir: num(r.DW_30MIN_MEAN),
    snow: num(r.HS),
    rain: null,
  };
}

async function slfTutte() {
  const res = await Promise.all(
    SLF.map(async (st) => {
      try {
        const r = await fetch(`https://measurement-api.slf.ch/public/api/imis/station/${st[0]}/measurements`, { cf: { cacheTtl: 120, cacheEverything: true } });
        return r.ok ? slfStazione(st, await r.json()) : null;
      } catch {
        return null;
      }
    }),
  );
  return res.filter(Boolean);
}

// Stazioni MeteoSvizzera (rete SwissMetNet, dati aperti OGD, "Fonte: MeteoSvizzera"): [sigla, nome, quota, lat, lon].
const SMN = [
  ['GOR', 'Gornergrat', 3129, 45.983644, 7.785944],
  ['GSB', 'Gran San Bernardo', 2472, 45.869092, 7.170683],
  ['GRH', 'Grimsel Hospiz', 1980, 46.571689, 8.333256],
  ['ROE', 'Robièi', 1898, 46.443067, 8.513389],
  ['EGH', 'Eggishorn', 2892, 46.426528, 8.092728],
];

// Ultima riga del CSV a 10 minuti ("..._t_now.csv": separatore ";", ora UTC "gg.mm.aaaa hh:mm", vento in m/s).
export function smnStazione([code, nome, alt, lat, lon], csv) {
  const righe = String(csv || '').trim().split(/\r?\n/);
  if (righe.length < 2) return null;
  const h = righe[0].split(';');
  const v = righe[righe.length - 1].split(';');
  const g = (k) => (h.indexOf(k) < 0 ? null : num(v[h.indexOf(k)]));
  const m = /^(\d\d)\.(\d\d)\.(\d{4}) (\d\d):(\d\d)$/.exec(v[h.indexOf('reference_timestamp')] || '');
  if (!m) return null;
  const kmh = (x) => (x == null ? null : Math.round(x * 36) / 10);
  return {
    id: `smn-${code}`,
    n: `${nome} (MeteoSvizzera)`,
    alt,
    lat,
    lon,
    ts: `${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:00Z`,
    t: g('tre200s0'),
    avg: kmh(g('fkl010z0')),
    gust: kmh(g('fkl010z1')),
    gmax: null,
    dir: g('dkl010z0'),
    snow: g('htoauts0'),
    rain: null,
  };
}

async function smnTutte() {
  const res = await Promise.all(
    SMN.map(async (st) => {
      try {
        const id = st[0].toLowerCase();
        const r = await fetch(`https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/${id}/ogd-smn_${id}_t_now.csv`, { cf: { cacheTtl: 120, cacheEverything: true } });
        return r.ok ? smnStazione(st, await r.text()) : null;
      } catch {
        return null;
      }
    }),
  );
  return res.filter(Boolean);
}

export default {
  async fetch(req) {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET', 'content-type': 'application/json; charset=utf-8' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    try {
      const r = await fetch(SORGENTE, { cf: { cacheTtl: 60, cacheEverything: true }, headers: { accept: 'application/json' } });
      if (!r.ok) throw new Error(`sorgente ${r.status}`);
      const asti = compatta(await r.json());
      const [slf, smn] = await Promise.all([slfTutte(), smnTutte()]);
      const body = JSON.stringify({ updated: new Date().toISOString(), source: 'Dati Meteo Asti (CC BY 2.5 IT); SLF; MeteoSvizzera', stations: [...asti, ...slf, ...smn] });
      return new Response(body, { headers: { ...cors, 'cache-control': 'public, max-age=60' } });
    } catch (e) {
      return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 502, headers: cors });
    }
  },
};

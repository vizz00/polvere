// Servizio gratuito (Cloudflare Worker): legge le stazioni di Dati Meteo Asti / Meteo Valle d'Aosta
// e le restituisce all'app in formato compatto, con i permessi (CORS) che il sito originale non dà.
// Dati: Dati Meteo Asti (CC BY 2.5 IT), SLF, MeteoSvizzera (dati aperti OGD, citare la fonte).
const SORGENTE = 'https://maps.datimeteoasti.it/api/mapStations';
// Rettangolo delle zone che interessano: Alpi Marittime/Cozie/Graie, Valle d'Aosta, Valsesia, Ossola.
const AREA = { latMin: 44.0, latMax: 46.65, lonMin: 6.55, lonMax: 8.95 }; // Alpi occidentali e centrali (VdA, Piemonte, Ossola)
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
// Max ~40: il piano gratuito di Cloudflare permette 50 richieste per chiamata.
const SLF = [
  ['ARO1', 'La Cassorte', 3300, 46.0354, 7.4353],
  ['ARO2', 'Les Fontanesses', 2847, 46.0288, 7.4459],
  ['ATT2', 'Lac des Vaux', 2550, 46.1053, 7.2699],
  ['BED1', 'Lucendro', 2963, 46.5389, 8.5195],
  ['BED3', 'Cassinello', 2101, 46.4912, 8.5219],
  ['BEL2', 'Belalp', 2554, 46.3948, 7.9742],
  ['BER1', 'Lagalb', 2956, 46.4315, 10.0236],
  ['BIN4', 'Schapleralpa', 2354, 46.3482, 8.2090],
  ['BOG1', 'Martschenspitz', 2688, 46.3283, 8.4600],
  ['BOV1', 'Pointe de Boveire', 3211, 45.9945, 7.2399],
  ['BOV2', 'Pointe de Toules', 2687, 45.9848, 7.2372],
  ['CAM1', 'Tremorgio', 2668, 46.4827, 8.7004],
  ['EGH2', 'Flesch', 2500, 46.4168, 8.0917],
  ['FOU2', 'Glacier de l\'Evole', 2800, 45.9718, 7.0672],
  ['FUL1', 'Grand Chavalard', 2899, 46.1787, 7.1130],
  ['GOM1', 'Chummehorn', 2728, 46.4215, 8.2420],
  ['GOR2', 'Gornergratsee', 2953, 45.9872, 7.7836],
  ['HTR1', 'Chilchalphorn', 3040, 46.5334, 9.1541],
  ['HTR3', 'Unter Surettasee', 2200, 46.5365, 9.3485],
  ['JUL1', 'Piz Bardella', 2838, 46.4823, 9.7029],
  ['LAG1', 'Lagrev', 3085, 46.4489, 9.7331],
  ['LAG3', 'Materdell', 2300, 46.4245, 9.6978],
  ['MES1', 'Piz Pian Grand', 2688, 46.4175, 9.1557],
  ['MES2', 'Pian Grand', 2384, 46.4140, 9.1603],
  ['OBW1', 'Sidelhorn', 2733, 46.5498, 8.3084],
  ['OBW3', 'Mällige', 2194, 46.5079, 8.3545],
  ['OFE1', 'Piz Dora', 2949, 46.6051, 10.3061],
  ['SAA1', 'Platthorn', 3245, 46.1663, 7.8613],
  ['SAA4', 'Gibidum', 2680, 46.1245, 7.9055],
  ['SAA5', 'Mälliga', 2952, 46.1275, 7.9814],
  ['SPN1', 'Chesselhorn', 2980, 46.2183, 8.0814],
  ['SPN2', 'Ze Seewe', 2620, 46.2294, 8.1176],
  ['URS1', 'Gross Schijen', 2784, 46.6681, 8.6383],
  ['VAL2', 'Vallascia', 2268, 46.5490, 8.6138],
  ['ZER1', 'Platthorn', 3345, 46.0537, 7.7363],
  ['ZER2', 'Triftchumme', 2752, 46.0422, 7.7274],
  ['ZER4', 'Stafelalp', 2408, 45.9980, 7.7024],
];

// Seconda parte delle stazioni SLF (richiesta "?p=2"): il piano gratuito di Cloudflare permette 50 richieste per chiamata,
// quindi l'app chiede il Worker due volte e unisce i risultati. Aggiunte per le località svizzere (neve al suolo).
const SLF2 = [
  ['BED4', 'Sabbioni', 2305, 46.5256, 8.4964],
  ['GOS3', 'Gütsch', 2209, 46.6564, 8.6070],
  ['URS2', 'Giltnasen', 2169, 46.5868, 8.5139],
  ['NAR2', 'Bassa di Nara', 2077, 46.4730, 8.8686],
  ['ANV3', 'Tracuit', 2589, 46.1212, 7.6564],
  ['STN2', 'Oberer Stelligletscher', 2914, 46.1678, 7.7506],
  ['FNH2', 'L\'Ecreuleuse', 2252, 46.1008, 6.9641],
  ['VDS2', 'Donin du Jour', 2385, 46.3215, 7.3675],
  ['TRU2', 'Trubelboden', 2459, 46.3710, 7.5856],
  ['ADE2', 'Engstligenalp', 2304, 46.4344, 7.5826],
  ['ILI2', 'Les Collines', 2022, 46.1914, 6.8278],
  ['BEV2', 'Valetta', 2512, 46.5396, 9.8371],
  ['WFJ2', 'Weissfluhjoch', 2536, 46.8296, 9.8093],
  ['SLF2', 'Davos Stilli (SLF)', 1563, 46.8128, 9.8483],
  ['TIT2', 'Titlisboden', 2149, 46.7860, 8.4095],
  ['FIR2', 'Schmidigen-Bidmeren', 2111, 46.6688, 8.0644],
  ['LUK2', 'Lai Verd', 2555, 46.6042, 8.7835],
  ['PUZ2', 'Ils Plauns', 2196, 46.6264, 8.8625],
  ['VLS2', 'Alp Calasa', 2064, 46.6744, 9.2052],
  ['ARO3', 'Bréona', 2602, 46.0874, 7.5621],
  ['JUL2', 'Vairana', 2426, 46.4785, 9.6923],
];

// Neve caduta nelle ultime 24 ore, stimata dalla neve al suolo (HS): somma degli aumenti tra una lettura e la successiva
// (a passi di circa 3 ore, così assestamento e rumore del sensore non gonfiano il totale; aumenti sotto 1 cm ignorati).
// `punti`: [{ ms: istante in millisecondi, hs: cm }]. Restituisce cm interi, oppure null se i dati non coprono quasi 24 ore.
export function neve24(punti, passoMs = 3 * 3600000) {
  const v = (Array.isArray(punti) ? punti : []).filter((p) => Number.isFinite(p.ms) && Number.isFinite(p.hs)).sort((a, b) => a.ms - b.ms);
  if (v.length < 2) return null;
  const fine = v[v.length - 1].ms;
  const w = v.filter((p) => p.ms >= fine - 24 * 3600000);
  if (w.length < 2 || fine - w[0].ms < 20 * 3600000) return null;
  let tot = 0;
  let prev = w[0];
  for (const p of w.slice(1)) {
    if (p.ms - prev.ms < passoMs - 600000 && p !== w[w.length - 1]) continue;
    const d = p.hs - prev.hs;
    if (d >= 1) tot += d;
    prev = p;
  }
  return Math.round(tot);
}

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
    s24: neve24(righe.map((x) => ({ ms: Date.parse(x.measure_date), hs: num(x.HS) }))), // neve caduta nelle ultime 24 h
    rain: null,
  };
}

async function slfTutte(elenco = SLF) {
  const res = await Promise.all(
    elenco.map(async (st) => {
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
    s24: neve24(
      righe.slice(1).map((riga) => {
        const c = riga.split(';');
        const mm = /^(\d\d)\.(\d\d)\.(\d{4}) (\d\d):(\d\d)$/.exec(c[h.indexOf('reference_timestamp')] || '');
        const i = h.indexOf('htoauts0');
        return { ms: mm ? Date.UTC(+mm[3], +mm[2] - 1, +mm[1], +mm[4], +mm[5]) : NaN, hs: i < 0 || c[i] === '' ? NaN : num(c[i]) };
      }),
    ),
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

// Stazioni ARPA Lombardia (dati.lombardia.it, CC BY 4.0): [id, nome, quota, lat, lon, sensore temperatura, vento, direzione, neve].
const LOM = [
  [12, 'Valdidentro Arnoga', 1880, 46.4588, 10.2420, 28, null, null, null],
  [13, 'Valdidentro Cancano', 1948, 46.5144, 10.3168, 29, 209, 208, 205],
  [16, 'Valfurva Ghiacciaio dei Forni', 2180, 46.4208, 10.5554, 31, 211, 210, 207],
  [27, 'Chiesa in Valmalenco Alpe dell\' Oro', 2040, 46.3215, 9.7631, 1346, null, null, 66],
  [28, 'Chiesa in Valmalenco Alpe Entova', 1905, 46.3214, 9.8341, 53, null, null, 12753],
  [29, 'Chiesa in Valmalenco Funivia Bernina', 2014, 46.2908, 9.8637, 54, null, null, 67],
  [30, 'Lanzada Campo Moro', 1970, 46.3058, 9.9275, null, null, null, 68],
  [45, 'Valfurva Ruinon RTU 206', 2140, 46.4433, 10.4617, 83, null, null, null],
  [46, 'Valdidentro Monte Trela', 2330, 46.5028, 10.2674, 86, null, null, 84],
  [58, 'Carona Lago Fregabolgia', 1955, 46.0244, 9.8631, 115, 17468, 17470, 117],
  [81, 'Valdisotto Val Pola RTU 100', 2350, 46.3765, 10.3284, 25, null, null, null],
  [92, 'Valfurva Confinale', 2300, 46.4429, 10.4702, 1436, null, null, 1438],
  [143, 'Livigno Passo Foscagno', 2320, 46.4944, 10.2075, 11144, 11814, 4031, null],
  [144, 'Madesimo Spluga', 1915, 46.4717, 9.3481, 4034, 11815, 4039, null],
  [146, 'Mezzoldo Passo S.Marco', 1824, 46.0383, 9.6287, 4050, 11817, 4055, null],
  [832, 'Lanzada Palù', 2151, 46.2929, 9.8845, 8092, 11754, 9763, 8093],
  [833, 'Gerola Alta Pescegallo', 1875, 46.0262, 9.5711, 8013, 11755, 9757, 8014],
  [835, 'Valdisotto Oga S. Colombano', 2300, 46.4536, 10.3060, 8008, 11756, 9756, 8009],
  [846, 'Edolo Pantano d\'Avio', 2108, 46.1770, 10.4728, 8019, 11758, 9759, 8020],
  [847, 'Carona Carisole', 1954, 46.0385, 9.7938, 17580, 11759, 9760, 8024],
  [848, 'Livigno La Vallaccia', 2660, 46.4773, 10.1887, 8027, 11760, 9761, 8028],
  [1090, 'Valdisotto Bormio 2000', 2328, 46.4383, 10.4003, 22661, 22666, 22667, 22665],
  [1230, 'San Giacomo Filippo Lago Truzzo', 2010, 46.3605, 9.3200, 9011, 11167, 11168, 9041],
  [1343, 'Lanzada Passo Marinelli', 3032, 46.3498, 9.9152, 14221, 14217, 14216, 14205],
  [1346, 'Campodolcino Alpe Motta', 1880, 46.4231, 9.3688, 14257, 14272, 14251, 14252],
  [1889, 'Val Masino Merdarola', 2280, 46.2293, 9.5816, 17585, 17589, 17588, 17592],
];
const LOM_MISURE = 'https://www.dati.lombardia.it/resource/647i-nhxk.json';

// Raggruppa le misure ARPA per stazione. `righe`: [{idsensore, data (ora solare UTC+1), valore, idoperatore}] dalla più recente.
// Il vento ha due serie: idoperatore 1 = media, 3 = massimo (raffica); la temperatura e la neve solo la media.
export function lombardiaStazioni(righe) {
  // Serie della neve al suolo per sensore (ora solare UTC+1 -> millisecondi UTC), per calcolare la neve delle ultime 24 h.
  const serie24 = {};
  for (const r of Array.isArray(righe) ? righe : []) {
    if ((r.stato && r.stato !== 'VA') || r.idoperatore != null && String(r.idoperatore) !== '1') continue;
    (serie24[r.idsensore] ||= []).push({ ms: Date.parse(`${String(r.data).slice(0, 19)}Z`) - 3600000, hs: num(r.valore) });
  }
  const last = new Map(); // "sensore/operatore" -> prima riga (la più recente)
  for (const r of Array.isArray(righe) ? righe : []) {
    if (r.stato && r.stato !== 'VA') continue;
    const k = `${r.idsensore}/${r.idoperatore}`;
    if (!last.has(k)) last.set(k, r);
  }
  const get = (id, op) => (id == null ? null : last.get(`${id}/${op}`) || null);
  const out = [];
  for (const [id, nome, alt, lat, lon, sT, sV, sD, sN] of LOM) {
    const t = get(sT, 1), v = get(sV, 1), vm = get(sV, 3), d = get(sD, 1), n = get(sN, 1);
    const rec = [t, v, vm, d, n].filter(Boolean);
    if (!rec.length) continue;
    const data = rec.map((r) => r.data).sort().pop(); // "2026-12-10T07:10:00.000" ora solare
    const ts = new Date(Date.parse(`${data.slice(0, 19)}Z`) - 3600000).toISOString(); // UTC+1 -> UTC
    const kmh = (r) => (r && num(r.valore) != null ? Math.round(num(r.valore) * 36) / 10 : null);
    const neve = n && num(n.valore) != null ? Math.max(0, num(n.valore)) : null;
    out.push({
      id: `lom-${id}`,
      n: `${nome} (ARPA Lombardia)`,
      alt,
      lat,
      lon,
      ts,
      t: t ? num(t.valore) : null,
      avg: kmh(v),
      gust: kmh(vm) ?? kmh(v),
      gmax: null,
      dir: d ? num(d.valore) : null,
      snow: neve,
      s24: sN != null ? neve24(serie24[sN]) : null, // neve caduta nelle ultime 24 h (richiede lo storico delle ore precedenti)
      rain: null,
    });
  }
  return out;
}

async function lombardiaTutte() {
  const ids = LOM.flatMap((s) => s.slice(5).filter((x) => x != null));
  const da = new Date(Date.now() + 3600000 - 4 * 3600000).toISOString().slice(0, 19); // ultime 4 ore, ora solare
  const q = `${LOM_MISURE}?$where=${encodeURIComponent(`idsensore in(${ids.map((i) => `'${i}'`).join(',')}) AND data>'${da}'`)}&$order=${encodeURIComponent('data DESC')}&$limit=30000`;
  try {
    // Seconda richiesta, solo sensori della neve, ultime 26 ore: serve per la neve caduta nelle ultime 24 h.
    const neveIds = LOM.map((x) => x[8]).filter((x) => x != null);
    const da26 = new Date(Date.now() + 3600000 - 26 * 3600000).toISOString().slice(0, 19);
    const q2 = `${LOM_MISURE}?$where=${encodeURIComponent(`idsensore in(${neveIds.map((i) => `'${i}'`).join(',')}) AND data>'${da26}'`)}&$order=${encodeURIComponent('data DESC')}&$limit=30000`;
    const [r, r2] = await Promise.all([fetch(q, { cf: { cacheTtl: 120, cacheEverything: true } }), fetch(q2, { cf: { cacheTtl: 300, cacheEverything: true } }).catch(() => null)]);
    if (!r.ok) return [];
    const righe = await r.json();
    const storico = r2 && r2.ok ? await r2.json().catch(() => []) : [];
    const visti = new Set(righe.map((y) => `${y.idsensore}|${y.data}|${y.idoperatore}`));
    return lombardiaStazioni([...righe, ...storico.filter((x) => !visti.has(`${x.idsensore}|${x.data}|${x.idoperatore}`))]);
  } catch {
    return [];
  }
}

export { SLF, SLF2 };

export default {
  async fetch(req) {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET', 'content-type': 'application/json; charset=utf-8' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    try {
      if (new URL(req.url).searchParams.get('p') === '2') {
        const extra = await slfTutte(SLF2);
        const body2 = JSON.stringify({ updated: new Date().toISOString(), source: 'SLF', stations: extra });
        return new Response(body2, { headers: { ...cors, 'cache-control': 'public, max-age=60' } });
      }
      const r = await fetch(SORGENTE, { cf: { cacheTtl: 60, cacheEverything: true }, headers: { accept: 'application/json' } });
      if (!r.ok) throw new Error(`sorgente ${r.status}`);
      const asti = compatta(await r.json());
      const [slf, lom, smn] = await Promise.all([slfTutte(), lombardiaTutte(), smnTutte()]);
      const body = JSON.stringify({ updated: new Date().toISOString(), source: 'Dati Meteo Asti (CC BY 2.5 IT); SLF; ARPA Lombardia (CC BY 4.0); MeteoSvizzera', stations: [...asti, ...slf, ...lom, ...smn] });
      return new Response(body, { headers: { ...cors, 'cache-control': 'public, max-age=60' } });
    } catch (e) {
      return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 502, headers: cors });
    }
  },
};

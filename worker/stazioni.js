// Servizio gratuito (Cloudflare Worker): legge le stazioni di Dati Meteo Asti / Meteo Valle d'Aosta
// e le restituisce all'app in formato compatto, con i permessi (CORS) che il sito originale non dà.
// Dati: Dati Meteo Asti (CC BY 2.5 IT), Centro Funzionale Regione Valle d'Aosta (CC BY 4.0), SLF,
// ARPA Lombardia (CC BY 4.0), MeteoSvizzera (dati aperti OGD, citare la fonte).
// Richieste: "/" stazioni adesso; "?p=2" altre SLF e Piemonte; "?p=3" Valle d'Aosta; "?p=4", "5", "6" Arpa Piemonte; "?h=<id>" storia di una stazione.
// Le risposte si tengono in memoria qualche minuto, per non pesare sui siti di origine.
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
// Con le altre fonti di "/" fanno 40 richieste: il piano gratuito di Cloudflare ne permette 50 per chiamata.
const SLF = [
  ['ARO1', 'La Cassorte', 3300, 46.0354, 7.4353],
  ['ARO2', 'Les Fontanesses', 2847, 46.0288, 7.4459],
  ['ATT2', 'Lac des Vaux', 2550, 46.1053, 7.2699],
  ['BED1', 'Lucendro', 2963, 46.5389, 8.5195],
  ['BED3', 'Cassinello', 2101, 46.4912, 8.5219],
  ['BEL2', 'Belalp', 2554, 46.3948, 7.9742],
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
  ['MES1', 'Piz Pian Grand', 2688, 46.4175, 9.1557],
  ['MES2', 'Pian Grand', 2384, 46.4140, 9.1603],
  ['OBW1', 'Sidelhorn', 2733, 46.5498, 8.3084],
  ['OBW3', 'Mällige', 2194, 46.5079, 8.3545],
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
  ['BER1', 'Lagalb', 2956, 46.4315, 10.0236],
  ['JUL1', 'Piz Bardella', 2838, 46.4823, 9.7029],
  ['LAG1', 'Lagrev', 3085, 46.4489, 9.7331],
  ['LAG3', 'Materdell', 2300, 46.4245, 9.6978],
  ['OFE1', 'Piz Dora', 2949, 46.6051, 10.3061],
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

// Arpa Piemonte (CC BY 4.0): stazioni con il sensore della neve sopra i 1500 m, in gruppi ("?p=4", "?p=5", "?p=6", l'ultimo insieme a "?p=2")
// perché il Worker gratuito fa al massimo 50 richieste per volta: qui ogni gruppo ne usa al massimo 40 (2 per stazione, 4 con il vento).
// [id sul sito, nome, quota, lat, lon, ha il vento, codice per l'API]
export const ARPA = [
  [
    ['001019900', 'Rifugio Gastaldi (TO)', 2659, 45.2981, 7.1433, 1, '004'],
    ['001022907', 'Sommeiller (TO)', 2977, 45.1324, 6.8435, 0, 'S5612'],
    ['001073901', 'Ceresole Villa (TO)', 1581, 45.4403, 7.2108, 0, '348'],
    ['001074901', 'San Sicario (TO)', 2087, 44.9675, 6.8361, 0, 'S2619'],
    ['001114902', 'Grange Martina (TO)', 1967, 45.1578, 6.975, 0, 'S4669'],
    ['001201900', 'Clot della Soma (TO)', 2150, 44.9828, 6.9417, 1, '261'],
    ['001258900', 'Sauze Cesana (TO)', 1840, 44.8944, 6.9189, 0, '158'],
    ['001263907', 'Sestriere Banchetta (TO)', 2473, 44.9544, 6.9111, 1, 'S3237'],
    ['002002900', 'Bocchetta delle Pisse (VC)', 2410, 45.8756, 7.9011, 0, '006'],
    ['003010900', 'Alpe Devero (VB)', 1634, 46.3161, 8.26, 0, '154'],
    ['003086900', 'Passo del Moro (VB)', 2820, 45.9969, 7.9764, 1, '007'],
    ['004001900', 'Acceglio (CN)', 1590, 44.4853, 6.9814, 0, '133'],
    ['004031901', 'Piaggia (CN)', 1645, 44.0717, 7.7314, 0, '360'],
    ['004077901', 'Pian Giasset (CN)', 2150, 44.6894, 7.1286, 0, 'S2580'],
    ['004110901', 'Limone Pancani (CN)', 1885, 44.1618, 7.591, 1, 'S4613'],
  ],
  [
    ['001022903', 'Bardonecchia Pian del Sole (TO)', 1576, 45.0643, 6.7042, 1, 'S3238'],
    ['001026900', 'Colle Barant (TO)', 2294, 44.7744, 7.0606, 1, '003'],
    ['001114901', 'Rifugio Vaccarone (TO)', 2745, 45.1542, 6.9164, 1, '020'],
    ['001201902', 'Pragelato - Trampolino a Valle (TO)', 1540, 45.0089, 6.9414, 1, '095'],
    ['001259900', 'Lago Pilone (TO)', 2280, 45.0022, 6.8761, 0, '008'],
    ['001282901', 'Lago Dietro la Torre (TO)', 2360, 45.2592, 7.1642, 0, 'S4108'],
    ['001291901', 'Barcenisio (TO)', 1515, 45.1917, 6.985, 1, '258'],
    ['003067900', 'Formazza (VB)', 2453, 46.4333, 8.3583, 1, '010'],
    ['003101901', 'Larecchio (VB)', 1860, 46.2047, 8.4314, 0, '337'],
    ['004001901', 'Acceglio Collet (CN)', 1984, 44.5208, 6.9077, 0, 'S4062'],
    ['004172902', 'Colle dell\'agnello (CN)', 2685, 44.6808, 6.9786, 1, 'S4063'],
    ['004248900', 'Colle Lombarda (CN)', 2305, 44.2078, 7.1478, 1, '001'],
  ],
  [
    ['001022905', 'Bardonecchia Pranudin (TO)', 2045, 45.1063, 6.708, 1, '012'],
    ['001073900', 'Lago Agnel (TO)', 2304, 45.4678, 7.1392, 0, '237'],
    ['001074900', 'Colle Bercia (TO)', 2200, 44.9211, 6.7831, 1, '257'],
    ['001175903', 'Chateau Beaulard (TO)', 1831, 45.0262, 6.7538, 0, 'S2960'],
    ['001232901', 'Le Selle (TO)', 1980, 45.0544, 6.9172, 1, '019'],
    ['001263900', 'Sestriere (TO)', 2016, 44.9511, 6.8747, 0, '262'],
    ['001288900', 'Piamprato (TO)', 1555, 45.5569, 7.5731, 1, '239'],
    ['002149901', 'Camparient (BI)', 1515, 45.7322, 8.085, 1, '344'],
    ['003086906', 'Macugnaga Rifugio Zamboni (VB)', 2078, 45.9514, 7.9169, 0, 'S4895'],
    ['003155901', 'Alpe Veglia (VB)', 1750, 46.275, 8.1414, 0, 'S2889'],
    ['004006900', 'Argentera (CN)', 1680, 44.3953, 6.9394, 0, '298'],
    ['004053900', 'Castelmagno (CN)', 1755, 44.4, 7.1681, 0, '294'],
    ['004172900', 'Pontechianale (CN)', 1555, 44.6119, 7.0525, 0, '283'],
    ['004190900', 'Rifugio Mondovì (CN)', 1760, 44.1917, 7.7322, 1, '309'],
  ],
  [
    ['004205900', 'Pian delle Baracche (CN)', 2135, 44.5489, 7.1333, 0, '002'],
    ['004239900', 'Palanfré (CN)', 1625, 44.1933, 7.4886, 0, 'S2563'],
    ['004155904', 'Ormea - Stanti (CN)', 1928, 44.1872, 7.8544, 0, 'S9161'],
    ['004083900', 'Elva (CN)', 1770, 44.5461, 7.0892, 0, 'S2572'],
    ['004038901', 'Gardetta (CN)', 2337, 44.4092, 7.0119, 0, 'S2561'],
    ['004084900', 'Diga del Chiotas (CN)', 2020, 44.1611, 7.3342, 0, 'S2576'],
  ],
];

// Oltre 6 ore una lettura non è più "adesso".
const FRESCA_MS = 6 * 3600000;
const fresca = (ms, ora) => ora == null || ms >= ora - FRESCA_MS;

// Neve caduta nelle ultime 24 ore, stimata dalla neve al suolo (HS). Il sensore oscilla di 1-2 cm anche col sereno,
// quindi: 1) ogni lettura diventa la mediana di quelle entro un'ora e mezza; 2) un salto di oltre 15 cm tra due
// letture non è una nevicata e si toglie; 3) si sommano solo le salite di almeno 3 cm (l'assestamento non conta).
// `punti`: [{ ms: istante in millisecondi, hs: cm }]. Restituisce cm interi, oppure null se i dati non coprono
// quasi 24 ore o, dando `ora`, se l'ultima lettura è vecchia.
export function neve24(punti, ora = null) {
  const SALITA = 3, SALTO = 15;
  const v = (Array.isArray(punti) ? punti : []).filter((p) => Number.isFinite(p.ms) && Number.isFinite(p.hs)).sort((a, b) => a.ms - b.ms);
  if (v.length < 2) return null;
  const fine = v[v.length - 1].ms;
  const w = v.filter((p) => p.ms >= fine - 24 * 3600000);
  if (!fresca(fine, ora) || w.length < 2 || fine - w[0].ms < 20 * 3600000) return null;
  const lisce = w.map((p) => {
    const x = w.filter((q) => Math.abs(q.ms - p.ms) <= 1.5 * 3600000).map((q) => q.hs).sort((a, b) => a - b);
    return (x[(x.length - 1) >> 1] + x[x.length >> 1]) / 2;
  });
  let tolto = 0;
  const serie = lisce.map((h, i) => {
    if (i && h - lisce[i - 1] > SALTO) tolto += h - lisce[i - 1];
    return h - tolto;
  });
  let tot = 0, min = serie[0], max = serie[0];
  for (const h of serie) {
    if (h > max) max = h;
    else if (max - min >= SALITA ? max - h >= SALITA : h < min) { // salita finita, oppure nuovo minimo
      if (max - min >= SALITA) tot += max - min;
      min = max = h;
    }
  }
  if (max - min >= SALITA) tot += max - min;
  return Math.round(tot);
}

// Ultima misura di una stazione SLF (valori ogni 30 minuti; vento in m/s, qui in km/h).
export function slfStazione([code, nome, alt, lat, lon], righe, ora = null) {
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
    s24: neve24(righe.map((x) => ({ ms: Date.parse(x.measure_date), hs: num(x.HS) })), ora), // neve caduta nelle ultime 24 h
    rain: null,
  };
}

async function slfTutte(elenco = SLF) {
  const res = await Promise.all(
    elenco.map(async (st) => {
      try {
        const r = await fetch(`https://measurement-api.slf.ch/public/api/imis/station/${st[0]}/measurements`, { cf: { cacheTtl: 120, cacheEverything: true } });
        return r.ok ? slfStazione(st, await r.json(), Date.now()) : null;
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
export function smnStazione([code, nome, alt, lat, lon], csv, ora = null) {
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
      ora,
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
        return r.ok ? smnStazione(st, await r.text(), Date.now()) : null;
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
export function lombardiaStazioni(tutte, ora = null) {
  // Via le letture mancanti (−999, −9999).
  const righe = (Array.isArray(tutte) ? tutte : []).filter((r) => !(num(r.valore) <= -900));
  const msDi = (r) => Date.parse(`${String(r.data).slice(0, 19)}Z`) - 3600000; // ora solare UTC+1 -> UTC
  // Serie della neve al suolo per sensore (ora solare UTC+1 -> millisecondi UTC), per calcolare la neve delle ultime 24 h.
  const serie24 = {};
  for (const r of Array.isArray(righe) ? righe : []) {
    if ((r.stato && r.stato !== 'VA') || r.idoperatore != null && String(r.idoperatore) !== '1') continue;
    (serie24[r.idsensore] ||= []).push({ ms: Date.parse(`${String(r.data).slice(0, 19)}Z`) - 3600000, hs: num(r.valore) });
  }
  const last = new Map(); // "sensore/operatore" -> prima riga (la più recente)
  for (const r of Array.isArray(righe) ? righe : []) {
    if ((r.stato && r.stato !== 'VA') || !fresca(msDi(r), ora)) continue;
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
      s24: sN != null ? neve24(serie24[sN], ora) : null, // neve caduta nelle ultime 24 h (richiede lo storico delle ore precedenti)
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
    return lombardiaStazioni([...righe, ...storico.filter((x) => !visti.has(`${x.idsensore}|${x.data}|${x.idoperatore}`))], Date.now());
  } catch {
    return [];
  }
}

// ---------- Valle d'Aosta: Centro Funzionale regionale (dati ufficiali, CC BY 4.0) ----------
// Stazioni dai 1800 m in su: [numero, nome "Comune, Località", quota, lat, lon].
const VDA = [
  [1040, 'Bionaz, Place Moulin', 1979, 45.8997, 7.49137],
  [1080, 'Chamois, Lac de Lou', 2020, 45.8446, 7.62275],
  [1120, 'Champorcher, Rifugio Dondena', 2181, 45.6123, 7.55184],
  [1160, 'Cogne, Grand-Crot', 2279, 45.588, 7.36744],
  [1170, 'Courmayeur, Ferrachet', 2290, 45.8668, 7.02754],
  [1190, 'Courmayeur, Lex Blanche', 2162, 45.7664, 6.83826],
  [1200, 'Courmayeur, Mont de la Saxe', 2110, 45.817, 6.98204],
  [1220, 'Courmayeur, Pré-de-Bard', 2040, 45.8843, 7.06523],
  [1240, 'Fénis, Lavodilec', 2250, 45.6448, 7.48514],
  [1250, 'Gressan, Pila-Leissé', 2280, 45.6643, 7.30885],
  [1260, 'Gressoney-la-Trinité, Alpe Courtlys', 1992, 45.8683, 7.80761],
  [1300, 'Gressoney-Saint-Jean, Weissmatten', 2038, 45.7484, 7.82505],
  [1340, 'La Thuile, La Grande Tête', 2430, 45.6837, 6.91591],
  [1390, 'Morgex, Lavancher', 2842, 45.7952, 7.02014],
  [1400, 'Morgex, Lavancher Vento', 2876, 45.7966, 7.01884],
  [1440, 'Ollomont, By', 2017, 45.8814, 7.30066],
  [1510, 'Pré-Saint-Didier, Plan Praz', 2177, 45.7547, 6.9521],
  [1530, 'Rhêmes-Saint-Georges, Feleumaz', 2362, 45.6078, 7.12436],
  [1580, 'Saint-Pierre, Becca-France', 2300, 45.7524, 7.19682],
  [1590, 'Saint-Rhémy-en-Bosses, Crévacol', 2018, 45.8291, 7.15589],
  [1600, 'Saint-Rhémy-en-Bosses, Gran San Bernardo', 2360, 45.8695, 7.15363],
  [1610, 'Saint-Rhémy-en-Bosses, Mont-Botsalet', 2500, 45.8414, 7.14905],
  [1620, 'Valgrisenche, Menthieu', 1859, 45.6137, 7.0525],
  [1670, 'Valsavarenche, Orvieille', 2170, 45.5799, 7.19196],
  [1690, 'Valtournenche, Cime Bianche', 3100, 45.9182, 7.69146],
  [1700, 'Valtournenche, Lago Goillet', 2541, 45.9313, 7.66271],
  [1710, 'Valtournenche, Grandes Murailles', 2566, 45.9295, 7.60298],
  [1730, 'Ayas, Alpe Aventine', 2045, 45.8742, 7.71959],
  [1780, 'Gressoney-la-Trinité, Diga Gabiet', 2373, 45.8456, 7.8478],
  [2530, 'Saint-Pierre, Lago delle Rane', 2370, 45.7636, 7.19172],
  [2560, 'Gressoney-Saint-Jean, Lago di Seebna', 2270, 45.741, 7.90497],
  [3550, 'Gressoney-la-Trinité, D\'Ejola', 1837, 45.8561, 7.81496],
  [3590, 'Valtournenche, Breuil Cervinia', 1998, 45.9314, 7.62623],
];
const VDA_BASE = 'https://presidi2.regione.vda.it';
// Il sito restituisce solo "--" se le ore richieste non sono tonde.
export const oraUtc = (ms, fine = false) => `${new Date(ms).toISOString().slice(0, 13).replace('T', ' ')}:${fine ? '59:59' : '00:00'}`;

// Il sito regionale vuole un cookie di sessione e un codice scritto nella pagina di una stazione.
// I cookie si raccolgono anche durante i reindirizzamenti (fetch da solo li perderebbe).
function raccogliCookie(headers, barattolo) {
  const lista = headers.getSetCookie?.() ?? headers.getAll?.('set-cookie') ?? String(headers.get('set-cookie') || '').split(/,(?=\s*[^;,=\s]+=)/);
  for (const c of lista) {
    const coppia = String(c).split(';')[0].trim();
    const i = coppia.indexOf('=');
    if (i > 0) barattolo.set(coppia.slice(0, i), coppia.slice(i + 1));
  }
}
const intestazioneCookie = (barattolo) => [...barattolo].map(([k, v]) => `${k}=${v}`).join('; ');

export async function vdaSessione() {
  const barattolo = new Map();
  let url = `${VDA_BASE}/str_dataview_station/1730`;
  let r;
  for (let i = 0; i < 5; i++) {
    r = await fetch(url, { redirect: 'manual', headers: barattolo.size ? { cookie: intestazioneCookie(barattolo) } : {} });
    raccogliCookie(r.headers, barattolo);
    const verso = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null;
    if (!verso) break;
    url = new URL(verso, url).href;
  }
  if (!r.ok) throw new Error(`vda ${r.status}`);
  const token = /X-CSRF-Token['"]\s*,\s*['"]([^'"]+)/i.exec(await r.text())?.[1];
  if (!token) throw new Error('vda: codice non trovato');
  return { token, cookie: intestazioneCookie(barattolo) };
}

async function vdaDati(sessione, id, daMs, aMs) {
  const r = await fetch(`${VDA_BASE}/str_dataview_get_allparams_data_tbl`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded', 'x-requested-with': 'XMLHttpRequest', 'x-csrf-token': sessione.token, cookie: sessione.cookie,
      origin: VDA_BASE, referer: `${VDA_BASE}/str_dataview_station/${id}`,
    },
    body: new URLSearchParams({ id: String(id), aggr: 'hh', from: oraUtc(daMs), to: oraUtc(aMs, true) }).toString(),
  });
  const testo = await r.text();
  let json = null;
  try { json = JSON.parse(testo); } catch { /* sotto */ }
  if (!r.ok || !Array.isArray(json?.data)) throw new Error(`vda ${r.status}: risposta non valida`);
  return json;
}

// Righe orarie: [{ ms, t, hs, v (m/s), dir }]. L'ordine delle colonne cambia da stazione a stazione; "--" = manca.
// Il sensore di neve a volte salta a valori assurdi per un'ora o due (es. 440 cm con 157 veri): si scarta la lettura
// che dista più di 40 cm dalla mediana delle letture vicine (6 prima e 6 dopo).
export function senzaPicchi(righe) {
  const valide = righe.filter((r) => r.hs != null);
  const picchi = new Set(valide.filter((r, i) => {
    const vicine = valide.slice(Math.max(0, i - 6), i + 7).map((x) => x.hs).sort((a, b) => a - b);
    return Math.abs(r.hs - vicine[Math.floor(vicine.length / 2)]) > 40;
  }));
  return righe.map((r) => (picchi.has(r) ? { ...r, hs: null } : r));
}

export function vdaRighe(json) {
  const nomi = (json?.params || []).map((p) => String(p.parameter_fullname || ''));
  const col = (re) => nomi.findIndex((n) => re.test(n));
  const iT = col(/^Temperatura \[/), iS = col(/^Altezza neve/), iV = col(/^Velocità Vento/), iD = col(/^Direzione Vento/);
  const righe = (json?.data || [])
    .map((r) => {
      const g = (i) => (i < 0 ? null : num(r[`col${i}`]));
      return { ms: Date.parse(`${String(r.fulldate).replace(' ', 'T')}Z`), t: g(iT), hs: g(iS), v: g(iV), dir: g(iD) }; // ore in UTC
    })
    .filter((r) => Number.isFinite(r.ms) && (r.t != null || r.hs != null || r.v != null))
    .sort((a, b) => a.ms - b.ms);
  return senzaPicchi(righe);
}

export function vdaStazione([id, nome, alt, lat, lon], righe, ora = null) {
  const u = righe[righe.length - 1];
  if (!u) return null;
  return {
    id: `vda-${id}`,
    n: nome,
    alt,
    lat,
    lon,
    ts: new Date(u.ms).toISOString(),
    t: u.t,
    avg: u.v == null ? null : Math.round(u.v * 36) / 10,
    gust: null, // il sito regionale non dà la raffica
    gmax: null,
    dir: u.dir,
    snow: u.hs ?? righe.slice(-4).findLast((r) => r.hs != null)?.hs ?? null,
    s24: neve24(righe.map((r) => ({ ms: r.ms, hs: r.hs ?? NaN })), ora),
    rain: null,
  };
}

async function vdaTutte() {
  const sessione = await vdaSessione();
  const ora = Date.now();
  const res = [];
  // A gruppi di 6, per non pesare sul sito regionale.
  for (let i = 0; i < VDA.length; i += 6) {
    res.push(...(await Promise.all(VDA.slice(i, i + 6).map(async (st) => {
      try {
        return vdaStazione(st, vdaRighe(await vdaDati(sessione, st[0], ora - 26 * 3600000, ora)), ora);
      } catch (e) {
        console.error(e);
        return null;
      }
    }))));
  }
  const stations = res.filter(Boolean);
  return { stations, error: stations.length ? undefined : "Valle d'Aosta: nessuna lettura" };
}

// ---------- Storia di una stazione, per i grafici ----------
const GIORNI = 30;

const ARPA_FILE = 'https://www.arpa.piemonte.it/rischi_naturali/data/tr';
const ARPA_API = 'https://utility.arpa.piemonte.it/api_realtime/data_pie';

// File orario del sito Arpa (ore in UTC): [{ ms, v }] senza le letture mancanti ("M") o non valide ("A").
export function arpaSerie(testoJson, nome) {
  let dati = null;
  try { dati = JSON.parse(testoJson)?.properties?.[nome]; } catch { /* file mancante */ }
  return Object.entries(dati || {})
    .filter(([, x]) => x && x.value != null && !/^[AM]/.test(x.valid_type || ''))
    .map(([k, x]) => ({ ms: Date.parse(`${k}Z`), v: num(x.value) }))
    .filter((p) => Number.isFinite(p.ms) && p.v != null)
    .sort((a, b) => a.ms - b.ms);
}

export function arpaStazione([id, nome, alt, lat, lon], { neve, temp, vento = [], dir = [] }, ora = null) {
  const n = senzaPicchi(neve.map((p) => ({ ms: p.ms, hs: p.v })));
  const hs = n.filter((p) => p.hs != null);
  // Il file copre una settimana: se un sensore si è fermato, la sua ultima lettura non vale come "adesso".
  const ultima = (s) => (s.length && fresca(s[s.length - 1].ms, ora) ? s[s.length - 1] : undefined);
  const ms = Math.max(ultima(hs)?.ms ?? 0, ultima(temp)?.ms ?? 0);
  if (!ms) return null;
  const v = ultima(vento)?.v;
  return {
    id: `arpa-${id}`,
    n: nome,
    alt,
    lat,
    lon,
    ts: new Date(ms).toISOString(),
    t: ultima(temp)?.v ?? null,
    avg: v == null ? null : Math.round(v * 36) / 10,
    gust: null,
    gmax: null,
    dir: ultima(dir)?.v ?? null,
    snow: ultima(hs) ? Math.max(0, ultima(hs).hs) : null,
    s24: neve24(n.map((p) => ({ ms: p.ms, hs: p.hs ?? NaN })), ora),
    rain: null,
  };
}

const arpaFile = async (grandezza, id) => arpaSerie(await testo(`${ARPA_FILE}/${grandezza}/${id}.geojson`), grandezza);

async function arpaTutte(gruppo) {
  const res = await Promise.all(gruppo.map(async (st) => {
    try {
      const [neve, temp, vento, dir] = await Promise.all([
        arpaFile('nivo', st[0]), arpaFile('terma', st[0]),
        st[5] ? arpaFile('velv', st[0]) : [], st[5] ? arpaFile('dirv', st[0]) : [],
      ]);
      return arpaStazione(st, { neve, temp, vento, dir }, Date.now());
    } catch {
      return null;
    }
  }));
  return res.filter(Boolean);
}

// Precipitazione dell'ora (mm) dall'API: ultimi 3 giorni circa, con qualche ora di ritardo.
// (Il file "pluv" del sito dà solo 10 minuti per ora: sommato sarebbe molto più basso del vero.)
export function arpaPioggia(testoJson) {
  let righe = [];
  try { righe = JSON.parse(testoJson)?.data || []; } catch { /* API non disponibile */ }
  return righe.map((r) => ({ ms: Date.parse(r.date), t: null, hs: null, r: num(r.cum_rain_1h) })).filter((p) => p.r != null);
}

async function storiaArpa(st) {
  const [neve, temp, api] = await Promise.all([
    arpaFile('nivo', st[0]), arpaFile('terma', st[0]),
    testo(`${ARPA_API}?station_code=${st[6]}&page_size=200&page=1`).catch(() => ''),
  ]);
  return [
    ...senzaPicchi(neve.map((p) => ({ ms: p.ms, t: null, hs: p.v }))),
    ...temp.map((p) => ({ ms: p.ms, t: p.v, hs: null })),
    ...arpaPioggia(api),
  ];
}

// Un punto per ora: [secondi, temperatura, neve al suolo, mm di precipitazione (solo se c'è)]. `punti`: [{ ms, t, hs, r }].
export function orario(punti, ora = Date.now()) {
  const da = ora - GIORNI * 86400000;
  const h = new Map();
  for (const p of [...punti].sort((a, b) => a.ms - b.ms)) {
    if (!Number.isFinite(p.ms) || p.ms < da || p.ms > ora + 3600000) continue;
    const k = Math.floor(p.ms / 3600000);
    const x = h.get(k) || [k * 3600, null, null];
    if (p.t != null) x[1] = Math.round(p.t * 10) / 10;
    if (p.hs != null) x[2] = Math.max(0, Math.round(p.hs));
    if (p.r != null) x[3] = Math.max(0, Math.round(p.r * 10) / 10);
    h.set(k, x);
  }
  return [...h.values()].sort((a, b) => a[0] - b[0]).filter((x) => x[1] != null || x[2] != null || x[3] != null);
}

// CSV con intestazione: restituisce [{ ms, t, hs }] dalle colonne indicate.
export function csvPunti(intestazione, corpo, sep, colData, colT, colS, data) {
  const h = intestazione.trim().split(sep);
  const iD = h.indexOf(colData), iT = h.indexOf(colT), iS = h.indexOf(colS);
  const out = [];
  for (const riga of corpo.split('\n')) {
    const c = riga.trim().split(sep);
    if (c.length !== h.length) continue; // riga tagliata a metà o intestazione
    const ms = data(c[iD]);
    if (Number.isFinite(ms)) out.push({ ms, t: num(c[iT]), hs: num(c[iS]) });
  }
  return out;
}

const testo = async (url, range) => {
  const r = await fetch(url, { headers: range ? { range: `bytes=${range}` } : {}, cf: { cacheTtl: 600, cacheEverything: true } });
  return r.ok ? r.text() : '';
};

async function storiaSmn(sigla) {
  const u = `https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/${sigla}/ogd-smn_${sigla}_h_`;
  const [oggi, prima] = await Promise.all([testo(`${u}now.csv`), testo(`${u}recent.csv`, '-200000')]);
  const testa = oggi.split('\n')[0];
  if (!testa) throw new Error('storia non disponibile');
  const data = (s) => {
    const m = /^(\d\d)\.(\d\d)\.(\d{4}) (\d\d):(\d\d)$/.exec(s || '');
    return m ? Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]) : NaN;
  };
  return csvPunti(testa, `${prima}\n${oggi}`, ';', 'reference_timestamp', 'tre200h0', 'htoauths', data);
}

// SLF: l'archivio CSV arriva fino a qualche giorno fa (si legge solo la coda), le ultime 48 ore dall'API.
async function storiaSlf(code) {
  const u = `https://measurement-data.slf.ch/imis/data/by_station/${code}.csv`;
  const [testa, coda, recenti] = await Promise.all([
    testo(u, '0-600'),
    testo(u, '-300000'),
    testo(`https://measurement-api.slf.ch/public/api/imis/station/${code}/measurements`),
  ]);
  const punti = testa ? csvPunti(testa.split('\n')[0], coda, ',', 'measure_date', 'TA_30MIN_MEAN', 'HS', (s) => Date.parse(String(s).replace(' ', 'T'))) : [];
  for (const r of recenti ? JSON.parse(recenti) : []) punti.push({ ms: Date.parse(r.measure_date), t: num(r.TA_30MIN_MEAN), hs: num(r.HS) });
  return punti;
}

async function storiaLom([, , , , , sT, , , sN]) {
  const ids = [sT, sN].filter((x) => x != null);
  if (!ids.length) return [];
  const da = new Date(Date.now() - GIORNI * 86400000).toISOString().slice(0, 19);
  const where = `idsensore in(${ids.map((i) => `'${i}'`).join(',')}) AND data>'${da}' AND date_extract_mm(data)=0`; // una lettura l'ora
  const r = await testo(`${LOM_MISURE}?$where=${encodeURIComponent(where)}&$order=${encodeURIComponent('data DESC')}&$limit=5000`);
  return lombardiaPunti(r ? JSON.parse(r) : [], sT, sN);
}

export function lombardiaPunti(righe, sT, sN) {
  return righe
    .filter((r) => (!r.stato || r.stato === 'VA') && (r.idoperatore == null || String(r.idoperatore) === '1'))
    .map((r) => {
      const v = num(r.valore);
      const x = v == null || v <= -900 ? null : v;
      return { ms: Date.parse(`${String(r.data).slice(0, 19)}Z`) - 3600000, t: String(r.idsensore) === String(sT) ? x : null, hs: String(r.idsensore) === String(sN) ? x : null };
    });
}

// Ora italiana "AAAA-MM-GGThh:mm:ss" -> millisecondi UTC.
export function msRoma(s) {
  const utc = Date.parse(`${String(s).slice(0, 19)}Z`);
  if (!Number.isFinite(utc)) return NaN;
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Rome', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(utc);
  const g = (k) => +p.find((x) => x.type === k).value;
  return utc - (Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - utc);
}

// Dati Meteo Asti pubblica solo le ultime 48 ore. Il file è grande (circa 1 MB): si leggono solo le due serie che servono.
export function astiPunti(testoJson) {
  const serie = (nome) => {
    const i = testoJson.indexOf(`"${nome}":[`);
    if (i < 0) return [];
    const a = testoJson.indexOf('[', i);
    return JSON.parse(testoJson.slice(a, testoJson.indexOf(']', a) + 1));
  };
  const temp = serie('parametersGraphData'), neve = serie('snowGraphData');
  if (!temp.length && !neve.length) return [];
  const offset = temp.length || neve.length ? msRoma((temp[0] || neve[0]).timestamp) - Date.parse(`${(temp[0] || neve[0]).timestamp}Z`) : 0;
  const ms = (s) => Date.parse(`${s}Z`) + offset;
  return [
    ...temp.map((r) => ({ ms: ms(r.timestamp), t: num(r.temperature), hs: null })),
    ...neve.map((r) => ({ ms: ms(r.timestamp), t: null, hs: num(r.snowHeight) })),
  ];
}

export async function storia(id) {
  const [, tipo, resto] = /^(vda|smn|slf|lom|arpa)-(\w+)$/.exec(id) || [];
  if (tipo === 'vda' && VDA.some((s) => String(s[0]) === resto)) {
    const ora = Date.now();
    const righe = vdaRighe(await vdaDati(await vdaSessione(), resto, ora - GIORNI * 86400000, ora));
    return { source: "Centro Funzionale Regione Valle d'Aosta (CC BY 4.0)", points: orario(righe) };
  }
  if (tipo === 'smn' && SMN.some((s) => s[0] === resto)) return { source: 'MeteoSvizzera', points: orario(await storiaSmn(resto.toLowerCase())) };
  if (tipo === 'slf' && [...SLF, ...SLF2].some((s) => s[0] === resto)) return { source: 'SLF', points: orario(await storiaSlf(resto)) };
  if (tipo === 'arpa') {
    const st = ARPA.flat().find((s) => s[0] === resto);
    if (st) return { source: 'Arpa Piemonte (CC BY 4.0)', maxDays: 7, points: orario(await storiaArpa(st)) };
  }
  if (tipo === 'lom') {
    const st = LOM.find((s) => String(s[0]) === resto);
    if (st) return { source: 'ARPA Lombardia (CC BY 4.0)', points: orario(await storiaLom(st)) };
  }
  if (/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/i.test(id)) {
    const t = await testo(`https://maps.datimeteoasti.it/api/stationDataGraph/${id}`);
    return { source: 'Dati Meteo Asti (CC BY 2.5 IT)', maxDays: 2, points: orario(astiPunti(t)) };
  }
  return null;
}

export { SLF, SLF2, VDA };

// ---------- Memoria delle risposte ----------
// Due livelli: la memoria di questo server (si svuota quando Cloudflare lo spegne) e la cache di Cloudflare, dove è attiva.
// Si tengono solo le risposte riuscite, mai gli errori.
const memoria = new Map(); // chiave -> { fino: istante di scadenza, testo }
const MEMORIA_MAX = 60;

export async function ricorda(chiave, secondi, leggi, { ora = Date.now(), cache = globalThis.caches?.default } = {}) {
  const m = memoria.get(chiave);
  if (m && m.fino > ora) return { testo: m.testo, resta: Math.ceil((m.fino - ora) / 1000), da: 'memoria' };
  const url = `https://stazioni.invalid/v12/${encodeURIComponent(chiave)}`;
  const salvata = await cache?.match(url).catch(() => null);
  const fino = Number(salvata?.headers.get('x-fino'));
  if (fino > ora) {
    const testo = await salvata.text();
    metti(chiave, { fino, testo });
    return { testo, resta: Math.ceil((fino - ora) / 1000), da: 'cache' };
  }
  const dati = await leggi();
  const testo = JSON.stringify(dati);
  if (dati.error) return { testo, resta: 0, da: 'fonte' };
  metti(chiave, { fino: ora + secondi * 1000, testo });
  await cache?.put(url, new Response(testo, { headers: { 'cache-control': `public, max-age=${secondi}`, 'x-fino': String(ora + secondi * 1000) } })).catch(() => {});
  return { testo, resta: secondi, da: 'fonte' };
}
function metti(chiave, voce) {
  memoria.delete(chiave);
  memoria.set(chiave, voce);
  if (memoria.size > MEMORIA_MAX) memoria.delete(memoria.keys().next().value); // via la più vecchia
}

// Pagine delle stazioni: quanti secondi si tengono e come si leggono.
const PAGINE = {
  1: [60, async () => {
    const r = await fetch(SORGENTE, { cf: { cacheTtl: 60, cacheEverything: true }, headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error(`sorgente ${r.status}`);
    const asti = compatta(await r.json());
    const [slf, lom, smn] = await Promise.all([slfTutte(), lombardiaTutte(), smnTutte()]);
    return { source: 'Dati Meteo Asti (CC BY 2.5 IT); SLF; ARPA Lombardia (CC BY 4.0); MeteoSvizzera', stations: [...asti, ...slf, ...lom, ...smn] };
  }],
  2: [120, async () => ({ source: 'SLF; Arpa Piemonte (CC BY 4.0)', stations: (await Promise.all([slfTutte(SLF2), arpaTutte(ARPA[3])])).flat() })],
  3: [600, async () => ({ source: 'Centro Funzionale VdA (CC BY 4.0)', ...(await vdaTutte()) })],
  4: [600, async () => ({ source: 'Arpa Piemonte (CC BY 4.0)', stations: await arpaTutte(ARPA[0]) })],
  5: [600, async () => ({ source: 'Arpa Piemonte (CC BY 4.0)', stations: await arpaTutte(ARPA[1]) })],
  6: [600, async () => ({ source: 'Arpa Piemonte (CC BY 4.0)', stations: await arpaTutte(ARPA[2]) })],
};

export default {
  async fetch(req) {
    const testate = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET', 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff' };
    const errore = (status, error) => new Response(JSON.stringify({ error }), { status, headers: { ...testate, 'cache-control': 'no-store' } });
    if (req.method === 'OPTIONS') return new Response(null, { headers: testate });
    if (req.method !== 'GET') return errore(405, 'solo GET');
    try {
      const q = new URL(req.url).searchParams;
      let r;
      if (q.has('h')) {
        const id = q.get('h');
        r = await ricorda(`h:${id}`, 600, async () => ({ id, ...((await storia(id)) || { error: 'stazione sconosciuta' }) }));
        if (r.resta === 0) return errore(404, 'stazione sconosciuta');
      } else {
        const p = Object.hasOwn(PAGINE, q.get('p') || '') ? q.get('p') : '1';
        const [secondi, leggi] = PAGINE[p];
        r = await ricorda(`p:${p}`, secondi, async () => ({ updated: new Date().toISOString(), ...(await leggi()) }));
      }
      // `resta`: quanto vale ancora la risposta, così il browser non allunga la sua età. "x-da" dice da dove arriva.
      return new Response(r.testo, { headers: { ...testate, 'cache-control': r.resta ? `public, max-age=${r.resta}` : 'no-store', 'x-da': r.da, 'access-control-expose-headers': 'x-da' } });
    } catch (e) {
      console.error(e); // i dettagli restano nei log di Cloudflare
      return errore(502, 'fonte non disponibile');
    }
  },
};

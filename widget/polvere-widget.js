// Polvere: widget per Scriptable. File creato da scripts/build-widget.js, non modificarlo a mano.
// Quello che il browser ha e Scriptable no, quanto basta ai calcoli dell'app.
const fm = FileManager.local();
const dir = fm.joinPath(fm.documentsDirectory(), 'polvere-widget');
if (!fm.fileExists(dir)) fm.createDirectory(dir);
const file = (k) => fm.joinPath(dir, `${k.replace(/[^\w.-]/g, '_')}.json`);
const localStorage = {
  getItem: (k) => (fm.fileExists(file(k)) ? fm.readString(file(k)) : null),
  setItem: (k, v) => fm.writeString(file(k), String(v)),
  removeItem: (k) => { if (fm.fileExists(file(k))) fm.remove(file(k)); },
};
const setTimeout = (fn, ms) => Timer.schedule(ms, false, fn);
const clearTimeout = (t) => t?.invalidate?.();
class AbortController { constructor() { this.signal = undefined; } abort() {} }
const AbortSignal = {};
class URLSearchParams {
  constructor(obj) { this.obj = obj; }
  toString() { return Object.entries(this.obj).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&'); }
}
const fetch = async (url) => {
  const req = new Request(url);
  req.timeoutInterval = 20;
  const body = await req.loadString();
  const status = req.response?.statusCode ?? 200;
  return { ok: status >= 200 && status < 300, status, json: async () => JSON.parse(body) };
};

const ICON_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAGzElEQVR4nO1aW2wc1Rn+/3POzOyM1xdix4kSp3UICiFGJMJRCCKQNjSQUpW7uKsFIaEIglQhVRVFVKp46UNfKkVqVZGmVKmgqaKoeQCEqXIhhhCJIMUBAk6ISQyqk9pe78595py/D4spiJ3ZWXviFZK/x93/zH7fOf/1zKK1cC18l8GaTWC2mBfQbMwLaDbmBTQb+QhgiIw1Zy9y+FVE9IPQcdzZP2oGmK0ARAzDqLd32br+NVJKwDrGnHMhOGOpdo1gVgIQUSllmsa+PS8eO/jKuv41nuNyXvuZiCilrEyUyhcnfD/IS4OY3XJCxCiMTgx9CCocn5jkXJCib9shYhzFVov5+KMPdHV27Nn76sefnLGsgqpl/NWS6galM8BGmznOOQJIpYgIABAglgoRdF13Xc8w9OrntQREL/3lD/ffuRkAzo6Ob7ntoXPnP9f1RPsgCKWUpllI59OwC1VKU+WJySiKEBEACEAIzhiLoiiFfRAEPcuW3rrlByUnGpvwl/d03rz5xsj1auauKvvLl3/vuvXXSinzEoBEpJR65Gf3/fJXT3V1dYbhtAYiAGCM1WRfhaZp/704PnJutKNFW7CgoABOfXKaadq3lyBiFEWLurv+tXfX4Jt/v3XLJs92kuIKsscA58yesp9//pnfPrsNAH689Ue33/2YlAqnQzGFPRFxzm3bfvoXz73wm2c62lt2vrRv8Mgxs8Wq6eIEgIi6JhgC5wKIIDm7ZY0BxphjOwff3HvD+lWTFaUb4rqNPx0ePmuaRkogfuOXED3PE0LTNc22bavFSrEMgvCqVVd0dS14++h7PLVEZnUhRASl/vHP/ZzxrnZtYODwyNlzRiErewAgIsuyNI1LJVtbi+mWhqF/+NHwgQOD6eyh0SwURdHNP9zY1dn+2htvVSoVrZYT1wUiZllVje+c0ygiOrYDUhWKFud8BuzTkZH019FYISOi1tYiIKrpOpAjENFxXESwLDO7ZzZciWW97fkqtTe0kQDgB8G6/jVRFJ0Y+qhgFiDbBuXfA9sV2644rushZu12OGe+4z58/51H/v3yoYFXbtu62XfcjP15ngIQMQzDJ7f9fN+eP95044bA87MPCUqpe+7+ic6xzdLuumOrmq70dTHLZu7/YIy5nte3euXvf/drU4OeZd+/YdMdGeOECLgQf/rz7v61q4Ig+uvf9gjDyLg2NwFEJDgvT9nnP7+wsrf7zKcjSkkELQsLpVTBMl9/48CGTffKWP5n7IJlmRlDqOFuNAWMoecFq65cce3avtcHDpenyqKRQsEYC8MQETVNy54A8hQA1fHSD6TvG8WiEA0Xiq93hxmRmwtVQUSmWWCWKWdUKGawJGcBAKAazf+zQ30B2dP5pUDdM6kjABmTcaSkmnsRBMA440Kj1BOtI8C3K62dC832NlCUfmWSMwiAoTdVroxfNKyWFMNEAYgY+v7mJ7ZteuwRrlmQMhRdAlT9RkbuoV27D+58US8UknypdhpFxgLbXrlx4/aXd8oIZAxzHwhEwAUwATsefHx48IhRLNb0pdongIgyirovX8E52OMB1/JPVlkQunFbt9Hd23vq4AFErHkEtZmRUrplDb89WBpzLlvSEgdz60BfkgCh88kvnNPvHtUtKymUEysxMha67vL+dTc9+rDV0QmEc+pGRIjklMYP7do9cvy9mQiA6hWN78tYMo55j1/1gQhKEhdcS45gSE+jRMQ1jQnRrFpGRMjq3AAkC0BUUdS2aFFP39XCMPJnVx8YB/7oByfLY2NM05ImzAQBiErKQlv71VtuKbQUlapzQXmJwBjvWLLk+P79vl1hnNfUkJBGAVQcdyxebFhW4DrI2HRtmUsgKWVYVsfixV+cmuScN5JGqyPiVElJKXQ9vRu5dEAhlJRuaZIxlrR/CS5ExDWtPDZ25tixnr4+5AznvBAQEEkaPTlUvnCBJ092dSYyGceGZQnDyHhLkycQ4yAIXZeJtFSZ9l31nZxTKpFqUjvNmG6a6Xepad2ojGPdtFZsuN5sawNSc92PIvPK5c/ePx56HhciSUNyGlVKN81btm9f2tcnM18z5YhqGR394OTAjh1RECBjjaRRxNDzVqxfv2T1amdysllv4ZVSS69aveyaaz4+fNgoFmseQloljoMQiBhjTZgGAGD6njgOQkjeweR22jTPD504ffTo8v5+1bwgHn7nndGTQ3qhMJNuVEnJOF/Y28t1HYjmvJ3GOAwvjowopVJ8OLUOIAJRHAS5v8vICEQUhlGlkWSTOisSAYBmmrkzyw5SKr2G1h92m9UIZcT8P7aajXkBzca8gGbjOy/gf8UFM7p6ItvJAAAAAElFTkSuQmCC';
const P = {};
// ----- js/snow.js -----
(() => {
// Calcoli puri sulla risposta Open-Meteo: nessun accesso a rete o DOM,
// così si possono provare con `node --test`.

const MODELS = [
  { id: 'ecmwf_ifs025', label: 'ECMWF' },
  { id: 'icon_seamless', label: 'ICON' },
  { id: 'gfs_seamless', label: 'GFS' },
  { id: 'meteofrance_seamless', label: 'Météo-France' },
  { id: 'meteoswiss_icon_ch2', label: 'MeteoSwiss CH2' },
  { id: 'italia_meteo_arpae_icon_2i', label: 'ICON-2I' },
];

const HOURLY_VARS = [
  'temperature_2m',
  'precipitation',
  'freezing_level_height',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_speed_750hPa',
  'wind_direction_750hPa',
  'wind_speed_700hPa',
  'wind_direction_700hPa',
  'wind_speed_600hPa',
  'wind_direction_600hPa',
  'cloud_cover',
  'wind_gusts_10m',
];

// Vento alla quota del posto. I modelli danno il vento vicino al suolo (10 m) e a livelli fissi
// in quota (700 hPa ≈ 3000 m, 600 hPa ≈ 4200 m). Fino a 1500 m si usa il vento al suolo,
// sopra si passa gradualmente a quello dei livelli in quota (interpolazione sulla quota).
const WIND_LEVELS = [
  { key: '10m', h: 1500 },
  { key: '750hPa', h: 2500 },
  { key: '700hPa', h: 3000 },
  { key: '600hPa', h: 4200 },
];

/**
 * Serie orarie { speed, dir } del vento alla quota `elev` per il modello `id`.
 * Ora per ora si usano solo i livelli che hanno davvero un valore: Open-Meteo restituisce anche
 * i livelli che un modello non ha (750 hPa per ECMWF, ICON…), ma pieni di null.
 */
function windAt(h, id, elev) {
  const levels = WIND_LEVELS.map((l) => ({ h: l.h, sp: h[`wind_speed_${l.key}_${id}`] || [], dr: h[`wind_direction_${l.key}_${id}`] || [] }));
  const n = h.time.length;
  const speed = new Array(n);
  const dir = new Array(n);
  for (let i = 0; i < n; i++) {
    let lo = null; // il livello con un valore subito sotto la quota
    let hi = null; // e quello subito sopra
    for (const l of levels) {
      if (l.sp[i] == null) continue;
      if (l.h <= elev) lo = l;
      else if (!hi) hi = l;
    }
    lo ??= hi;
    hi ??= lo;
    if (!lo) {
      speed[i] = null;
      dir[i] = null;
      continue;
    }
    const f = hi === lo ? 0 : (elev - lo.h) / (hi.h - lo.h);
    speed[i] = lo.sp[i] + (hi.sp[i] - lo.sp[i]) * f;
    dir[i] = (f < 0.5 ? lo.dr[i] ?? hi.dr[i] : hi.dr[i] ?? lo.dr[i]) ?? null;
  }
  return { speed, dir };
}

// Vento in cresta da cui la neve soffice inizia a essere spostata (valore indicativo, km/h).
const TRANSPORT_WIND_KMH = 25;

// Un modello "copre" un giorno se ha almeno 20 ore valide di precipitazione.
const MIN_HOURS_PER_DAY = 20;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/**
 * Rapporto neve/acqua in funzione della temperatura alla quota:
 * circa 8:1 vicino a 0 °C, fino a 12:1 sotto −8 °C (più vicino ai valori di Open-Meteo:
 * con 10-15:1 i centimetri risultavano 1,4-2 volte più alti).
 */
function snowRatio(tempC) {
  if (tempC == null) return 8;
  return 8 + (clamp(-tempC, 0, 8) * 4) / 8;
}

// Le raffiche dei modelli sono solo a 10 m dal suolo: sopra 1500 m si stimano dal vento
// medio alla quota (raffica ≈ vento × 1,5), tenendo comunque la raffica a 10 m se è più alta.
// Giorni mostrati nei grafici del posto (oltre i 7 restano pochi modelli e poca affidabilità).
const CHART_DAYS = 7;
const GUST_FACTOR = 1.5;
function gustAt(wg, ws, elev) {
  if (elev <= WIND_LEVELS[0].h) return wg;
  return wg.map((g, i) => {
    const e = ws?.[i] != null ? ws[i] * GUST_FACTOR : null;
    return g == null ? e : e == null ? g : Math.max(g, e);
  });
}

/**
 * Frazione della precipitazione che cade come neve alla quota `elev`.
 * Se il modello dà lo zero termico: limite neve ≈ zero termico − 300 m,
 * con una transizione di 300 m. Altrimenti (ECMWF, Météo-France) si usa
 * la temperatura alla quota: neve sotto +0.5 °C, pioggia sopra +2.5 °C.
 */
function snowFraction(elev, tempC, freezingLevel) {
  if (freezingLevel != null) {
    const snowLine = freezingLevel - 300;
    return clamp((elev - (snowLine - 150)) / 300, 0, 1);
  }
  if (tempC == null) return 0;
  return clamp((2.5 - tempC) / 2, 0, 1);
}

/** Neve stimata (cm) per un'ora. */
function hourlySnowCm(elev, precipMm, tempC, freezingLevel) {
  if (precipMm == null || precipMm <= 0) return 0;
  const frac = snowFraction(elev, tempC, freezingLevel);
  return (precipMm * frac * snowRatio(tempC)) / 10;
}

function median(values) {
  const v = values.filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/**
 * Riassume per giorno e per modello un punto della risposta Open-Meteo
 * (un oggetto con `hourly` e chiavi con suffisso del modello).
 * Restituisce { days: [{ date, models: {id: {...}}, snow: {min,max,median,n}, ... }] }
 */
function summarizePoint(point, elev, models = MODELS, ridgeElev = elev) {
  const h = point.hourly;
  const times = h.time;
  const dayIndex = new Map();
  times.forEach((t, i) => {
    const d = t.slice(0, 10);
    if (!dayIndex.has(d)) dayIndex.set(d, []);
    dayIndex.get(d).push(i);
  });

  const days = [];
  for (const [date, idxs] of dayIndex) {
    const perModel = {};
    for (const m of models) {
      const get = (v) => h[`${v}_${m.id}`];
      const pr = get('precipitation');
      if (!pr) continue;
      const valid = idxs.filter((i) => pr[i] != null);
      if (valid.length < MIN_HOURS_PER_DAY) continue;
      const t = get('temperature_2m') || [];
      const fl = get('freezing_level_height') || [];
      // Vento alla quota del posto (meteo, polvere) e alla quota della cima (accumuli in cresta).
      const { speed: ws, dir: wd } = windAt(h, m.id, elev);
      const { speed: rs, dir: rd } = ridgeElev === elev ? { speed: ws, dir: wd } : windAt(h, m.id, ridgeElev);
      const cc = get('cloud_cover') || [];
      const wg = gustAt(get('wind_gusts_10m') || [], ws, elev);
      let gustMax = null;
      let snow = 0;
      let precip = 0;
      let flMax = null;
      let windMax = null;
      let windDir = null;
      let ridgeWindMax = null;
      let rain = 0;
      let tx = 0;
      let ty = 0;
      let transportHours = 0;
      let tNightMin = null;
      let snowTemp = 0;
      let snowW = 0;
      const clouds = [];
      const nightClouds = [];
      for (const i of valid) {
        const hour = Number(times[i].slice(11, 13));
        precip += pr[i];
        const hs = hourlySnowCm(elev, pr[i], t[i], fl[i]);
        snow += hs;
        if (hs > 0 && t[i] != null) {
          snowTemp += hs * t[i];
          snowW += hs;
        }
        if (pr[i] > 0) rain += pr[i] * (1 - snowFraction(elev, t[i], fl[i]));
        // Direzione del vento che sposta la neve (in cresta): media vettoriale pesata sulle ore con vento ≥ soglia.
        if (rs[i] != null && rd[i] != null && rs[i] >= TRANSPORT_WIND_KMH) {
          const rad = (rd[i] * Math.PI) / 180;
          tx += rs[i] * Math.sin(rad);
          ty += rs[i] * Math.cos(rad);
          transportHours++;
        }
        if (rs[i] != null && (ridgeWindMax == null || rs[i] > ridgeWindMax)) ridgeWindMax = rs[i];
        // Notte (0-6): rigelo della neve.
        if (hour <= 6) {
          if (t[i] != null) tNightMin = tNightMin == null ? t[i] : Math.min(tNightMin, t[i]);
          if (cc[i] != null) nightClouds.push(cc[i]);
        }
        if (wg[i] != null) gustMax = gustMax == null ? wg[i] : Math.max(gustMax, wg[i]);
        if (fl[i] != null) flMax = flMax == null ? fl[i] : Math.max(flMax, fl[i]);
        if (ws[i] != null && (windMax == null || ws[i] > windMax)) {
          windMax = ws[i];
          windDir = wd[i] ?? null;
        }
        // Nuvolosità solo nelle ore diurne (8-17).
        if (cc[i] != null && hour >= 8 && hour <= 17) clouds.push(cc[i]);
      }
      const tvals = valid.map((i) => t[i]).filter((x) => x != null);
      perModel[m.id] = {
        snow,
        precip,
        freezingMax: flMax,
        windMax,
        windDir,
        ridgeWindMax,
        cloud: clouds.length ? clouds.reduce((a, b) => a + b, 0) / clouds.length : null,
        tMin: tvals.length ? Math.min(...tvals) : null,
        tMax: tvals.length ? Math.max(...tvals) : null,
        rain,
        gustMax,
        transportHours,
        transportDir: transportHours ? (((Math.atan2(tx, ty) * 180) / Math.PI) + 360) % 360 : null,
        tNightMin,
        tSnow: snowW ? snowTemp / snowW : null, // temperatura media mentre nevica
        nightCloud: nightClouds.length ? nightClouds.reduce((a, b) => a + b, 0) / nightClouds.length : null,
      };
    }
    const vals = Object.values(perModel);
    const snows = vals.map((x) => x.snow);
    // Il vento del giorno è quello del modello "mediano" per velocità.
    const winds = vals.filter((x) => x.windMax != null).sort((a, b) => a.windMax - b.windMax);
    const midWind = winds.length ? winds[Math.floor((winds.length - 1) / 2)] : null;
    days.push({
      date,
      models: perModel,
      nModels: vals.length,
      snow: vals.length
        ? { min: Math.min(...snows), max: Math.max(...snows), median: median(snows) }
        : null,
      freezingMax: median(vals.map((x) => x.freezingMax)),
      freezingModels: vals.filter((x) => x.freezingMax != null).length,
      wind: midWind ? { speed: midWind.windMax, dir: midWind.windDir } : null,
      cloud: median(vals.map((x) => x.cloud)),
      tMin: median(vals.map((x) => x.tMin)),
      tMax: median(vals.map((x) => x.tMax)),
      rain: median(vals.map((x) => x.rain)),
      gustMax: median(vals.map((x) => x.gustMax)),
    });
  }
  return { days, total: totalRange(days, models) };
}

/**
 * Totale del periodo come intervallo tra i modelli che coprono tutti i giorni
 * (i modelli ad alta risoluzione coprono meno giorni e sottostimerebbero).
 */
function totalRange(days, models = MODELS) {
  const full = models.filter((m) => days.length && days.every((d) => d.models[m.id]));
  if (!full.length) return null;
  const sums = full.map((m) => days.reduce((s, d) => s + d.models[m.id].snow, 0));
  // Valore centrale: somma, giorno per giorno, della mediana dei modelli che coprono quel giorno
  // (con 2 soli modelli sull'intero periodo la loro media non basta e un giorno solo può pesare troppo).
  const perDay = days.reduce((s, d) => s + (median(Object.values(d.models).map((x) => x.snow)) ?? 0), 0);
  return { min: Math.min(...sums), max: Math.max(...sums), median: perDay, models: full.map((m) => m.id), few: full.length < 3 };
}

/** Arrotondamento leggibile per i cm di neve. */
function roundCm(x) {
  if (x == null) return null;
  if (x < 0.5) return 0;
  if (x < 10) return Math.round(x);
  return Math.round(x / 5) * 5 || Math.round(x);
}

/** Testo "a–b" in cm, oppure "0". */
function rangeText(r) {
  if (!r) return 'n.d.';
  const a = roundCm(r.min);
  const b = roundCm(r.max);
  if (b === 0) return '0';
  if (a === b) return `${a}`;
  return `${a}–${b}`;
}

const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
/** Direzione di provenienza del vento in punti cardinali italiani. */
function compass(deg) {
  if (deg == null) return '';
  return DIRS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

// ---------- valori orari ----------

/** Indice dell'ora corrente (ora italiana) nella lista `time` di Open-Meteo, o -1. */
function hourIndex(times, now = new Date()) {
  const fmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit' });
  const key = fmt.format(now).replace(' ', 'T').slice(0, 13); // "YYYY-MM-DDTHH"
  return times.findIndex((t) => t.slice(0, 13) === key);
}

/**
 * Condizioni dell'ora corrente (mediana tra i modelli) e neve stimata nelle ultime 24 ore.
 * Restituisce { now: {temp, cloud, wind, windDir, gust, precip, snowing}, last24 } oppure null.
 */
function pointNow(point, elev, models = MODELS, now = new Date()) {
  const h = point.hourly;
  const i = hourIndex(h.time, now);
  if (i < 0) return null;
  const at = (v) => median(models.map((m) => h[`${v}_${m.id}`]?.[i] ?? null));
  const winds = models.map((m) => windAt(h, m.id, elev));
  const dirs = winds.map((w) => w.dir[i]).filter((x) => x != null);
  let x = 0;
  let y = 0;
  for (const d of dirs) {
    x += Math.sin((d * Math.PI) / 180);
    y += Math.cos((d * Math.PI) / 180);
  }
  const last = models
    .map((m) => {
      const pr = h[`precipitation_${m.id}`];
      if (!pr) return null;
      let sum = 0;
      let n = 0;
      for (let k = Math.max(0, i - 24); k < i; k++) {
        if (pr[k] == null) continue;
        n++;
        sum += hourlySnowCm(elev, pr[k], h[`temperature_2m_${m.id}`]?.[k], h[`freezing_level_height_${m.id}`]?.[k]);
      }
      return n >= 12 ? sum : null;
    })
    .filter((v) => v != null);
  const temp = at('temperature_2m');
  const precip = at('precipitation');
  return {
    now: {
      temp,
      cloud: at('cloud_cover'),
      wind: median(winds.map((w) => w.speed[i] ?? null)),
      windDir: dirs.length ? (((Math.atan2(x, y) * 180) / Math.PI) + 360) % 360 : null,
      gust: elev > WIND_LEVELS[0].h ? median(models.map((m, k) => gustAt(h[`wind_gusts_10m_${m.id}`] || [], winds[k].speed, elev)[i] ?? null)) : at('wind_gusts_10m'),
      precip,
      snowing: precip > 0.1 && snowFraction(elev, temp, at('freezing_level_height')) > 0.5,
    },
    last24: last.length ? median(last) : null,
    // Il modello più nevoso: se anche lui dà zero, un rialzo misurato dalla stazione non è neve caduta.
    last24Max: last.length ? Math.max(...last) : null,
  };
}

/**
 * Neve cumulata del grafico: dentro ogni giorno la mediana del cumulato dei modelli che coprono quel giorno,
 * poi si riparte dal totale raggiunto. Così a fine giornata coincide con i centimetri della scheda.
 * (La somma delle mediane ogni 3 ore dava meno: se i modelli mettono la stessa neve in ore diverse, si perde.)
 */
function dailyCumulative(times, perModel) {
  const out = [];
  let base = 0;
  for (let a = 0; a < times.length; ) {
    let b = a;
    while (b < times.length && times[b].slice(0, 10) === times[a].slice(0, 10)) b++;
    // Come nella scheda: conta un modello che copre quasi tutto il giorno (qui la parte mostrata).
    const need = ((b - a) * MIN_HOURS_PER_DAY) / 24;
    const full = perModel.map((s) => s.slice(a, b)).filter((s) => s.filter((x) => x != null).length >= need);
    const cum = full.map((s) => {
      let c = 0;
      return s.map((x) => (c += x ?? 0));
    });
    for (let k = 0; k < b - a; k++) out.push(base + (median(cum.map((c) => c[k])) ?? 0));
    base = out[out.length - 1];
    a = b;
  }
  return out;
}

/**
 * Serie per i grafici del dettaglio, a passi di `step` ore, dall'ora corrente in avanti.
 * Per ogni modello: neve cumulata, quota neve, temperatura, vento alla quota, raffiche, nuvolosità,
 * precipitazione (con la parte nevosa). Più la mediana tra i modelli.
 */
function chartSeries(point, elev, models = MODELS, { step = 3, now = new Date() } = {}) {
  const h = point.hourly;
  let start = hourIndex(h.time, now);
  if (start < 0) start = 0;
  // Allinea all'inizio del passo (00, 03, 06…) così le righe dei giorni cadono sulla mezzanotte.
  start = Math.max(0, start - (Number(h.time[start].slice(11, 13)) % step));
  // Oggi più i giorni interi successivi: un ultimo giorno a metà darebbe un totale diverso dalla scheda.
  const end = Math.min(h.time.length, start - Number(h.time[start].slice(11, 13)) + CHART_DAYS * 24);
  const times = [];
  for (let i = start; i < end; i += step) times.push(h.time[i]);
  const vars = ['snowTotal', 'snowLine', 'temp', 'wind', 'gust', 'cloud'];
  const byModel = {};
  for (const m of models) {
    const g = (v) => h[`${v}_${m.id}`] || [];
    const pr = g('precipitation');
    if (!pr.length) continue;
    const t = g('temperature_2m');
    const fl = g('freezing_level_height');
    const ws = windAt(h, m.id, elev).speed;
    const wg = gustAt(g('wind_gusts_10m'), ws, elev);
    const cc = g('cloud_cover');
    const out = { snowTotal: [], snowLine: [], temp: [], wind: [], gust: [], cloud: [], snow: [], rain: [] };
    let cum = 0;
    let alive = true;
    for (let i = start; i < end; i += step) {
      let sn = 0;
      let rn = 0;
      let valid = 0;
      for (let k = i; k < Math.min(i + step, h.time.length); k++) {
        if (pr[k] == null) continue;
        valid++;
        const s = hourlySnowCm(elev, pr[k], t[k], fl[k]);
        sn += s;
        rn += pr[k] * (1 - snowFraction(elev, t[k], fl[k]));
      }
      if (!valid) alive = false;
      cum += sn;
      const mean = (arr) => {
        const v = [];
        for (let k = i; k < Math.min(i + step, h.time.length); k++) if (arr[k] != null) v.push(arr[k]);
        return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
      };
      const maxOf = (arr) => {
        let mx = null;
        for (let k = i; k < Math.min(i + step, h.time.length); k++) if (arr[k] != null) mx = mx == null ? arr[k] : Math.max(mx, arr[k]);
        return mx;
      };
      out.snowTotal.push(alive ? cum : null);
      out.snow.push(valid ? sn : null);
      out.rain.push(valid ? rn : null);
      const f = mean(fl);
      out.snowLine.push(f != null ? Math.max(0, f - 300) : null);
      out.temp.push(mean(t));
      out.wind.push(maxOf(ws));
      out.gust.push(maxOf(wg));
      out.cloud.push(mean(cc));
    }
    byModel[m.id] = out;
  }
  const ids = Object.keys(byModel);
  const med = {};
  for (const v of [...vars, 'snow', 'rain']) {
    med[v] = times.map((_, j) => median(ids.map((id) => byModel[id][v][j])));
  }
  med.snowTotal = dailyCumulative(times, ids.map((id) => byModel[id].snow));
  // Quanti modelli hanno il dato in ogni passo: con meno di 3 la linea mediana è incerta (tratteggiata).
  med.nModels = times.map((_, j) => ids.filter((id) => byModel[id].snow[j] != null).length);
  // Direzione del vento mediana (media circolare) per le frecce.
  const dirs = models.map((m) => windAt(h, m.id, elev).dir);
  med.windDir = times.map((_, j) => {
    let x = 0;
    let y = 0;
    let n = 0;
    for (const dm of dirs) {
      const d = dm[start + j * step];
      if (d == null) continue;
      x += Math.sin((d * Math.PI) / 180);
      y += Math.cos((d * Math.PI) / 180);
      n++;
    }
    return n ? (((Math.atan2(x, y) * 180) / Math.PI) + 360) % 360 : null;
  });
  return { times, step, byModel, median: med };
}

Object.assign(P, { MODELS, HOURLY_VARS, WIND_LEVELS, windAt, TRANSPORT_WIND_KMH, snowRatio, CHART_DAYS, GUST_FACTOR, gustAt, snowFraction, hourlySnowCm, median, summarizePoint, totalRange, roundCm, rangeText, compass, hourIndex, pointNow, dailyCumulative, chartSeries });
})();
// ----- js/clouds.js -----
(() => {
// Strati di nuvole sopra il posto, stimati dall'umidità ai livelli di pressione dei modelli.
// Non è una misura della base o della cima: i livelli sono a 500-1000 m uno dall'altro, quindi
// il risultato dice "dove l'aria è satura" con quella risoluzione. Calcoli puri: niente rete né DOM.

const CLOUD_LEVELS = [925, 850, 800, 700, 600, 500];
// Umidità (rispetto all'acqua) sotto cui lo strato è sereno e sopra cui è nuvola piena.
const RH_CLEAR = 80;
const RH_CLOUD = 95;

/** Quanta nuvola in uno strato (0-1) dall'umidità relativa. */
function cloudFraction(rh) {
  if (rh == null) return null;
  return Math.max(0, Math.min(1, (rh - RH_CLEAR) / (RH_CLOUD - RH_CLEAR)));
}

/** Variabili orarie da chiedere a Open-Meteo. */
function cloudVars(levels = CLOUD_LEVELS) {
  return levels.flatMap((p) => [`relative_humidity_${p}hPa`, `geopotential_height_${p}hPa`]);
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/**
 * Griglia a passi di 3 ore: per ogni passo gli strati { z: quota m, f: nuvola 0-1 } dal basso,
 * come media tra i modelli che hanno il dato. `h` è `hourly` di Open-Meteo con chiavi `_<id>`.
 * Restituisce { times: [...], layers: [[{z,f}...]...] }.
 */
function cloudGrid(h, modelIds, levels = CLOUD_LEVELS) {
  const out = { times: [], layers: [] };
  if (!h?.time) return out;
  h.time.forEach((t, i) => {
    if (Number(t.slice(11, 13)) % 3 !== 0) return;
    const layers = [];
    for (const p of levels) {
      const zs = [];
      const fs = [];
      for (const id of modelIds) {
        const z = h[`geopotential_height_${p}hPa_${id}`]?.[i];
        const f = cloudFraction(h[`relative_humidity_${p}hPa_${id}`]?.[i]);
        if (z == null || f == null) continue;
        zs.push(z);
        fs.push(f);
      }
      if (fs.length) layers.push({ z: Math.round(mean(zs)), f: Math.round(mean(fs) * 100) / 100, n: fs.length });
    }
    out.times.push(t);
    out.layers.push(layers.sort((a, b) => a.z - b.z));
  });
  return out;
}

/**
 * Celle del grafico per un passo: ogni livello occupa lo spazio fino a metà strada dai vicini.
 * Restituisce [{ from, to, f }] in metri.
 */
function cloudCells(layers) {
  return layers.map((l, i) => {
    const below = i > 0 ? layers[i - 1].z : l.z - (layers[1] ? (layers[1].z - l.z) : 500);
    const above = i < layers.length - 1 ? layers[i + 1].z : l.z + (i > 0 ? l.z - layers[i - 1].z : 500);
    return { from: (below + l.z) / 2, to: (l.z + above) / 2, f: l.f };
  });
}

/** Fascia di nuvola più vicina alla quota `elev` in un passo: { base, top } o null se il cielo è libero. */
function cloudNear(layers, elev, min = 0.5) {
  const cells = cloudCells(layers).filter((c) => c.f >= min);
  if (!cells.length) return null;
  const merged = [];
  for (const c of cells) {
    const last = merged[merged.length - 1];
    if (last && c.from <= last.top + 1) last.top = c.to;
    else merged.push({ base: c.from, top: c.to });
  }
  const dist = (m) => (elev >= m.base && elev <= m.top ? 0 : Math.min(Math.abs(elev - m.base), Math.abs(elev - m.top)));
  return merged.sort((a, b) => dist(a) - dist(b))[0];
}

/** Nuvola (0-1) a quota `z`: interpolata tra i livelli; null fuori dai livelli disponibili. */
function fractionAt(layers, z) {
  if (!layers.length || z < layers[0].z || z > layers[layers.length - 1].z) return null;
  const j = layers.findIndex((l) => l.z >= z);
  if (j <= 0) return layers[0].f;
  const a = layers[j - 1];
  const b = layers[j];
  return a.f + ((b.f - a.f) * (z - a.z)) / (b.z - a.z || 1);
}

const ZONE_AT = 150; // m intorno alla quota del posto: "alla tua quota"
const ZONE_REACH = 1500; // m sopra e sotto considerati

/**
 * Dove sono le nuvole rispetto al posto: { above, at, below } con la nuvola massima (0-1)
 * sopra, alla quota e sotto. null se il passo non ha dati.
 */
function cloudZones(layers, elev) {
  if (!layers?.length) return null;
  const maxIn = (from, to) => {
    let m = 0;
    let seen = false;
    for (let z = from; z <= to; z += 50) {
      const f = fractionAt(layers, z);
      if (f == null) continue;
      seen = true;
      m = Math.max(m, f);
    }
    return seen ? m : null;
  };
  return {
    above: maxIn(elev + ZONE_AT, elev + ZONE_REACH),
    at: maxIn(elev - ZONE_AT, elev + ZONE_AT),
    below: maxIn(Math.max(0, elev - ZONE_REACH), elev - ZONE_AT),
  };
}

/** Frase per un passo: dentro, sopra, sotto le nuvole o cielo libero. */
function cloudVerdict(z, min = 0.5) {
  if (!z) return null;
  if ((z.at ?? 0) >= min) return 'dentro';
  const above = (z.above ?? 0) >= min;
  const below = (z.below ?? 0) >= min;
  if (above && below) return 'in mezzo';
  if (below) return 'sopra';
  if (above) return 'sotto';
  return 'libero';
}

/** Corridoi di nuvola di un passo: [{ base, top, f }] in metri (passo 50 m); f = quanto è fitta (0-1, media). */
function cloudSegments(layers, min = 0.25) {
  if (!layers?.length) return [];
  const out = [];
  let cur = null;
  for (let z = layers[0].z; z <= layers[layers.length - 1].z; z += 50) {
    const f = fractionAt(layers, z);
    if (f != null && f >= min) {
      if (!cur) out.push((cur = { base: z, top: z, sum: 0, n: 0 }));
      cur.top = z;
      cur.sum += f;
      cur.n++;
    } else cur = null;
  }
  return out.map((c) => ({ base: c.base, top: c.top, f: c.sum / c.n }));
}

/** Parola per quanto è fitta una nuvola. */
const density = (f) => (f >= 0.85 ? 'fitta' : f >= 0.6 ? 'media' : 'rada');

Object.assign(P, { CLOUD_LEVELS, RH_CLEAR, RH_CLOUD, cloudFraction, cloudVars, cloudGrid, cloudCells, cloudNear, fractionAt, ZONE_AT, ZONE_REACH, cloudZones, cloudVerdict, cloudSegments, density });
})();
// ----- js/forecast.js -----
(() => {
// Scarica le previsioni Open-Meteo per tutti i posti con UNA sola chiamata (Open-Meteo accetta
// liste di coordinate). Per l'elenco basta una quota per posto (metà, o quella unica):
// valle e cima si scaricano solo quando si apre il posto (loadDetail), così i dati sono un terzo.
const { MODELS, HOURLY_VARS, summarizePoint, totalRange, pointNow, chartSeries } = P;
const { cloudGrid, cloudVars, CLOUD_LEVELS } = P;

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
const FORECAST_DAYS = 10; // panoramica: prossimi 1-5 e 6-10 giorni
const DETAIL_DAYS = 10; // dettaglio del posto: grafici a 10 giorni (più in là la previsione non serve)
// Giorni passati scaricati insieme alla previsione: servono alle regole dei prossimi 3 giorni
// (neve fresca degli ultimi 3 giorni, giorni secchi prima della nevicata, neve soffice degli ultimi 7).
const PAST_DAYS = 8;

/** Quota usata nell'elenco Località: metà, o l'unica quota dei posti "casa". */
const overviewBand = (place) => (place.single ? 'valle' : 'meta');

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

function buildUrl(points, days = FORECAST_DAYS, vars = HOURLY_VARS, pastDays = PAST_DAYS) {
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
async function loadForecast(places, { force = false } = {}) {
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
function cachedForecast(places) {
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

const ADVICE_KEY = 'mm.advice.v3';
try {
  localStorage.removeItem('mm.advice.v2'); // solo 2 giorni passati
  localStorage.removeItem('mm.advice.v1'); // copia unica per tutti i posti
} catch {
  /* ignorato */
}
const ADVICE_MAX_AGE_MS = 3 * 60 * 60 * 1000; // tre ore: i posti sono tanti, si scarica di rado
const ADVICE_DAYS = 5;
// Gli stessi giorni passati della pagina del posto: con meno, Dove non vedeva gli accumuli
// su neve caduta qualche giorno prima e i due giudizi non coincidevano.
const ADVICE_PAST = PAST_DAYS;
const ADVICE_CHUNK = 12; // posti per richiesta (indirizzo corto, risposta non enorme)
const ADVICE_TRIES = 3; // tentativi per ogni pezzo, con attesa crescente tra l'uno e l'altro
const ADVICE_WAIT_MS = [2500, 7000];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Chiave di un punto del consiglio: dalle coordinate, non dall'id (un pallino aperto cambia id ma non punto).
const advKey = (p) => `${p.lat},${p.lon},${p.band},${p.elev},${p.ridge}`;

// Due decimali bastano: i posti sono tanti e lo spazio del browser è poco.
const rounded = (d) => JSON.parse(JSON.stringify(d, (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));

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
async function loadAdviceForecast(places, { force = false } = {}) {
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
        if (d) saved[advKey(p)] = { at, d: rounded(d) };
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
try {
  localStorage.removeItem('mm.slr.v1'); // rapporto neve/acqua dai profili in quota, non più usato
} catch {
  /* ignorato */
}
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
function cachedBand(place, band) {
  const key = pointKey({ placeId: place.id, band, elev: place.elevations[band], ridge: ridgeOf(place) });
  const e = readBands().find((x) => x.key === key);
  return e ? { fetchedAt: e.fetchedAt, summary: splitPast(e.data) } : null;
}

/**
 * Serie orarie per i grafici del posto alla quota scelta (cache di un'ora, solo l'ultimo posto).
 * Se la quota non è quella dell'elenco (valle o cima) scarica anche i giorni passati e
 * restituisce `summary`, il riassunto per giorno che l'elenco ha solo per la quota di metà.
 */
async function loadDetail(place, band, { force = false } = {}) {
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

// ---------- strati di nuvole (quota delle nuvole sopra il posto) ----------

const CLOUD_KEY = 'mm.clouds.v1';
// MeteoSwiss CH2 non dà i livelli in quota, quindi resta fuori.
const CLOUD_MODELS = MODELS.filter((m) => m.id !== 'meteoswiss_icon_ch2').map((m) => m.id);

function cloudUrl(point, levels) {
  const q = new URLSearchParams({
    latitude: String(point.lat),
    longitude: String(point.lon),
    elevation: String(point.elev),
    hourly: cloudVars(levels).join(','),
    models: CLOUD_MODELS.join(','),
    forecast_days: String(DETAIL_DAYS),
    timezone: 'Europe/Rome',
  });
  return `${API}?${q}`;
}

/** { times, layers } a passi di 3 ore per il posto alla quota scelta (cache di un'ora); {times:[],layers:[]} se non c'è. */
async function loadClouds(place, band, { force = false } = {}) {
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
      const data = cloudGrid((Array.isArray(raw) ? raw[0] : raw)?.hourly, CLOUD_MODELS, levels);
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

Object.assign(P, { FORECAST_DAYS, DETAIL_DAYS, PAST_DAYS, overviewBand, buildUrl, loadForecast, cachedForecast, loadAdviceForecast, cachedBand, loadDetail, loadClouds });
})();
// ----- js/avalanche.js -----
(() => {
// Grado di pericolo valanghe ufficiale per micro-zona, dai bollettini EAWS.
//
// Fonte unica e aperta (CC BY 4.0) per AINEVA (Valle d'Aosta, Piemonte, Lombardia),
// SLF (Svizzera) e gli altri servizi europei:
//   https://static.avalanche.report/eaws_bulletins/eaws_bulletins/<giorno>/<giorno>-<regione>.it.json
// Confini delle micro-zone (per i posti senza zona fissa):
//   https://regions.avalanches.org/micro-regions/<regione>_micro-regions.geojson.json
//
// Qui si leggono solo i valori ufficiali: grado, quota limite, mattino/pomeriggio,
// problemi valanghivi. Nessuna interpretazione.

const BULLETIN_BASE = 'https://static.avalanche.report/eaws_bulletins/eaws_bulletins';
const REGIONS_BASE = 'https://regions.avalanches.org';
const CACHE_KEY = 'mm.avalanche.v2';
const ZONE_CACHE_KEY = 'mm.avalanche-zones.v1';
const MAX_AGE_MS = 30 * 60 * 1000; // i bollettini escono verso le 17 e (SLF) alle 8

// Scala europea a 5 gradi, nomi ufficiali italiani.
const DANGER = {
  low: { level: 1, label: 'Debole' },
  moderate: { level: 2, label: 'Moderato' },
  considerable: { level: 3, label: 'Marcato' },
  high: { level: 4, label: 'Forte' },
  very_high: { level: 5, label: 'Molto forte' },
  no_snow: { level: 0, label: 'Senza neve' },
  no_rating: { level: null, label: 'Non valutato' },
};

// Tipi di problema valanghivo EAWS, nomi ufficiali italiani.
const PROBLEMS = {
  new_snow: 'Neve fresca',
  wind_slab: 'Neve ventata',
  persistent_weak_layers: 'Strati deboli persistenti',
  wet_snow: 'Neve bagnata',
  gliding_snow: 'Valanghe di slittamento',
  cornices: 'Cornici',
  no_distinct_problem: 'Nessun problema evidente',
  favourable_situation: 'Situazione favorevole',
};

const PERIODS = { all_day: 'Tutto il giorno', earlier: 'Mattino', later: 'Pomeriggio' };
const ASPECT_ORDER = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const ASPECT_IT = { N: 'N', NE: 'NE', E: 'E', SE: 'SE', S: 'S', SW: 'SO', W: 'O', NW: 'NO' };

// ---------- date ----------

// Giorno del calendario in Italia (YYYY-MM-DD): i bollettini sono archiviati per giorno di validità.
function romeDate(date = new Date(), addDays = 0) {
  const d = new Date(date.getTime() + addDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

// lang 'it' esiste per AINEVA, SLF e altri; alcuni servizi (es. Francia) hanno solo il file senza lingua.
function bulletinUrl(day, region, lang = 'it') {
  return `${BULLETIN_BASE}/${day}/${day}-${region}${lang ? `.${lang}` : ''}.json`;
}

// Cartine ufficiali AINEVA (immagini pubblicate col bollettino, stesse del sito bollettini.aineva.it).
// fd = giorno intero; am/pm = mattino/pomeriggio quando il bollettino li separa.
const AINEVA_FILES = 'https://bollettini.aineva.it/albina_files';
const AINEVA_REGIONS = ['IT-21', 'IT-23', 'IT-25', 'IT-32-BZ', 'IT-32-TN', 'IT-34', 'IT-36', 'IT-57'];
const isAineva = (region) => AINEVA_REGIONS.includes(region);
function ainevaMapUrl(day, region, period = 'fd', ext = 'webp') {
  return `${AINEVA_FILES}/${day}/${period}_${region}_map.${ext}`;
}
// Cartina della singola area del bollettino (la zona del posto e quelle con lo stesso grado).
function ainevaBulletinMapUrl(day, region, bulletinId, ext = 'webp') {
  return `${AINEVA_FILES}/${day}/${region}_${bulletinId}.${ext}`;
}

// Codici dei servizi EAWS quando differiscono da quello della regione salvata nel posto.
const PROVIDER_ALIAS = { DE: 'DE-BY' };
const providerCode = (region) => PROVIDER_ALIAS[region] || region;

// ---------- lettura del bollettino ----------

// Il bollettino che copre la micro-zona; se ce ne sono più di uno (es. aggiornamento SLF del mattino)
// vale quello pubblicato per ultimo.
function findBulletin(json, zoneId) {
  const list = (json?.bulletins || []).filter((b) => (b.regions || []).some((r) => r.regionID === zoneId));
  list.sort((a, b) => String(b.publicationTime).localeCompare(String(a.publicationTime)));
  return list[0] || null;
}

function boundText(v) {
  if (v == null || v === '') return null;
  if (v === 'treeline') return 'limite del bosco';
  const n = Number(v);
  return Number.isFinite(n) ? `${n} m` : String(v);
}

// "sopra 2400 m", "sotto il limite del bosco", "tra 1800 e 2400 m", "tutte le quote"
function elevationText(elev) {
  const lo = boundText(elev?.lowerBound);
  const up = boundText(elev?.upperBound);
  if (lo && up) return `tra ${lo.replace(/ m$/, '')} e ${up}`;
  if (lo) return lo === 'limite del bosco' ? 'sopra il limite del bosco' : `sopra ${lo}`;
  if (up) return up === 'limite del bosco' ? 'sotto il limite del bosco' : `sotto ${up}`;
  return 'tutte le quote';
}

// Quota numerica usata solo per ordinare le righe dall'alto al basso.
function sortKey(elev) {
  const n = (v) => (v === 'treeline' ? 2000 : Number(v));
  if (elev?.lowerBound != null) return n(elev.lowerBound) + 1;
  if (elev?.upperBound != null) return n(elev.upperBound) - 1;
  return 0;
}

// Testi dei previsori: i tag HTML (SLF) diventano interruzioni, i doppi spazi separano i paragrafi.
function cleanText(v) {
  if (typeof v !== 'string') return [];
  return v
    .replace(/<[^>]*>/g, '  ')
    .replace(/&nbsp;/g, ' ')
    .split(/\s{2,}|\n+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

const SMALL = new Set(['e', 'di', 'del', 'della', 'dello', 'dei', 'delle', 'da', 'a', 'in', 'la', 'le', 'il', 'al', 'ai']);
// "D - CERVINIA E ALTA VALPELLINE" -> "Cervinia e Alta Valpelline"
function zoneLabel(name) {
  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
  return String(name || '')
    .replace(/^[A-Z]\s+-\s+/, '')
    .toLowerCase()
    .split(/\s+/)
    .map((w, i) =>
      w
        .split(/([-'’])/)
        .map((part, j) => ((i > 0 && j === 0 && SMALL.has(part)) || (j === 0 && part.length === 1 && /['’]/.test(w[1] || '')) ? part : /^[-'’]$/.test(part) ? part : cap(part)))
        .join(''),
    )
    .join(' ');
}

// Le 10 situazioni tipo AINEVA ("DP6" nel file = st.6), nomi dalla pagina bollettini.aineva.it/education/danger-patterns.
const SITUAZIONI_TIPO = {
  1: 'strato debole persistente basale',
  2: 'neve da slittamento',
  3: 'pioggia su neve',
  4: 'freddo su caldo / caldo su freddo',
  5: 'neve dopo un lungo periodo di freddo',
  6: 'neve a debole coesione e vento',
  7: 'passaggio da poca a molta neve',
  8: 'brina di superficie sepolta',
  9: 'neve pallottolare sepolta',
  10: 'situazione primaverile',
};
const SITUAZIONE_TIPO_URL = (n) => `https://bollettini.aineva.it/education/danger-patterns#dp${n}`;
const dangerPatternNumber = (code) => {
  const m = /^DP\s*(\d+)$/i.exec(String(code));
  return m ? Number(m[1]) : null;
};

const TENDENCY = { decreasing: 'in diminuzione', steady: 'stabile', increasing: 'in aumento' };
const FREQUENCY = { nearly_none: 'pochissimi', few: 'pochi', some: 'alcuni', many: 'molti' };
const STABILITY = { good: 'buona', fair: 'discreta', poor: 'scarsa', very_poor: 'molto scarsa' };
const SIZE = { 1: 'piccole', 2: 'medie', 3: 'grandi', 4: 'molto grandi', 5: 'estreme' };

const SUBDIVISION = { plus: '+', minus: '−', neutral: '=' };

function ratingRow(r) {
  const d = DANGER[r.mainValue] || { level: null, label: r.mainValue || 'n.d.' };
  const sub = SUBDIVISION[r.customData?.CH?.subdivision] || '';
  return { key: r.mainValue, level: d.level, label: d.label, sub, where: elevationText(r.elevation), sort: sortKey(r.elevation) };
}

function aspectsText(list) {
  if (!list?.length) return '';
  if (list.length >= 8) return 'tutte le esposizioni';
  return ASPECT_ORDER.filter((a) => list.includes(a)).map((a) => ASPECT_IT[a]).join(' ');
}

// Riassunto per la micro-zona: solo i campi ufficiali, pronti da mostrare.
function summarizeBulletin(json, zoneId) {
  const b = findBulletin(json, zoneId);
  if (!b) return null;
  const ratings = b.dangerRatings || [];
  const hasSplit = ratings.some((r) => r.validTimePeriod === 'earlier' || r.validTimePeriod === 'later');
  const periodIds = hasSplit ? ['earlier', 'later'] : ['all_day'];
  const periods = periodIds
    .map((p) => ({
      id: p,
      label: PERIODS[p],
      rows: ratings
        .filter((r) => (r.validTimePeriod || 'all_day') === p || (hasSplit && (r.validTimePeriod || 'all_day') === 'all_day'))
        .map(ratingRow)
        .sort((x, y) => y.sort - x.sort),
    }))
    .filter((p) => p.rows.length);
  const levels = periods.flatMap((p) => p.rows.map((r) => r.level)).filter((l) => l != null);
  const zone = b.regions.find((r) => r.regionID === zoneId);
  return {
    zoneId,
    zoneName: zone?.name && zone.name !== zoneId ? zone.name : null,
    day: b.customData?.ALBINA?.mainDate || null,
    bulletinId: b.bulletinID,
    publicationTime: b.publicationTime || null,
    validFrom: b.validTime?.startTime || null,
    validTo: b.validTime?.endTime || null,
    unscheduled: !!b.unscheduled,
    provider: b.source?.provider?.name || null,
    providerUrl: b.source?.provider?.website || null,
    max: levels.length ? Math.max(...levels) : null,
    periods,
    // Testi del previsore (quando il servizio li pubblica: AINEVA e SLF)
    headline: cleanText(b.avalancheActivity?.highlights),
    activity: cleanText(b.avalancheActivity?.comment),
    snowpack: cleanText(b.snowpackStructure?.comment),
    weather: cleanText(b.weatherForecast?.comment),
    tendency: (b.tendency || [])[0]
      ? {
          type: b.tendency[0].tendencyType || null,
          label: TENDENCY[b.tendency[0].tendencyType] || null,
          text: cleanText(b.tendency[0].highlights || b.tendency[0].comment),
          day: b.tendency[0].validTime?.startTime ? romeDate(new Date(b.tendency[0].validTime.startTime), 0) : null,
        }
      : null,
    patterns: (b.customData?.LWD_Tyrol?.dangerPatterns || []).map(dangerPatternNumber).filter((n) => n != null),
    zones: (b.regions || []).map((r) => (/^IT-\d+-[A-Z]{2}-\d+$/.test(r.name) ? '' : zoneLabel(r.name))).filter(Boolean).sort((x, y) => x.localeCompare(y, 'it')),
    problems: (b.avalancheProblems || []).map((p) => ({
      size: SIZE[p.avalancheSize] || null,
      sizeN: p.avalancheSize || null,
      frequency: FREQUENCY[p.frequency] || null,
      stability: STABILITY[p.snowpackStability] || null,
      note: cleanText(p.comment),
      type: p.problemType,
      label: PROBLEMS[p.problemType] || p.problemType,
      where: elevationText(p.elevation),
      aspects: aspectsText(p.aspects),
      aspectList: p.aspects || [],
      elevation: p.elevation || null,
      period: p.validTimePeriod && p.validTimePeriod !== 'all_day' ? PERIODS[p.validTimePeriod] : null,
    })),
  };
}

// ---------- micro-zona da coordinate ----------

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function inPolygon(x, y, rings) {
  return inRing(x, y, rings[0]) && !rings.slice(1).some((h) => inRing(x, y, h));
}

// Le micro-zone cambiano nel tempo: il file contiene anche quelle vecchie con start_date/end_date.
function validOn(props, day) {
  return (!props.start_date || props.start_date <= day) && (!props.end_date || props.end_date > day);
}

function zoneInGeojson(geojson, lat, lon, day = romeDate()) {
  for (const f of geojson?.features || []) {
    if (!f.geometry || !validOn(f.properties || {}, day)) continue;
    const g = f.geometry;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    if (polys.some((p) => inPolygon(lon, lat, p))) return f.properties.id;
  }
  return null;
}

// Con poco segnale una richiesta può restare appesa: oltre 20 secondi si rinuncia
// (e si usa l'ultima copia salvata del bollettino).
function fetchTimeout(url, opts = {}, ms = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, { ...opts, signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

const memo = new Map();
async function getJson(url) {
  if (!memo.has(url)) {
    memo.set(
      url,
      fetchTimeout(url).then((r) => {
        if (r.status === 404) return null;
        if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
        return r.json();
      }),
    );
  }
  try {
    return await memo.get(url);
  } catch (err) {
    memo.delete(url);
    throw err;
  }
}

function readStore(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
}
function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignorato */
  }
}

// Riquadri grossolani (sud, nord, ovest, est) dei servizi con micro-zone: servono solo a scegliere
// quali file di confini scaricare quando la regione del posto non è nota.
const REGION_BOXES = {
  CH: [45.8, 47.85, 5.95, 10.5],
  'IT-23': [45.4, 45.99, 6.8, 7.95],
  'IT-21': [44.0, 46.5, 6.6, 9.0],
  'IT-25': [45.0, 46.7, 8.4, 10.6],
  'IT-32-BZ': [46.2, 47.1, 10.3, 12.5],
  'IT-32-TN': [45.65, 46.55, 10.4, 11.95],
  'IT-34': [45.5, 46.7, 11.6, 13.1],
  'IT-36': [45.5, 46.7, 12.3, 13.9],
};
function candidateRegions(lat, lon) {
  return Object.entries(REGION_BOXES)
    .filter(([, [s, n, w, e]]) => lat >= s && lat <= n && lon >= w && lon <= e)
    .map(([code]) => code);
}

// Micro-zona EAWS che contiene il punto. Restituisce { id, name } oppure null.
// `region` è il codice EAWS del servizio (IT-23, IT-21, IT-25, CH, FR, AT-07, IT-32-BZ…).
async function zoneForPoint(lat, lon, region) {
  const cacheKey = `${region}:${lat.toFixed(4)},${lon.toFixed(4)}`;
  const cache = readStore(ZONE_CACHE_KEY) || {};
  if (cache[cacheKey]) return cache[cacheKey];
  if (!region || region === 'ALTRO') {
    // Regione non nota (es. la ricerca inversa non ha risposto quando il posto è stato aggiunto):
    // si prova con i servizi che coprono quel punto e vale il primo che lo contiene.
    for (const code of candidateRegions(lat, lon)) {
      const zone = await zoneForPoint(lat, lon, code);
      if (zone) {
        const found = { ...zone, region: code };
        writeStore(ZONE_CACHE_KEY, { ...(readStore(ZONE_CACHE_KEY) || {}), [cacheKey]: found });
        return found;
      }
    }
    return null;
  }
  let geo = null;
  try {
    geo = await getJson(`${REGIONS_BASE}/micro-regions/${providerCode(region)}_micro-regions.geojson.json`);
  } catch (err) {
    console.warn(err); // zona non coperta da EAWS
    return null;
  }
  const id = geo ? zoneInGeojson(geo, lat, lon) : null;
  if (!id) return null;
  let name = null;
  try {
    const names = await getJson(`${REGIONS_BASE}/micro-regions_names/it.json`);
    name = names?.[id] || null;
  } catch {
    /* il nome è facoltativo */
  }
  const zone = { id, name };
  writeStore(ZONE_CACHE_KEY, { ...cache, [cacheKey]: zone });
  return zone;
}

async function zoneForPlace(place) {
  if (place.avalancheZone) return { id: place.avalancheZone, name: place.avalancheZoneName || null };
  if (!place.region || place.lat == null || place.lon == null) return null;
  return zoneForPoint(place.lat, place.lon, place.region);
}

// ---------- caricamento per tutti i posti ----------

// Per ogni posto: micro-zona, bollettino di oggi e (dopo le 17 circa) di domani.
// Risultato: { fetchedAt, today, tomorrow, byPlace: { [id]: { zone, today, tomorrow, error } } }
async function loadAvalanche(places, { force = false, day = null, store = CACHE_KEY } = {}) {
  const today = day || romeDate();
  const tomorrow = romeDate(new Date(`${today}T12:00:00Z`), 1);
  const key = `${today}|${places.map((p) => `${p.id}:${p.region}:${p.avalancheZone || `${p.lat},${p.lon}`}`).join(';')}`;
  const cached = readStore(store);
  if (!force && cached?.key === key && Date.now() - cached.fetchedAt < MAX_AGE_MS) return cached;

  const files = new Map(); // `${giorno}|${regione}` -> json | null
  const file = (d, region) => {
    const k = `${d}|${region}`;
    if (!files.has(k)) {
      const code = providerCode(region);
      files.set(k, getJsonFresh(bulletinUrl(d, code)).then((j) => j ?? getJsonFresh(bulletinUrl(d, code, ''))));
    }
    return files.get(k);
  };

  const byPlace = {};
  let anyOk = false;
  await Promise.all(
    places.map(async (place) => {
      const entry = { zone: null, today: null, tomorrow: null, error: null };
      byPlace[place.id] = entry;
      try {
        entry.zone = await zoneForPlace(place);
        if (!entry.zone) return;
        const region = entry.zone.region || place.region;
        const [a, b] = await Promise.all([file(today, region), day ? null : file(tomorrow, region)]);
        entry.today = a ? summarizeBulletin(a, entry.zone.id) : null;
        entry.tomorrow = b ? summarizeBulletin(b, entry.zone.id) : null;
        if (!entry.zone.name) entry.zone.name = entry.today?.zoneName || entry.tomorrow?.zoneName || null;
        anyOk = true;
      } catch (err) {
        console.error(err);
        entry.error = 'Bollettino non scaricato.';
      }
    }),
  );

  const result = { key, fetchedAt: Date.now(), today, tomorrow: day ? null : tomorrow, byPlace };
  if (!day && anyOk) writeStore(store, result);
  if (!anyOk && cached?.byPlace && !day) return { ...cached, stale: true };
  return result;
}

// I bollettini si aggiornano: niente memo tra un caricamento e l'altro.
async function getJsonFresh(url) {
  const r = await fetchTimeout(url, { cache: 'no-cache' });
  if (r.status === 404 || r.status === 403) return null; // nessun bollettino per quel giorno
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return r.json();
}

Object.assign(P, { DANGER, PROBLEMS, romeDate, bulletinUrl, AINEVA_REGIONS, isAineva, ainevaMapUrl, ainevaBulletinMapUrl, providerCode, findBulletin, elevationText, cleanText, zoneLabel, SITUAZIONI_TIPO, SITUAZIONE_TIPO_URL, dangerPatternNumber, summarizeBulletin, zoneInGeojson, getJson, candidateRegions, zoneForPoint, loadAvalanche, getJsonFresh });
})();
// ----- js/window.js -----
(() => {
// "Prossimi 3 giorni": i segnali di pericolo di oggi, domani e dopodomani (neve fresca, accumuli,
// pioggia, niente rigelo, primo sole) e, senza pericoli, se il meteo è buono per uscire.
// Ogni numero è quello su cui i modelli meteo sono d'accordo: un modello che "spara" da solo non conta.
//
// Calcoli puri (nessun DOM, nessuna rete), provati con `node --test`.
// Le regole e le soglie vengono da:
// - SLF, "Achtung Lawinen!" (2022): neve fresca critica in 3 giorni, vento forte > 40 km/h,
//   accumuli di neve ventata (più pericolosi durante e subito dopo il vento), pioggia, riscaldamento, rigelo.
// - EAWS, problemi valanghivi tipici; avalanche.report, i 10 Gefahrenmuster (gm.3, gm.6, gm.10).
// Il bollettino ufficiale, quando c'è, decide il segno del giorno.

const RULES = {
  // Neve fresca: peso dei giorni (oggi, ieri, 2 giorni fa). Il peso è una scelta nostra:
  // la neve nuova è più pericolosa durante e subito dopo la nevicata, poi si assesta (EAWS).
  snowWeights: [1, 1, 0.5],
  // Neve fresca in 1-3 giorni (cm): da 50 cm in su ▲ arancione, sotto nessun segnale (scelta di Riccardo, 17/12):
  // le previsioni di neve alta sono quasi sempre più alte del reale, quindi niente ✕ rossa per la neve.
  freshWarn: 50,
  // Con un fondo rimasto secco bastano 10 cm per ▲ (vedi weakBase).
  weakBaseMin: 10,
  strongWind: 40, // km/h mentre nevica: "vento forte" SLF, condizioni sfavorevoli
  moderateWind: 20, // km/h mentre nevica: sotto questo il vento è debole (condizioni favorevoli)
  coldUnfavorable: -7, // °C mentre nevica: freddo che rende sfavorevole la nevicata (SLF: −5/−10)
  snowDay: 1, // cm: un giorno con meno neve conta come secco
  dryBefore: 5, // giorni secchi prima della nevicata: fondo debole (SLF), al massimo ▲
  // Accumuli: neve soffice degli ultimi 7 giorni che il vento può spostare.
  softDays: 7,
  softSnow: 10, // cm di neve soffice perché il vento formi accumuli
  transportWind: 30, // km/h di vento in cresta che sposta la neve in quantità
  warmDay: 3, // °C di massima che fanno crosta e azzerano la neve soffice
  rainMm: 2, // mm di pioggia alla quota in un giorno
  warmingSnow: 10, // cm caduti nei 2 giorni prima del primo sole
  sunnyCloud: 40, // % nuvolosità diurna sotto cui il giorno è "sereno"
  okWind: 30, // km/h: vento alla quota del posto accettabile per uscire
  days: 3, // segni e segnali solo per oggi, domani e dopodomani: più in là la previsione è troppo incerta
  // Modelli d'accordo: due modelli stanno nello stesso gruppo se non sono più lontani di così.
  windGap: 15, // km/h
};

const SECTORS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

const sectorIndex = (deg) => Math.round((((deg % 360) + 360) % 360) / 45) % 8;

/** Versanti sottovento (caricati) per un vento che arriva da `deg`: il settore opposto e i due accanto. */
function leeSectors(deg) {
  if (deg == null) return [];
  const c = sectorIndex(deg + 180);
  return [c - 1, c, c + 1].map((i) => SECTORS[(i + 8) % 8]);
}

/** Media circolare di direzioni in gradi. */
function meanDirection(degs) {
  const v = degs.filter((d) => d != null);
  if (!v.length) return null;
  let x = 0;
  let y = 0;
  for (const d of v) {
    x += Math.sin((d * Math.PI) / 180);
    y += Math.cos((d * Math.PI) / 180);
  }
  return (((Math.atan2(x, y) * 180) / Math.PI) + 360) % 360;
}

// Esposizioni del bollettino (inglese EAWS) → settori italiani.
const EN_TO_IT = { N: 'N', NE: 'NE', E: 'E', SE: 'SE', S: 'S', SW: 'SO', W: 'O', NW: 'NO' };

const boundM = (v) => (v === 'treeline' ? 2000 : v == null || v === '' ? null : Number(v));

/** Il problema del bollettino riguarda questa quota? */
function problemAtElevation(problem, elev) {
  const lo = boundM(problem.elevation?.lowerBound);
  const up = boundM(problem.elevation?.upperBound);
  if (lo != null && elev < lo) return false;
  if (up != null && elev > up) return false;
  return true;
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const median = (xs) => {
  const v = xs.filter((x) => x != null).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

// Notte senza rigelo: minima sopra 2 °C, o sopra 0 °C con notte coperta.
const noRefreeze = (m) => m.tNightMin != null && (m.tNightMin > 2 || (m.tNightMin > 0 && (m.nightCloud ?? 0) >= 60));
// Giorno che rende la neve dura (non più trasportabile): pioggia, caldo, niente rigelo.
const hardens = (m) => (m.rain ?? 0) >= RULES.rainMm || (m.tMax ?? -99) >= RULES.warmDay || noRefreeze(m);

/** Neve soffice disponibile alla fine del giorno `k`: neve degli ultimi 7 giorni dopo l'ultimo giorno che l'ha indurita. */
function softSnowAt(days, k, id) {
  let soft = 0;
  for (let j = Math.max(0, k - RULES.softDays + 1); j <= k; j++) {
    const m = days[j]?.models[id];
    if (!m) continue;
    if (hardens(m)) soft = 0;
    if ((m.rain ?? 0) < RULES.rainMm) soft += m.snow ?? 0;
  }
  return soft;
}

/**
 * Valore su cui i modelli sono d'accordo.
 * I valori in fila formano gruppi: un modello entra nel gruppo se è vicino al precedente (`gap`).
 * Conta il gruppo più numeroso (a parità, il più alto: per prudenza); il risultato è la sua media.
 * Un modello che "spara" da solo resta in un gruppo a parte e non conta.
 */
function agreed(values, gap) {
  const v = values.filter((x) => x != null).sort((a, b) => a - b);
  if (!v.length) return null;
  const groups = [[v[0]]];
  for (let i = 1; i < v.length; i++) {
    if (v[i] - v[i - 1] > gap(v[i - 1], v[i])) groups.push([]);
    groups.at(-1).push(v[i]);
  }
  const best = groups.reduce((g, x) => (x.length >= g.length ? x : g));
  return sum(best) / best.length;
}
const windGap = () => RULES.windGap;
// Neve e pioggia: lontani se differiscono di più di metà del valore più alto (almeno 5 cm / 2 mm).
const halfGap = (min) => (a, b) => Math.max(min, b / 2);
/** Sì/no: vale se lo vede almeno metà dei modelli. */
const most = (evals, key) => evals.length > 0 && evals.filter((e) => e[key]).length / evals.length >= 0.5;

const round5 = (x) => Math.round(x / 5) * 5;
const cm = (x) => (x < 10 ? Math.round(x) : round5(x));
const mm = (x) => (Math.round(x * 2) / 2).toString().replace('.', ',');
const SECTOR_NAME = { N: 'nord', NE: 'nord-est', E: 'est', SE: 'sud-est', S: 'sud', SO: 'sud-ovest', O: 'ovest', NO: 'nord-ovest' };

/** Valuta un modello per il giorno `index` della lista continua `days` (passati + previsione). */
function evaluateModel(days, index, id, elev) {
  const today = days[index].models[id];
  if (!today) return null;
  const at = (k) => (k >= 0 ? days[k]?.models[id] : null);

  // --- Neve fresca (SLF): oggi e ieri per intero, 2 giorni fa per metà.
  const span = [0, 1, 2].map((back) => at(index - back));
  const snowW = span.reduce((t, m, back) => t + (m?.snow ?? 0) * RULES.snowWeights[back], 0);
  const snow3 = sum(span.map((m) => m?.snow ?? 0));
  // Condizioni solo dai giorni in cui nevicava.
  const snowy = span.filter((m) => m && m.snow >= RULES.snowDay);
  // Vento in cresta (quota della cima del posto): è lì che la neve viene spostata e pressata.
  const ridge = (m) => m?.ridgeWindMax ?? m?.windMax ?? 0;
  const windSnow = snowy.length ? Math.max(...snowy.map(ridge)) : 0;
  const tSnow = snowy.length ? Math.min(...snowy.map((m) => m.tSnow ?? m.tMin ?? 0)) : 0;
  // Fondo debole: almeno 5 giorni secchi prima del primo giorno di neve (SLF: vecchia superficie incoerente).
  let first = -1;
  for (let back = 2; back >= 0; back--) if ((span[back]?.snow ?? 0) >= RULES.snowDay) { first = index - back; break; }
  let dry = 0;
  if (first >= 0) for (let k = first - 1; k >= 0 && at(k) && (at(k).snow ?? 0) < RULES.snowDay; k--) dry++;

  // --- Accumuli: vento in cresta (oggi o ieri) su almeno 10 cm di neve soffice, durante o dopo la nevicata.
  const transport = [0, 1]
    .map((back) => ({ k: index - back, m: at(index - back) }))
    .filter(({ k, m }) => m && m.transportDir != null && softSnowAt(days, k, id) >= RULES.softSnow)
    .sort((x, y) => ridge(y.m) - ridge(x.m))[0] || null;

  const before = days.slice(Math.max(0, index - 2), index).map((d) => d.models[id]).filter(Boolean);
  const snowBefore = sum(before.map((m) => m.snow));
  const sunny = today.cloud != null && today.cloud < RULES.sunnyCloud;

  return {
    snow3,
    snowW,
    windSnow,
    tSnow,
    weakBase: dry >= RULES.dryBefore,
    slabWind: transport ? ridge(transport.m) : 0,
    transportDir: transport?.m.transportDir ?? null,
    slabYesterday: transport != null && transport.k < index,
    rain: today.rain ?? 0,
    firstSun: snowBefore >= RULES.warmingSnow && sunny && (today.tMax ?? -99) >= 0,
    noRefreeze: noRefreeze(today),
    sunny,
    calm: today.windMax != null && today.windMax < RULES.okWind,
    freezingOk: today.freezingMax != null ? today.freezingMax < elev : today.tMax != null && today.tMax <= 1,
    cloud: today.cloud,
    windMax: today.windMax,
    freezingMax: today.freezingMax,
  };
}

/**
 * Pericoli del giorno `index` di `days` (lista continua: giorni passati + previsione).
 * Ogni numero (neve, vento, pioggia) è quello su cui i modelli sono d'accordo.
 * opzioni:
 *  - aspects: versanti scelti dall'utente per il posto (es. ['N','NE']); se vuoto vale per tutti
 *  - bulletin: riassunto del bollettino di quel giorno (summarizeBulletin) o null
 * Restituisce { status, weatherOk, noBulletin, conditions, signals, loaded, slabSource, snow3 }.
 * status: 'aperta' (nessun pericolo, meteo buono) | 'avvisi' | 'chiusa' | 'meteo' (nessun pericolo, meteo non buono) | 'nd'
 * signals: [{ id, level: 'chiusa' | 'avviso' | 'info', text, icon, value }]
 * Il bollettino, quando c'è, decide il segno: grado 4-5 ✕, grado 3 almeno ▲; i nostri segnali arrivano al massimo a ▲.
 */
function evaluateDay(days, index, elev, { aspects = [], bulletin = null } = {}) {
  const ids = Object.keys(days[index]?.models || {});
  const evals = ids.map((id) => evaluateModel(days, index, id, elev)).filter(Boolean);
  if (!evals.length) return { status: 'nd', conditions: [], signals: [], loaded: [], closedOn: [], snow3: null };

  const pick = (key, gap) => agreed(evals.map((e) => e[key]), gap);
  const snow3 = pick('snow3', halfGap(5));
  const signals = [];
  const add = (id, level, text, icon, value) => signals.push({ id, level, text, icon, value });

  // 1. Neve fresca: da 50 cm in su ▲ arancione (mai ✕).
  const snowW = pick('snowW', halfGap(5));
  if (snowW >= RULES.snowDay) {
    const head = `Neve ultimi 3 giorni: ${cm(snowW)} cm`;
    if (snowW >= RULES.freshWarn) add('critical', 'avviso', `${head}|da ${RULES.freshWarn} cm in su: la neve annunciata di solito è meno`, 'snow', `${cm(snowW)} cm`);
    else if (most(evals, 'weakBase') && snowW >= RULES.weakBaseMin) {
      add('weakBase', 'avviso', `${head}|su un fondo rimasto secco per ${RULES.dryBefore} giorni o più: può legarsi male`, 'snow', `${cm(snowW)} cm`);
    }
  }

  // 2. Accumuli: vento oltre 30 km/h su neve soffice. Versanti dal bollettino se segnala neve ventata.
  let loaded = [];
  let slabSource = null;
  const slabProblem = bulletin?.problems?.find((p) => p.type === 'wind_slab' && problemAtElevation(p, elev));
  if (slabProblem) {
    loaded = slabProblem.aspectList.length ? slabProblem.aspectList.map((a) => EN_TO_IT[a] || a) : [...SECTORS];
    slabSource = 'bollettino';
  }
  const slabWind = pick('slabWind', windGap);
  if (slabWind >= RULES.transportWind) {
    const near = evals.filter((e) => e.transportDir != null && Math.abs(e.slabWind - slabWind) <= RULES.windGap);
    const dir = meanDirection(near.map((e) => e.transportDir));
    if (!slabSource) {
      loaded = leeSectors(dir);
      slabSource = 'modelli';
    }
    const from = SECTOR_NAME[SECTORS[sectorIndex(dir)]];
    const where = loaded.length === 8 ? 'su tutti i versanti' : `a ${loaded.map((x) => SECTOR_NAME[x]).join(', ')}`;
    const mine = !aspects.length || loaded.some((x) => aspects.includes(x));
    const when = near.filter((e) => e.slabYesterday).length > near.length / 2 ? 'Ieri vento' : 'Vento';
    add('windSlab', mine ? 'avviso' : 'info', `${when} oltre 30 km/h da ${from}|circa ${Math.round(slabWind)} km/h: possibili accumuli ${where}`, 'wind', `${Math.round(slabWind)}`);
  }

  // 3. Pioggia su neve.
  const rain = pick('rain', halfGap(2));
  if (rain >= RULES.rainMm) add('rain', 'chiusa', `Pioggia: ${mm(rain)} mm|alla quota, la neve si appesantisce e perde coesione`, 'rain', `${mm(rain)} mm`);

  // 4. Niente rigelo notturno.
  if (most(evals, 'noRefreeze')) add('noRefreeze', 'chiusa', 'Notte sopra 0 °C|niente rigelo, neve molle già dal mattino', 'warm', '');

  // 5. Primo sole forte dopo una nevicata.
  if (most(evals, 'firstSun')) add('firstSun', 'avviso', 'Primo sole dopo la nevicata|meglio il mattino, attenzione ai versanti al sole', 'sun', '');

  // 6. Bollettino: con il bollettino i nostri segnali arrivano al massimo a ▲; il segno minimo lo dà lui.
  let floor = null;
  if (bulletin?.max != null) {
    for (const s of signals) if (s.level === 'chiusa') s.level = 'avviso';
    if (bulletin.max >= 4) floor = 'chiusa';
    else if (bulletin.max === 3) floor = 'avvisi';
  }

  // Condizioni meteo per uscire.
  const med = (k) => median(evals.map((e) => e[k]));
  const conditions = [
    { id: 'sun', label: 'sole', ok: most(evals, 'sunny'), text: `nuvole ${Math.round(med('cloud') ?? 0)}%` },
    { id: 'calm', label: 'vento debole', ok: most(evals, 'calm'), text: `vento ${Math.round(med('windMax') ?? 0)} km/h` },
    {
      id: 'freezing',
      label: 'zero termico sotto la quota',
      ok: most(evals, 'freezingOk'),
      text: med('freezingMax') != null ? `zero termico ${Math.round(med('freezingMax') / 100) * 100} m` : 'zero termico n.d.',
    },
  ];
  const weatherOk = conditions.every((c) => c.ok);

  let status;
  if (floor === 'chiusa' || signals.some((s) => s.level === 'chiusa')) status = 'chiusa';
  else if (floor === 'avvisi' || signals.some((s) => s.level === 'avviso')) status = 'avvisi';
  else if (!weatherOk) status = 'meteo';
  else status = 'aperta';

  const closedOn = loaded.filter((s) => !aspects.length || aspects.includes(s));
  // Senza bollettino (dopodomani, fuori stagione) il giudizio viene solo da meteo e neve.
  return { status, weatherOk, noBulletin: !bulletin, bulletinMax: bulletin?.max ?? null, conditions, signals, loaded, slabSource, closedOn, snow3 };
}

const STATUS_LABEL = {
  aperta: 'Nessun pericolo, meteo buono',
  avvisi: 'Attenzione',
  chiusa: 'Pericolo',
  meteo: 'Nessun pericolo, meteo non buono',
  nd: 'n.d.',
};

/** Etichetta parlante di una finestra: tiene conto del meteo e del bollettino mancante. */
function statusLabel(w) {
  if (!w) return STATUS_LABEL.nd;
  if (w.status === 'aperta' && w.noBulletin) return 'Nessun pericolo da meteo e neve, senza bollettino';
  return STATUS_LABEL[w.status];
}

/** Pericoli dei prossimi 3 giorni di un riassunto { past, days }: per gli altri giorni null. */
function evaluateWindows(summary, elev, { aspects = [], bulletinFor = () => null } = {}) {
  const all = [...(summary.past || []), ...summary.days];
  const offset = (summary.past || []).length;
  return summary.days.map((d, i) => (i < RULES.days ? evaluateDay(all, offset + i, elev, { aspects, bulletin: bulletinFor(d.date) }) : null));
}

Object.assign(P, { RULES, SECTORS, leeSectors, meanDirection, problemAtElevation, agreed, evaluateDay, STATUS_LABEL, statusLabel, evaluateWindows });
})();
// ----- js/powder.js -----
(() => {
// Qualità della polvere: stima per giorno, dai dati di ogni modello (poi mediana).
// Non è una misura: dice quanto sarà bella la neve fresca, non se si può andare
// (per quello ci sono i pericoli dei prossimi 3 giorni in js/window.js).
//
// Si parte dalla neve caduta nelle ultime 48 ore (oggi pesa di più di ieri) e la si
// riduce se: era neve pesante (nevicata poco fredda), c'è stato vento forte, sole e
// caldo dopo la nevicata, zero termico sopra la quota, pioggia.

const POWDER = {
  lightRatio: 11, // rapporto neve/acqua da cui la neve è leggera (il massimo della formula è 12)
  levels: [
    { id: 'ottima', min: 20, label: 'Ottima' },
    { id: 'buona', min: 10, label: 'Buona' },
    { id: 'discreta', min: 4, label: 'Discreta' },
    { id: 'no', min: -Infinity, label: 'Niente polvere' },
  ],
  yesterdayWeight: 0.6,
  windModerate: 25, // km/h alla quota del posto: neve lavorata
  windStrong: 40, // km/h: neve battuta o portata via
  rainMm: 1,
};

const { snowRatio } = P;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const median = (xs) => {
  const v = xs.filter((x) => x != null).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

/** Leggerezza della neve dalla temperatura mentre nevica: 1 sotto −8 °C, 0.4 sopra −1 °C. */
function lightness(tSnow) {
  if (tSnow == null) return 0.7;
  return clamp(0.4 + ((-1 - tSnow) / 7) * 0.6, 0.4, 1);
}

/** Punteggio (cm "equivalenti" di polvere buona) di un modello per il giorno `i` di `days`. */
function modelScore(days, i, id, elev) {
  const d = days[i]?.models[id];
  if (!d) return null;
  const y = i > 0 ? days[i - 1].models[id] : null;
  const fresh = d.snow + (y ? y.snow * POWDER.yesterdayWeight : 0);
  if (fresh < 1) return 0;
  // Leggerezza media pesata sui cm caduti.
  const wSum = d.snow + (y ? y.snow * POWDER.yesterdayWeight : 0);
  const light = ((d.snow * lightness(d.tSnow)) + (y ? y.snow * POWDER.yesterdayWeight * lightness(y.tSnow) : 0)) / (wSum || 1);
  let f = light;
  const wind = Math.max(d.windMax ?? 0, y?.windMax ?? 0);
  if (wind >= POWDER.windStrong) f *= 0.4;
  else if (wind >= POWDER.windModerate) f *= 0.7;
  if ((d.rain ?? 0) >= POWDER.rainMm || (y?.rain ?? 0) >= POWDER.rainMm) return 0;
  if (d.freezingMax != null && d.freezingMax > elev + 200) f *= 0.3;
  else if (d.tMax != null && d.tMax > 1) f *= 0.4;
  // Primo sole dopo la nevicata: bella al mattino, poi si appesantisce sui versanti al sole.
  if ((d.cloud ?? 100) < 40 && (d.tMax ?? -10) > -3) f *= 0.8;
  return fresh * f;
}

/**
 * Livello di polvere per ogni giorno di `days` (lista continua: passati + previsione).
 * `ratio` è il rapporto neve/acqua usato per calcolare i centimetri (snowRatio), così i due numeri coincidono.
 * Il metodo di Cobb (profili in quota) dava rapporti circa doppi del misurato: a Cervinia, su 9 giorni di neve
 * tra novembre e dicembre 2026, 150 cm contro 69 misurati; snowRatio ne dà 75.
 */
function powderDays(days, elev, from = 0) {
  const out = days.slice(from).map((day, k) => {
    const i = from + k;
    const scores = Object.keys(day.models).map((id) => modelScore(days, i, id, elev)).filter((v) => v != null);
    const score = median(scores);
    if (score == null) return { date: day.date, level: null, score: null, ratio: null };
    const level = POWDER.levels.find((l) => score >= l.min);
    // Rapporto neve/acqua del giorno (es. 10 = 10:1): mediana dei modelli, dalla temperatura mentre nevica.
    const ratios = Object.values(day.models).filter((m) => m.snow >= 0.5 && m.tSnow != null).map((m) => snowRatio(m.tSnow));
    const ratio = median(ratios);
    return { date: day.date, level: level.id, label: level.label, score, ratio: ratio == null ? null : Math.round(ratio) };
  });
  // Il giorno dopo la nevicata il rapporto vale ancora, se la neve non è stata rovinata (livello diverso da "no").
  for (let k = 1; k < out.length; k++) {
    const d = out[k];
    const prev = out[k - 1];
    if (d.ratio == null && prev.ratio != null && d.level && d.level !== 'no') {
      d.ratio = prev.ratio;
      d.carried = true;
    }
  }
  return out;
}

Object.assign(P, { POWDER, lightness, modelScore, powderDays });
})();
// ----- js/stations.js -----
(() => {
// Stazioni meteo in tempo reale: riquadro "Adesso in quota" nella pagina del posto.
// Dati: Dati Meteo Asti (CC BY 2.5 IT), Centro Funzionale VdA (CC BY 4.0), SLF, ARPA Lombardia, Arpa Piemonte (CC BY 4.0) e MeteoSvizzera, letti da un piccolo servizio (worker/stazioni.js).
// L'indirizzo va scritto anche in index.html (Content-Security-Policy, connect-src).
const STATIONS_URL = 'https://crimson-fog-a5fa.polvere-meteo.workers.dev/';
const MAX_KM = 9; // oltre si rischia di prendere l'altro versante (es. Gornergrat da Cervinia, 12 km)

const rad = (d) => (d * Math.PI) / 180;
function distKm(a, b) {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// Un posto e una stazione di due Paesi diversi stanno quasi sempre in valli diverse (Cervinia / Zermatt): oltre 4 km non vanno abbinati.
const stCountry = (s) => (/^(slf|smn)-/.test(String(s.id)) ? 'CH' : 'IT');
function sameSide(place, s, km) {
  const r = String(place.region || '');
  if (!r) return true;
  return (r.startsWith('IT') ? 'IT' : 'CH') === stCountry(s) || km <= 4;
}

// Pagina del posto e scheda Dove usano la stessa lettura: entro 2 minuti non si riscarica.
const REUSE_MS = 2 * 60000;
let shared = { at: 0, promise: null };
function loadStations(now = Date.now()) {
  if (shared.promise && now - shared.at < REUSE_MS) return shared.promise;
  const promise = readStations();
  shared = { at: now, promise };
  promise.catch(() => { if (shared.promise === promise) shared = { at: 0, promise: null }; }); // dopo un errore si riprova
  return promise;
}

async function readStations() {
  // Altre richieste: "?p=2" altre stazioni SLF e Piemonte, "?p=3" Valle d'Aosta, "?p=4-6" Arpa Piemonte (il Worker gratuito ne legge al massimo 50 per volta).
  // Se una fallisce o tarda si va avanti senza. Il browser riusa le risposte per i minuti indicati dal Worker.
  const more = (p) => fetch(`${STATIONS_URL}?p=${p}`, { signal: AbortSignal.timeout?.(12000) })
    .then((x) => (x.ok ? x.json() : null))
    .catch(() => null);
  const [r, ...extra] = await Promise.all([fetch(STATIONS_URL), more(2), more(3), more(4), more(5), more(6)]);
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
  return { ...j, stations: all };
}

// Storia oraria di una stazione: { source, maxDays?, points: [[secondi, temperatura, neve al suolo]] }.
async function loadHistory(id) {
  const r = await fetch(`${STATIONS_URL}?h=${encodeURIComponent(id)}`);
  if (!r.ok) throw new Error(`storia ${r.status}`);
  const j = await r.json();
  if (!Array.isArray(j.points)) throw new Error('storia: servizio da aggiornare');
  return j;
}

// Stazioni vicine al posto (da 1800 m, da 1500 se misurano la neve): le più alte entro MAX_KM (max 3), più le 2 più vicine con la neve al suolo.
function nearStations(place, stations, now = Date.now()) {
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
function believableSnow(stations, now = Date.now()) {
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
function nearestSnow(place, stations, elev, now = Date.now(), { maxDiff = 250 } = {}) {
  return believableSnow(stations, now)
    .map((s) => ({ s, km: distKm(place, s) }))
    .filter((x) => x.km <= MAX_KM && sameSide(place, x.s, x.km) && Math.abs(x.s.alt - elev) <= maxDiff)
    .sort((a, b) => Math.abs(a.s.alt - elev) + a.km * 50 - (Math.abs(b.s.alt - elev) + b.km * 50))[0]?.s || null;
}

// Neve al suolo (fondo) per il posto: la neve cambia molto con la quota, quindi solo stazioni a quota simile.
function snowDepth(place, stations, elev, now = Date.now()) {
  const s = nearestSnow(place, stations, elev, now);
  return s ? { cm: Math.max(0, Math.round(s.snow)), name: s.n, alt: Math.round(s.alt), km: distKm(place, s) } : null;
}

// Neve caduta nelle ultime 24 ore misurata (aumento della neve al suolo): stazione vicina a quota simile che la fornisce.
// `modelsMax`: neve del modello più nevoso nelle stesse ore. Se nessun modello vede neve, il rialzo viene
// dal vento o dal sensore e non si conta.
function snowFall24(place, stations, elev, now = Date.now(), modelsMax = null) {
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
function minutesAgo(ts, now = Date.now()) {
  if (/Z$/.test(ts || '')) return Math.round((now - Date.parse(ts)) / 60000);
  const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/.exec(ts || '');
  if (!m) return null;
  return Math.round((now - new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime()) / 60000);
}

// Età leggibile: "adesso", "12 min fa", "4 h fa", "2 g fa".
function agoText(min) {
  if (min == null) return '';
  if (min < 1) return 'adesso';
  if (min < 60) return `${min} min fa`;
  if (min < 48 * 60) return `${Math.round(min / 60)} h fa`;
  return `${Math.round(min / 1440)} g fa`;
}

Object.assign(P, { STATIONS_URL, distKm, sameSide, loadStations, loadHistory, nearStations, believableSnow, nearestSnow, snowDepth, snowFall24, minutesAgo, agoText });
})();
// ----- js/presets.js -----
(() => {
// Località scialpinistiche/freeride proposte a tutti sulla mappa "Aggiungi un posto".
// Un tocco sul pallino le porta nel modulo con le quote già compilate (modificabili).
// Quote indicative (valle = paese, metà = zona di salita/impianti, cima = punto alto di riferimento):
// da controllare. Per aggiungerne una basta una riga: [nome, lat, lon, regione, valle, metà, cima].
const RAW = [
  // Valle d'Aosta
  ['Cheneil', 45.8643, 7.6437, 'IT-23', 2105, 2600, 3000],
  ['Crévacol', 45.8302, 7.151, 'IT-23', 1650, 2000, 2900],
  ['Courmayeur', 45.797, 6.969, 'IT-23', 1220, 2200, 3466],
  ['La Thuile', 45.713, 6.95, 'IT-23', 1440, 2200, 2642],
  ['Pila', 45.685, 7.311, 'IT-23', 1800, 2400, 2700],
  ['Gressoney', 45.8296, 7.8241, 'IT-23', 1640, 2400, 3000],
  ['Cogne', 45.608, 7.356, 'IT-23', 1530, 2400, 3300],
  ['Valgrisenche', 45.634, 7.063, 'IT-23', 1660, 2500, 3100],
  ['Rhêmes-Notre-Dame', 45.572, 7.116, 'IT-23', 1700, 2500, 3200],
  ['Colle del Gran San Bernardo', 45.869, 7.17, 'IT-23', 1500, 2500, 3000],
  ['Torgnon', 45.8235, 7.57, 'IT-23', 1500, 2200, 2700],
  // Piemonte
  ['Macugnaga', 45.97, 7.97, 'IT-21', 1330, 2200, 2800],
  ['Formazza / Riale', 46.4215, 8.415, 'IT-21', 1730, 2400, 3000],
  ['Devero', 46.3146, 8.2595, 'IT-21', 1630, 2300, 2900],
  ['Bardonecchia', 45.08, 6.7, 'IT-21', 1300, 2200, 2800],
  ['Sestriere', 44.96, 6.88, 'IT-21', 2035, 2500, 2800],
  ['Prali', 44.9, 7.05, 'IT-21', 1450, 2300, 2900],
  ['Cesana / Claviere', 44.95, 6.8, 'IT-21', 1350, 2200, 2700],
  ['Ceresole Reale', 45.43, 7.23, 'IT-21', 1500, 2400, 3100],
  ['Limone Piemonte', 44.2006, 7.5755, 'IT-21', 1010, 1700, 2050],
  ['Colle di Tenda', 44.1495, 7.56, 'IT-21', 1870, 2100, 2400],
  ['Prato Nevoso', 44.2467, 7.7733, 'IT-21', 1500, 1800, 2100],
  // Lombardia
  ['Livigno', 46.538, 10.136, 'IT-25', 1816, 2500, 3000],
  ['Bormio', 46.468, 10.37, 'IT-25', 1225, 2300, 3000],
  ['Santa Caterina Valfurva', 46.4, 10.5, 'IT-25', 1740, 2600, 3300],
  ['Passo dello Stelvio', 46.529, 10.453, 'IT-25', 2760, 3000, 3400],
  ['Madesimo', 46.4337, 9.3516, 'IT-25', 1550, 2300, 2900],
  ['Chiesa in Valmalenco', 46.259, 9.84, 'IT-25', 1000, 2000, 2800],
  ['Ponte di Legno / Tonale', 46.26, 10.5, 'IT-25', 1260, 2300, 3000],
  // Mete scialpinistiche entro ~3 ore da Legnano
  ['Val Bedretto (Ossasco)', 46.5, 8.51, 'CH', 1315, 2300, 2900],
  ['Passo del Sempione', 46.251, 8.033, 'CH', 2005, 2500, 3100],
  ['Passo del San Gottardo', 46.559, 8.561, 'CH', 2091, 2600, 2900],
  ['Passo San Giacomo', 46.45, 8.4, 'IT-21', 2000, 2500, 2900],
  ['Passo del Nufenen / Gries', 46.4729, 8.3893, 'CH', 2478, 2800, 3100],
  ['San Domenico', 46.2497, 8.1925, 'IT-21', 1420, 2000, 2600],
  ['Alpe Cheggio', 46.0864, 8.1166, 'IT-21', 1500, 2000, 2800],
  ['Rifugio San Bernardo (Bognanco)', 46.1517, 8.1933, 'IT-21', 1300, 2100, 2700],
  ['San Bernardino', 46.46, 9.18, 'CH', 1630, 2300, 3000],
  ['Spluga / Montespluga', 46.5, 9.33, 'IT-25', 1900, 2500, 3000],
  ['Maloja / Val Bregaglia', 46.4, 9.69, 'CH', 1800, 2500, 3000],
  ['Foppolo / Carona (Orobie)', 46.0437, 9.7512, 'IT-25', 1500, 2100, 2500],
  ['Val Masino', 46.25, 9.6, 'IT-25', 1000, 2000, 2800],
  // Vallese (Svizzera)
  ['Zermatt', 46.02, 7.749, 'CH', 1600, 2900, 3800],
  ['Saas-Fee', 46.11, 7.93, 'CH', 1800, 2900, 3500],
  ['Verbier', 46.096, 7.228, 'CH', 1500, 2500, 3300],
  ['Arolla', 46.02, 7.48, 'CH', 2000, 2800, 3200],
  ['Fiesch / Aletsch', 46.4, 8.13, 'CH', 1050, 2200, 2900],
  // Svizzera: impianti / freeride (valle da geocoding, metà e cima indicative)
  ['Andermatt', 46.6357, 8.5939, 'CH', 1441, 2300, 2961],
  ['Airolo / Pesciüm', 46.5286, 8.6119, 'CH', 1162, 1860, 2400],
  ['Nara / Leontica', 46.461, 8.9234, 'CH', 875, 1500, 2100],
  ['Disentis', 46.7034, 8.8509, 'CH', 1155, 2000, 3000],
  ['Splügen', 46.5518, 9.3222, 'CH', 1462, 2100, 2700],
  ['Grächen', 46.1953, 7.8375, 'CH', 1617, 2200, 2860],
  ['Zinal', 46.1343, 7.6287, 'CH', 1640, 2400, 2900],
  ['Les Marécottes', 46.1115, 7.0073, 'CH', 1104, 1800, 2200],
  ['Crans-Montana', 46.3132, 7.4791, 'CH', 1547, 2300, 2927],
  ['Leukerbad', 46.3794, 7.6269, 'CH', 1383, 2200, 2600],
  ['Bettmeralp / Riederalp', 46.3902, 8.0625, 'CH', 1930, 2300, 2650],
  ['Champéry', 46.1754, 6.869, 'CH', 1048, 1800, 2277],
  ['St. Moritz / Corviglia', 46.4994, 9.8433, 'CH', 1845, 2486, 3057],
  ['Davos / Parsenn', 46.8043, 9.8372, 'CH', 1560, 2300, 2844],
  ['Engelberg', 46.8211, 8.4013, 'CH', 1015, 2000, 3020],
  ['Grindelwald', 46.624, 8.036, 'CH', 1047, 2100, 2500],
  // Svizzera: mete di scialpinismo
  ['Realp', 46.5978, 8.5083, 'CH', 1538, 2300, 2900],
  ['Passo del Lucomagno', 46.5625, 8.8, 'CH', 1914, 2400, 2900],
  ['Val Piora / Ritom', 46.5467, 8.7233, 'CH', 1850, 2300, 2800],
  ['Passo Albrun', 46.34, 8.23, 'CH', 1700, 2400, 2900],
  ['Binntal / Ofenhorn', 46.3639, 8.1842, 'CH', 1404, 2300, 3200],
  ['Vals / Zervreila', 46.6165, 9.1803, 'CH', 1252, 2000, 2900],
  ['Safiental', 46.6826, 9.3157, 'CH', 1319, 2000, 2700],
  ['La Sage / Cabane des Dix', 46.0998, 7.516, 'CH', 1667, 2500, 3000],
  ['Bourg-Saint-Bernard (CH)', 45.9488, 7.2077, 'CH', 1623, 2300, 2900],
  ['Bivio / Passo del Giulia', 46.4685, 9.6509, 'CH', 1771, 2400, 3000],
  ['Pontresina / Diavolezza', 46.4955, 9.9013, 'CH', 1822, 2500, 3000],
];

// Minuti di macchina da Legnano (stime da strade e passi aperti d'inverno, arrotondate a 5): servono alla scheda Dove
// quando casa è vicino a Legnano. Con un'altra casa si usa la stima da distanza in linea d'aria.
const DRIVE_FROM_LEGNANO = {
  'Cheneil': 120,
  'Crévacol': 150,
  'Courmayeur': 150,
  'La Thuile': 165,
  'Pila': 130,
  'Gressoney': 125,
  'Cogne': 150,
  'Valgrisenche': 170,
  'Rhêmes-Notre-Dame': 175,
  'Colle del Gran San Bernardo': 150,
  'Torgnon': 125,
  'Macugnaga': 115,
  'Formazza / Riale': 135,
  'Devero': 120,
  'Bardonecchia': 185,
  'Sestriere': 190,
  'Prali': 195,
  'Cesana / Claviere': 195,
  'Ceresole Reale': 180,
  'Limone Piemonte': 190,
  'Colle di Tenda': 195,
  'Prato Nevoso': 170,
  'Livigno': 225,
  'Bormio': 180,
  'Santa Caterina Valfurva': 195,
  'Passo dello Stelvio': 200,
  'Madesimo': 140,
  'Chiesa in Valmalenco': 120,
  'Ponte di Legno / Tonale': 180,
  'Val Bedretto (Ossasco)': 140,
  'Passo del Sempione': 115,
  'Passo del San Gottardo': 130,
  'Passo San Giacomo': 145,
  'Passo del Nufenen / Gries': 150,
  'San Domenico': 100,
  'Alpe Cheggio': 105,
  'Rifugio San Bernardo (Bognanco)': 95,
  'San Bernardino': 130,
  'Spluga / Montespluga': 150,
  'Maloja / Val Bregaglia': 165,
  'Foppolo / Carona (Orobie)': 120,
  'Val Masino': 120,
  'Zermatt': 200,
  'Saas-Fee': 170,
  'Verbier': 215,
  'Arolla': 240,
  'Fiesch / Aletsch': 170,
  'Andermatt': 160,
  'Airolo / Pesciüm': 120,
  'Nara / Leontica': 130,
  'Disentis': 185,
  'Splügen': 165,
  'Grächen': 185,
  'Zinal': 215,
  'Les Marécottes': 190,
  'Crans-Montana': 190,
  'Leukerbad': 185,
  'Bettmeralp / Riederalp': 170,
  'Champéry': 235,
  'St. Moritz / Corviglia': 190,
  'Davos / Parsenn': 210,
  'Engelberg': 164,
  'Grindelwald': 220,
  'Realp': 175,
  'Passo del Lucomagno': 165,
  'Val Piora / Ritom': 125,
  'Passo Albrun': 125,
  'Binntal / Ofenhorn': 160,
  'Vals / Zervreila': 200,
  'Safiental': 220,
  'La Sage / Cabane des Dix': 230,
  'Bourg-Saint-Bernard (CH)': 190,
  'Bivio / Passo del Giulia': 220,
  'Pontresina / Diavolezza': 205,
};
const LEGNANO = { lat: 45.597, lon: 8.917 };

const PRESETS = RAW.map(([name, lat, lon, region, valle, meta, cima]) => ({
  name,
  lat,
  lon,
  region,
  elevations: { valle, meta, cima },
}));

Object.assign(P, { DRIVE_FROM_LEGNANO, LEGNANO, PRESETS });
})();
// ----- js/advice.js -----
(() => {
// "Consiglio": la perturbazione in poche righe e, per ognuno dei prossimi 3 giorni,
// dove andare e dove no tra i posti dell'elenco. Solo regole fisse (nessuna rete, nessun costo).
//
// Il bollettino valanghe ha l'ultima parola: un posto in pericolo (✕, grado 4-5) non viene mai consigliato;
// con attenzione (▲, es. grado 3) al massimo "con cautela". Il testo non dice mai "sicuro".
const { powderDays, POWDER } = P;
const { nearestSnow } = P;
const { PRESETS, DRIVE_FROM_LEGNANO, LEGNANO } = P;

const ADVICE = {
  days: 3,
  stormMin: 5, // cm di neve in 3 giorni, mediana dei modelli: sotto non c'è "una perturbazione"
  dayMin: 3, // cm in un giorno per dirlo giorno di neve
  baseDays: 7, // giorni passati considerati per il fondo
  baseOk: 30, // cm negli ultimi 7 giorni: fondo buono
  baseLow: 10, // sotto questo: fondo scarso (stima dalla neve recente)
  stationNo: 5, // cm al suolo misurati: sotto, meglio di no (quasi niente neve)
  stationOk: 10, // cm al suolo misurati: sotto, al massimo con cautela (10 cm alla partenza di una gita vanno bene)
  stationBelow: 300, // m: stazione più bassa del posto di così: il fondo in alto è più grosso, mai "no" per il fondo
  windNo: 60, // km/h alla quota del posto: oltre, meglio di no (impianti chiusi, creste impraticabili)
  gustNo: 90, // km/h di raffica
  basePast: 2, // giorni passati la cui neve si toglie dalla misura per stimare il fondo vecchio
  freshLifts: 10, // polvere (cm) che alza di un gradino un fondo scarso
  windStrong: 40, // km/h alla quota del posto
  driveMinPerKm: 1.2, // minuti di guida per km in linea d'aria (strade di montagna): Legnano-Engelberg 141 km = ~2h50 (reale 2h44), Legnano-Cervinia 106 km = ~2h07
  driveNearMin: 105, // fino a 1h45: "vicino"
  homeBonus: 3, // punti in più per chi è vicinissimo a casa (entro 1h45)
  gradeMalus: 3, // punti in meno con bollettino grado 3
  uncertain: 2.5, // massimo/mediana dei modelli oltre cui diciamo che non sono d'accordo
  // Fondo vecchio (idea Meteo Morris): conta la neve che c'era già sotto la fresca.
  baseCap: 150, // cm: oltre, il fondo non dà altri punti
  baseStep: 25, // cm di fondo per ogni punto in più
  thinBase: 20, // cm: neve vecchia sotto questo = fondo sottile
  thinFresh: 20, // cm in 3 giorni: tanta neve fresca su fondo sottile = avviso
  thinMalus: 2,
  // Neve calda e pesante sopra neve fredda e leggera nella stessa nevicata: strati instabili.
  layerJump: 4, // °C di differenza tra due giorni di neve
  layerMalus: 2,
  // Giorno nuvoloso o ventoso: i posti alti scendono, quelli bassi (più riparati) salgono.
  badCloud: 70, // % di nuvole nelle ore di giorno
  highTop: 2400, // m di quota della cima: da qui in su il posto è "alto"
  highStep: 300, // m sopra highTop per ogni punto in meno (al massimo 4)
  lowTop: 2000, // m: cima fino a qui = posto basso e riparato
  lowBonus: 2,
  snowMalus: 1, // troppa neve fresca da sola: solo un piccolo meno
};

const median = (xs) => {
  const v = xs.filter((x) => x != null).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const sum = (xs) => xs.reduce((a, b) => a + (b || 0), 0);
const cm = (x) => (x < 10 ? Math.round(x) : Math.round(x / 5) * 5);
const WEEKDAY = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const weekdayName = (iso) => WEEKDAY[new Date(`${iso}T12:00:00Z`).getUTCDay()];
const dayLabel = (iso, i) => (i === 0 ? 'oggi' : i === 1 ? 'domani' : i === 2 ? 'dopodomani' : weekdayName(iso));

const snowOf = (day) => day?.snow?.median ?? 0;
// Temperatura mentre nevica (mediana dei modelli che fanno nevicare almeno 1 cm).
const snowTempOf = (day) => (day?.models ? median(Object.values(day.models).map((m) => (m.snow >= 1 ? m.tSnow : null))) : null);

/** Neve caduta negli ultimi giorni passati (cm, mediana dei modelli): tutto quello che sappiamo del fondo. */
function recentBase(past) {
  return sum((past || []).slice(-ADVICE.baseDays).map(snowOf));
}

/** Il giudizio di un posto per un giorno: { verdict: 'vai' | 'cautela' | 'no', score, reasons[] }. */
function judgeDay(entry, i, home = null) {
  const { summary, windows, elev } = entry;
  const d = summary.days[i];
  const w = windows?.[i];
  if (!d || !w || w.status === 'nd') return null;
  const past = summary.past || [];
  const pw = powderDays([...past, ...summary.days], elev, past.length)[i];
  const sb = entry.stationBase || null; // { cm, name, alt }: neve misurata al suolo
  const snow = snowOf(d);
  const wind = d.wind?.speed ?? null;
  const reasons = [];
  const flags = []; // avvisi (pericolo, vento, caldo...) da mostrare a parte
  const flag = (t) => {
    reasons.push(t);
    flags.push(t);
  };

  // Pericolo: bollettino e segnali (js/window.js).
  const critical = w.signals.find((s) => s.id === 'critical' && s.level !== 'info');
  // "Troppa neve fresca" da sola pesa meno (scelta di Riccardo, 10/12): non boccia e non frena il "vai",
  // resta un avviso. Vento, pioggia, rigelo, strati e bollettino contano di più.
  const others = w.signals.some((s) => s.level !== 'info' && s.id !== 'critical');
  const snowOnly = !!critical && !others && !(w.bulletinMax >= 3);
  const status = snowOnly ? (w.weatherOk === false ? 'meteo' : 'aperta') : w.status;
  if (status === 'chiusa') {
    if (w.bulletinMax >= 4) flag(`pericolo valanghe ${w.bulletinMax} (forte)`);
    else if (w.signals.some((s) => s.id === 'rain')) flag('pioggia sulla neve');
    else if (critical) flag('troppa neve fresca insieme');
    else if (w.signals.some((s) => s.id === 'noRefreeze')) flag('notte sopra 0 °C, neve molle');
    else flag('segnali di pericolo');
  } else {
    if (w.bulletinMax >= 3) flag(`pericolo valanghe ${w.bulletinMax} (marcato)`);
    if (critical) flag('molta neve fresca: attenzione');
    if (w.signals.some((s) => s.id === 'windSlab' && s.level === 'avviso')) flag('accumuli di neve ventata');
    if (w.signals.some((s) => s.id === 'firstSun')) flag('primo sole dopo la nevicata');
  }

  // Neve.
  if (pw?.score >= 4 || snow >= ADVICE.dayMin) {
    const q = pw?.label ? pw.label.toLowerCase() : '';
    const soft = pw?.ratio >= POWDER.lightRatio ? ', leggera' : '';
    reasons.push(snow >= ADVICE.dayMin ? `+${cm(snow)} cm${q && q !== 'niente polvere' ? `, polvere ${q}${soft}` : ''}` : `polvere ${q}`);
  } else if (!sb) reasons.push('niente neve nuova, nessuna stazione vicina');
  if (sb) reasons.push(`fondo ${Math.round(sb.cm)} cm (${sb.name}, ${Math.round(sb.alt)} m)`);

  // Vento e temperatura.
  if (wind != null && wind >= ADVICE.windStrong) flag(`vento forte in quota (${Math.round(wind)} km/h)`);
  else if (wind != null && wind < 20 && snow >= ADVICE.dayMin) reasons.push('vento debole');
  if (d.freezingMax != null && d.freezingMax > elev + 200) flag('zero termico sopra la quota');
  else if (d.tMax != null && d.tMax > 1 && status !== 'chiusa') flag('caldo, neve che si appesantisce');
  else if (d.tMax != null && d.tMax < -8) flag('molto freddo');
  if (w.noBulletin && status !== 'chiusa') reasons.push('senza bollettino');

  // Fondo vecchio: neve misurata meno quella caduta negli ultimi giorni passati.
  const all3 = [...past, ...summary.days];
  const fresh3 = sum(all3.slice(Math.max(0, past.length + i - 2), past.length + i + 1).map(snowOf));
  const oldBase = sb ? Math.max(0, sb.cm - sum(past.slice(-ADVICE.basePast).map(snowOf))) : null;
  const thin = oldBase != null && oldBase < ADVICE.thinBase && fresh3 >= ADVICE.thinFresh;
  if (thin && status !== 'chiusa') flag('tanta neve fresca su fondo sottile');

  // Strati: nei giorni di neve fino a questo, un giorno di neve molto più calda dopo uno di neve fredda.
  const snowDays = [...past, ...summary.days.slice(0, i + 1)].slice(-3).filter((x) => snowOf(x) >= ADVICE.dayMin);
  const temps = snowDays.map(snowTempOf).filter((t) => t != null);
  let layered = false;
  for (let a = 0; a < temps.length; a++) for (let b = a + 1; b < temps.length; b++) if (temps[b] - temps[a] >= ADVICE.layerJump) layered = true;
  if (layered && status !== 'chiusa') flag('neve pesante sopra neve leggera: strati deboli');

  // Giorno nuvoloso o ventoso: in alto poca visibilità e neve spostata, meglio i posti più bassi.
  const top = entry.top ?? elev;
  const badDay = (d.cloud != null && d.cloud >= ADVICE.badCloud) || (wind != null && wind >= ADVICE.windStrong);
  let topAdj = 0;
  if (badDay && top >= ADVICE.highTop) {
    topAdj = -Math.min(4, 1 + Math.floor((top - ADVICE.highTop) / ADVICE.highStep));
    if (status !== 'chiusa') flag('nuvole o vento: in alto peggio');
  } else if (badDay && top <= ADVICE.lowTop) topAdj = ADVICE.lowBonus;


  // Retrospettiva: i due giorni prima e il giorno stesso, in fila (neve e vento).
  const all = [...past, ...summary.days];
  const at = past.length + i;
  const span = [at - 2, at - 1, at].map((k) => all[k]);
  const series = (get, round) => span.map((x) => (x == null || get(x) == null ? '–' : round(get(x))));
  const snows = series(snowOf, (v) => String(Math.round(v)));
  const winds = series((x) => x.wind?.speed, (v) => String(Math.round(v)));
  // Riassunto per la scheda chiusa: neve dei 3 giorni, se ha fatto tanto vento (il peggiore dei 3), bollettino.
  const snow3 = sum(span.map((x) => (x ? Math.round(snowOf(x)) : 0)));
  const windTop = Math.max(0, ...span.map((x) => x?.wind?.speed ?? 0));
  const windSum = windTop >= ADVICE.windNo ? 'vento molto forte' : windTop >= ADVICE.windStrong ? 'vento forte' : windTop >= 20 ? 'vento moderato' : 'poco vento';
  const bulSum = w.bulletinMax != null ? `grado ${w.bulletinMax}` : 'senza bollettino';
  const gusts = series((x) => x.gustMax, (v) => String(Math.round(v)));
  const gustTop = Math.max(0, ...span.map((x) => x?.gustMax ?? 0));
  const fmt = (a) => `${a[0]}, ${a[1]}, ${a[2]}`;
  const plus = (a) => `${a[0]} + ${a[1]} + ${a[2]}`;
  const windWord = wind == null ? '' : wind >= ADVICE.windNo ? 'molto forte' : wind >= ADVICE.windStrong ? 'forte' : wind >= 20 ? 'moderato' : 'debole';
  const q = pw?.label && pw.score >= 4 ? `polvere ${pw.label.toLowerCase()}${pw.ratio >= POWDER.lightRatio ? ', leggera' : ''}` : '';
  const facts = {
    snow: `${snow3} cm in 3 giorni (${plus(snows)})${q ? ` · ${q}` : ''}`,
    wind: `fino a ${Math.round(windTop)} km/h (${fmt(winds)})${windWord ? ` · oggi ${windWord}` : ''}`,
    gust: gustTop > 0 ? `fino a ${Math.round(gustTop)} km/h (${fmt(gusts)})` : 'n.d.',
    base: sb ? `${Math.round(sb.cm)} cm misurati (${sb.name}, ${Math.round(sb.alt)} m)` : 'nessuna stazione vicina',
    slab: w.slabSource ? `possibili ${w.loaded?.length === 8 ? 'su tutti i versanti' : `a ${w.loaded.join(', ')}`} (${w.slabSource === 'bollettino' ? 'dal bollettino' : 'stima dal vento'})` : 'nessun segnale',
    bulletin: w.bulletinMax != null ? `grado ${w.bulletinMax}${w.bulletinMax >= 4 ? ' (forte)' : w.bulletinMax === 3 ? ' (marcato)' : ''}` : 'non ancora uscito',
  };

  let verdict;
  if (status === 'chiusa') verdict = 'no';
  else if (status === 'avvisi' || status === 'meteo') verdict = 'cautela';
  else verdict = pw?.score >= 4 || (sb && sb.cm >= ADVICE.stationOk) ? 'vai' : 'cautela';
  // Senza bollettino mai "vai qui": al massimo con cautela (il bollettino ha l'ultima parola).
  if (verdict === 'vai' && w.noBulletin) verdict = 'cautela';
  // Vento troppo forte: meglio di no, anche con tanta neve.
  const gust = d.gustMax ?? null;
  if ((wind != null && wind >= ADVICE.windNo) || (gust != null && gust >= ADVICE.gustNo)) {
    verdict = 'no';
    flags.unshift(wind != null && wind >= ADVICE.windNo ? `vento molto forte (${Math.round(wind)} km/h)` : `raffiche fortissime (${Math.round(gust)} km/h)`);
    reasons.unshift(flags[0]);
  }
  // Fondo misurato dalla stazione: poco fondo abbassa il giudizio, una grossa nevicata lo rialza di un gradino.
  if (sb && verdict !== 'no') {
    const lift = (pw?.score ?? 0) >= ADVICE.freshLifts ? 1 : 0;
    // Una stazione molto più in basso del posto misura meno del vero fondo in alto: al peggio cautela.
    const below = sb.alt < elev - ADVICE.stationBelow;
    const level = sb.cm < ADVICE.stationNo ? (below ? 1 : 0) : sb.cm < ADVICE.stationOk ? 1 : 2; // 0 no, 1 cautela, 2 libero
    const cap = Math.min(2, level + lift);
    if (cap === 0) verdict = 'no';
    else if (cap === 1 && verdict === 'vai') verdict = 'cautela';
  }

  // Punteggio per ordinare dentro lo stesso gruppo: neve nuova, fondo, meno vento.
  // Casa dell'utente (facoltativa): piccolo vantaggio ai posti raggiungibili in circa 2 ore.
  const drive = home && entry.lat != null ? driveMinutes(home, entry) : null;
  const near = drive != null && drive <= ADVICE.driveNearMin;
  const homePts = near ? ADVICE.homeBonus : 0;
  // Fasce di viaggio: dentro lo stesso giudizio i posti si ordinano prima per fascia, poi per punteggio.
  // Fasce di neve fresca (3 giorni): l'app è "polvere", chi ha poca neve nuova scende sotto gli altri.
  // Vento forte (40+ km/h) scende di una fascia, vento molto forte (50+) di due: neve spostata e creste scoperte.
  const snowTier = (snow3 >= 15 ? 0 : snow3 >= 5 ? 1 : 2) + (wind != null && wind >= ADVICE.windStrong ? 1 : 0) + (wind != null && wind >= 50 ? 1 : 0);
  const band = drive == null || drive <= 120 ? 0 : drive <= 150 ? 1 : drive <= 180 ? 2 : 3;
  const score = (pw?.score ?? 0) + Math.min(oldBase ?? 0, ADVICE.baseCap) / ADVICE.baseStep - (thin ? ADVICE.thinMalus : 0) - (layered ? ADVICE.layerMalus : 0) + topAdj - (snowOnly ? ADVICE.snowMalus : 0) - (wind != null && wind >= ADVICE.windStrong ? 6 : 0) + homePts - (w.bulletinMax >= 3 ? ADVICE.gradeMalus : 0);
  return { id: entry.id, name: entry.name, elev, verdict, score, near, band, snowTier, reasons: reasons.slice(0, 4), flags: flags.slice(0, 3), facts, summary: { snow3, windWord: windSum, windStrong: windTop >= ADVICE.windStrong, bulletin: bulSum }, bulletinMax: w.bulletinMax ?? null };
}

/** La perturbazione in 2-4 frasi, dai posti dell'elenco (quota metà, mediana dei modelli). */
function stormSummary(entries) {
  const withData = entries.filter((e) => e.summary?.days?.length);
  if (!withData.length) return null;
  const n = Math.min(5, Math.min(...withData.map((e) => e.summary.days.length)));
  const dates = withData[0].summary.days.slice(0, n).map((d) => d.date);
  const perDay = dates.map((_, i) => median(withData.map((e) => snowOf(e.summary.days[i]))));
  const totals = withData.map((e) => ({ name: e.name, total: sum(e.summary.days.slice(0, ADVICE.days).map(snowOf)), e }));
  const top = [...totals].sort((a, b) => b.total - a.total)[0];
  const lines = [];

  const snowyIdx = perDay.map((v, i) => (v >= ADVICE.dayMin ? i : -1)).filter((i) => i >= 0);
  let near = snowyIdx.filter((i) => i < ADVICE.days);
  // Neve solo in pochi posti: la mediana resta sotto soglia, i giorni si leggono dal posto più colpito.
  let local = false;
  let amount = perDay;
  if (!near.length && top.total >= ADVICE.stormMin) {
    local = true;
    amount = dates.map((_, i) => snowOf(top.e.summary.days[i]));
    const most = Math.max(...amount.slice(0, ADVICE.days));
    near = amount.slice(0, ADVICE.days).map((v, i) => (v >= Math.min(ADVICE.dayMin, most) ? i : -1)).filter((i) => i >= 0);
  }
  let headline;
  if (top.total < ADVICE.stormMin) {
    headline = 'Nessuna nevicata importante nei prossimi giorni';
    lines.push('Tempo stabile, poca o nessuna neve fresca: conta quella che c\'è già.');
  } else {
    const from = near[0];
    const to = near[near.length - 1];
    const best = near.reduce((b, i) => (amount[i] > amount[b] ? i : b), near[0]);
    const what = local ? 'Neve solo in alcuni posti,' : 'Neve';
    headline = from === to ? `${what} ${dayLabel(dates[from], from)}` : `${what} da ${dayLabel(dates[from], from)} a ${dayLabel(dates[to], to)}`;
    lines.push(
      local
        ? `Il più colpito è ${top.name}, circa ${cm(top.total)} cm in 3 giorni. In quasi tutti gli altri poca o nessuna neve fresca.`
        : `Giorno più nevoso: ${dayLabel(dates[best], best)}, circa ${cm(perDay[best])} cm (mediana tra i posti). Il più colpito è ${top.name}, circa ${cm(top.total)} cm in 3 giorni.`
    );
    // Come cade: temperatura e vento del posto più colpito, nel giorno più nevoso.
    const day = top.e.summary.days[best];
    const bits = [];
    const tm = median(Object.values(day.models).map((m) => (m.snow >= 1 ? m.tSnow : null)));
    if (tm != null) bits.push(tm <= -6 ? 'neve fredda e leggera' : tm >= -2 ? 'neve pesante, poco fredda' : 'neve di qualità media');
    if (day.wind?.speed != null) bits.push(day.wind.speed >= ADVICE.windStrong ? `vento forte in quota (${Math.round(day.wind.speed)} km/h): la neve verrà spostata` : day.wind.speed >= 20 ? 'vento moderato' : 'vento debole');
    if (day.freezingMax != null && day.freezingMax > top.e.elev) bits.push(`zero termico a ${Math.round(day.freezingMax / 100) * 100} m, sopra la quota: pioggia o neve bagnata`);
    if (bits.length) lines.push(`${bits[0][0].toUpperCase()}${bits[0].slice(1)}${bits.length > 1 ? `, ${bits.slice(1).join(', ')}` : ''}.`);
    // I modelli sono d'accordo?
    const d = top.e.summary.days[best];
    if (d?.snow && d.snow.max > ADVICE.uncertain * Math.max(d.snow.median, 2) + 5) {
      lines.push(`Modelli in disaccordo: da ${cm(d.snow.min)} a ${cm(d.snow.max)} cm. Ricontrolla domani.`);
    }
  }
  // Dopo i 3 giorni: segnale lontano, sempre detto come incerto.
  const later = perDay.map((v, i) => (i >= ADVICE.days && v >= 8 ? i : -1)).find((i) => i >= 0);
  if (later != null) lines.push(`Più avanti, ${dayLabel(dates[later], later)}, si vede un'altra nevicata (circa ${cm(perDay[later])} cm): per ora è un'ipotesi.`);
  return { headline, lines };
}

/** Tutto il consiglio: perturbazione e, per ogni giorno, i posti in tre gruppi. */
function buildAdvice(entries, home = null) {
  const usable = entries.filter((e) => e.summary?.days?.length && e.windows);
  if (!usable.length) return null;
  const days = [];
  for (let i = 0; i < ADVICE.days; i++) {
    const items = usable.map((e) => judgeDay(e, i, home)).filter(Boolean);
    if (!items.length) continue;
    const by = (v) => items.filter((x) => x.verdict === v).sort((a, b) => a.snowTier - b.snowTier || a.band - b.band || b.score - a.score);
    days.push({ index: i, date: usable[0].summary.days[i].date, vai: by('vai'), cautela: by('cautela'), no: by('no') });
  }
  return { storm: stormSummary(usable), days };
}

const rad = (d) => (d * Math.PI) / 180;
/** Stima del tempo di guida da casa (minuti): linea d'aria x fattore montagna. Senza chiavi né servizi esterni. */
function driveMinutes(a, b) {
  // Casa vicino a Legnano: tempi stimati posto per posto (la linea d'aria sbaglia molto oltre le Alpi).
  if (km(a, LEGNANO) < 25) {
    const pr = PRESETS.find((p) => DRIVE_FROM_LEGNANO[p.name] != null && km(p, b) < 3);
    if (pr) return DRIVE_FROM_LEGNANO[pr.name];
  }
  return km(a, b) * ADVICE.driveMinPerKm;
}
/** Km in linea d'aria tra due punti {lat, lon}. */
function km(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Raggi (km in linea d'aria da casa) tra cui scegliere nella scheda Dove. */
const RADII = [90, 110, 130, 150];

/** Solo i posti entro `radius` km da casa. Senza casa o senza raggio: tutti. */
function withinRadius(entries, home, radius) {
  if (!home || !radius) return entries;
  return entries.filter((e) => e.lat != null && km(home, e) <= radius);
}

/**
 * I posti su cui fare il consiglio: tutti quelli dell'app (i primi e quelli aggiunti da chi la usa,
 * anche solo "visti") più i pallini della mappa che non sono già uno di quelli (entro 1,5 km).
 * I pallini diventano posti veri solo se l'utente li apre.
 */
function advicePlaces(places, presets, slug) {
  const mine = places.filter((p) => p && p.elevations);
  const extra = presets
    .filter((pr) => !mine.some((p) => km(p, pr) < 1.5))
    .map((pr) => ({
      id: `pin-${slug(pr.name)}`,
      name: pr.name,
      lat: pr.lat,
      lon: pr.lon,
      region: pr.region,
      elevations: pr.elevations,
      preset: pr,
    }));
  return [...mine, ...extra];
}

/**
 * Fondo misurato: la stessa stazione della pagina del posto (quota simile); se non c'è,
 * quella con la quota più vicina entro 9 km, sullo stesso versante.
 */
function stationBase(place, stations, elev, now = Date.now()) {
  const st = nearestSnow(place, stations || [], elev, now) || nearestSnow(place, stations || [], elev, now, { maxDiff: Infinity });
  return st ? { cm: st.snow, name: st.n || st.name || 'stazione', alt: st.alt } : null;
}

Object.assign(P, { ADVICE, weekdayName, dayLabel, recentBase, judgeDay, stormSummary, buildAdvice, driveMinutes, km, RADII, withinRadius, advicePlaces, stationBase });
})();
// ----- js/geo.js -----
(() => {
// Calcoli per i posti aggiunti dall'utente: quote proposte e zona valanghe.
// Funzioni pure (niente rete), provate in tests/geo.test.js.

// Zone note, con il codice usato dai bollettini EAWS.
const REGION_OPTIONS = [
  { code: 'IT-23', name: "Valle d'Aosta" },
  { code: 'IT-21', name: 'Piemonte' },
  { code: 'IT-25', name: 'Lombardia' },
  { code: 'IT-32-BZ', name: 'Alto Adige' },
  { code: 'IT-32-TN', name: 'Trentino' },
  { code: 'IT-34', name: 'Veneto' },
  { code: 'IT-36', name: 'Friuli Venezia Giulia' },
  { code: 'IT-42', name: 'Liguria' },
  { code: 'CH', name: 'Svizzera' },
  { code: 'FR', name: 'Francia' },
  { code: 'AT', name: 'Austria' },
  { code: 'DE', name: 'Germania' },
  { code: 'SI', name: 'Slovenia' },
  { code: 'ALTRO', name: 'Altra zona' },
];

const regionName = (code) => REGION_OPTIONS.find((r) => r.code === code)?.name;

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’`]/g, "'")
    .trim();

const ADMIN1 = {
  "valle d'aosta": 'IT-23',
  "vallee d'aoste": 'IT-23',
  'aosta valley': 'IT-23',
  piemonte: 'IT-21',
  piedmont: 'IT-21',
  lombardia: 'IT-25',
  lombardy: 'IT-25',
  veneto: 'IT-34',
  'friuli venezia giulia': 'IT-36',
  'friuli-venezia giulia': 'IT-36',
  liguria: 'IT-42',
};

/** Zona da un risultato della ricerca Open-Meteo (admin1/admin2/country_code). */
function regionFromGeocoding(r) {
  const cc = String(r?.country_code || '').toUpperCase();
  if (cc === 'IT') {
    const a1 = norm(r.admin1);
    if (ADMIN1[a1]) return ADMIN1[a1];
    if (a1.startsWith('trentino')) {
      const a2 = norm(r.admin2);
      return /bolzano|bozen|alto adige|sudtirol/.test(a2) ? 'IT-32-BZ' : 'IT-32-TN';
    }
    return 'ALTRO';
  }
  return REGION_OPTIONS.some((o) => o.code === cc) ? cc : 'ALTRO';
}

/** Zona dalla risposta "reverse" di Nominatim (codici ISO 3166-2). */
function regionFromNominatim(address = {}) {
  const lvl4 = String(address['ISO3166-2-lvl4'] || '').toUpperCase();
  const lvl6 = String(address['ISO3166-2-lvl6'] || '').toUpperCase();
  const cc = String(address.country_code || '').toUpperCase();
  if (lvl4 === 'IT-32') return lvl6 === 'IT-BZ' ? 'IT-32-BZ' : 'IT-32-TN';
  if (lvl4.startsWith('IT-')) return REGION_OPTIONS.some((o) => o.code === lvl4) ? lvl4 : 'ALTRO';
  // Austria: EAWS usa AT-07 (Tirolo), AT-08 (Vorarlberg)…
  const at = lvl4.match(/^AT-(\d)$/);
  if (at) return `AT-0${at[1]}`;
  return REGION_OPTIONS.some((o) => o.code === cc) ? cc : 'ALTRO';
}

/**
 * Punto da un link, per esempio da Traccia: #/aggiungi?lat=45.98&lon=7.73&quota=2475&nome=Cervinia.
 * Ritorna { lat, lon, name, baseElevation } oppure null se mancano o non sono valide le coordinate.
 */
function pointFromParams(params) {
  const num = (k) => (params.get(k) == null || params.get(k) === '' ? NaN : Number(params.get(k)));
  const lat = num('lat'), lon = num('lon');
  if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return null;
  const q = num('quota');
  const name = (params.get('nome') || '').trim().slice(0, 80);
  return { lat, lon, name, baseElevation: Number.isFinite(q) ? q : undefined };
}

/** Nome leggibile del punto dalla risposta di Nominatim. */
function nameFromNominatim(data) {
  const a = data?.address || {};
  return a.hamlet || a.village || a.town || a.city || a.municipality || a.county || data?.name || '';
}

/**
 * Griglia di punti attorno a (lat, lon) entro `radiusKm`, centro per primo.
 * Con steps = 4 sono 49 punti (l'API delle quote ne accetta fino a 100).
 */
function gridPoints(lat, lon, radiusKm = 4, steps = 4) {
  const kmLat = 111.32;
  const kmLon = 111.32 * Math.cos((lat * Math.PI) / 180);
  const pts = [{ lat, lon }];
  for (let i = -steps; i <= steps; i++) {
    for (let j = -steps; j <= steps; j++) {
      if ((i === 0 && j === 0) || i * i + j * j > steps * steps) continue;
      const dy = (radiusKm * i) / steps;
      const dx = (radiusKm * j) / steps;
      pts.push({ lat: +(lat + dy / kmLat).toFixed(5), lon: +(lon + dx / kmLon).toFixed(5) });
    }
  }
  return pts;
}

const round = (m, step = 10) => Math.round(m / step) * step;

/**
 * Quote proposte: valle = quota del punto scelto, cima = punto più alto entro il raggio,
 * metà = a metà strada. Arrotondate a 10 m. `samples` sono le quote della griglia.
 */
function proposeElevations(base, samples = []) {
  const valid = samples.filter((v) => Number.isFinite(v));
  if (!Number.isFinite(base)) base = valid[0];
  if (!Number.isFinite(base)) return null;
  const top = Math.max(base, ...valid);
  const valle = round(base);
  const cima = round(top);
  const meta = Math.min(cima, Math.max(valle, round((valle + cima) / 2, 50)));
  return { valle, meta, cima };
}

/** Controlla le quote inserite. Restituisce un messaggio d'errore o null. */
function checkElevations({ valle, meta, cima }) {
  const all = [valle, meta, cima];
  if (all.some((v) => !Number.isFinite(v))) return 'Inserisci tutte e tre le quote.';
  if (all.some((v) => v < 0 || v > 4810)) return 'Le quote devono essere tra 0 e 4810 m.';
  if (!(valle <= meta && meta <= cima)) return 'Le quote devono crescere: valle ≤ metà ≤ cima.';
  return null;
}

function slug(s) {
  return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'posto';
}

Object.assign(P, { REGION_OPTIONS, regionName, regionFromGeocoding, regionFromNominatim, pointFromParams, nameFromNominatim, gridPoints, proposeElevations, checkElevations, slug });
})();
// Widget iPhone (app Scriptable). Due widget in uno script, scelti dal campo "Parameter":
//   casa               meteo di casa (Legnano), senza neve né valanghe
//   classifica [km]    posti vicini, come la scheda Dove (km in linea d'aria, di base 130)
const APP_URL = 'https://vizz00.github.io/polvere/';
const HOME = { id: 'casa', name: 'Legnano', lat: 45.597, lon: 8.917, elevations: { valle: 199 }, single: true };
const RADIUS_KM = 130;

const C = {
  bg: new Color('#0a1530'), bg2: new Color('#13214a'), text: new Color('#f2f7ff'), muted: new Color('#93a6cf'),
  ice: new Color('#8fe3ff'), ok: new Color('#3ecf8e'), warn: new Color('#ffb35c'),
};
const { loadForecast, loadAdviceForecast, loadAvalanche, evaluateWindows, buildAdvice, advicePlaces, stationBase, withinRadius, loadStations, PRESETS, LEGNANO, slug } = P;

const WD = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
const weekday = (iso) => WD[new Date(`${iso}T12:00:00Z`).getUTCDay()];
const deg = (t) => (t == null ? '–' : `${Math.round(t) || 0}°`);

/** Icona del cielo, con la stessa idea dell'app: goccia se piove, nuvola solo se è nuvoloso. */
function sky(rain, cloud, tMax) {
  if ((rain ?? 0) >= 1) return tMax != null && tMax <= 1 ? ['snowflake', C.ice] : ['drop.fill', C.ice];
  if ((cloud ?? 0) >= 70) return ['cloud.fill', C.muted];
  if ((cloud ?? 0) >= 40) return ['cloud.sun.fill', C.muted];
  return ['sun.max.fill', C.warn];
}

function text(stack, str, size, color = C.text, weight = 'medium') {
  const t = stack.addText(String(str));
  t.font = weight === 'bold' ? Font.boldRoundedSystemFont(size) : Font.mediumRoundedSystemFont(size);
  t.textColor = color;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.7;
  return t;
}
function symbol(stack, name, size, color) {
  const i = stack.addImage(SFSymbol.named(name).image);
  i.imageSize = new Size(size, size);
  i.tintColor = color;
}
function row(parent) {
  const s = parent.addStack();
  s.layoutHorizontally();
  s.centerAlignContent();
  return s;
}
function column(parent) {
  const s = parent.addStack();
  s.layoutVertically();
  return s;
}

function baseWidget(url, title) {
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [C.bg2, C.bg];
  g.locations = [0, 1];
  w.backgroundGradient = g;
  w.url = url;
  w.setPadding(14, 14, 14, 14);
  const h = row(w);
  const logo = h.addImage(Image.fromData(Data.fromBase64String(ICON_PNG)));
  logo.imageSize = new Size(18, 18);
  logo.cornerRadius = 4;
  h.addSpacer(5);
  text(h, 'p', 14, C.text, 'bold');
  text(h, '.', 14, C.ice, 'bold');
  h.addSpacer();
  if (title) text(h, title, 14, C.text, 'bold');
  w.addSpacer(8);
  return w;
}

function failWidget(url, title) {
  const w = baseWidget(url, title);
  text(w, 'Dati non disponibili', 13, C.muted);
  text(w, 'Riprova più tardi', 11, C.muted);
  w.addSpacer();
  return w;
}

// ---------- casa ----------
async function homeData() {
  const data = await loadForecast([HOME]);
  return data.byPlace[HOME.id].valle;
}

/** I prossimi 3 giorni in colonne: giorno, cielo, massima e minima. */
function nextDays(parent, days, small) {
  days.slice(1, 4).forEach((d, i) => {
    if (i) { if (small) parent.addSpacer(); else parent.addSpacer(14); }
    const c = column(parent);
    text(c, weekday(d.date), small ? 10 : 11, C.muted);
    c.addSpacer(3);
    const [ic, col] = sky(d.rain, d.cloud, d.tMax);
    symbol(c, ic, small ? 16 : 20, col);
    c.addSpacer(3);
    text(c, deg(d.tMax), small ? 13 : 14, C.text, 'bold');
    text(c, deg(d.tMin), small ? 11 : 12, C.muted);
    if (!small) text(c, (d.rain ?? 0) >= 0.5 ? `${Math.round(d.rain) || 1} mm` : ' ', 10, C.ice);
  });
}

function homeWidget(s, family) {
  const w = baseWidget(APP_URL, HOME.name);
  const today = s.days[0];
  const now = s.now || {};
  const [icon, color] = sky((now.precip ?? 0) > 0.1 ? 9 : 0, now.cloud, now.temp);
  if (family === 'small') {
    const top = row(w);
    text(top, deg(now.temp ?? today.tMax), 28, C.text, 'bold');
    top.addSpacer(5);
    symbol(top, icon, 20, color);
    top.addSpacer();
    const mm = column(top);
    text(mm, `max ${deg(today.tMax)}`, 11, C.muted);
    text(mm, `min ${deg(today.tMin)}`, 11, C.muted);
    w.addSpacer(9);
    nextDays(row(w), s.days, true);
  } else {
    const top = row(w);
    const left = column(top);
    const big = row(left);
    text(big, deg(now.temp ?? today.tMax), 38, C.text, 'bold');
    big.addSpacer(6);
    symbol(big, icon, 24, color);
    text(left, `max ${deg(today.tMax)}  min ${deg(today.tMin)}`, 12, C.muted);
    const extra = row(left);
    const rain = today.rain ?? 0;
    if (rain >= 0.5) { symbol(extra, 'drop.fill', 11, C.ice); extra.addSpacer(3); text(extra, `${Math.round(rain) || 1} mm`, 12, C.ice); extra.addSpacer(8); }
    const wind = today.wind?.speed;
    if (wind != null) { symbol(extra, 'wind', 12, C.muted); extra.addSpacer(3); text(extra, `${Math.round(wind)} km/h`, 12, C.muted); }
    top.addSpacer();
    nextDays(top, s.days, false);
  }
  w.addSpacer();
  w.refreshAfterDate = new Date(Date.now() + 60 * 60000);
  return w;
}

// ---------- classifica ----------
async function rankData(radius) {
  const home = { name: HOME.name, ...LEGNANO };
  const places = withinRadius(advicePlaces([], PRESETS, slug), home, radius);
  if (!places.length) return { empty: true, radius };
  const [data, aval, st] = await Promise.all([
    loadAdviceForecast(places),
    loadAvalanche(places, { store: 'mm.avalanche-advice.v1' }).catch(() => null),
    loadStations().catch(() => null),
  ]);
  const entries = places
    .map((p) => {
      const band = p.single ? 'valle' : 'meta';
      const summary = data.byPlace[p.id];
      if (!summary) return null;
      const e = aval?.byPlace?.[p.id];
      const bulletinFor = (date) => (!e ? null : date === aval.today ? e.today : date === aval.tomorrow ? e.tomorrow : null);
      return { id: p.id, name: p.name, lat: p.lat, lon: p.lon, elev: p.elevations[band], top: p.elevations.cima ?? p.elevations[band], summary, stationBase: stationBase(p, st?.stations, p.elevations[band]), windows: evaluateWindows(summary, p.elevations[band], { bulletinFor }) };
    })
    .filter(Boolean);
  const advice = buildAdvice(entries, home);
  if (!advice?.days.length) return { empty: true, radius };
  // Fino a mezzogiorno interessa oggi, poi domani.
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', hour12: false }).format(new Date()));
  const i = hour < 12 || advice.days.length < 2 ? 0 : 1;
  return { day: advice.days[i], label: i === 0 ? 'oggi' : 'domani', radius };
}

// Grado valanghe nei colori della scala europea.
const GRADE = { 1: '#ccff66', 2: '#ffff00', 3: '#ff9900', 4: '#ff0000', 5: '#a50000' };
function gradeBadge(parent, grade, small) {
  const b = row(parent);
  b.size = new Size(small ? 13 : 17, small ? 14 : 17);
  b.cornerRadius = 4;
  if (GRADE[grade]) b.backgroundColor = new Color(GRADE[grade]);
  b.addSpacer();
  text(b, grade ?? '–', small ? 10 : 12, GRADE[grade] ? (grade >= 4 ? C.text : C.bg) : C.muted, 'bold');
  b.addSpacer();
}

// Nomi lunghi accorciati perché stiano su una riga.
function shortName(name, family) {
  const n = name.replace(/\s*\(.*\)/, '').replace('Rifugio', 'Rif.');
  return family === 'small' ? n.replace('Passo del ', 'P. ').replace('Chiesa in ', '').replace('Rif. ', '') : n;
}

function rankWidget(r, family) {
  const url = `${APP_URL}#/consiglio`;
  if (r.empty) {
    const w = baseWidget(url, 'Dove');
    text(w, `Nessun posto entro ${r.radius} km`, 13, C.muted);
    w.addSpacer();
    return w;
  }
  const w = baseWidget(url, `Dove ${r.label}`);
  const max = family === 'small' ? 4 : family === 'large' ? 10 : 4;
  const list = [...r.day.vai.map((x) => [x, 'circle.fill', C.ok]), ...r.day.cautela.map((x) => [x, 'triangle.fill', C.warn])].slice(0, max);
  if (!list.length) {
    text(w, 'Meglio di no ovunque', 14, C.text, 'bold');
    text(w, 'Apri Dove per i motivi', 11, C.muted);
  }
  list.forEach(([x, shape, color], i) => {
    if (i) w.addSpacer(family === 'large' ? 11 : 7);
    const line = row(w);
    symbol(line, shape, 9, color);
    line.addSpacer(7);
    text(line, shortName(x.name, family), family === 'small' ? 12 : 14, C.text, 'bold');
    line.addSpacer();
    if (family !== 'small') {
      symbol(line, 'snowflake', 10, C.ice);
      line.addSpacer(3);
    }
    text(line, family === 'small' ? Math.round(x.summary.snow3) : `${Math.round(x.summary.snow3)} cm`, family === 'small' ? 11 : 12, C.ice, 'bold');
    line.addSpacer(family === 'small' ? 5 : 10);
    gradeBadge(line, x.bulletinMax, family === 'small');
  });
  if (family === 'large' && list.length) {
    w.addSpacer(12);
    text(w, `Neve: 2 giorni prima + ${r.label}`, 10, C.muted);
  }
  w.addSpacer();
  w.refreshAfterDate = new Date(Date.now() + 3 * 60 * 60000);
  return w;
}

// ---------- avvio ----------
async function build(mode, family) {
  const [kind, km] = mode.trim().toLowerCase().split(/\s+/);
  const isRank = kind.startsWith('class');
  try {
    return isRank ? rankWidget(await rankData(Number(km) || RADIUS_KM), family) : homeWidget(await homeData(), family);
  } catch (err) {
    console.error(String(err?.stack || err));
    return failWidget(isRank ? `${APP_URL}#/consiglio` : APP_URL, isRank ? 'Dove' : HOME.name);
  }
}

if (config.runsInWidget) {
  Script.setWidget(await build(args.widgetParameter || 'casa', config.widgetFamily || 'medium'));
} else {
  const a = new Alert();
  a.title = 'polvere.';
  a.message = 'Quale anteprima?';
  a.addAction('Casa');
  a.addAction('Classifica');
  a.addCancelAction('Chiudi');
  const i = await a.presentSheet();
  if (i >= 0) await (await build(i === 0 ? 'casa' : 'classifica', 'medium')).presentMedium();
}
Script.complete();

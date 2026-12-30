// "Consiglio": la perturbazione in poche righe e, per ognuno dei prossimi 3 giorni,
// dove andare e dove no tra i posti dell'elenco. Solo regole fisse (nessuna rete, nessun costo).
//
// Il bollettino valanghe ha l'ultima parola: un posto in pericolo (✕, grado 4-5) non viene mai consigliato;
// con attenzione (▲, es. grado 3) al massimo "con cautela". Il testo non dice mai "sicuro".
import { powderDays, POWDER } from './powder.js';
import { nearestSnow } from './stations.js';
import { PRESETS, DRIVE_FROM_LEGNANO, LEGNANO } from './presets.js';

export const ADVICE = {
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
export const weekdayName = (iso) => WEEKDAY[new Date(`${iso}T12:00:00Z`).getUTCDay()];
export const dayLabel = (iso, i) => (i === 0 ? 'oggi' : i === 1 ? 'domani' : i === 2 ? 'dopodomani' : weekdayName(iso));

const snowOf = (day) => day?.snow?.median ?? 0;
// Temperatura mentre nevica (mediana dei modelli che fanno nevicare almeno 1 cm).
const snowTempOf = (day) => (day?.models ? median(Object.values(day.models).map((m) => (m.snow >= 1 ? m.tSnow : null))) : null);

/** Neve caduta negli ultimi giorni passati (cm, mediana dei modelli): tutto quello che sappiamo del fondo. */
export function recentBase(past) {
  return sum((past || []).slice(-ADVICE.baseDays).map(snowOf));
}

/** Il giudizio di un posto per un giorno: { verdict: 'vai' | 'cautela' | 'no', score, reasons[] }. */
export function judgeDay(entry, i, home = null) {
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
  return { id: entry.id, name: entry.name, preset: !!entry.preset, elev, verdict, score, near, band, snowTier, reasons: reasons.slice(0, 4), flags: flags.slice(0, 3), facts, summary: { snow3, windWord: windSum, windStrong: windTop >= ADVICE.windStrong, bulletin: bulSum }, bulletinMax: w.bulletinMax ?? null };
}

/** La perturbazione in 2-4 frasi, dai posti dell'elenco (quota metà, mediana dei modelli). */
export function stormSummary(entries) {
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
export function buildAdvice(entries, home = null) {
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
export function driveMinutes(a, b) {
  // Casa vicino a Legnano: tempi stimati posto per posto (la linea d'aria sbaglia molto oltre le Alpi).
  if (km(a, LEGNANO) < 25) {
    const pr = PRESETS.find((p) => DRIVE_FROM_LEGNANO[p.name] != null && km(p, b) < 3);
    if (pr) return DRIVE_FROM_LEGNANO[pr.name];
  }
  return km(a, b) * ADVICE.driveMinPerKm;
}
/** Km in linea d'aria tra due punti {lat, lon}. */
export function km(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Raggi (km in linea d'aria da casa) tra cui scegliere nella scheda Dove. */
export const RADII = [90, 110, 130, 150];

/** Solo i posti entro `radius` km da casa. Senza casa o senza raggio: tutti. */
export function withinRadius(entries, home, radius) {
  if (!home || !radius) return entries;
  return entries.filter((e) => e.lat != null && km(home, e) <= radius);
}

/**
 * I posti su cui fare il consiglio: tutti quelli dell'app (i primi e quelli aggiunti da chi la usa,
 * anche solo "visti") più i pallini della mappa che non sono già uno di quelli (entro 1,5 km).
 * I pallini diventano posti veri solo se l'utente li apre.
 */
export function advicePlaces(places, presets, slug) {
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
export function stationBase(place, stations, elev, now = Date.now()) {
  const st = nearestSnow(place, stations || [], elev, now) || nearestSnow(place, stations || [], elev, now, { maxDiff: Infinity });
  return st ? { cm: st.snow, name: st.n || st.name || 'stazione', alt: st.alt } : null;
}

import { fractionAt } from './clouds.js';

// Grafici SVG del dettaglio posto: una linea spessa con la mediana dei modelli
// e linee sottili per ogni modello. Nessuna libreria esterna.

// Larghezza di una "pagina" visibile e giorni che ci stanno: sul telefono 2 giorni (1 unità = 1 pixel),
// su schermi larghi la pagina si allarga e mostra 5 giorni. Gli altri si vedono scorrendo di lato.
let W = 400;
let WIDE = false;
let PAGE_DAYS = 2;
const PAD = { l: 38, r: 8, t: 10, b: 34 };

/** Adatta i grafici alla larghezza disponibile (in pixel). Restituisce true se è cambiato qualcosa. */
export function setChartWidth(px) {
  const wide = px >= 700;
  // Su computer: 1 unità del disegno = 1,15 pixel, così scritte e linee restano di misura giusta.
  const w = wide ? Math.round(px / 1.15) : Math.round(Math.min(px, 640));
  const days = wide ? 5 : 2;
  if (w === W && days === PAGE_DAYS) return false;
  W = w;
  WIDE = wide;
  PAGE_DAYS = days;
  return true;
}

// Larghezza totale del grafico: PAGE_DAYS giorni occupano una pagina, il resto continua a destra.
function geometry(times) {
  const days = new Set(times.map((t) => t.slice(0, 10))).size;
  const pageW = W - PAD.l - PAD.r;
  const plotW = days > PAGE_DAYS ? (pageW * days) / PAGE_DAYS : pageW;
  return { Wd: PAD.l + plotW + PAD.r, plotW, pageW };
}
/** Ora più vicina a una posizione nel grafico (frac = 0..1 della larghezza) e sua posizione esatta. */
export function chartHourAt(times, frac) {
  const { Wd, plotW } = geometry(times);
  const n = times.length;
  const i = Math.max(0, Math.min(n - 1, Math.round(((frac * Wd - PAD.l) / plotW) * (n - 1))));
  return { i, frac: (PAD.l + (i / Math.max(1, n - 1)) * plotW) / Wd };
}
/** Come chartHourAt ma per le barre: la fascia sotto il dito e il suo centro. */
export function chartSlotAt(times, frac) {
  const { Wd, plotW } = geometry(times);
  const n = times.length;
  const slot = plotW / Math.max(1, n - 1);
  const i = Math.max(0, Math.min(n - 1, Math.floor((frac * Wd - PAD.l) / slot)));
  return { i, frac: (PAD.l + i * slot + slot / 2) / Wd };
}
const WEEK = ['D', 'L', 'M', 'M', 'G', 'V', 'S'];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function niceStep(range, target = 4) {
  const raw = range / target;
  const pow = 10 ** Math.floor(Math.log10(raw || 1));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
}

function path(values, x, y) {
  let d = '';
  let pen = false;
  values.forEach((v, i) => {
    if (v == null || Number.isNaN(v)) {
      pen = false;
      return;
    }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    pen = true;
  });
  return d;
}

// Righe verticali a mezzanotte, ore scritte ogni 3 in basso, righe leggere alle 6, 12 e 18,
// etichette dei giorni a mezzogiorno sotto l'asse.
function dayAxis(times, x, top, bottom, labels = true, lineBottom = bottom) {
  let out = '';
  times.forEach((t, i) => {
    const hh = t.slice(11, 13);
    if (hh === '00') out += `<line class="grid-day" x1="${x(i)}" x2="${x(i)}" y1="${top}" y2="${lineBottom}"/>`;
    // Ore scritte ogni 3 (3, 6, 9…), righe leggere solo alle 6, 12 e 18.
    if (Number(hh) % 3 === 0) {
      if (hh === '06' || hh === '12' || hh === '18') out += `<line class="grid-hour" x1="${x(i)}" x2="${x(i)}" y1="${top}" y2="${lineBottom}"/>`;
      if (labels && i > 0) out += `<text class="ax-hour" x="${x(i)}" y="${bottom - 3}" text-anchor="middle">${Number(hh)}</text>`;
    }
    // Data sotto il centro del giorno; oggi, se manca il mezzogiorno, sotto le ore rimaste.
    const day = t.slice(0, 10);
    const noNoon = i === 0 && hh > '12';
    const rest = noNoon ? times.filter((q) => q.startsWith(day)).length : 0;
    if (labels && (hh === '12' || rest >= 2)) {
      const d = new Date(`${t.slice(0, 10)}T12:00:00`);
      const we = d.getDay() === 0 || d.getDay() === 6;
      out += `<text class="ax-day${we ? ' we' : ''}" x="${rest ? x(rest / 2) : x(i)}" y="${bottom + 18}" text-anchor="middle">${WEEK[d.getDay()]} ${d.getDate()}</text>`;
    }
  });
  return out;
}

/**
 * Grafico a linee.
 * opts: { key, unit, min, max, ref: {value, label}, bands: [{from,to,label,cls}], arrows: [deg], highlight, labels }
 */
export function lineChart(series, opts) {
  const H = 232;
  const { times, byModel, median } = series;
  const n = times.length;
  const ids = Object.keys(byModel);
  const all = [...ids.flatMap((id) => byModel[id][opts.key]), ...median[opts.key]].filter((v) => v != null);
  if (!all.length) return '<p class="muted">Dato non disponibile per questi modelli.</p>';
  // Scala adattata ai valori: la mediana si vede sempre per intero, i modelli fino al 90% dei loro valori;
  // le punte di un modello che "spara" da solo escono dal bordo in alto (o in basso).
  const med = median[opts.key].filter((v) => v != null);
  const sorted = [...all].sort((a, b) => a - b);
  const pct = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  let lo = opts.min ?? Math.min(pct(0.05), ...(med.length ? med : [pct(0.05)]));
  let hi = opts.max ?? Math.max(pct(0.9), ...(med.length ? med : [pct(0.9)]));
  if (opts.ref) {
    lo = Math.min(lo, opts.ref.value);
    hi = Math.max(hi, opts.ref.value);
  }
  if (opts.minSpan && hi - lo < opts.minSpan) hi = lo + opts.minSpan;
  const st = opts.step ? opts.step(hi - lo) : niceStep(hi - lo || 1);
  lo = opts.min ?? Math.floor(lo / st) * st;
  hi = Math.ceil(hi / st) * st;
  if (hi === lo) hi = lo + st;
  const bottom = H - 78;
  const top = opts.arrows ? PAD.t + 14 : PAD.t; // spazio per le frecce del vento sopra il grafico
  const { Wd, plotW, pageW } = geometry(times);
  const x = (i) => PAD.l + (i / Math.max(1, n - 1)) * plotW;
  // Un po' d'aria sopra il massimo: le linee in cima non toccano il bordo.
  const air = 12;
  const y = (v) => top + air + (1 - (v - lo) / (hi - lo)) * (bottom - top - air);
  // Inizio di ogni pagina: lì si ripetono le etichette (quota, fasce del vento).
  const pages = [];
  for (let px = PAD.l; px < PAD.l + plotW - 1; px += pageW) pages.push(px);

  let svg = '';
  for (const b of opts.bands || []) {
    if (b.from >= hi) continue;
    const y1 = b.to >= hi ? top : y(b.to);
    const y2 = y(Math.max(lo, b.from));
    if (y2 <= y1) continue;
    svg += `<rect class="band ${b.cls}" x="${PAD.l}" y="${y1}" width="${plotW}" height="${y2 - y1}"/>`;
    if (y2 - y1 > 12) for (const px of pages) svg += `<text class="band-l" x="${px + 4}" y="${y1 + 11}">${b.label}</text>`;
  }
  let yax = '';
  let refLabel = '';
  for (let v = lo; v <= hi + 1e-9; v += st) {
    svg += `<line class="grid" x1="${PAD.l}" x2="${Wd - PAD.r}" y1="${y(v)}" y2="${y(v)}"/>`;
    const vr = Math.round(v * 100) / 100;
    yax += `<text class="ax-y" x="${PAD.l - 4}" y="${y(v) + 3}" text-anchor="end">${opts.fmt ? opts.fmt(vr) : Math.round(v)}</text>`;
  }
  svg += dayAxis(times, x, top, bottom + 16, true, bottom);
  // Riga marcata a ogni mezzanotte: sopra lo zero, si spezza all'ora, riparte fino alla base del giorno.
  const dayList = [];
  times.forEach((t, i) => {
    const d = t.slice(0, 10);
    let g = dayList[dayList.length - 1];
    if (!g || g.d !== d) dayList.push((g = { d, idx: [], mid: null }));
    g.idx.push(i);
    if (t.slice(11, 13) === '12') g.mid = i;
  });
  dayList.forEach((g, k) => {
    if (k === 0) return;
    const xx = x(g.idx[0]);
    svg += `<line class="day-sep" x1="${xx}" x2="${xx}" y1="${top}" y2="${bottom}"/><line class="day-sep" x1="${xx}" x2="${xx}" y1="${bottom + 20}" y2="${bottom + 36}"/>`;
  });
  if (opts.ref) {
    svg += `<line class="ref" x1="${PAD.l}" x2="${Wd - PAD.r}" y1="${y(opts.ref.value)}" y2="${y(opts.ref.value)}"/>`;
    refLabel = `<span class="ref-tag" style="top:${(((y(opts.ref.value) - 4) / H) * 100).toFixed(2)}%">${esc(opts.ref.label)}</span>`;
  }
  // Le linee restano dentro l'area del grafico.
  const clip = `clip-${opts.key}`;
  svg += `<clipPath id="${clip}"><rect x="0" y="${top}" width="${Wd}" height="${bottom - top}"/></clipPath><g clip-path="url(#${clip})">`;
  // Fascia tra il modello più basso e il più alto (al posto di una linea per modello).
  if (ids.length > 1) {
    const lo2 = [];
    const hi2 = [];
    times.forEach((_, i) => {
      const v = ids.map((id) => byModel[id][opts.key][i]).filter((q) => q != null);
      lo2.push(v.length ? Math.min(...v) : null);
      hi2.push(v.length ? Math.max(...v) : null);
    });
    let run = [];
    const flush = () => {
      if (run.length > 1) {
        svg += `<path class="band-models" d="${run.map((i, k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${y(hi2[i]).toFixed(1)}`).join('')}${[...run].reverse().map((i) => `L${x(i).toFixed(1)},${y(lo2[i]).toFixed(1)}`).join('')}Z"/>`;
      }
      run = [];
    };
    hi2.forEach((v, i) => (v == null ? flush() : run.push(i)));
    flush();
  }
  if (opts.highlight && byModel[opts.highlight]) {
    svg += `<path class="ln-hl" d="${path(byModel[opts.highlight][opts.key], x, y)}"/>`;
  } else {
    // Dove restano meno di 3 modelli la mediana è incerta: linea tratteggiata.
    const nm = median.nModels;
    const vals = median[opts.key];
    if (nm && nm.some((n) => n < 3) && nm.some((n) => n >= 3)) {
      const few = (i) => nm[i] < 3;
      const solid = vals.map((v, i) => (few(i) ? null : v));
      const dashed = vals.map((v, i) => (few(i) || (i + 1 < vals.length && few(i + 1)) ? v : null));
      svg += `<path class="ln-median" d="${path(solid, x, y)}"/><path class="ln-median few" d="${path(dashed, x, y)}"/>`;
    } else {
      svg += `<path class="ln-median${nm && nm.every((n) => n < 3) ? ' few' : ''}" d="${path(vals, x, y)}"/>`;
    }
  }
  svg += '</g>';
  if (opts.pill) {
    for (const g of dayList) {
      const r = opts.pill(g.idx);
      if (!r) continue;
      const cx0 = g.mid != null ? x(g.mid) : x((g.idx[0] + g.idx.at(-1)) / 2);
      const aw = r.dir != null ? 14 : 0;
      const w = r.text.length * 6.8 + 14 + aw;
      const cx = Math.max(cx0, PAD.l + w / 2);
      const fg = r.dark ? '#0a1530' : '#fff';
      svg += `<rect class="pill" style="fill:${r.color}" x="${cx - w / 2}" y="${bottom + 42}" width="${w}" height="20" rx="10"/>`;
      if (r.dir != null) svg += `<g transform="translate(${cx - w / 2 + 14},${bottom + 52}) rotate(${r.dir + 180})"><path d="M0,-5 L3.5,3 L0,1 L-3.5,3 Z" style="fill:${fg}"/></g>`;
      svg += `<text class="pill-t" style="fill:${fg}" x="${cx + aw / 2}" y="${bottom + 56}" text-anchor="middle">${esc(r.text)}</text>`;
    }
  }
  if (opts.arrows) {
    opts.arrows.forEach((deg, i) => {
      if (deg == null || times[i].slice(11, 13) % 12 !== 0) return;
      // La freccia indica dove va il vento (provenienza + 180°).
      svg += `<g transform="translate(${x(i)},${PAD.t + 4}) rotate(${deg + 180})"><path class="arrow" d="M0,-5 L3,2 L0,0.5 L-3,2 Z"/></g>`;
    });
  }
  // L'asse dei valori resta fermo a sinistra mentre il grafico scorre.
  return {
    width: Wd,
    height: H,
    refLabel,
    plot: `<svg class="chart" viewBox="0 0 ${Wd} ${H}" role="img" aria-label="${esc(opts.label || '')}">${svg}</svg>`,
    axis: `<svg class="chart chart-yax" viewBox="0 0 ${PAD.l} ${H}" aria-hidden="true">${yax}</svg>`,
  };
}


/**
 * Neve a barre (come WePowder): una barra ogni 3 ore con i cm di neve di quella fascia,
 * sotto ogni giorno una pillola con il totale del giorno. Barra piena = mediana (o modello scelto);
 * barra chiara dietro = il modello più nevoso.
 */
export function snowBars(series, opts = {}) {
  const H = 232;
  const { times, byModel, median } = series;
  const n = times.length;
  const src = opts.highlight && byModel[opts.highlight] ? byModel[opts.highlight] : median;
  const { Wd, plotW } = geometry(times);
  // Ogni punto della serie è già una fascia di 3 ore (neve della fascia che parte da quell'ora).
  const slots = times.map((_, i) => ({
    i,
    v: src.snow[i] ?? 0,
    hi: Math.max(0, ...Object.values(byModel).map((m) => m.snow[i] ?? 0)),
  }));
  const maxV = Math.max(0, ...slots.map((s) => s.v));
  let top = Math.max(4, maxV * 1.15);
  const st = top <= 8 ? 2 : top <= 20 ? 5 : top <= 40 ? 10 : 20;
  top = Math.ceil(top / st) * st;
  const bottom = H - 78;
  const t0 = 10;
  const x = (i) => PAD.l + (i / Math.max(1, n - 1)) * plotW;
  const y = (v) => bottom - (Math.min(v, top) / top) * (bottom - t0);
  const slotW = plotW / Math.max(1, n - 1);
  const bw = Math.max(3, slotW * 0.6);
  let svg = '';
  let yax = '';
  for (let v = 0; v <= top + 1e-9; v += st) {
    svg += `<line class="grid" x1="${PAD.l}" x2="${Wd - PAD.r}" y1="${y(v)}" y2="${y(v)}"/>`;
    yax += `<text class="ax-y" x="${PAD.l - 4}" y="${y(v) + 3}" text-anchor="end">${v}</text>`;
  }
  // Giorni alternati con lo sfondo più chiaro e riga di mezzanotte ben visibile, fino alle pillole.
  const dayKeys = [...new Set(times.map((t) => t.slice(0, 10)))];
  dayKeys.forEach((d, k) => {
    const idx = times.map((t, i) => (t.startsWith(d) ? i : -1)).filter((i) => i >= 0);
    const x1 = k === 0 ? PAD.l : x(idx[0]);
    if (k > 0) svg += `<line class="day-sep" x1="${x1}" x2="${x1}" y1="${t0}" y2="${bottom}"/><line class="day-sep" x1="${x1}" x2="${x1}" y1="${bottom + 20}" y2="${bottom + 36}"/>`;
  });
  svg += dayAxis(times, x, t0, bottom + 16, true, bottom);
  for (const s of slots) {
    const cx = x(s.i) + slotW / 2;
    if (s.hi - s.v > 0.05) svg += `<rect class="bar-hi" x="${cx - bw / 2}" y="${y(s.hi)}" width="${bw}" height="${bottom - y(s.hi)}"/>`;
    if (s.v > 0.05) svg += `<rect class="bar-snow" x="${cx - bw / 2}" y="${y(s.v)}" width="${bw}" height="${bottom - y(s.v)}"/>`;
    // Valore scritto sopra la barra: sul telefono non serve toccare per leggerlo.
    if (s.v >= 0.95) svg += `<text class="bar-v" x="${cx}" y="${y(Math.max(s.v, s.hi)) - 3}" text-anchor="middle">${Math.round(s.v)}</text>`;
  }
  // Totale del giorno in una pillola sotto la data.
  const days = {};
  times.forEach((t, i) => {
    const d = t.slice(0, 10);
    (days[d] ||= { sum: 0, mid: null, first: i, last: i }).sum += src.snow[i] ?? 0;
    days[d].last = i;
    if (t.slice(11, 13) === '12') days[d].mid = i;
  });
  for (const [k, d] of Object.entries(days)) {
    let cx = d.mid != null ? x(d.mid) : x((d.first + d.last) / 2);
    const tot = opts.total?.(k) ?? Math.round(d.sum);
    const txt = tot < 1 ? '–' : `${tot} cm`;
    const w = txt.length * 7 + 14;
    cx = Math.max(cx, PAD.l + w / 2);
    svg += `<rect class="pill${tot < 1 ? ' zero' : ''}"${tot >= 1 && opts.color ? ` style="fill:${opts.color(tot)}"` : ''} x="${cx - w / 2}" y="${bottom + 42}" width="${w}" height="20" rx="10"/><text class="pill-t" x="${cx}" y="${bottom + 56}" text-anchor="middle">${txt}</text>`;
  }
  return {
    width: Wd,
    height: H,
    refLabel: '',
    plot: `<svg class="chart" viewBox="0 0 ${Wd} ${H}" role="img" aria-label="Neve ogni 3 ore e totale del giorno">${svg}</svg>`,
    axis: `<svg class="chart chart-yax" viewBox="0 0 ${PAD.l} ${H}" aria-hidden="true">${yax}</svg>`,
  };
}

/**
 * Corridoio delle nuvole: per ogni passo di 3 ore la fascia di quota occupata dalle nuvole (base-cima),
 * con la riga della quota del posto. Corridoio sotto la riga = sei sopra le nuvole; riga dentro = dentro.
 * `grid` = { times, layers } di cloudGrid.
 */
export function cloudCorridor(times, grid, { elev }) {
  const H = 232;
  const n = times.length;
  const { Wd, plotW } = geometry(times);
  if (!grid.times.length) return '<p class="muted">Dato non disponibile.</p>';
  const byTime = new Map(grid.times.map((t, i) => [t, grid.layers[i]]));
  const st = 500;
  const lo = Math.max(0, Math.floor((elev - 1500) / st) * st);
  const hi = Math.ceil((elev + 2000) / st) * st;
  const bottom = H - 78;
  const top = PAD.t;
  const x = (i) => PAD.l + (i / Math.max(1, n - 1)) * plotW;
  const y = (v) => top + (1 - (v - lo) / (hi - lo)) * (bottom - top);
  const slotW = plotW / Math.max(1, n - 1);
  let svg = '';
  let yax = '';
  for (let v = lo; v <= hi + 1e-9; v += st) {
    svg += `<line class="grid" x1="${PAD.l}" x2="${Wd - PAD.r}" y1="${y(v)}" y2="${y(v)}"/>`;
    yax += `<text class="ax-y" x="${PAD.l - 4}" y="${y(v) + 3}" text-anchor="end">${v}</text>`;
  }
  svg += dayAxis(times, x, top, bottom + 16, true, bottom);
  times.forEach((t, i) => {
    if (i > 0 && t.slice(0, 10) !== times[i - 1].slice(0, 10)) {
      svg += `<line class="day-sep" x1="${x(i)}" x2="${x(i)}" y1="${top}" y2="${bottom}"/><line class="day-sep" x1="${x(i)}" x2="${x(i)}" y1="${bottom + 20}" y2="${bottom + 36}"/>`;
    }
  });
  svg += `<clipPath id="clip-corr"><rect x="0" y="${top}" width="${Wd}" height="${bottom - top}"/></clipPath><g clip-path="url(#clip-corr)">`;
  // Celle da 250 m, tonalità continua: il colore segue quanto è fitta la nuvola a quella quota (umidità interpolata tra i livelli).
  const cell = 250;
  times.forEach((t, i) => {
    const layers = byTime.get(t);
    if (!layers?.length) return;
    const z0 = Math.max(lo, Math.floor(layers[0].z / cell) * cell);
    const z1 = Math.min(hi, layers[layers.length - 1].z);
    for (let z = z0; z < z1; z += cell) {
      const f = fractionAt(layers, z + cell / 2);
      if (f == null || f < 0.4) continue;
      const op = 0.15 + 0.8 * Math.min(1, (f - 0.4) / 0.6);
      svg += `<rect class="cc-cell" style="fill-opacity:${op.toFixed(2)}" x="${(x(i) - slotW / 2).toFixed(1)}" y="${y(z + cell).toFixed(1)}" width="${(slotW + 0.6).toFixed(1)}" height="${(y(z) - y(z + cell) + 0.6).toFixed(1)}"/>`;
    }
  });
  svg += '</g>';
  svg += `<line class="cc-ref" x1="${PAD.l}" x2="${Wd - PAD.r}" y1="${y(elev)}" y2="${y(elev)}"/>`;
  return {
    width: Wd,
    height: H,
    refLabel: `<span class="ref-tag" style="top:${(((y(elev) - 4) / H) * 100).toFixed(2)}%">quota ${elev} m</span>`,
    plot: `<svg class="chart" viewBox="0 0 ${Wd} ${H}" role="img" aria-label="Corridoio delle nuvole e quota del posto">${svg}</svg>`,
    axis: `<svg class="chart chart-yax" viewBox="0 0 ${PAD.l} ${H}" aria-hidden="true">${yax}</svg>`,
  };
}

/** Grafico + striscia in un contenitore che scorre in orizzontale: PAGE_DAYS giorni visibili, gli altri con lo swipe. */
export function scrollCharts(chart, strip) {
  if (typeof chart === 'string') return chart + (strip || '');
  return `<div class="chart-wrap${WIDE ? ' wide' : ''}">
    <div class="chart-scroll" data-keep-scroll="chart"><div class="chart-inner" style="width:${((chart.width / W) * 100).toFixed(2)}%">${chart.plot}${strip || ''}</div></div>
    <div class="chart-yax-box" style="width:${((PAD.l / W) * 100).toFixed(2)}%">${chart.axis}</div>
    ${chart.refLabel ? `<div class="ref-box" style="aspect-ratio:${W} ${chart.height}">${chart.refLabel}</div>` : ''}
  </div>`;
}

/** Striscia sotto ai grafici: precipitazione (neve / pioggia) a barre e nuvolosità come area. */
export function precipStrip(series, { highlight } = {}) {
  const H = 70;
  const { times, byModel, median } = series;
  const src = highlight && byModel[highlight] ? byModel[highlight] : median;
  const n = times.length;
  const bottom = H - 6;
  const top = 4;
  const { Wd, plotW } = geometry(times);
  const x = (i) => PAD.l + (i / Math.max(1, n - 1)) * plotW;
  const maxP = Math.max(4, ...src.snow.map((s, i) => (s ?? 0) / 1 + (src.rain[i] ?? 0)));
  const yP = (v) => bottom - (v / maxP) * (bottom - top);
  const yC = (v) => bottom - (v / 100) * (bottom - top);
  const bw = Math.max(1.5, plotW / n - 0.8);
  let svg = '';
  // nuvolosità
  const cl = src.cloud;
  let area = '';
  cl.forEach((v, i) => {
    if (v == null) return;
    area += `${area ? 'L' : 'M'}${x(i).toFixed(1)},${yC(v).toFixed(1)}`;
  });
  const lastI = cl.map((v, i) => (v != null ? i : -1)).filter((i) => i >= 0);
  if (area && lastI.length) svg += `<path class="cloud-area" d="${area}L${x(lastI.at(-1))},${bottom}L${x(lastI[0])},${bottom}Z"/>`;
  src.snow.forEach((s, i) => {
    const sn = s ?? 0; // cm di neve
    const rn = src.rain[i] ?? 0; // mm di pioggia
    if (sn > 0.05) svg += `<rect class="bar-snow" x="${x(i) - bw / 2}" y="${yP(sn)}" width="${bw}" height="${bottom - yP(sn)}"/>`;
    if (rn > 0.1) svg += `<rect class="bar-rain" x="${x(i) - bw / 2}" y="${yP(sn + rn)}" width="${bw}" height="${yP(sn) - yP(sn + rn)}"/>`;
  });
  svg += dayAxis(times, x, top, bottom, false);
  return `<svg class="chart strip" viewBox="0 0 ${Wd} ${H}" role="img" aria-label="Precipitazioni e nuvolosità">${svg}</svg>`;
}

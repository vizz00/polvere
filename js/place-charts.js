// Grafici per modello nella pagina del posto: scelta del grafico, disegno e valori sotto il dito.
import { roundCm, MODELS } from './snow.js';
import { loadClouds, loadDetail } from './forecast.js';
import { cloudVerdict, cloudZones, cloudSegments, density } from './clouds.js';
import { setChartWidth, chartSlotAt, chartHourAt, cloudCorridor, snowBars, lineChart, scrollCharts, precipStrip } from './charts.js';
import { state, route, render, app, summaryOf } from './state.js';
import { esc } from './esc.js';
import { snowColor, infoBtn } from './ui.js';

// step: distanza tra le righe dell'asse verticale (in base all'escursione); tick: testo con l'unità.
const CHARTS = [
  { id: 'snowTotal', help: "Neve nuova alla quota scelta: una barra ogni 3 ore, il totale sotto ogni giorno. Barra piena: mediana dei modelli (o il modello scelto). Barra chiara dietro: il modello più nevoso.", label: 'Neve', unit: 'cm', min: 0, minSpan: 10, step: (r) => (r <= 40 ? 5 : r <= 80 ? 10 : 20), tick: (v) => `${v}cm` },
  { id: 'wind', help: "Vento alla quota scelta (valle, metà o cima). Fascia: intervallo tra i modelli. Linea: mediana. Frecce: direzione in cui va il vento. Pillola sotto il giorno: vento medio e direzione.", label: 'Vento', unit: 'km/h', min: 0, minSpan: 40, bands: true, arrows: true, step: (r) => (r <= 80 ? 10 : 20) },
  { id: 'gust', help: "Punte di vento vicino al suolo, più forti del vento medio. Pillola sotto il giorno: raffica massima.", label: 'Raffiche', unit: 'km/h', min: 0, minSpan: 40, bands: true, step: (r) => (r <= 80 ? 10 : 20) },
  { id: 'temp', help: "Temperatura dell'aria alla quota scelta. Pillola sotto il giorno: minima / massima.", label: 'Temperatura', unit: '°C', ref: 0, step: (r) => (r <= 40 ? 5 : 10), tick: (v) => `${v}°` },
  { id: 'cloud', help: "Parte di cielo coperta.", label: 'Nuvole', unit: '%', min: 0, max: 100, step: () => 25, tick: (v) => `${v}%` },
  { id: 'cloudBase', help: "Il corridoio azzurro è la fascia di quota occupata dalle nuvole (bordo alto = cima, bordo basso = base), ogni 3 ore. Il colore cambia con la quota: pieno dove la nuvola è fitta (aria satura), trasparente dove è rada, vuoto dove l'aria è asciutta. La riga bianca è la quota del posto: corridoio sotto la riga = sei sopra le nuvole; riga dentro il corridoio = sei nelle nuvole; corridoio sopra la riga = nuvole sopra di te; niente corridoio = cielo libero. Toccando una colonna lo leggi a parole. Stima dall'umidità ai livelli in quota dei modelli (uno ogni 500-1000 m): indicativa.", label: 'Quota nuvole', unit: 'm', custom: true },
  { id: 'snowLine', help: "Sopra questa quota cade neve, sotto piove.", label: 'Quota neve', unit: 'm', ref: 'elev', step: (r) => (r <= 3000 ? 500 : 1000), tick: (v) => `${v}` },
];
const WIND_BANDS = [
  { from: 0, to: 20, label: 'debole', cls: 'b-light' },
  { from: 20, to: 40, label: 'moderato', cls: 'b-mod' },
  { from: 40, to: 60, label: 'forte', cls: 'b-strong' },
  { from: 60, to: 999, label: 'molto forte', cls: 'b-vstrong' },
];

export async function ensureDetail(place, band, force = false) {
  const key = `${place.id}|${band}|${place.elevations[band]}`;
  // Anche dopo un errore non si riprova da soli a ogni ridisegno (senza rete andrebbe avanti all'infinito):
  // si riprova con il tasto Riprova o trascinando giù.
  if (!force && state.detail?.key === key && (state.detail.data || state.detail.loading || state.detail.error)) return;
  // Aggiornando si tengono i grafici vecchi a schermo finché arrivano i nuovi.
  const old = state.detail?.key === key ? state.detail.data : null;
  state.detail = { key, loading: !old, data: old, error: null };
  // Nuvole in quota: chiamata a parte, non fa aspettare i grafici.
  loadClouds(place, band, { force }).then((clouds) => {
    state.clouds = { key, data: clouds };
    if (route().tab === 'posto') render();
  });
  try {
    const data = await loadDetail(place, band, { force });
    if (state.detail.key === key) state.detail = { key, loading: false, data, error: null };
  } catch (err) {
    console.error(err);
    if (state.detail.key === key) state.detail = { key, loading: false, data: null, error: 'Grafici non scaricati.' };
  }
  if (route().tab === 'posto') render();
}

// Larghezza utile per i grafici: quella della pagina meno margini e bordo della scheda.
function chartPx() {
  const cs = getComputedStyle(app);
  return app.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 22;
}

// Allargando o stringendo la finestra i grafici si ridisegnano (solo se cambia la misura).
let resizeT = 0;
addEventListener('resize', () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => {
    if (route().tab === 'posto' && state.detail?.data && setChartWidth(chartPx())) render();
  }, 150);
});

// Valori dell'ora sotto il mouse (o toccata sul telefono): riga verticale + riquadro.
const DAY_NAMES = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
function fmtVal(c, v) {
  if (v == null) return '–';
  if (c.id === 'snowTotal') return `${roundCm(v)} cm`;
  if (c.id === 'snowLine') return `${Math.round(v / 50) * 50} m`;
  return `${Math.round(v)}${c.unit === '°C' ? '°' : ` ${c.unit}`}`;
}
export function showChartTip(inner, clientX) {
  const series = state.detail?.data?.series;
  if (!series) return;
  const r = inner.getBoundingClientRect();
  const cur = CHARTS.find((c) => c.id === state.prefs.chart) || CHARTS[0];
  const { i, frac } = (cur.id === 'snowTotal' ? chartSlotAt : chartHourAt)(series.times, (clientX - r.left) / r.width);
  const hl = state.prefs.chartModel && series.byModel[state.prefs.chartModel] ? state.prefs.chartModel : '';
  const src = hl ? series.byModel[hl] : series.median;
  const t = series.times[i];
  const d = new Date(`${t.slice(0, 10)}T12:00:00`);
  if (cur.custom) return showTipHtml(inner, frac, r, d, t, [cloudTip(t) || '<b>dato non disponibile</b>']);
  const vals = Object.values(series.byModel).map((m) => m[cur.id][i]).filter((v) => v != null);
  const sn = src.snow[i] ?? 0;
  const rn = src.rain[i] ?? 0;
  const lines = [
    cur.id === 'snowTotal' ? `<b>${Math.round((src.snow[i] ?? 0) * 10) / 10} cm</b> <span class="tip-range">${t.slice(11, 13)}–${String((Number(t.slice(11, 13)) + 3) % 24).padStart(2, '0')} · da oggi ${fmtVal(cur, src.snowTotal[i])}</span>` : `<b>${fmtVal(cur, src[cur.id][i])}</b>`,
    !hl && vals.length > 1 && cur.id !== 'snowTotal' ? `<span class="tip-range">modelli ${fmtVal(cur, Math.min(...vals)).replace(/\s?[^\d]+$/, '')}–${fmtVal(cur, Math.max(...vals))}</span>` : '',
    sn > 0.05 && cur.id !== 'snowTotal' ? `<span class="tip-snow">neve ${sn < 1 ? sn.toFixed(1).replace('.', ',') : Math.round(sn)} cm</span>` : '',
    rn > 0.1 ? `<span class="tip-rain">pioggia ${rn < 1 ? rn.toFixed(1).replace('.', ',') : Math.round(rn)} mm</span>` : '',
    src.cloud?.[i] != null && cur.id !== 'cloud' ? `<span class="tip-cloud">nuvole ${Math.round(src.cloud[i])}%</span>` : '',
  ].filter(Boolean);
  showTipHtml(inner, frac, r, d, t, lines);
}
function cloudTip(t) {
  const g = state.clouds?.data;
  const layers = g?.layers[g.times.indexOf(t)];
  const elev = state.detail.data.elev;
  const v = cloudVerdict(cloudZones(layers, elev));
  if (!v) return '';
  const r = (x) => Math.round(x / 100) * 100;
  const segs = cloudSegments(layers).map((c) => `${r(c.base)}-${r(c.top)} m ${density(c.f)}`).join(', ');
  const where = segs ? ` <span class="tip-range">nuvole: ${segs}</span>` : '';
  const text = { dentro: 'Sei dentro le nuvole', sopra: 'Sei sopra le nuvole', sotto: 'Nuvole sopra di te', 'in mezzo': 'Nuvole sopra e sotto di te', libero: 'Cielo libero' }[v];
  return `<b>${text}</b>${where}`;
}
function showTipHtml(inner, frac, r, d, t, lines) {
  let tip = inner.querySelector('.chart-tip');
  if (!tip) {
    inner.insertAdjacentHTML('beforeend', '<div class="chart-cursor"></div><div class="chart-tip" role="status"></div>');
    tip = inner.querySelector('.chart-tip');
  }
  const cursor = inner.querySelector('.chart-cursor');
  tip.innerHTML = `<span class="tip-t">${DAY_NAMES[d.getDay()]} ${d.getDate()} · ${t.slice(11, 13)}:00</span>${lines.join('')}`;
  inner.classList.add('tip-on');
  const x = frac * r.width;
  cursor.style.left = `${x}px`;
  // Il riquadro sta a destra della riga, o a sinistra se non c'è spazio nella parte visibile.
  const scroll = inner.parentElement;
  const visRight = scroll.scrollLeft + scroll.clientWidth;
  const right = x + 12 + tip.offsetWidth > visRight;
  tip.style.left = `${right ? x - 12 - tip.offsetWidth : x + 12}px`;
}
app.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const inner = e.target.closest?.('.chart-inner');
  if (inner) showChartTip(inner, e.clientX);
});
app.addEventListener(
  'pointerleave',
  (e) => {
    if (e.pointerType === 'mouse' && e.target.classList?.contains('chart-inner')) e.target.classList.remove('tip-on');
  },
  true,
);

// Pillola sotto ogni giorno: vento = media del giorno con freccia; raffiche = massima; temperatura = minima / massima.
const WIND_PILL = [[20, '#3ecf8e'], [40, '#ffd166'], [60, '#ff9f43'], [999, '#ff6b6b']];
function dayPill(id, series, hl) {
  if (!['wind', 'gust', 'temp'].includes(id)) return null;
  const src = hl && series.byModel[hl] ? series.byModel[hl] : series.median;
  const col = (v) => WIND_PILL.find(([lim]) => v < lim)[1];
  return (idx) => {
    const vals = idx.map((i) => src[id][i]).filter((v) => v != null);
    if (!vals.length) return null;
    if (id === 'temp') {
      const mn = Math.round(Math.min(...vals));
      const mx = Math.round(Math.max(...vals));
      return { text: `${mn}° / ${mx}°`, color: mx > 0 ? '#c9771f' : '#2a5fd0' };
    }
    if (id === 'gust') {
      const m = Math.max(...vals);
      return { text: `${Math.round(m)} km/h`, color: col(m * 0.6), dark: true };
    }
    const avg = vals.reduce((a, v) => a + v, 0) / vals.length;
    // Direzione media del giorno, pesata con la forza del vento.
    let sx = 0;
    let sy = 0;
    idx.forEach((i) => {
      const d = series.median.windDir?.[i];
      const w = src.wind[i];
      if (d == null || w == null) return;
      sx += Math.sin((d * Math.PI) / 180) * w;
      sy += Math.cos((d * Math.PI) / 180) * w;
    });
    const dir = sx || sy ? (Math.atan2(sx, sy) * 180) / Math.PI : null;
    return { text: `${Math.round(avg)} km/h`, color: col(avg), dark: true, dir };
  };
}

export function chartBlock(place, band) {
  const d = state.detail;
  if (!d || d.loading) return '<p class="loading">Caricamento grafici…</p>';
  if (d.error) return `<section class="charts"><div class="notice"><p>${esc(d.error)}</p><button type="button" class="btn" data-retry-detail>Riprova</button></div></section>`;
  const series = d.data.series;
  setChartWidth(chartPx());
  const cur = CHARTS.find((c) => c.id === state.prefs.chart) || CHARTS[0];
  const hl = state.prefs.chartModel && series.byModel[state.prefs.chartModel] ? state.prefs.chartModel : '';
  const elev = d.data.elev;
  const ref = cur.ref === 'elev' ? { value: elev, label: `quota ${elev} m` } : cur.ref === 0 ? { value: 0, label: '0 °C' } : null;
  const clouds = state.clouds?.key === `${place.id}|${band}|${place.elevations[band]}` ? state.clouds.data : null;
  // Stesso totale (e arrotondamento) delle barre in cima alla pagina; per oggi solo le ore rimaste.
  const dayTotal = (d) => (hl || d === series.times[0].slice(0, 10) ? null : roundCm(summaryOf(place, band)?.days.find((q) => q.date === d)?.snow?.median ?? null));
  const chart = cur.id === 'cloudBase' ? (clouds ? cloudCorridor(series.times, clouds, { elev }) : '<p class="loading">Caricamento nuvole in quota…</p>') : cur.id === 'snowTotal' ? snowBars(series, { highlight: hl, color: snowColor, total: dayTotal }) : lineChart(series, {
    pill: dayPill(cur.id, series, hl),
    key: cur.id,
    label: cur.label,
    min: cur.min,
    max: cur.max,
    minSpan: cur.minSpan,
    ref,
    bands: cur.bands ? WIND_BANDS : null,
    arrows: cur.arrows ? series.median.windDir : null,
    highlight: hl,
    step: cur.step,
    fmt: cur.tick || null,
  });
  // Valore "in fondo" della linea mediana (o del modello scelto) per la legenda.
  const src = cur.custom ? [] : hl ? series.byModel[hl][cur.id] : series.median[cur.id];
  const lastVal = [...src].reverse().find((v) => v != null);
  const tabs = CHARTS.map(
    (c) => `<button type="button" class="chip" role="tab" aria-selected="${c.id === cur.id}" data-chart="${c.id}">${c.label}</button>`,
  ).join('');
  const models = MODELS.filter((m) => series.byModel[m.id]);
  const pick = `<label class="model-pick">Modello <select data-chart-model>
      <option value="">Tutti (mediana)</option>
      ${models.map((m) => `<option value="${m.id}" ${m.id === hl ? 'selected' : ''}>${m.label}</option>`).join('')}
    </select></label>`;
  return `<section class="charts">
    <div class="sec-t"><h2 class="st-title">Grafici</h2>${infoBtn('chart')}</div>
    <div class="chips scroll" role="tablist" aria-label="Grafico" data-keep-scroll="chart-tabs">${tabs}</div>
    ${state.info.chart ? `<p class="chart-help">${esc(cur.help)}</p>` : ''}
    <div class="chart-bar">${cur.custom ? '' : pick}<span class="chart-legend"${cur.id === 'snowTotal' || cur.custom ? ' hidden' : ''}><span class="lg-med${hl ? ' lg-hl' : ''}"></span>${
      hl ? esc(MODELS.find((m) => m.id === hl).label) : 'mediana'
    } · <span class="lg-model"></span> singoli modelli</span></div>
    ${scrollCharts(chart, cur.id === 'snowTotal' || cur.custom ? '' : precipStrip(series, { highlight: hl }))}
    <p class="chart-foot">${
      cur.custom
        ? 'più pieno = nuvola più fitta, per quota (stima) · riga bianca = quota del posto'
        : cur.id === 'snowTotal'
        ? `<span class="lg-snow"></span> cm ogni 3 ore <span class="lg-hi"></span> modello più nevoso${lastVal != null ? ` · <b>${roundCm(lastVal)} cm</b> in 7 giorni (${hl ? 'modello scelto' : 'mediana'})` : ''}`
        : '<span class="lg-snow"></span> neve <span class="lg-rain"></span> pioggia <span class="lg-cloud"></span> nuvole'
    }</p>
  </section>`;
}

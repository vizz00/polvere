// Stazioni nella pagina del posto: "Ultime 24 h", "Adesso in quota" e i grafici di ogni stazione.
import { loadStations, loadHistory, snowFall24, snowDepth, nearStations, minutesAgo, agoText } from './stations.js';
import { historyHtml, readAt, inRange, xOf, whenText, fmtT } from './station-chart.js';
import { state, route, render } from './state.js';
import { esc } from './esc.js';
import { infoBtn, ICON, cmText, windArrow } from './ui.js';

// Stazioni in tempo reale: si scaricano aprendo un posto e si riscaricano dopo 5 minuti.
export async function ensureStations() {
  const st = state.stations;
  if (st && (st.loading || (st.at && Date.now() - st.at < 5 * 60000))) return;
  state.stations = { ...(st || {}), loading: true };
  try {
    state.stations = { data: await loadStations(), error: null, loading: false, at: Date.now() };
  } catch (err) {
    console.error(err);
    state.stations = { data: st?.data || null, error: 'Stazioni non raggiungibili.', loading: false, at: Date.now() };
  }
  if (['posto', 'panoramica'].includes(route().tab)) render();
}

// Grafici di una stazione: si scaricano al primo tocco e si riscaricano dopo 10 minuti.
export async function ensureHistory(id) {
  const h = state.history[id];
  if (h && (h.loading || (h.data && Date.now() - h.at < 10 * 60000))) return;
  state.history[id] = { ...(h || {}), loading: true, error: null };
  try {
    state.history[id] = { data: await loadHistory(id), loading: false, at: Date.now() };
  } catch (err) {
    console.error(err);
    state.history[id] = { data: h?.data || null, loading: false, error: 'Storico non disponibile.', at: Date.now() };
  }
  if (route().tab === 'posto') render();
}

function historyBlock(id) {
  const h = state.history[id];
  const body = h?.data ? historyHtml(h.data, state.stDays) : h?.error ? `<p class="muted sh-none">${h.error}</p>` : '<p class="loading">Carico lo storico…</p>';
  return `<div class="st-hist" data-sh="${esc(id)}">${body}</div>`;
}

// Dito o mouse sui grafici: linea verticale e valori di quell'ora nei titoli.
function pointHistory(e) {
  const plot = e.target.closest?.('[data-sh-plot]');
  if (!plot) return;
  const h = state.history[plot.parentElement.dataset.sh]?.data;
  const svg = plot.querySelector('svg');
  if (!h || !svg) return;
  const from = +plot.dataset.from, to = +plot.dataset.to;
  const r = svg.getBoundingClientRect();
  const p = readAt(inRange(h.points, state.stDays, to), (e.clientX - r.left) / r.width, from, to);
  if (!p) return;
  for (const c of plot.querySelectorAll('[data-cursor]')) {
    c.setAttribute('x1', xOf(p[0], from, to));
    c.setAttribute('x2', xOf(p[0], from, to));
    c.style.display = '';
  }
  for (const el of plot.querySelectorAll('[data-val]')) {
    const i = +el.dataset.val;
    el.innerHTML = `<small>${whenText(p[0])}</small> <b>${p[i] == null ? '–' : i === 1 ? fmtT(p[i]) : i === 3 ? `${String(p[i]).replace('.', ',')} mm` : `${p[i]} cm`}</b>`;
  }
}
document.addEventListener('pointermove', pointHistory);
document.addEventListener('pointerdown', pointHistory);

export const stationName = (n) => {
  const t = n.replace(/\s*\([A-Z]{2}\)\s*$/, '');
  return t.includes(',') ? t.replace(/^[^,]+,\s*(loc\.|fraz\.)?\s*/i, '') : t;
};
const fmtN = (v) => (v == null ? '–' : String(Math.round(v)));

// Sezione "Ultime 24 h": neve caduta davvero (aumento della neve al suolo misurato dalla stazione vicina),
// stima dei modelli e neve al suolo, sempre con la fonte accanto.
export function last24Block(place, band, s) {
  const stt = state.stations;
  const elev = place.elevations[band];
  const data = stt?.data?.stations || null;
  const fall = data ? snowFall24(place, data, elev, Date.now(), s.last24Max) : null;
  const base = data ? snowDepth(place, data, elev) : null;
  const wait = !stt || stt.loading;
  const row = (icon, label, val, sub, cls = '') =>
    `<div class="l24-row ${cls}"><span class="l24-k"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${label}</span><span class="l24-v">${val == null ? '–' : `<b>${val}</b><small>cm</small>`}</span><span class="l24-s">${sub}</span></div>`;
  const src = (x) => `${esc(stationName(x.name))} · ${x.alt} m · ${Math.round(x.km)} km`;
  const noStation = wait ? 'cerco una stazione…' : 'nessuna stazione vicina';
  return `<details class="last24" data-last24 ${state.prefs.last24Open === false ? '' : 'open'}>
    <summary><span class="sec-t"><h2 class="st-title">Ultime 24 h</h2>${infoBtn('last24')}</span>
      <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>
    ${state.info.last24 ? `<p class="info-text">Misurata: aumento della neve al suolo registrato dalla stazione più vicina a quota simile, contando solo i rialzi di almeno 3 cm (l'assestamento non conta, quindi è una stima per difetto se nevica poco o piove). Se per nessun modello è nevicato, il rialzo viene dal vento o dal sensore e si scrive 0. Modelli: neve stimata dalla pioggia e dalla temperatura delle ultime 24 ore, mediana tra i modelli. Fondo: neve al suolo adesso. Se misura e modelli differiscono molto, fidati della misura.</p>` : ''}
    ${row(ICON.snow, 'Misurata', fall ? fall.cm : null, fall ? src(fall) : noStation, fall ? 'l24-main' : 'l24-none')}
    ${row('<path d="M4 18l5-6 4 3 7-9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>', 'Modelli', s.last24 == null ? null : cmText(s.last24), 'stima')}
    ${row('<path d="M3 20h18M6 20v-6M10 20v-9M14 20v-6M18 20v-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>', 'Fondo', base && base.cm > 0 ? base.cm : null, base && base.cm > 0 ? src(base) : noStation)}
  </details>`;
}

const stationSource = (id) => {
  const k = String(id).split('-')[0];
  return { vda: 'Regione Valle d’Aosta', slf: 'SLF', smn: 'MeteoSvizzera', lom: 'ARPA Lombardia', arpa: 'Arpa Piemonte' }[k] || 'Dati Meteo Asti';
};

// Riquadro "Adesso in quota": vento, raffica, temperatura e neve misurati dalle stazioni vicine.
export function stationsBlock(place) {
  const st = state.stations;
  if (!st || st.loading) return '<p class="loading">Ricerca stazioni vicine…</p>';
  if (!st.data) return `<section class="stations st-plain"><h2 class="st-title">Adesso in quota</h2><p class="muted">${esc(st.error || 'Nessun dato.')}</p></section>`;
  const list = nearStations(place, st.data.stations);
  if (!list.length) return '';
  const rows = list
    .map((s) => {
      const ago = minutesAgo(s.ts);
      const old = ago != null && ago > 90;
      const g = Math.max(s.gust ?? 0, s.avg ?? 0); // la raffica non è mai sotto la media
      const open = state.stOpen === s.id;
      const snow = s.snow == null ? null : Math.max(0, s.snow);
      const lvl = g >= 70 ? 'st-hi' : g >= 50 ? 'st-mid' : '';
      return `<button type="button" class="st-row${old ? ' st-old' : ''}" data-station="${esc(s.id)}" aria-expanded="${open}">
        <span class="st-name">${esc(stationName(s.n))} <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><small>${Math.round(s.alt)} m${ago != null ? ` · <span class="age${old ? ' age-old' : ''}" title="${old ? 'Dato vecchio: la stazione non trasmette da un po\'' : 'Ora della lettura'}">${agoText(ago)}</span>` : ''}</small></span>
        <span class="st-w ${lvl}" title="Vento medio / raffica${s.gmax != null ? `, raffica massima di oggi ${Math.round(s.gmax)} km/h` : ''}">${windArrow(s.dir)}<b>${fmtN(s.avg)}</b>${s.gust == null ? '' : `<span class="st-g">/${fmtN(g)}</span>`}<small>km/h</small></span>
        <span class="st-t" title="Temperatura">${s.t == null ? '–' : `${s.t.toFixed(1).replace('.', ',')}°`}</span>
        <span class="st-s" title="Neve al suolo">${snow == null ? '' : `<b>${Math.round(snow)}</b><small>cm</small>`}</span>
      </button>${open ? historyBlock(s.id) : ''}`;
    })
    .join('');
  return `<details class="stations" data-stations ${state.prefs.stationsOpen === false ? '' : 'open'}>
    <summary><h2 class="st-title">Adesso in quota</h2>
      <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>
    <div class="st-head"><span></span><span>vento / raffica</span><span>temp.</span><span>neve</span></div>
    ${rows}
    <p class="st-src">Tocca una stazione per i grafici. Dati: ${[...new Set(list.map((s) => stationSource(s.id)))].join(' · ')}</p>
  </details>`;
}

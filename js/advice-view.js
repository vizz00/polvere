// Scheda "Dove": dove andare nei prossimi giorni (il giudizio è in advice.js).
import { PLACES } from './places.js';
import { loadAdviceForecast, overviewBand } from './forecast.js';
import { loadAvalanche } from './avalanche.js';
import { evaluateWindows } from './window.js';
import { advicePlaces, stationBase, buildAdvice, dayLabel, withinRadius, RADII } from './advice.js';
import { PRESETS } from './presets.js';
import { slug } from './geo.js';
import { loadStations } from './stations.js';
import { state, openDays, setPrefs, render, app } from './state.js';
import { esc } from './esc.js';
import { timeAgo } from './ui.js';

const advCm = (v) => Math.round(v);

const ADVICE_GROUPS = [
  ['vai', 'Vai qui', 'adv-vai'],
  ['cautela', 'Con cautela', 'adv-cautela'],
  ['no', 'Meglio di no', 'adv-no'],
];

const GEOCODING = 'https://geocoding-api.open-meteo.com/v1/search';

// Casa: serve solo a dare un piccolo vantaggio ai posti raggiungibili in circa 2 ore di macchina.
function homeBlock() {
  const home = state.prefs.home;
  const hs = state.homeSearch;
  const results = hs?.results?.length
    ? `<ul class="home-results">${hs.results.map((r, i) => `<li><button type="button" class="home-pick" data-home-pick="${i}">${esc(r.name)}${r.admin1 ? `, ${esc(r.admin1)}` : ''}${r.country ? ` (${esc(r.country)})` : ''}</button></li>`).join('')}</ul>`
    : hs?.message ? `<p class="muted small">${esc(hs.message)}</p>` : '';
  return `<details class="home-block" data-open-key="adv|home" ${openDays.has('adv|home') || hs ? 'open' : ''}>
    <summary>${home ? `Casa: <b>${esc(home.name)}</b> · cambia` : 'Imposta casa: i posti vicini salgono in classifica e puoi scegliere i km'}</summary>
    <form class="home-form" data-home-form>
      <input type="search" name="q" placeholder="Il tuo paese o città" autocomplete="off" aria-label="Il tuo paese o città">
      <button type="submit" class="btn">Cerca</button>
    </form>
    <p class="home-actions"><button type="button" class="linkish" data-home-geo>Usa la mia posizione</button>${home ? ' · <button type="button" class="linkish" data-home-clear>Togli casa</button>' : ''}</p>
    ${results}
  </details>`;
}

// Raggio di ricerca: compare solo con una casa impostata, in cima perché filtra tutto quello che sta sotto.
function radiusBlock(radius) {
  const chip = (km, label) => `<button type="button" class="chip" role="radio" aria-checked="${km === radius}" data-advice-radius="${km}">${label}</button>`;
  return `<div class="chips adv-radius" role="radiogroup" aria-label="Distanza da casa, in linea d'aria">${chip(0, 'Tutti')}${RADII.map((r) => chip(r, `${r} km`)).join('')}</div>`;
}

export function setRadius(radius) {
  setPrefs({ radius });
}

export function setHome(h) {
  state.homeSearch = null;
  setPrefs({ home: h });
}

export async function searchHome(q) {
  state.homeSearch = { message: 'Ricerca…' };
  render();
  try {
    const r = await fetch(`${GEOCODING}?name=${encodeURIComponent(q)}&count=5&language=it`);
    const j = await r.json();
    state.homeSearch = j.results?.length ? { results: j.results } : { message: 'Nessun risultato.' };
  } catch {
    state.homeSearch = { message: 'Ricerca non disponibile: serve la rete.' };
  }
  render();
}

const ADVICE_REFRESH_MS = 3 * 60 * 60 * 1000;

// Posti del consiglio: tutti i miei (anche solo visti) più i pallini della mappa.
const advicePlaceList = () => advicePlaces(PLACES, PRESETS, slug);

export async function ensureAdvice(force = false) {
  const places = advicePlaceList();
  const key = places.map((p) => p.id).join(',');
  const a = state.advice;
  if (a?.loading) return;
  if (!force && a?.error && a.key === key) return; // dopo un errore si riprova solo col tasto
  if (!force && a?.key === key && a.data && Date.now() - a.at < ADVICE_REFRESH_MS) return;
  state.advice = { ...(a || {}), key, loading: true, error: null };
  render();
  try {
    const [data, aval, st] = await Promise.all([
      loadAdviceForecast(places, { force }),
      loadAvalanche(places, { force, store: 'mm.avalanche-advice.v1' }).catch(() => null),
      loadStations().catch(() => null), // senza stazioni resta la stima dalla neve recente
    ]);
    // Se alcuni posti non si sono scaricati si mostra il resto e si riprova da soli dopo un minuto
    // (solo i mancanti, gli altri sono già salvati), per tre volte al massimo.
    const partial = data.failed > 0;
    const tries = partial && a?.key === key ? (a.tries || 0) + 1 : partial ? 1 : 0;
    const retryLater = partial && tries <= 3;
    state.advice = { key, loading: false, error: null, data, aval, stations: st?.stations || null, places, tries, at: retryLater ? Date.now() - ADVICE_REFRESH_MS + 60000 : Date.now() };
    if (retryLater) setTimeout(() => { if (location.hash.startsWith('#/consiglio')) ensureAdvice(); }, 62000);
  } catch (err) {
    console.error(err);
    state.advice = { ...(state.advice || {}), key, loading: false, error: 'Previsioni non scaricate.' };
  }
  render();
}

function adviceEntries(a) {
  const aval = a.aval;
  return a.places
    .map((p) => {
      const band = overviewBand(p);
      const summary = a.data?.byPlace?.[p.id];
      if (!summary) return null;
      const entry = aval?.byPlace?.[p.id];
      const bulletinFor = (date) => (!entry ? null : date === aval.today ? entry.today : date === aval.tomorrow ? entry.tomorrow : null);
      return { id: p.id, name: p.name, lat: p.lat, lon: p.lon, elev: p.elevations[band], top: p.elevations.cima ?? p.elevations[band], preset: !!p.preset, summary, stationBase: stationBase(p, a.stations, p.elevations[band]), windows: evaluateWindows(summary, p.elevations[band], { bulletinFor }) };
    })
    .filter(Boolean);
}

export function renderAdvice() {
  ensureAdvice();
  const a = state.advice;
  const home = state.prefs.home || null;
  const radius = home && RADII.includes(state.prefs.radius) ? state.prefs.radius : 0;
  const entries = a?.data ? adviceEntries(a) : [];
  const near = withinRadius(entries, home, radius);
  const advice = a?.data ? buildAdvice(near, home) : null;
  let body;
  if (!advice && radius && entries.length && !near.length) {
    body = `${radiusBlock(radius)}<p class="adv-none">Nessun posto entro ${radius} km da casa.</p>${homeBlock()}`;
  } else if (!advice) {
    body = a?.error
      ? `<div class="notice error"><p>${esc(a.error)}</p><button type="button" class="btn" data-advice-retry>Riprova</button></div>`
      : `<p class="loading">Caricamento previsioni dei posti…</p>`;
  } else {
    const sel = Math.min(state.adviceDay ?? 0, advice.days.length - 1);
    const day = advice.days[sel];
    const storm = advice.storm
      ? `<section class="adv-storm"><h2>${esc(advice.storm.headline)}</h2>${advice.storm.lines.map((l) => `<p>${esc(l)}</p>`).join('')}</section>`
      : '';
    const tabs = advice.days
      .map((d, i) => `<button type="button" role="tab" class="adv-day" data-advice-day="${i}" aria-selected="${i === sel}">${esc(dayLabel(d.date, i))}</button>`)
      .join('');
    const SHOW = { vai: 8, cautela: 5, no: 0 }; // il resto sta dietro "Altri"
    const item = (x) => {
      const sm = x.summary;
      const rows = [['Neve', x.facts.snow], ['Vento', x.facts.wind], ['Raffiche', x.facts.gust], ['Fondo', x.facts.base], ['Accumuli', x.facts.slab], ['Bollettino', x.facts.bulletin]]
        .map(([k, v]) => `<span class="adv-k">${k}</span><span class="adv-v">${esc(v)}</span>`)
        .join('');
      const flags = x.flags.length ? `<span class="adv-flags">${x.flags.map((f) => `<span class="adv-flag">${esc(f)}</span>`).join('')}</span>` : '';
      const open = x.preset
        ? `<a class="adv-open" href="#/consiglio" data-advice-pin="${esc(x.id)}" data-giorno="${day.date}">Apri il posto ›</a>`
        : `<a class="adv-open" href="#/posto/${esc(x.id)}?giorno=${day.date}">Apri il posto ›</a>`;
      const k = `adv|item|${day.date}|${x.id}`;
      return `<li><details class="adv-item" data-open-key="${k}" ${openDays.has(k) ? 'open' : ''}>
        <summary><span class="adv-name">${esc(x.name)}${x.near ? ' <span class="adv-near" title="Meno di 1h45 di macchina da casa">vicino</span>' : ''}</span>
          <span class="adv-sum">${advCm(sm.snow3)} cm in 3 giorni · <span class="${sm.windStrong ? 'hot' : ''}">${esc(sm.windWord)}</span> · ${esc(sm.bulletin)}</span>
          <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>
        <div class="adv-body"><span class="adv-facts">${rows}</span>${flags}<p class="adv-legend">Tra parentesi: due giorni prima, il giorno prima e il giorno scelto.</p>${open}</div>
      </details></li>`;
    };
    const group = ([key, title, cls]) => {
      const list = day[key];
      if (!list.length) return '';
      const head = list.slice(0, SHOW[key]);
      const rest = list.slice(SHOW[key]);
      const k = `adv|${key}|${day.date}`;
      const more = rest.length
        ? `<details class="adv-more" data-open-key="${k}" ${openDays.has(k) ? 'open' : ''}><summary>${head.length ? `Altri ${rest.length}` : rest.length === 1 ? 'Vedi il posto' : `Vedi i ${rest.length} posti`}</summary><ul>${rest.map(item).join('')}</ul></details>`
        : '';
      return `<section class="adv-group ${cls}"><h3>${title} <span class="adv-count">${list.length}</span></h3>${head.length ? `<ul>${head.map(item).join('')}</ul>` : ''}${more}</section>`;
    };
    const none = !day.vai.length && !day.cautela.length ? '<p class="adv-none">Nessun posto consigliato per questo giorno.</p>' : '';
    const stale = a.data.stale ? `<p class="status stale">Senza rete: dati di ${timeAgo(a.data.fetchedAt)}</p>` : '';
    const partial = a.data.failed > 0
      ? `<p class="status stale">${a.data.missing ? `${a.data.missing} posti ancora da scaricare` : 'Alcuni posti hanno dati meno recenti'}.${(a.tries || 0) <= 3 ? ' Nuovo tentativo tra poco.' : ' <button type="button" class="btn" data-advice-retry>Riprova</button>'}</p>`
      : '';
    body = `${home ? radiusBlock(radius) : ''}${stale}${partial}${storm}
      <div class="adv-days" role="tablist" aria-label="Giorno">${tabs}</div>
      ${ADVICE_GROUPS.map(group).join('')}${none}
      <p class="adv-note">Giudizio su neve e meteo, non un via libera: leggi sempre il bollettino valanghe e valuta sul posto. Vengono considerati i posti della mappa e quelli che hai aggiunto, a quota metà.${home ? " I km sono in linea d'aria da casa." : ''} Previsione aggiornata ${timeAgo(a.data.fetchedAt)}.</p>
      ${homeBlock()}`;
  }
  app.innerHTML = `<h1 class="page-title">Dove andare</h1>${body}`;
}

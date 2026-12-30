// Schermate, navigazione e tocchi. Lo stato è in state.js, i pezzi comuni in ui.js; ogni sezione grande ha il suo file.
import { BANDS, PLACES, REGIONS, webcamUrl, WEBCAM_ICON, externalLinks } from './places.js';
import { totalRange, rangeText, roundCm, compass, MODELS } from './snow.js';
import { cachedForecast, loadForecast, overviewBand } from './forecast.js';
import { powderDays, POWDER } from './powder.js';
import { powderRank } from './rank.js';
import { savePrefs } from './storage.js';
import { unmountRadar, mountRadar } from './radar.js';
import { renderAddPage } from './addplace.js';
import { savePlace } from './myplaces.js';
import { loadAvalanche, romeDate } from './avalanche.js';
import { loadOverview } from './avalanche-overview.js';
import { avalPlaceBlock, avalPage } from './avalanche-view.js';
import { renderSeason } from './season-view.js';
import { pointFromParams } from './geo.js';
import { snowDepth } from './stations.js';
import { transferPage, readCode, mergeImport, exportLink } from './transfer.js';
import { onRender, state, TEMP_ID, isFav, setPrefs, inList, placeById, openDays, myPlaces, route, summaryOf, app } from './state.js';
import { esc } from './esc.js';
import { ensureDetail, chartBlock, showChartTip } from './place-charts.js';
import { ptr, setPull, onPull } from './pull.js';
import { dayDate, ICON, longDay, snowColor, dayNum, windArrow, cmText, infoBtn, snowTextColor, weekday, timeAgo } from './ui.js';
import { stationName, ensureStations, last24Block, stationsBlock, ensureHistory } from './stations-view.js';
import { windowSection, toggleAspect } from './window-view.js';
import { renderAdvice, searchHome, setHome, setRadius, ensureAdvice } from './advice-view.js';
import { km } from './advice.js';

onRender(render);
onPull(() => refresh(true));

// ---------- posti ----------

// Punto da un link: diventa un posto temporaneo (vedi TEMP_ID in state.js).
function ensureTemp(params) {
  const p = pointFromParams(params);
  if (!p) return false;
  const ele = Number.isFinite(p.baseElevation) ? Math.round(p.baseElevation) : 2000;
  const key = `${p.lat}|${p.lon}|${ele}`;
  if (state.temp?.key !== key) {
    state.temp = { id: TEMP_ID, key, temp: true, single: true, name: p.name || `Punto a ${ele} m`, lat: p.lat, lon: p.lon, elevations: { valle: ele }, region: 'ALTRO', regionName: 'Altra zona' };
    queueMicrotask(() => refresh(false));
  }
  return true;
}
const saveLinkOf = (place) => `#/aggiungi?lat=${place.lat}&lon=${place.lon}&quota=${place.elevations.valle}${place.name && !/^Punto/.test(place.name) ? `&nome=${encodeURIComponent(place.name)}` : ''}`;

function toggleFav(id) {
  const favs = isFav(id) ? state.prefs.favorites.filter((f) => f !== id) : [...state.prefs.favorites, id];
  setPrefs({ favorites: favs, places: inList(id) ? state.prefs.places : [...state.prefs.places, id] });
}

// Toglie un posto dall'elenco (quelli aggiunti dall'utente si eliminano dalla pagina Modifica).
function removePlace(id) {
  state.prefs = {
    ...state.prefs,
    favorites: state.prefs.favorites.filter((f) => f !== id),
    places: state.prefs.places.filter((f) => f !== id),
  };
  savePrefs(state.prefs);
  location.hash = '#/';
  refresh(false);
}

// Toglie un posto dall'elenco con la X e offre "Annulla" per qualche secondo.
let toastTimer;
function dropPlace(id) {
  const place = placeById(id);
  const prev = state.prefs;
  state.prefs = { ...prev, favorites: prev.favorites.filter((f) => f !== id), places: prev.places.filter((f) => f !== id) };
  savePrefs(state.prefs);
  render();
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.className = 'toast';
    t.setAttribute('role', 'status');
    document.body.append(t);
  }
  t.innerHTML = `<span>${esc(place?.name || 'Posto')} tolto</span><button type="button" data-undo>Annulla</button>`;
  t.hidden = false;
  t.querySelector('[data-undo]').onclick = () => {
    clearTimeout(toastTimer);
    t.hidden = true;
    state.prefs = prev;
    savePrefs(prev);
    render();
    refresh(false);
  };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 6000);
}

// ---------- prossimi 3 giorni (pericoli) ----------

document.addEventListener(
  'toggle',
  (e) => {
    // Sezione Prossimi 3 giorni aperta o chiusa: si ricorda (senza ridisegnare la pagina).
    if (e.target.matches?.('[data-last24]')) {
      if (state.prefs.last24Open !== e.target.open) {
        state.prefs = { ...state.prefs, last24Open: e.target.open };
        savePrefs(state.prefs);
      }
      return;
    }
    if (e.target.matches?.('[data-stations]')) {
      if (state.prefs.stationsOpen !== e.target.open) {
        state.prefs = { ...state.prefs, stationsOpen: e.target.open };
        savePrefs(state.prefs);
      }
      return;
    }
    if (e.target.matches?.('[data-windows]')) {
      if (state.prefs.windowsOpen !== e.target.open) {
        state.prefs = { ...state.prefs, windowsOpen: e.target.open };
        savePrefs(state.prefs);
      }
      if (!e.target.open) openDays.clear(); // chiusa dall'utente: resta chiusa ai ridisegni
      return;
    }
    const k = e.target.dataset?.openKey;
    if (!k) return;
    if (e.target.open) openDays.add(k);
    else openDays.delete(k);
  },
  true,
);

// ---------- caricamento dati ----------

async function refreshAvalanche(force = false) {
  try {
    state.aval = await loadAvalanche([...myPlaces(), ...(state.temp ? [state.temp] : [])], { force });
  } catch (err) {
    console.error(err);
  }
  render();
}

async function loadAvalancheArchive(day) {
  state.avalArchive = { day, n: state.prefs.places.length, data: null };
  render();
  try {
    const data = await loadAvalanche(myPlaces(), { day });
    if (state.avalArchive?.day === day) state.avalArchive = { ...state.avalArchive, data };
  } catch (err) {
    console.error(err);
  }
  render();
}

// Numero dell'ultimo aggiornamento: se ne partono due insieme (es. posto aggiunto e ritorno sull'app)
// vale solo la risposta del più recente, non quella che arriva per ultima.
let refreshSeq = 0;

async function refresh(force = false) {
  const seq = ++refreshSeq;
  if (state.detail?.error) state.detail = null; // grafici andati in errore: si riprova al prossimo disegno
  refreshAvalanche(force);
  const r = route();
  if (force && r.tab === 'posto') {
    const p = placeById(r.id);
    if (p) ensureDetail(p, p.single ? 'valle' : state.prefs.band, true);
  }
  state.loading = true;
  state.error = null;
  ptr.classList.add('spinning');
  render();
  const mine = [...myPlaces(), ...(state.temp ? [state.temp] : [])];
  // All'apertura si mostra subito l'ultima previsione salvata (con la sua età) mentre arriva quella nuova.
  if (!state.forecast && mine.length) {
    state.forecast = cachedForecast(mine);
    if (state.forecast) render();
  }
  let fc = null;
  let failed = false;
  try {
    fc = mine.length ? await loadForecast(mine, { force }) : { byPlace: {}, fetchedAt: Date.now() };
  } catch (err) {
    console.error(err);
    failed = true;
  }
  if (seq !== refreshSeq) return; // nel frattempo è partito un aggiornamento più recente
  if (failed) state.error = 'Previsioni non scaricate. Controlla la connessione e riprova.';
  else state.forecast = fc;
  state.loading = false;
  ptr.classList.remove('spinning');
  setPull(0);
  render();
}

// Trascina giù dall'inizio della pagina per aggiornare (non sulle mappe).
// ---------- schermate ----------

function bandSwitch(place) {
  return `<div class="segmented bands" role="radiogroup" aria-label="Quota">
    ${BANDS.map((b) => {
      const label = b.id === 'cima' && place.cimaLabel ? esc(place.cimaLabel) : b.label;
      return `<button type="button" role="radio" aria-checked="${state.prefs.band === b.id}" data-band="${b.id}"><span>${label}</span><small>${place.elevations[b.id]} m</small></button>`;
    }).join('')}
  </div>`;
}

// ---------- panoramica (preferiti) ----------

// Nei preferiti si usa sempre la quota di metà (o l'unica quota); la scelta resta nella pagina del posto.

const sumMedian = (days, from, to) => {
  const r = totalRange(days.slice(from, to));
  return r ? { median: r.median, min: r.min, max: r.max, few: r.few } : null;
};

// Totali neve per l'ordinamento e per la scheda: prossimi 1-5 e 6-10 giorni (mediana tra i modelli).
function snowTotals(s) {
  return { d1_5: sumMedian(s.days, 0, 5), d6_10: sumMedian(s.days, 5, 10) };
}

function sortSwitch() {
  const opts = [
    ['mio', 'Tuo ordine'],
    ['last24', 'Neve ultime 24 ore'],
    ['d1_5', 'Neve prossimi 1-5 giorni'],
    ['d6_10', 'Neve prossimi 6-10 giorni'],
    ['powder', 'Polvere prossimi 3 giorni'],
  ];
  return `<div class="chips sortbar">
    <select class="chip sort-sel" data-sortsel aria-label="Ordina i posti">
      ${opts.map(([id, l]) => `<option value="${id}" ${state.prefs.sort === id ? 'selected' : ''}>${l}</option>`).join('')}
    </select>
    <button type="button" class="chip reorder-btn" data-reorder aria-label="Riordina i preferiti" title="Riordina i preferiti">
      <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16M8 4 4.5 7.5M8 4l3.5 3.5M16 20V4M16 20l-3.5-3.5M16 20l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
  </div>`;
}

// Riordino manuale: elenco semplice dei preferiti con frecce su/giù.
function reorderList(favs) {
  const arrow = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const rows = favs
    .map(
      (p, i) => `<li class="ro-row">
        <span class="ro-name"><b>${esc(p.name)}</b><small>${p.elevations[overviewBand(p)]} m</small></span>
        <button type="button" class="ro-btn" data-move="${p.id}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Sposta su ${esc(p.name)}">${arrow('M6 15l6-6 6 6')}</button>
        <button type="button" class="ro-btn" data-move="${p.id}" data-dir="1" ${i === favs.length - 1 ? 'disabled' : ''} aria-label="Sposta giù ${esc(p.name)}">${arrow('M6 9l6 6 6-6')}</button>
      </li>`,
    )
    .join('');
  return `<section class="reorder">
    <ul class="ro-list">${rows}</ul>
    <button type="button" class="btn ro-done" data-reorder-done>Fatto</button>
  </section>`;
}

function moveFav(id, dir) {
  const favs = [...state.prefs.favorites];
  const i = favs.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= favs.length) return;
  [favs[i], favs[j]] = [favs[j], favs[i]];
  setPrefs({ favorites: favs, sort: 'mio' });
}

function placeHead(place, band = overviewBand(place), side = null, extra = '') {
  const region = REGIONS[place.region];
  const fav = isFav(place.id);
  return `<header class="place-head">
    <button type="button" class="star" data-fav="${place.id}" aria-pressed="${fav}" aria-label="${fav ? 'Togli la stella' : 'Metti la stella: resta in alto'}">${fav ? '★' : '☆'}</button>
    <a class="place-title" href="#/posto/${place.id}">
      <h2>${esc(place.name)}</h2>
      <p class="place-sub">${place.elevations[band]} m${side ? '' : ` · ${esc(region?.name || '')}`}${extra}</p>
    </a>
    ${side ?? `<a class="go" href="#/posto/${place.id}" aria-label="Apri ${esc(place.name)}">›</a>`}
    <button type="button" class="x-btn" data-drop="${place.id}" aria-label="Togli ${esc(place.name)} dall'elenco" title="Togli dall'elenco">✕</button>
  </header>`;
}

const DAY_LETTER = ['D', 'L', 'M', 'M', 'G', 'V', 'S'];
const isWeekend = (iso) => [0, 6].includes(dayDate(iso).getDay());

// Scheda Neve: ultime 24 ore, poi barre dei prossimi 10 giorni con i totali 1-5 e 6-10.
// Nel dettaglio (detail) usa la quota scelta e aggiunge la qualità della polvere.
// Neve al suolo misurata dalla stazione vicina: riquadro a parte sotto le 24 h (solo dove c'è una misura).
function baseTile(place, band) {
  const stt = state.stations;
  if (!stt || stt.loading) return ''; // finché non sono arrivate le stazioni non si mostra niente
  const b = stt.data ? snowDepth(place, stt.data.stations, place.elevations[band]) : null;
  // Senza misura (o lettura a 0, di solito stazione senza dato) si scrive "–", mai 0.
  const ok = b && b.cm > 0;
  const title = ok ? `Neve al suolo misurata a ${esc(stationName(b.name))} (${b.alt} m, ${Math.round(b.km)} km)` : 'Nessuna stazione vicina con la neve al suolo';
  return `<div class="sc-base${ok ? '' : ' sc-base-none'}" title="${title}"><span class="sc-k"><svg class="sc-fl" viewBox="0 0 24 24" aria-hidden="true">${ICON.snow}</svg>fondo</span><span class="sc-big2">${ok ? b.cm : '–'}<small>cm</small></span></div>`;
}

function snowCard(place, { detail = false } = {}) {
  const band = detail && !place.single ? state.prefs.band : overviewBand(place);
  const s = summaryOf(place, band);
  if (!s) return `<article class="place">${placeHead(place, band)}<p class="muted pad">Dati non disponibili</p></article>`;
  const t = snowTotals(s);
  const days = s.days.slice(0, 10);
  const maxCm = Math.max(10, ...days.map((d) => d.snow?.median ?? 0));
  const pw = detail ? powderDays([...(s.past || []), ...s.days], place.elevations[band], (s.past || []).length) : [];
  const cols = days
    .map((d, i) => {
      const cm = d.snow?.median ?? 0;
      const h = Math.max(cm >= 0.5 ? 3 : 2, (cm / maxCm) * (detail ? 56 : 40));
      const title = `${longDay(d.date)}: ${d.snow ? rangeText(d.snow) : 'n.d.'} cm tra i modelli`;
      const p = pw[i];
      return `<a class="sc-day${i === 5 ? ' sep' : ''}" href="#/posto/${place.id}?giorno=${d.date}" title="${esc(title)}">
        <span class="sc-cm ${roundCm(cm) ? 'on' : ''}">${roundCm(cm)}</span>
        <span class="sc-bar" style="height:${h}px;background:${cm >= 0.5 ? snowColor(cm) : 'var(--line)'}"></span>
        <span class="sc-wd ${isWeekend(d.date) ? 'we' : ''}">${DAY_LETTER[dayDate(d.date).getDay()]}</span>
        <span class="sc-dn ${isWeekend(d.date) ? 'we' : ''}">${dayNum(d.date)}</span>
        ${detail ? dayIcon(d) : ''}
        ${detail ? `<span class="fc-w" title="${d.wind ? `Vento massimo: ${Math.round(d.wind.speed)} km/h da ${compass(d.wind.dir)}` : ''}">${d.wind ? `${windArrow(d.wind.dir)}${Math.round(d.wind.speed)}` : '–'}</span>` : ''}
        ${detail ? `<span class="pw-r${p?.carried ? ' pw-carry' : ''}${p?.ratio >= POWDER.lightRatio ? ' pw-light' : ''}"${p?.ratio ? ` title="Rapporto neve/acqua ${p.ratio}:1${p.carried ? ' (neve del giorno prima)' : ''}"` : ''}>${p?.ratio && (cm >= 1 || p.carried) ? `${p.ratio}:1` : ''}</span>` : ''}
      </a>`;
    })
    .join('');
  return `<article class="place${detail ? '' : ' compact'}" data-place="${place.id}">
    ${placeHead(place, band)}
    <div class="sc${detail ? ' sc-wide' : ''}">
      <div class="sc-left"${detail ? ' hidden' : ''}>
        ${detail ? '' : `<div class="sc-last">
          <span class="sc-k">Ultime 24 h</span>
          <span class="sc-big">${cmText(s.last24)}<small>cm</small></span>
        </div>${baseTile(place, band)}`}
      </div>
      <div class="sc-next">
        <div class="sc-tot">
          <span><span class="sc-k">1-5 giorni</span><b class="${(t.d1_5?.median ?? 0) >= 0.5 ? 'hot' : ''}" title="${t.d1_5 ? `${rangeText(t.d1_5)} cm tra i modelli` : ''}">${cmText(t.d1_5?.median)} cm</b></span>
          <span><span class="sc-k">6-10 giorni</span><b title="${t.d6_10 ? `${rangeText(t.d6_10)} cm tra i modelli${t.d6_10.few ? ' (solo pochi modelli coprono questi giorni: stima incerta)' : ''}` : ''}">${t.d6_10?.few ? `${rangeText(t.d6_10)} cm` : `${cmText(t.d6_10?.median)} cm`}</b></span>
        </div>
        <div class="sc-days">${cols}</div>
        ${detail ? `<p class="pw-legend"><span class="pw-k">Polvere · SLR</span>${infoBtn('powder')}</p>${
          state.info.powder
            ? `<p class="info-text">Il rapporto neve/acqua (SLR) dice quanti cm di neve fa 1 mm d'acqua: 10:1 sono 10 cm per 1 mm. Dipende dalla temperatura mentre nevica: da 8:1 vicino a 0 °C a 12:1 sotto −8 °C. È lo stesso usato per calcolare i centimetri. In grigio, il giorno dopo la nevicata: vale finché vento, caldo e pioggia non rovinano la neve.</p>
            <div class="slr-scale" aria-label="Scala del rapporto neve/acqua"><span class="slr-heavy"><b>&lt;9</b> pesante</span><span class="slr-mid"><b>9-10</b> media</span><span class="slr-light"><b>11-12</b> leggera</span></div>`
            : ''
        }` : ''}
      </div>
    </div>
  </article>`;
}

// Icona del giorno per la scheda Previsione: neve, pioggia, sole, nuvole, più il vento se forte.
function dayIcon(day) {
  const snow = (day.snow?.median ?? 0) >= 1;
  const rain = (day.rain ?? 0) >= 1;
  const windy = (day.wind?.speed ?? 0) >= 40;
  const c = day.cloud;
  const k = snow ? 'neve' : rain ? 'pioggia' : c == null ? 'nd' : c < 30 ? 'sereno' : c < 70 ? 'variabile' : 'coperto';
  const cloud = (fill, dy = 0) => `<path d="M6 ${16 + dy}h12a4 4 0 0 0 0-8 6 6 0 0 0-11.5 2A3 3 0 0 0 6 ${16 + dy}z" fill="${fill}"/>`;
  const shapes = {
    sereno: '<circle cx="12" cy="12" r="4" fill="#ffd166"/><path d="M18.8 12.0L22.0 12.0M16.8 16.8L19.1 19.1M12.0 18.8L12.0 22.0M7.2 16.8L4.9 19.1M5.2 12.0L2.0 12.0M7.2 7.2L4.9 4.9M12.0 5.2L12.0 2.0M16.8 7.2L19.1 4.9" stroke="#ffd166" stroke-width="1.8" stroke-linecap="round" fill="none"/>',
    variabile: '<circle cx="8.5" cy="8.5" r="3" fill="#ffd166"/><path d="M13.5 8.5L15.7 8.5M12.0 12.0L13.6 13.6M8.5 13.5L8.5 15.7M5.0 12.0L3.4 13.6M3.5 8.5L1.3 8.5M5.0 5.0L3.4 3.4M8.5 3.5L8.5 1.3M12.0 5.0L13.6 3.4" stroke="#ffd166" stroke-width="1.8" stroke-linecap="round" fill="none"/><path d="M7 19h10a4 4 0 0 0 0-8 5 5 0 0 0-9.6 1.5A3.3 3.3 0 0 0 7 19z" fill="#c7d2ea"/>',
    coperto: cloud('#8b98b8', 2),
    neve: `<g style="color:#9fd0ff">${ICON.snow}</g>`,
    pioggia: '<path d="M12 3c3.5 4.6 6 8 6 11a6 6 0 0 1-12 0c0-3 2.5-6.4 6-11z" fill="#7fd6a4"/>',
    nd: '',
  };
  const label = `${k}${windy ? ', vento forte' : ''}`;
  return `<span class="fc-ico" title="${label}"><svg viewBox="0 0 24 24" role="img" aria-label="${label}">${shapes[k]}</svg>${
    windy ? `<svg class="fc-wind" viewBox="0 0 24 24" aria-hidden="true">${ICON.wind}</svg>` : ''
  }</span>`;
}

// Neve del giorno sotto l'icona: cm (mediana) solo se c'è, in colore neve.
function snowDay(d) {
  const cm = roundCm(d.snow?.median ?? 0);
  return cm
    ? `<span class="fc-cm" style="color:${snowTextColor(cm)}" title="${d.snow ? `${rangeText(d.snow)} cm tra i modelli` : ''}">${cm}<small>cm</small></span>`
    : '<span class="fc-cm none" aria-hidden="true">·</span>';
}

// Striscia neve della scheda: ultime 24 ore, prossimi 1-5 e 6-10 giorni.
function snowStrip(s) {
  const t = snowTotals(s);
  const cell = (k, v, range) => {
    const on = (v ?? 0) >= 0.5;
    return `<span class="ss-cell${on ? ' on' : ''}"${range ? ` title="${rangeText(range)} cm tra i modelli"` : ''}><span class="ss-k">${k}</span><b>${cmText(v)}<small>cm</small></b></span>`;
  };
  return `<div class="ss" role="group" aria-label="Neve">
    ${cell('24 h', s.last24)}
    ${cell('1-5 gg', t.d1_5?.median, t.d1_5)}
    ${cell('6-10 gg', t.d6_10?.median, t.d6_10)}
  </div>`;
}

// Scheda unica dei Preferiti: neve accanto al nome (24 h, 1-5, 6-10 giorni) e 7 giorni con cielo, neve e vento.
function forecastCard(place) {
  const band = overviewBand(place);
  const s = summaryOf(place, band);
  if (!s) return `<article class="place">${placeHead(place)}<p class="muted pad">Dati non disponibili</p></article>`;
  const cols = s.days
    .slice(0, 7)
    .map(
      (d, i) => `<a class="fc-day" href="#/posto/${place.id}?giorno=${d.date}">
        <span class="fc-wd ${isWeekend(d.date) ? 'we' : ''}${i === 0 ? ' today' : ''}" title="${esc(longDay(d.date))}">${weekday(d.date)} ${dayNum(d.date)}</span>
        <span class="fc-max" title="Massima ${d.tMax != null ? Math.round(d.tMax) : '–'}°, minima ${d.tMin != null ? Math.round(d.tMin) : '–'}°">${d.tMax != null ? Math.round(d.tMax) : '–'}°</span>
        ${dayIcon(d)}
        ${snowDay(d)}
        <span class="fc-w" title="${d.wind ? `Vento massimo: ${Math.round(d.wind.speed)} km/h da ${compass(d.wind.dir)}` : ''}">${d.wind ? `${windArrow(d.wind.dir)}${Math.round(d.wind.speed)}` : '–'}</span>
      </a>`,
    )
    .join('');
  return `<article class="place" data-place="${place.id}">
    ${placeHead(place, band, snowStrip(s), state.prefs.sort === 'powder' ? powderBadge(place, s) : '')}
    <div class="fc-days">${cols}</div>
  </article>`;
}

// Classifica "Polvere prossimi 3 giorni": giorno migliore e qualità della neve fresca (js/rank.js).
function rankOf(place) {
  const band = overviewBand(place);
  const s = summaryOf(place, band);
  return s ? powderRank(s, place.elevations[band]) : null;
}
function powderBadge(place, s) {
  const r = powderRank(s, place.elevations[overviewBand(place)]);
  if (!r) return '';
  if (r.level === 'no') return '<span class="pw-line"><span class="pw-badge pw-none">Niente polvere</span></span>';
  const when = r.date === s.days[0]?.date ? 'oggi' : r.date === s.days[1]?.date ? 'domani' : weekday(r.date).toLowerCase();
  return `<span class="pw-line"><span class="pw-badge pw-${r.level}" title="Polvere ${esc(r.label.toLowerCase())} ${when}">${r.label} ${when}</span></span>`;
}

function renderOverview() {
  ensureStations();
  // In alto i posti con la stella, nell'ordine scelto (state.prefs.favorites); sotto gli altri posti cercati.
  let favs = state.prefs.favorites.map(placeById).filter(Boolean);
  let others = myPlaces().filter((p) => !isFav(p.id));
  const empty = favs.length + others.length === 0;
  const sort = state.prefs.sort;
  if (state.forecast && sort !== 'mio') {
    const val = (p) => {
      const s = state.forecast.byPlace[p.id]?.[overviewBand(p)];
      if (!s) return -1;
      if (sort === 'powder') return (rankOf(p)?.score ?? -1) * 1000 + (snowTotals(s).d1_5?.median ?? 0);
      return sort === 'last24' ? s.last24 ?? -1 : snowTotals(s)[sort]?.median ?? -1;
    };
    const byVal = (list) => [...list].sort((a, b) => val(b) - val(a));
    // Con un ordine per neve o polvere le stelle non contano: un'unica classifica.
    favs = byVal([...favs, ...others]);
    others = [];
  }
  const reorderFavs = state.prefs.favorites.map(placeById).filter(Boolean);

  let body = '';
  if (state.error && !state.forecast) {
    body = `<div class="notice error"><p>${esc(state.error)}</p><button type="button" class="btn" data-retry>Riprova</button></div>`;
  } else if (!state.forecast) {
    body = `<p class="loading">Caricamento previsioni…</p>`;
  } else {
    body = favs.map(forecastCard).join('') + others.map(forecastCard).join('');
  }
  if (empty) {
    body = `<div class="empty">
      <p class="empty-title">Nessun posto, per ora</p>
      <p>Cerca i posti dove vai: restano qui con neve, vento e pericoli dei prossimi 3 giorni. La stella li tiene in alto.</p>
      <a class="btn" href="#/aggiungi">Cerca un posto</a>
      <a class="btn ghost" href="#/trasferisci">Li ho già su un altro dispositivo</a>
    </div>`;
  }

  const old = state.forecast && (state.forecast.stale || Date.now() - state.forecast.fetchedAt > 90 * 60 * 1000);
  const status = old
    ? `<p class="status ${state.forecast.stale ? 'stale' : ''}">${
        state.forecast.stale ? 'Senza rete: dati di ' : 'Dati di '
      }${timeAgo(state.forecast.fetchedAt)} · Open-Meteo</p>`
    : '';

  app.innerHTML = `
    <h1 class="sr-only">Località</h1>
    ${empty ? '' : state.reorder && reorderFavs.length > 1 ? reorderList(reorderFavs) : sortSwitch()}
    ${empty ? '' : status}
    ${state.error && state.forecast ? `<div class="notice">${esc(state.error)}</div>` : ''}
    ${body}
    ${empty ? '' : `<div class="toolbar end">
      <a class="btn ghost add-place" href="#/aggiungi">+ Cerca un posto</a>
      <a class="transfer-link" href="#/trasferisci">Porta i posti su un altro dispositivo</a>
    </div>`}
    <details class="explain">
      <summary>Come leggere</summary>
      <p>Accanto al nome: neve delle ultime 24 ore e totali a 1-5 e 6-10 giorni. Per ogni giorno: massima, cielo, cm di neve, vento. I posti con la stella stanno in alto. L'ordine si sceglie in alto; con le frecce riordini quelli con la stella.</p>
      <p>Polvere prossimi 3 giorni: in cima i posti con la neve fresca migliore tra oggi e dopodomani. Contano i cm caduti nel giorno e il giorno prima, ridotti se la neve è pesante o se ci sono vento forte, caldo o pioggia. Conta solo la neve, non i pericoli. Accanto alla quota: qualità e giorno migliore (Ottima, Buona, Discreta). A parità, decide la neve dei prossimi 5 giorni.</p>
      <p>Neve stimata: mediana tra i modelli (${MODELS.map((m) => m.label).join(', ')}). Tieni il dito su un numero per l'intervallo tra i modelli. Dall'8° giorno restano solo ECMWF e GFS.</p>
      <p>Quota di metà per tutti i posti; nella pagina del posto scegli valle, metà o cima. Vento: alla quota del posto, in km/h e con la provenienza. Raffiche: vicino al suolo.</p>
    </details>`;
}

function favButton(place) {
  const fav = isFav(place.id);
  const label = fav ? 'Togli la stella' : 'Metti la stella: resta in alto';
  return `<button type="button" class="fav-btn" data-fav="${place.id}" aria-pressed="${fav}" aria-label="${label}" title="${label}">${fav ? '★' : '☆'}</button>`;
}

function renderDetail(id, params) {
  const place = placeById(id);
  if (!place) return renderNotFound();
  // Un posto aperto da un link e non ancora nell'elenco ci entra: serve per scaricare la sua previsione.
  if (!inList(id) && !place.temp) {
    state.prefs = { ...state.prefs, places: [...state.prefs.places, id] };
    savePrefs(state.prefs);
    queueMicrotask(() => refresh(false));
  }
  const band = place.single ? 'valle' : state.prefs.band;
  // Il giorno toccato nei preferiti si apre una volta; poi lo chiude o apre l'utente.
  const sel0 = params.get('giorno');
  if (sel0 && state.scrolledDay !== location.hash) openDays.add(`${place.id}|${sel0}`);
  ensureDetail(place, band);
  ensureStations();
  const s = summaryOf(place, band);
  const card = s ? snowCard(place, { detail: true }) : '';

  app.innerHTML = `
    <p class="back"><a href="${esc(state.backHref || '#/')}" data-back>← ${esc(state.backLabel || 'Località')}</a></p>
    <div class="detail-head">
      <h1 class="page-title">${esc(place.name)}</h1>
      <div class="head-actions">${
        place.temp ? `<a class="btn ghost save-temp" href="${esc(saveLinkOf(place))}">Salva nei miei posti</a>` : `<div class="menu"><button type="button" class="info-btn" data-menu aria-haspopup="true" aria-expanded="${state.menu}" aria-label="Altre azioni" title="Altre azioni">⋯</button>${
          state.menu
            ? `<div class="menu-list" role="menu">${
                `<a role="menuitem" href="#/aggiungi?modifica=${place.id}">Modifica</a>`
              }<button type="button" role="menuitem" class="menu-danger" data-remove-place="${place.id}">Elimina</button></div>`
            : ''
        }</div>`
      }<a class="cam-btn" href="${esc(webcamUrl(place))}" target="_blank" rel="noopener" aria-label="Webcam vicine" title="Webcam vicine">${WEBCAM_ICON}</a>${place.temp ? '' : favButton(place)}</div>
    </div>
    ${place.single ? `<p class="place-sub">Quota ${place.elevations.valle} m</p>` : ''}
    ${place.single ? '' : `<div class="toolbar">${bandSwitch(place)}</div>`}
    <div class="detail-card">${card.replace(/<header[\s\S]*?<\/header>/, '').replace(/<footer[\s\S]*<\/footer>/, '')}</div>
    ${s ? last24Block(place, band, s) : ''}
    ${stationsBlock(place)}
    ${chartBlock(place, band)}
    ${avalPlaceBlock(place, state.aval, { heading: 'Bollettino valanghe' })}
    ${windowSection(place, band, params.get('giorno'))}
    <p class="links-row">${externalLinks(place)
      .map((l) => `<a class="btn ghost" href="${l.url}" target="_blank" rel="noopener">${l.label}</a>`)
      .join('')}<a class="btn ghost cam-link" href="${esc(webcamUrl(place))}" target="_blank" rel="noopener" aria-label="Webcam vicine" title="Webcam vicine">${WEBCAM_ICON}</a></p>`;
  const sel = params.get('giorno');
  // Si scorre al giorno solo quando la sua riga esiste (al primo caricamento la previsione arriva dopo).
  if (sel && state.scrolledDay !== location.hash && document.getElementById(`win-${sel}`)) {
    state.scrolledDay = location.hash;
    requestAnimationFrame(() => document.getElementById(`win-${sel}`)?.scrollIntoView({ block: 'center' }));
  }
}

function renderAvalanche(params) {
  const today = romeDate();
  const asked = params.get('giorno');
  const archiveDay = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked !== today ? asked : null;
  if (archiveDay && (state.avalArchive?.day !== archiveDay || state.avalArchive?.n !== state.prefs.places.length)) loadAvalancheArchive(archiveDay);
  const aval = archiveDay ? state.avalArchive?.data : state.aval;
  const places = myPlaces();
  if (!archiveDay && state.overview?.day !== today && !state.overviewLoading) {
    state.overviewLoading = true;
    loadOverview(today)
      .then((o) => (state.overview = o))
      .catch((e) => (console.error(e), (state.overview = { day: today, regions: [] })))
      .finally(() => {
        state.overviewLoading = false;
        if (route().tab === 'valanghe') render();
      });
  }
  const ov = state.overview?.day === today ? state.overview : null;
  app.innerHTML = avalPage({ places, aval, archiveDay, today, overview: ov });
  // Dal badge della Panoramica: porta alla scheda del posto (una volta sola per indirizzo).
  const focus = params.get('posto');
  if (focus && aval && state.avalScrolled !== location.hash) {
    state.avalScrolled = location.hash;
    requestAnimationFrame(() => document.getElementById(`valanghe-${focus}`)?.scrollIntoView());
  }
}

// Porta posti e preferiti su un altro dispositivo (js/transfer.js).
function renderTransfer(params) {
  app.innerHTML = transferPage({ prefs: state.prefs, code: params.get('d') || '', result: state.transferResult });
}

function importCode(text) {
  const data = readCode(text);
  if (!data) {
    location.hash = `#/trasferisci?d=non-valido`;
    return;
  }
  const res = mergeImport(data, state.prefs);
  state.prefs = res.prefs;
  savePrefs(state.prefs);
  state.transferResult = res;
  if (location.hash === '#/trasferisci') render();
  else location.hash = '#/trasferisci';
  refresh(false);
}

async function copyCode(btn) {
  const link = exportLink(state.prefs);
  const out = app.querySelector('[data-transfer-copied]');
  try {
    if (btn.matches('[data-transfer-share]')) {
      await navigator.share({ title: 'Polvere: i miei posti', url: link });
      return;
    }
    await navigator.clipboard.writeText(link);
    out.textContent = 'Codice copiato. Incollalo sull\'altro dispositivo: puoi mandartelo con Note, AirDrop o un messaggio.';
  } catch (err) {
    if (err?.name === 'AbortError') return;
    out.innerHTML = 'Copia automatica non riuscita: seleziona e copia questo testo.<textarea rows="4" readonly></textarea>';
    const ta = out.querySelector('textarea');
    ta.value = link;
    ta.select();
  }
}

function renderNotFound() {
  app.innerHTML = `<h1 class="page-title">Pagina non trovata</h1><p><a href="#/">Torna alle località</a></p>`;
}

// Posti aggiunti dall'utente (js/myplaces.js li inserisce in PLACES).
function placeSaved(place, { fav = false, giorno } = {}) {
  state.prefs = {
    ...state.prefs,
    places: inList(place.id) ? state.prefs.places : [...state.prefs.places, place.id],
    favorites: fav && !isFav(place.id) ? [...state.prefs.favorites, place.id] : state.prefs.favorites,
  };
  savePrefs(state.prefs);
  location.hash = `#/posto/${place.id}${giorno ? `?giorno=${giorno}` : ''}`;
  refresh(false);
}

function placeDeleted(id) {
  removePlace(id);
}

// ---------- router ----------

// Le file che scorrono in orizzontale (categorie dei grafici, grafici) restano dove sono
// quando la pagina viene ridisegnata, invece di tornare all'inizio.
function keepScroll() {
  const saved = [...app.querySelectorAll('[data-keep-scroll]')].map((el) => [el.dataset.keepScroll, el.scrollLeft]);
  return () => {
    for (const [k, x] of saved) {
      const el = app.querySelector(`[data-keep-scroll="${k}"]`);
      if (el) el.scrollLeft = x;
    }
    showChartTab();
  };
}

// La categoria scelta dei grafici resta sempre in vista, anche riaprendo la pagina.
function showChartTab() {
  const tab = app.querySelector('.charts [role="tab"][aria-selected="true"]');
  const row = tab?.parentElement;
  if (!row) return;
  const l = tab.offsetLeft - row.offsetLeft;
  if (l < row.scrollLeft || l + tab.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = l - (row.clientWidth - tab.offsetWidth) / 2;
}

let lastHash = null;
function render() {
  // Su un'altra pagina si riparte dall'inizio; sulla stessa si resta fermi.
  const restore = location.hash === lastHash ? keepScroll() : showChartTab;
  lastHash = location.hash;
  renderRoute();
  restore();
}

function renderRoute() {
  const r = route();
  document.querySelectorAll('.tabbar a').forEach((a) => {
    const active = a.dataset.tab === (r.tab === 'posto' || r.tab === 'aggiungi' || r.tab === 'trasferisci' ? 'panoramica' : r.tab);
    a.classList.toggle('active', active);
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  if (!(r.tab === 'posto' && r.id === TEMP_ID)) state.temp = null;
  // Il radar occupa tutto lo schermo; quando si cambia scheda la mappa viene chiusa.
  document.body.classList.toggle('radar-mode', r.tab === 'radar');
  if (r.tab !== 'radar') unmountRadar();
  if (r.tab !== 'trasferisci') state.transferResult = null;

  switch (r.tab) {
    case 'panoramica':
      return renderOverview();
    case 'posto':
      if (r.id === TEMP_ID && !ensureTemp(r.params)) return renderNotFound();
      return renderDetail(r.id, r.params);
    case 'aggiungi':
      return renderAddPage(app, r.params, { onSaved: placeSaved, onDeleted: placeDeleted, favorites: state.prefs.favorites });
    case 'radar':
      return mountRadar(app, { places: myPlaces() });
    case 'valanghe':
      return renderAvalanche(r.params);
    case 'trasferisci':
      return renderTransfer(r.params);
    case 'consiglio':
      return renderAdvice();
    case 'stagione':
      return renderSeason(app, r.params, { places: myPlaces(), prefs: state.prefs, rerender: render });
    default:
      return renderNotFound();
  }
}

// Tastiera: nei gruppi a scelta singola (quota, ordine, stagione) e nelle schede dei grafici
// le frecce passano alla voce vicina e la scelgono, come nelle app native.
app.addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  const cur = e.target.closest('[role="radio"], [role="tab"]');
  if (!step || !cur) return;
  const group = cur.closest('[role="radiogroup"], [role="tablist"]');
  const items = [...group.querySelectorAll(`[role="${cur.getAttribute('role')}"]`)];
  const next = items[(items.indexOf(cur) + step + items.length) % items.length];
  e.preventDefault();
  // La schermata viene ridisegnata: si ritrova la voce dai suoi attributi data-*.
  const sel = [...next.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
  next.click();
  // La pagina del posto si ridisegna anche dopo (dati del dettaglio): per circa un secondo
  // si rimette il fuoco sulla voce scelta se il ridisegno l'ha perso.
  let tries = 0;
  const refocus = () => {
    const el = (sel && app.querySelector(sel)) || next;
    if (el.isConnected && document.activeElement !== el && (document.activeElement === document.body || !app.contains(document.activeElement))) el.focus();
    if (++tries < 20) setTimeout(refocus, 50);
  };
  setTimeout(refocus, 0);
});

app.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-home-form]');
  if (!f) return;
  e.preventDefault();
  const q = new FormData(f).get('q')?.toString().trim();
  if (q) searchHome(q);
});

// Cartina delle valanghe non pubblicata: si toglie il riquadro, oppure si scrive che manca.
app.addEventListener(
  'error',
  (e) => {
    const how = e.target.dataset?.mapImg;
    if (how == null) return;
    const fig = e.target.closest('figure');
    if (how === 'togli') fig?.remove();
    else fig?.classList.add('missing');
  },
  true,
);

// Eventi delegati (i contenuti vengono ridisegnati a ogni cambio).
app.addEventListener('click', (e) => {
  const inner = e.target.closest('.chart-inner');
  if (inner) return showChartTip(inner, e.clientX);
  if (e.target.closest('[data-reorder]')) {
    state.reorder = true;
    return render();
  }
  if (e.target.closest('[data-reorder-done]')) {
    state.reorder = false;
    return setPrefs({ sort: 'mio' });
  }
  const mv = e.target.closest('[data-move]');
  if (mv) return moveFav(mv.dataset.move, Number(mv.dataset.dir));
  const chartBtn = e.target.closest('[data-chart]');
  if (chartBtn) return setPrefs({ chart: chartBtn.dataset.chart });
  const bandBtn = e.target.closest('[data-band]');
  if (bandBtn) return setPrefs({ band: bandBtn.dataset.band });
  if (state.menu && !e.target.closest('.menu')) {
    state.menu = false;
    render();
  }
  if (e.target.closest('[data-menu]')) {
    state.menu = !state.menu;
    return render();
  }
  const stn = e.target.closest('[data-station]');
  if (stn) {
    state.stOpen = state.stOpen === stn.dataset.station ? null : stn.dataset.station;
    if (state.stOpen) ensureHistory(state.stOpen);
    return render();
  }
  const shd = e.target.closest('[data-sh-days]');
  if (shd) {
    state.stDays = Number(shd.dataset.shDays);
    return render();
  }
  const inf = e.target.closest('[data-info]');
  if (inf) {
    e.preventDefault(); // dentro il titolo di una sezione non la apre né la chiude
    const box = inf.closest('summary')?.parentElement;
    if (box && !box.open) {
      // Sezione chiusa: si apre, altrimenti la spiegazione resterebbe nascosta.
      state.info = { ...state.info, [inf.dataset.info]: true };
      return setPrefs(box.matches('[data-last24]') ? { last24Open: true } : { windowsOpen: true });
    }
    state.info = { ...state.info, [inf.dataset.info]: !state.info[inf.dataset.info] };
    return render();
  }
  const drop = e.target.closest('[data-drop]');
  if (drop) return dropPlace(drop.dataset.drop);
  const fav = e.target.closest('[data-fav]');
  if (fav) return toggleFav(fav.dataset.fav);
  const asp = e.target.closest('[data-aspect]');
  if (asp) return toggleAspect(asp.dataset.placeAspect, asp.dataset.aspect);
  const advDay = e.target.closest('[data-advice-day]');
  if (advDay) {
    state.adviceDay = Number(advDay.dataset.adviceDay);
    return render();
  }
  const advRadius = e.target.closest('[data-advice-radius]');
  if (advRadius) return setRadius(Number(advRadius.dataset.adviceRadius));
  const hp = e.target.closest('[data-home-pick]');
  if (hp) {
    const r = state.homeSearch?.results?.[Number(hp.dataset.homePick)];
    if (r) setHome({ name: r.name, lat: +r.latitude.toFixed(3), lon: +r.longitude.toFixed(3) });
    return;
  }
  if (e.target.closest('[data-home-clear]')) return setHome(null);
  if (e.target.closest('[data-home-geo]')) {
    if (!navigator.geolocation) return;
    state.homeSearch = { message: 'Ricerca della posizione…' };
    render();
    navigator.geolocation.getCurrentPosition(
      (pos) => setHome({ name: 'La mia posizione', lat: +pos.coords.latitude.toFixed(3), lon: +pos.coords.longitude.toFixed(3) }),
      () => {
        state.homeSearch = { message: 'Posizione non disponibile. Cerca il tuo paese.' };
        render();
      },
      { timeout: 8000 },
    );
    return;
  }
  const pin = e.target.closest('[data-advice-pin]');
  if (pin) {
    e.preventDefault();
    const p = state.advice?.places?.find((x) => x.id === pin.dataset.advicePin);
    if (!p) return;
    const el = p.elevations;
    // L'elenco può essere di poco prima: se il pallino è già diventato un posto, si riapre quello.
    // Il posto resta in Località, come quelli cercati.
    const place = PLACES.find((q) => q.name === p.name && km(q, p) < 1.5) || savePlace({ name: p.name, lat: p.lat, lon: p.lon, region: p.region, elevations: { ...el }, single: el.cima - el.valle < 300 });
    return placeSaved(place, { giorno: pin.dataset.giorno });
  }
  if (e.target.closest('[data-advice-retry]')) return ensureAdvice(true);
  if (e.target.closest('[data-retry]')) return refresh(true);
  if (e.target.closest('[data-retry-detail]')) {
    const p = placeById(route().id);
    if (p) ensureDetail(p, p.single ? 'valle' : state.prefs.band, true);
    return render();
  }
  const rm = e.target.closest('[data-remove-place]');
  if (rm) return removePlace(rm.dataset.removePlace);
  const copy = e.target.closest('[data-transfer-copy], [data-transfer-share]');
  if (copy) return copyCode(copy);
  if (e.target.closest('[data-transfer-import]')) return importCode(app.querySelector('[data-transfer-input]').value);
});
// Panoramica valanghe: scelta regione e giorno della cartina.
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-aval-pick]');
  if (!b) return;
  const box = b.closest('.aval-ov');
  b.parentElement.querySelectorAll('[data-aval-pick]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  const sel = (g) => box.querySelector(`[data-aval-pick^="${g}:"][aria-checked="true"]`)?.dataset.avalPick.slice(2);
  const r = sel('r');
  const d = sel('d');
  box.querySelectorAll('.aval-map[data-aval-r]').forEach((f) => (f.hidden = !(f.dataset.avalR === r && f.dataset.avalD === d)));
});

app.addEventListener('submit', (e) => {
  if (!e.target.matches('[data-aval-archive]')) return;
  e.preventDefault();
  const day = new FormData(e.target).get('giorno');
  location.hash = day && day !== romeDate() ? `#/valanghe?giorno=${day}` : '#/valanghe';
});
app.addEventListener('change', (e) => {
  if (e.target.matches('[data-sortsel]')) setPrefs({ sort: e.target.value });
  if (e.target.matches('[data-chart-model]')) setPrefs({ chartModel: e.target.value });
});

// Da quale scheda si è arrivati al posto, per il link "indietro".
const BACK_LABEL = { panoramica: 'Località', valanghe: 'Valanghe', radar: 'Radar', stagione: 'Stagione', consiglio: 'Dove andare' };
let prevHash = location.hash;
window.addEventListener('hashchange', () => {
  state.menu = false;
  if (state.detail?.error) state.detail = null; // cambiando pagina i grafici in errore si riprovano
  const from = route(prevHash);
  if (route().tab === 'posto' && from.tab !== 'posto' && BACK_LABEL[from.tab]) {
    state.backHref = prevHash || '#/';
    state.backLabel = BACK_LABEL[from.tab];
  } else if (route().tab !== 'posto') {
    state.backHref = null;
    state.backLabel = null;
  }
  prevHash = location.hash;
  render();
  window.scrollTo(0, 0);
});

// Aggiorna quando si torna sull'app dopo un po' (cache di un'ora).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !state.loading) refresh(false);
});

render();
refresh(false);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

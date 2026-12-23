import { PLACES, BANDS, REGIONS, externalLinks, webcamUrl, WEBCAM_ICON } from './places.js';
import { roseSvg } from './rose.js';
import { MODELS, rangeText, roundCm, compass, totalRange } from './snow.js';
import { loadAdviceForecast, loadForecast, loadDetail, loadSlr, loadClouds, cachedForecast, cachedBand, overviewBand } from './forecast.js';
import { cloudSegments, cloudNear, cloudZones, cloudVerdict, density } from './clouds.js';
import { cloudCorridor, snowBars, lineChart, precipStrip, scrollCharts, setChartWidth, chartHourAt, chartSlotAt } from './charts.js';
import { powderDays } from './powder.js';
import { powderRank } from './rank.js';
import { loadPrefs, savePrefs } from './storage.js';
import { mountRadar, unmountRadar } from './radar.js';
import { renderAddPage } from './addplace.js';
import { keepPlace } from './myplaces.js';
import { loadAvalanche, romeDate } from './avalanche.js';
import { loadOverview } from './avalanche-overview.js';
import { avalPlaceBlock, avalPage } from './avalanche-view.js';
import { evaluateWindows, statusLabel, SECTORS, RULES } from './window.js';
import { renderSeason } from './season-view.js';
import { buildAdvice, dayLabel, advicePlaces, stationBase } from './advice.js';
import { PRESETS } from './presets.js';
import { slug, pointFromParams } from './geo.js';
import { savePlace } from './myplaces.js';
import { loadStations, loadHistory, nearStations, minutesAgo, agoText, snowDepth, snowFall24 } from './stations.js';
import { historyHtml, inRange, readAt, xOf, whenText, fmtT } from './station-chart.js';
import { exportLink, readCode, mergeImport, transferPage } from './transfer.js';

const app = document.getElementById('app');
const ptr = document.getElementById('ptr');

// Prima c'erano solo i preferiti (più un posto "visto" provvisorio): l'elenco dei posti parte da lì.
function withPlaces(prefs) {
  for (const p of PLACES.filter((q) => q.temp)) keepPlace(p.id);
  if (Array.isArray(prefs.places)) return prefs;
  const custom = PLACES.filter((p) => p.custom).map((p) => p.id);
  const next = { ...prefs, places: [...new Set([...prefs.favorites, ...custom])] };
  savePrefs(next);
  return next;
}

const state = {
  prefs: withPlaces(loadPrefs()),
  forecast: null,
  error: null,
  loading: false,
  aval: null, // bollettini valanghe di oggi/domani
  avalArchive: null, // { day, data } quando si guarda un giorno passato
  info: { chart: false, powder: false, window: false, last24: false }, // spiegazioni aperte con il tasto ⓘ
  menu: false, // menù ⋯ della pagina del posto
  reorder: false, // riordino manuale dei preferiti aperto
  stations: null, // stazioni in tempo reale { data, error, loading, at }
  history: {}, // storia per i grafici: id stazione -> { data, error, loading, at }
  stOpen: null, // stazione con i grafici aperti
  stDays: 3, // periodo scelto: 1, 3, 7 o 30 giorni
};

// ---------- utilità ----------

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const WEEKDAYS = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
const dayDate = (iso) => new Date(`${iso}T12:00:00`);
const weekday = (iso) => WEEKDAYS[dayDate(iso).getDay()];
const dayNum = (iso) => dayDate(iso).getDate();
const longDay = (iso) =>
  dayDate(iso).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });

function timeAgo(ts) {
  const min = Math.round((Date.now() - ts) / 60000);
  if (min < 1) return 'adesso';
  if (min < 60) return `${min} min fa`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} ${h === 1 ? 'ora' : 'ore'} fa`;
  return new Date(ts).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// Punto temporaneo da un link (es. da Traccia): #/posto/punto?lat=..&lon=..&quota=..&nome=..
// Si vedono le previsioni a quella quota senza salvare niente tra i posti.
const TEMP_ID = 'punto';
const placeById = (id) => PLACES.find((p) => p.id === id) || (state.temp?.id === id ? state.temp : null);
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
const isFav = (id) => state.prefs.favorites.includes(id);
// I miei posti: tutti quelli cercati o aggiunti (state.prefs.places); quelli con la stella stanno in alto.
const inList = (id) => state.prefs.places.includes(id);
const myPlaces = () => {
  const favs = state.prefs.favorites.map(placeById).filter(Boolean);
  const others = state.prefs.places.filter((id) => !isFav(id)).map(placeById).filter(Boolean);
  return [...favs, ...others];
};

function setPrefs(patch) {
  state.prefs = { ...state.prefs, ...patch };
  savePrefs(state.prefs);
  render();
}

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

// Scala colori neve: dal blu al viola con l'intensità (colori fissi solo per la neve).
// I numeri usano la versione "testo" della scala: abbastanza chiara da leggersi sullo sfondo scuro.
const snowTextColor = (cm) => snowColor(cm).replace('--snow-', '--snow-t');
function snowColor(cm) {
  if (cm >= 30) return 'var(--snow-5)';
  if (cm >= 20) return 'var(--snow-4)';
  if (cm >= 10) return 'var(--snow-3)';
  if (cm >= 5) return 'var(--snow-2)';
  return 'var(--snow-1)';
}

// Icone delle righe (al posto delle etichette di testo).
const ICON = {
  snow: '<path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  freezing: '<path d="M10 4a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="17" r="1.8" fill="currentColor"/><path d="M16.5 6h3M16.5 9.5h3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  rain: '<path d="M12 3c3 4.5 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 3-6.5 6-11z" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  sun: '<circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  window: '<circle cx="7" cy="12" r="3.2" fill="var(--win-closed)"/><circle cx="12" cy="12" r="3.2" fill="var(--win-warn)"/><circle cx="17" cy="12" r="3.2" fill="var(--win-open)"/>',
};
const icon = (name, label) =>
  `<svg class="ico" viewBox="0 0 24 24" role="img" aria-label="${label}"><title>${label}</title>${ICON[name]}</svg>`;

// ---------- prossimi 3 giorni (pericoli) ----------

const placeAspects = (id) => state.prefs.aspects?.[id] || [];

function bulletinFor(placeId) {
  const a = state.aval;
  const entry = a?.byPlace?.[placeId];
  return (date) => (!entry ? null : date === a.today ? entry.today : date === a.tomorrow ? entry.tomorrow : null);
}

// Riassunto per giorno di un posto a una quota. La quota dell'elenco arriva con la previsione
// di tutti i posti; valle e cima solo aprendo il posto (insieme ai grafici), e intanto
// si usa l'ultima copia salvata di quella quota, se c'è.
function summaryOf(place, band) {
  if (band === overviewBand(place)) return state.forecast?.byPlace[place.id]?.[band];
  const d = state.detail;
  if (d?.key === `${place.id}|${band}|${place.elevations[band]}` && d.data?.summary) return d.data.summary;
  return cachedBand(place, band)?.summary;
}

function windowsFor(place, band) {
  const s = summaryOf(place, band);
  if (!s) return null;
  return evaluateWindows(s, place.elevations[band], { aspects: placeAspects(place.id), bulletinFor: bulletinFor(place.id) });
}

function windowTitle(w) {
  const lines = [statusLabel(w)];
  for (const s of w.signals) if (s.level !== 'info') lines.push(s.text.replace('|', ': '));
  if (!w.signals.length && w.weatherOk === false) lines.push(w.conditions.filter((c) => !c.ok).map((c) => `no ${c.label} (${c.text})`).join(', '));
  return lines.join('\n');
}

// Segno colorato: ● verde nessun pericolo e meteo buono, ◐ verde a metà se manca il bollettino,
// ▲ arancione attenzione, ✕ rosso pericolo, ○ nessun pericolo ma meteo non buono. Solo per i prossimi 3 giorni.
// Forme diverse oltre ai colori: si distinguono anche da chi confonde rosso e verde.
const winClass = (w) => `win win-${w.status}${w.status === 'aperta' && w.noBulletin ? ' win-nobul' : ''}`;

// Rosa a 8 spicchi (stile bollettino): versanti caricati dal vento pieni, quelli scelti dall'utente bordati.
function aspectRose(loaded, mine = [], size = 64) {
  return roseSvg(loaded, { size, mine, label: `Versanti caricati: ${loaded.length ? loaded.join(', ') : 'nessuno'}` });
}

// Giorni dei prossimi 3 giorni aperti dall'utente: restano aperti quando la pagina si ridisegna.
const openDays = new Set();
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

// Spiegazione dei Prossimi 3 giorni (tasto ⓘ): i pericoli controllati, con il perché delle regole.
const sg = (st) => `<span class="win legend win-${st}" aria-hidden="true"></span>`;
// Ogni fattore è una riga con il suo segno; la spiegazione si apre toccandola.
const HELP_FACTORS = [
  ['neve', 'Neve fresca', sg('avvisi'), `
    <p>La neve appena caduta non è ancora legata al manto sottostante. Il pericolo è massimo durante e subito dopo la nevicata, poi la neve si assesta. Per questo sommiamo la neve di oggi e di ieri per intero e quella di 2 giorni fa per metà.</p>
    <p>Da 50 cm in su il giorno prende ${sg('avvisi')} arancione. Sotto i 50 cm nessun segno. Mai ${sg('chiusa')} per la sola neve: le previsioni di neve alta sono quasi sempre più alte di quella che cade davvero.</p>
    <p>Dopo 5 o più giorni secchi la superficie della neve vecchia diventa incoerente e la neve nuova ci si lega male: in quel caso bastano 10 cm per ${sg('avvisi')}.</p>`],
  ['accumuli', 'Vento e accumuli', sg('avvisi'), `
    <p>Il vento toglie la neve soffice dai versanti esposti e la deposita su quelli riparati: dietro le creste, nei canali, nelle conche. Gli accumuli sembrano neve bella ma possono staccarsi al passaggio di uno sciatore.</p>
    <p>Avvisiamo quando oggi o ieri il vento in cresta (alla quota della cima) supera 30 km/h e ci sono almeno 10 cm di neve soffice (neve degli ultimi 7 giorni, azzerata da pioggia, una notte senza gelo o una massima di +3 °C). Si caricano i versanti opposti al vento e i due accanto, colorati sulla rosa. Se il bollettino segnala neve ventata, la rosa mostra i suoi versanti. Se hai scelto i tuoi versanti e il vento non li carica, la riga resta senza segno.</p>`],
  ['pioggia', 'Pioggia', sg('chiusa'), `
    <p>Almeno 2 mm di pioggia alla quota del posto. L'acqua entra nel manto, lo appesantisce e scioglie i legami tra i cristalli. La neve bagnata si stacca facilmente, su tutti i versanti.</p>`],
  ['rigelo', 'Notte senza gelo', sg('chiusa'), `
    <p>La notte resta sopra 2 °C, oppure sopra 0 °C con cielo coperto. Senza gelo notturno non si forma la crosta portante del mattino: la neve è molle e instabile già dalle prime ore.</p>`],
  ['sole', 'Primo sole dopo la nevicata', sg('avvisi'), `
    <p>Almeno 10 cm nei 2 giorni prima e oggi cielo sereno con massima sopra 0 °C. Il primo riscaldamento forte fa partire molte valanghe spontanee (SLF). Esci presto e scendi prima che il sole scaldi i versanti a sud, est e ovest.</p>`],
  ['bollettino', 'Bollettino valanghe', `${sg('avvisi')} ${sg('chiusa')}`, `
    <p>Quando c'è (oggi e domani) il bollettino decide il segno del giorno: grado 4 o 5 ${sg('chiusa')}, grado 3 almeno ${sg('avvisi')}. I nostri segnali restano nell'elenco perché sono più precisi sul posto, ma con il bollettino arrivano al massimo a ${sg('avvisi')}. Dopodomani il bollettino non c'è: decidono i nostri segnali e il pallino verde è pieno a metà.</p>`],
  ['meteo', 'Meteo', `${sg('aperta')} ${sg('meteo')}`, `
    <p>Senza pericoli il giorno è ${sg('aperta')} se il meteo è buono per uscire, altrimenti ${sg('meteo')}. Servono sole (nuvole sotto il 40%), vento sotto 30 km/h e zero termico sotto la quota.</p>`],
  ['modelli', 'Modelli d’accordo', '', `
    <p>Per neve, vento e pioggia usiamo il valore su cui i modelli sono d'accordo: togliamo quelli lontani dal gruppo (più di 15 km/h di vento, più di metà della neve o della pioggia) e facciamo la media degli altri. Un modello isolato non conta. Se i modelli si dividono a metà, per prudenza vale il gruppo più alto.</p>`],
];
const windowHelp = () => `<div class="win-help">
  <p>Per oggi, domani e dopodomani, alla quota del posto, controlliamo i pericoli elencati sotto. Ogni pericolo è una riga con il suo segno e il giorno prende il più grave: ${sg('chiusa')} pericolo, ${sg('avvisi')} attenzione. Senza pericoli ${sg('aperta')} se il meteo è buono, ${sg('meteo')} se non lo è. Più avanti la previsione è troppo incerta. Le regole valgono per pendii sopra i 30°; sotto, il pericolo è più basso. Tocca un fattore per la spiegazione.</p>
  <div class="help-list">${HELP_FACTORS.map(([id, name, signs, body]) => `<details class="help-item" data-open-key="help|${id}" ${openDays.has(`help|${id}`) ? 'open' : ''}>
    <summary><span class="help-name">${name}</span><span class="help-signs">${signs}</span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>
    <div class="help-body">${body}</div></details>`).join('')}</div>
  <p class="muted">Fonti: SLF ("Achtung Lawinen!"), EAWS (problemi valanghivi). Il peso della neve di 2 giorni fa e la soglia di 50 cm sono nostre scelte.</p>
</div>`;

// Segno di una riga dell'elenco dei pericoli.
const SIG_MARK = { chiusa: 'chiusa', avviso: 'avvisi', info: 'info' };
const SIG_ICON = { snow: 'snow', wind: 'wind', rain: 'rain', warm: 'freezing', sun: 'sun' };
const SIG_LABEL = { snow: 'neve fresca', wind: 'vento', rain: 'pioggia', warm: 'notte senza gelo', sun: 'primo sole' };

function windowSection(place, band, selDay = null) {
  const s = summaryOf(place, band);
  if (!s) return '';
  const ws = windowsFor(place, band);
  const mine = placeAspects(place.id);
  const items = s.days
    .slice(0, ws.filter(Boolean).length)
    .map((d, i) => {
      const w = ws[i];
      // Chiuso: segno e icone dei pericoli. Aperto: una riga per pericolo, rosa e meteo in piccolo.
      const chips = w.signals
        .filter((x) => x.level !== 'info')
        .map((x) => `<span class="sig-chip sig-${x.icon}${x.level === 'chiusa' ? ' hot' : ''}">${icon(SIG_ICON[x.icon], SIG_LABEL[x.icon])}${esc(x.value)}</span>`)
        .join('');
      const why = !chips && w.status === 'meteo'
        ? w.conditions.filter((c) => !c.ok).map((c) => ({ sun: 'nuvoloso', calm: 'ventoso', freezing: 'zero termico alto' })[c.id]).join(', ')
        : '';
      const sigs = w.signals.length
        ? w.signals
            .map((x) => {
              const [head, rest] = x.text.split('|');
              const mark = x.level === 'info' ? '<span class="sig-none" aria-hidden="true"></span>' : `<span class="win win-${SIG_MARK[x.level]}" aria-hidden="true"></span>`;
              return `<li class="sig">${mark}<span><b>${esc(head)}</b>${rest ? `: ${esc(rest)}` : ''}</span></li>`;
            })
            .join('')
        : `<li class="sig sig-empty">${w.bulletinMax >= 3 ? `Segno dal bollettino (grado ${w.bulletinMax}). Nessun altro segnale di pericolo` : 'Nessun segnale di pericolo'}</li>`;
      const meteo = `<li class="sig-meteo">${w.conditions.map((c) => esc(c.text)).join(' · ')}${w.noBulletin ? ' · senza bollettino' : ''}</li>`;
      const rose = w.loaded.length
        ? `<div class="win-rose">${aspectRose(w.loaded, mine)}<span class="muted">${w.slabSource === 'bollettino' ? 'dal bollettino' : 'dal vento'}</span></div>`
        : '';
      const open = openDays.has(`${place.id}|${d.date}`);
      return `<li class="win-day" id="win-${d.date}"><details data-open-key="${place.id}|${d.date}" ${open ? 'open' : ''}>
        <summary><span class="${winClass(w)}" role="img" aria-label="${esc(statusLabel(w))}"></span><span class="cap">${weekday(d.date)} ${dayNum(d.date)}</span><span class="win-why">${chips}${esc(why)}</span></summary>
        <div class="win-body"><ul class="win-sigs">${sigs}${meteo}</ul>${rose}</div>
      </details></li>`;
    })
    .join('');
  const picker = SECTORS.map(
    (a) => `<button type="button" class="aspect" data-aspect="${a}" data-place-aspect="${place.id}" aria-pressed="${mine.includes(a)}">${a}</button>`,
  ).join('');
  // A scomparsa: chiusa di solito; aperta se l'utente l'ha lasciata aperta o se arriva toccando un giorno.
  const open = state.prefs.windowsOpen || (selDay && openDays.has(`${place.id}|${selDay}`));
  return `<details class="windows" data-windows ${open ? 'open' : ''}>
    <summary><span class="sec-t"><h2>Prossimi 3 giorni</h2>${infoBtn('window')}<span class="muted small">${place.elevations[band]} m</span></span>
      <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>
    ${state.info.window ? windowHelp() : ''}
    <ol class="win-list">${items}</ol>
    <div class="aspect-pick"><span class="muted small">I tuoi versanti</span><div class="aspects">${picker}</div></div>
  </details>`;
}

function toggleAspect(placeId, aspect) {
  const cur = placeAspects(placeId);
  const next = cur.includes(aspect) ? cur.filter((a) => a !== aspect) : [...cur, aspect];
  setPrefs({ aspects: { ...(state.prefs.aspects || {}), [placeId]: SECTORS.filter((a) => next.includes(a)) } });
}

// ---------- consiglio: dove andare ----------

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
    <summary>${home ? `Casa: <b>${esc(home.name)}</b> · cambia` : 'Imposta casa: i posti più vicini salgono in classifica'}</summary>
    <form class="home-form" data-home-form>
      <input type="search" name="q" placeholder="Il tuo paese o città" autocomplete="off" aria-label="Il tuo paese o città">
      <button type="submit" class="btn">Cerca</button>
    </form>
    <p class="home-actions"><button type="button" class="linkish" data-home-geo>Usa la mia posizione</button>${home ? ' · <button type="button" class="linkish" data-home-clear>Togli casa</button>' : ''}</p>
    ${results}
  </details>`;
}

function setHome(h) {
  state.homeSearch = null;
  setPrefs({ home: h });
}

async function searchHome(q) {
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

async function ensureAdvice(force = false) {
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

function renderAdvice() {
  ensureAdvice();
  const a = state.advice;
  const home = state.prefs.home || null;
  const advice = a?.data ? buildAdvice(adviceEntries(a), home) : null;
  let body;
  if (!advice) {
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
        ? `<a class="adv-open" href="#/consiglio" data-advice-pin="${esc(x.id)}">Apri il posto ›</a>`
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
    body = `${stale}${partial}${storm}
      <div class="adv-days" role="tablist" aria-label="Giorno">${tabs}</div>
      ${ADVICE_GROUPS.map(group).join('')}${none}
      <p class="adv-note">Giudizio su neve e meteo, non un via libera: leggi sempre il bollettino valanghe e valuta sul posto. Vengono considerati i posti della mappa e quelli che hai aggiunto, a quota metà. Previsione aggiornata ${timeAgo(a.data.fetchedAt)}.</p>
      ${homeBlock()}`;
  }
  app.innerHTML = `<h1 class="page-title">Dove andare</h1>${body}`;
}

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
const PULL_MAX = 90;
const PULL_GO = 64;
let pull = null;
function setPull(d, dragging = false) {
  ptr.style.setProperty('--pull', `${d}px`);
  ptr.style.setProperty('--rot', `${d * 3}deg`);
  ptr.classList.toggle('show', d > 6);
  ptr.classList.toggle('dragging', dragging);
}
window.addEventListener(
  'touchstart',
  (e) => {
    if (window.scrollY > 0 || state.loading || e.touches.length !== 1) return;
    if (e.target.closest?.('.leaflet-container, .chart-scroll, input, select')) return;
    pull = { y0: e.touches[0].clientY, d: 0 };
  },
  { passive: true },
);
window.addEventListener(
  'touchmove',
  (e) => {
    if (!pull) return;
    pull.d = Math.max(0, Math.min(PULL_MAX, (e.touches[0].clientY - pull.y0) * 0.6));
    if (window.scrollY > 0) pull.d = 0;
    setPull(pull.d, true);
    ptr.classList.toggle('ready', pull.d >= PULL_GO);
  },
  { passive: true },
);
window.addEventListener('touchend', () => {
  if (!pull) return;
  const go = pull.d >= PULL_GO;
  pull = null;
  ptr.classList.remove('ready');
  if (go) {
    setPull(PULL_GO);
    refresh(true);
  } else setPull(0);
});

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
const cmText = (x) => (x == null ? '–' : `${roundCm(x)}`);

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

function infoBtn(key) {
  const on = state.info[key];
  return `<button type="button" class="info-btn" data-info="${key}" aria-pressed="${on}" aria-label="${on ? 'Nascondi la spiegazione' : 'Mostra la spiegazione'}" title="Spiegazione">ⓘ</button>`;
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

const POWDER_SHORT = { ottima: 'Ottima', buona: 'Buona', discreta: 'Discreta', no: '' };

// Scheda Neve: ultime 24 ore, poi barre dei prossimi 10 giorni con i totali 1-5 e 6-10.
// Nel dettaglio (detail) usa la quota scelta e aggiunge la qualità della polvere.
// Neve al suolo misurata dalla stazione vicina: riquadro a parte sotto le 24 h (solo dove c'è una misura).
function baseTile(place, band) {
  const stt = state.stations;
  if (!stt || stt.loading || stt.data?.example) return ''; // finché non sono arrivate le stazioni non si mostra niente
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
  const slr = state.slr?.key === `${place.id}|${band}|${place.elevations[band]}` ? state.slr.data : null;
  const pw = detail ? powderDays([...(s.past || []), ...s.days], place.elevations[band], (s.past || []).length, slr) : [];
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
        ${detail ? `<span class="pw-r${p?.carried ? ' pw-carry' : ''}${p?.ratio > 12 ? ' pw-light' : ''}"${p?.ratio ? ` title="Rapporto neve/acqua ${p.ratio}:1${p.carried ? ' (neve del giorno prima)' : ''}"` : ''}>${p?.ratio && (cm >= 1 || p.carried) ? `${p.ratio}:1` : ''}</span>` : ''}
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
            ? `<p class="info-text">Il rapporto neve/acqua (SLR) dice quanti cm di neve fa 1 mm d'acqua: 10:1 sono 10 cm per 1 mm. Lo calcoliamo dove nascono i fiocchi, nelle nuvole sopra il posto. Tra −12 e −18 °C crescono stelle di neve leggerissime; più caldo i fiocchi si brinano e pesano. Metodo NOAA (Cobb), massimo 25:1. In grigio, il giorno dopo la nevicata: vale finché vento, caldo e pioggia non rovinano la neve.</p>
            <div class="slr-scale" aria-label="Scala del rapporto neve/acqua"><span class="slr-heavy"><b>&lt;9</b> pesante</span><span class="slr-mid"><b>9-12</b> media</span><span class="slr-light"><b>&gt;12</b> leggera</span></div>`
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

// Freccia del vento: punta dove va il vento (come nei grafici), così il numero resta da solo.
const windArrow = (deg) =>
  deg == null
    ? ''
    : `<svg class="w-arrow" viewBox="-6 -6 12 12" aria-hidden="true"><path transform="rotate(${Math.round(deg + 180)})" d="M0,-5 L3.2,3 L0,1.2 L-3.2,3 Z" fill="currentColor"/></svg>`;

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

// ---------- dettaglio del posto: grafici per modello ----------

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

async function ensureDetail(place, band, force = false) {
  const key = `${place.id}|${band}|${place.elevations[band]}`;
  // Anche dopo un errore non si riprova da soli a ogni ridisegno (senza rete andrebbe avanti all'infinito):
  // si riprova con il tasto Riprova o trascinando giù.
  if (!force && state.detail?.key === key && (state.detail.data || state.detail.loading || state.detail.error)) return;
  // Aggiornando si tengono i grafici vecchi a schermo finché arrivano i nuovi.
  const old = state.detail?.key === key ? state.detail.data : null;
  state.detail = { key, loading: !old, data: old, error: null };
  // Rapporto neve/acqua dai profili in quota: chiamata a parte, non fa aspettare i grafici.
  loadClouds(place, band, { force }).then((clouds) => {
    state.clouds = { key, data: clouds };
    if (route().tab === 'posto') render();
  });
  loadSlr(place, band, { force }).then((slr) => {
    state.slr = { key, data: slr };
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

// Stazioni in tempo reale: si scaricano aprendo un posto e si riscaricano dopo 5 minuti.
async function ensureStations() {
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
async function ensureHistory(id) {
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

const stationName = (n) => {
  const t = n.replace(/\s*\([A-Z]{2}\)\s*$/, '');
  return t.includes(',') ? t.replace(/^[^,]+,\s*(loc\.|fraz\.)?\s*/i, '') : t;
};
const fmtN = (v) => (v == null ? '–' : String(Math.round(v)));

// Sezione "Ultime 24 h": neve caduta davvero (aumento della neve al suolo misurato dalla stazione vicina),
// stima dei modelli e neve al suolo, sempre con la fonte accanto.
function last24Block(place, band, s) {
  const stt = state.stations;
  const elev = place.elevations[band];
  const data = stt?.data && !stt.data.example ? stt.data.stations : null;
  const fall = data ? snowFall24(place, data, elev) : null;
  const base = data ? snowDepth(place, data, elev) : null;
  const wait = !stt || stt.loading;
  const row = (icon, label, val, sub, cls = '') =>
    `<div class="l24-row ${cls}"><span class="l24-k"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${label}</span><span class="l24-v">${val == null ? '–' : `<b>${val}</b><small>cm</small>`}</span><span class="l24-s">${sub}</span></div>`;
  const src = (x) => `${esc(stationName(x.name))} · ${x.alt} m · ${Math.round(x.km)} km`;
  const noStation = wait ? 'cerco una stazione…' : 'nessuna stazione vicina';
  return `<details class="last24" data-last24 ${state.prefs.last24Open === false ? '' : 'open'}>
    <summary><span class="sec-t"><h2 class="st-title">Ultime 24 h</h2>${infoBtn('last24')}</span>
      <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>
    ${state.info.last24 ? `<p class="info-text">Misurata: aumento della neve al suolo registrato dalla stazione più vicina a quota simile, sommando i rialzi a passi di 3 ore (l'assestamento non conta, quindi è una stima per difetto se nevica poco o piove). Modelli: neve stimata dalla pioggia e dalla temperatura delle ultime 24 ore, mediana tra i modelli. Fondo: neve al suolo adesso. Se misura e modelli differiscono molto, fidati della misura.</p>` : ''}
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
function stationsBlock(place) {
  const st = state.stations;
  if (!st || st.loading) return '<p class="loading">Ricerca stazioni vicine…</p>';
  if (!st.data) return `<section class="stations st-plain"><h2 class="st-title">Adesso in quota</h2><p class="muted">${esc(st.error || 'Nessun dato.')}</p></section>`;
  const list = nearStations(place, st.data.stations);
  if (!list.length) return '';
  const rows = list
    .map((s) => {
      const ago = minutesAgo(s.ts);
      const old = !st.data.example && ago != null && ago > 90;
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
    <summary><h2 class="st-title">Adesso in quota${st.data.example ? ' <small class="st-ex">dati di prova, non in tempo reale</small>' : ''}</h2>
      <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>
    <div class="st-head"><span></span><span>vento / raffica</span><span>temp.</span><span>neve</span></div>
    ${rows}
    <p class="st-src">Tocca una stazione per i grafici. Dati: ${[...new Set(list.map((s) => stationSource(s.id)))].join(' · ')}</p>
  </details>`;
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
function showChartTip(inner, clientX) {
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
  const m = cloudNear(layers, elev);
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

function chartBlock(place, band) {
  const d = state.detail;
  if (!d || d.loading) return '<p class="loading">Caricamento grafici a 10 giorni…</p>';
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
        ? `<span class="lg-snow"></span> cm ogni 3 ore <span class="lg-hi"></span> modello più nevoso${lastVal != null ? ` · <b>${roundCm(lastVal)} cm</b> in 10 giorni (${hl ? 'modello scelto' : 'mediana'})` : ''}`
        : '<span class="lg-snow"></span> neve <span class="lg-rain"></span> pioggia <span class="lg-cloud"></span> nuvole'
    }</p>
  </section>`;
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

function renderPlaceholder(title, text, links = []) {
  app.innerHTML = `
    <h1 class="page-title">${title}</h1>
    <div class="notice placeholder"><p>${text}</p></div>
    <p class="links-row">${links
      .map((l) => `<a class="btn ghost" href="${l.url}" target="_blank" rel="noopener">${l.label} ↗</a>`)
      .join('')}</p>`;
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
function placeSaved(place, { fav = false } = {}) {
  state.prefs = {
    ...state.prefs,
    places: inList(place.id) ? state.prefs.places : [...state.prefs.places, place.id],
    favorites: fav && !isFav(place.id) ? [...state.prefs.favorites, place.id] : state.prefs.favorites,
  };
  savePrefs(state.prefs);
  location.hash = `#/posto/${place.id}`;
  refresh(false);
}

function placeDeleted(id) {
  removePlace(id);
}

// ---------- router ----------

function route(h = location.hash) {
  const hash = (h || '').replace(/^#/, '') || '/';
  const [path, query = ''] = hash.split('?');
  const params = new URLSearchParams(query);
  const parts = path.split('/').filter(Boolean);
  return { tab: parts[0] || 'panoramica', id: parts[1], params };
}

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
    const place = savePlace({ name: p.name, lat: p.lat, lon: p.lon, region: p.region, elevations: { ...el }, single: el.cima - el.valle < 300, temp: true });
    return placeSaved(place);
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

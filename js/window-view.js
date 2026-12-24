// Sezione "Prossimi 3 giorni" nella pagina del posto: pericoli, spiegazioni e scelta dei versanti (regole in window.js).
import { roseSvg } from './rose.js';
import { evaluateWindows, statusLabel, SECTORS } from './window.js';
import { state, summaryOf, openDays, setPrefs } from './state.js';
import { icon, weekday, dayNum, infoBtn } from './ui.js';
import { esc } from './esc.js';

const placeAspects = (id) => state.prefs.aspects?.[id] || [];

function bulletinFor(placeId) {
  const a = state.aval;
  const entry = a?.byPlace?.[placeId];
  return (date) => (!entry ? null : date === a.today ? entry.today : date === a.tomorrow ? entry.tomorrow : null);
}

function windowsFor(place, band) {
  const s = summaryOf(place, band);
  if (!s) return null;
  return evaluateWindows(s, place.elevations[band], { aspects: placeAspects(place.id), bulletinFor: bulletinFor(place.id) });
}

// Segno colorato: ● verde nessun pericolo e meteo buono, ◐ verde a metà se manca il bollettino,
// ▲ arancione attenzione, ✕ rosso pericolo, ○ nessun pericolo ma meteo non buono. Solo per i prossimi 3 giorni.
// Forme diverse oltre ai colori: si distinguono anche da chi confonde rosso e verde.
const winClass = (w) => `win win-${w.status}${w.status === 'aperta' && w.noBulletin ? ' win-nobul' : ''}`;

// Rosa a 8 spicchi (stile bollettino): versanti caricati dal vento pieni, quelli scelti dall'utente bordati.
function aspectRose(loaded, mine = [], size = 64) {
  return roseSvg(loaded, { size, mine, label: `Versanti caricati: ${loaded.length ? loaded.join(', ') : 'nessuno'}` });
}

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

export function windowSection(place, band, selDay = null) {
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

export function toggleAspect(placeId, aspect) {
  const cur = placeAspects(placeId);
  const next = cur.includes(aspect) ? cur.filter((a) => a !== aspect) : [...cur, aspect];
  setPrefs({ aspects: { ...(state.prefs.aspects || {}), [placeId]: SECTORS.filter((a) => next.includes(a)) } });
}

// Pezzi comuni alle schermate: date, colori della neve, icone, tasto ⓘ.
import { roundCm } from './snow.js';
import { state } from './state.js';

const WEEKDAYS = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];

export const dayDate = (iso) => new Date(`${iso}T12:00:00`);

export const weekday = (iso) => WEEKDAYS[dayDate(iso).getDay()];

export const dayNum = (iso) => dayDate(iso).getDate();

export const longDay = (iso) =>
  dayDate(iso).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });

export function timeAgo(ts) {
  const min = Math.round((Date.now() - ts) / 60000);
  if (min < 1) return 'adesso';
  if (min < 60) return `${min} min fa`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} ${h === 1 ? 'ora' : 'ore'} fa`;
  return new Date(ts).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// Scala colori neve: dal blu al viola con l'intensità (colori fissi solo per la neve).
// I numeri usano la versione "testo" della scala: abbastanza chiara da leggersi sullo sfondo scuro.
export const snowTextColor = (cm) => snowColor(cm).replace('--snow-', '--snow-t');

export function snowColor(cm) {
  if (cm >= 30) return 'var(--snow-5)';
  if (cm >= 20) return 'var(--snow-4)';
  if (cm >= 10) return 'var(--snow-3)';
  if (cm >= 5) return 'var(--snow-2)';
  return 'var(--snow-1)';
}

export const cmText = (x) => (x == null ? '–' : `${roundCm(x)}`);

// Icone delle righe (al posto delle etichette di testo).
export const ICON = {
  snow: '<path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  freezing: '<path d="M10 4a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="17" r="1.8" fill="currentColor"/><path d="M16.5 6h3M16.5 9.5h3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  rain: '<path d="M12 3c3 4.5 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 3-6.5 6-11z" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  sun: '<circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  window: '<circle cx="7" cy="12" r="3.2" fill="var(--win-closed)"/><circle cx="12" cy="12" r="3.2" fill="var(--win-warn)"/><circle cx="17" cy="12" r="3.2" fill="var(--win-open)"/>',
};

export const icon = (name, label) =>
  `<svg class="ico" viewBox="0 0 24 24" role="img" aria-label="${label}"><title>${label}</title>${ICON[name]}</svg>`;

// Freccia del vento: punta dove va il vento (come nei grafici), così il numero resta da solo.
export const windArrow = (deg) =>
  deg == null
    ? ''
    : `<svg class="w-arrow" viewBox="-6 -6 12 12" aria-hidden="true"><path transform="rotate(${Math.round(deg + 180)})" d="M0,-5 L3.2,3 L0,1.2 L-3.2,3 Z" fill="currentColor"/></svg>`;

export function infoBtn(key) {
  const on = state.info[key];
  return `<button type="button" class="info-btn" data-info="${key}" aria-pressed="${on}" aria-label="${on ? 'Nascondi la spiegazione' : 'Mostra la spiegazione'}" title="Spiegazione">ⓘ</button>`;
}

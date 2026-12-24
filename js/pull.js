// Trascina giù dall'inizio della pagina per aggiornare (non sulle mappe).
import { state } from './state.js';

export const ptr = document.getElementById('ptr');
const PULL_MAX = 90;
const PULL_GO = 64;
let pull = null;
let refresh = () => {};
export const onPull = (fn) => (refresh = fn); // cosa fare quando si rilascia: lo dice app.js
export function setPull(d, dragging = false) {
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
    refresh();
  } else setPull(0);
});

// Panoramica generale dei bollettini valanghe: una mappa disegnata da noi con i confini
// ufficiali delle micro-zone (EAWS, regions.avalanches.org, CC BY 4.0) colorati col grado del
// bollettino del giorno, più una riga di riepilogo per regione.
import { DANGER, PROBLEMS, romeDate, ainevaMapUrl, bulletinUrl, getJson, getJsonFresh, isAineva, providerCode, summarizeBulletin } from './avalanche.js';
import { REGIONS } from './places.js';

const REGION_CODES = ['IT-23', 'IT-21', 'IT-25', 'CH'];
const REGIONS_BASE = 'https://regions.avalanches.org';
const TREND_ARROW = { decreasing: '↘', steady: '→', increasing: '↗' };

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const validOn = (p, day) => (!p.start_date || p.start_date <= day) && (!p.end_date || p.end_date > day);
const mostCommon = (list) => {
  const n = new Map();
  list.forEach((x) => n.set(x, (n.get(x) || 0) + 1));
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
};

// Riassume una regione: grado più alto e più basso tra le sue micro-zone, problema più diffuso, tendenza.
export function summarizeRegion(code, geo, bulletins, day) {
  const zones = [];
  for (const f of geo?.features || []) {
    if (!f.geometry || !validOn(f.properties || {}, day)) continue;
    const s = summarizeBulletin(bulletins, f.properties.id);
    if (s && s.max != null) zones.push({ id: f.properties.id, max: s.max, problems: s.problems, tendency: s.tendency?.type || null, split: s.periods.length > 1 });
  }
  if (!zones.length) return null;
  const levels = zones.map((z) => z.max);
  const max = Math.max(...levels);
  const top = zones.filter((z) => z.max === max);
  const problems = mostCommon(top.flatMap((z) => [...new Set(z.problems.map((p) => p.type).filter(Boolean))])).slice(0, 2);
  return {
    code,
    name: REGIONS[code]?.name || code,
    url: REGIONS[code]?.avalancheUrl,
    source: REGIONS[code]?.avalancheSource,
    max,
    min: Math.min(...levels),
    problems: problems.map((k) => PROBLEMS[k] || k),
    tendency: mostCommon(top.map((z) => z.tendency).filter(Boolean))[0] || null,
    split: zones.some((z) => z.split),
    zones,
  };
}

const memo = { day: null, at: 0, data: null };

// Scarica geometrie e bollettino di ogni regione. Una regione che non risponde si salta.
export async function loadOverview(day, { force = false } = {}) {
  if (!force && memo.day === day && memo.data && Date.now() - memo.at < 30 * 60 * 1000) return memo.data;
  const regions = (
    await Promise.all(
      REGION_CODES.map(async (code) => {
        try {
          const pc = providerCode(code);
          const [geo, bull] = await Promise.all([
            getJson(`${REGIONS_BASE}/micro-regions/${pc}_micro-regions.geojson.json`),
            getJsonFresh(bulletinUrl(day, pc)).then((j) => j ?? getJsonFresh(bulletinUrl(day, pc, ''))),
          ]);
          return geo && bull ? summarizeRegion(code, geo, bull, day) : null;
        } catch (err) {
          console.warn(err);
          return null;
        }
      }),
    )
  ).filter(Boolean);
  const tomorrow = regions.length ? romeDate(new Date(`${day}T12:00:00Z`), 1) : null;
  const data = { day, tomorrow, regions };
  memo.day = day;
  memo.at = Date.now();
  memo.data = data;
  return data;
}

// ---------- disegno ----------

const DANGER_LABEL = Object.fromEntries(Object.values(DANGER).map((d) => [d.level, d.label.toLowerCase()]));
const longDay = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });

// Una cartina AINEVA per volta: si sceglie la regione e il giorno (si cambia con i tasti, vedi app.js).
function ainevaMaps(ov) {
  const regs = ov.regions.filter((r) => isAineva(r.code) || r.code === 'CH');
  if (!regs.length) return '';
  const days = [['today', 'Oggi', ov.day], ...(ov.tomorrow ? [['tomorrow', 'Domani', ov.tomorrow]] : [])];
  const seg = (group, label, items) =>
    `<div class="segmented" role="group" aria-label="${label}">${items
      .map(([id, text], i) => `<button type="button" data-aval-pick="${group}:${esc(id)}" aria-checked="${i === 0}">${esc(text)}</button>`)
      .join('')}</div>`;
  const figs = regs
    .flatMap((r) =>
      days.flatMap(([d, , day]) =>
        (r.code === 'CH' ? [['ch', '']] : r.split ? [['am', 'mattino'], ['pm', 'pomeriggio']] : [['fd', '']]).map(([period, label]) => ({ r, d, day, period, label })),
      ),
    )
    .map(
      ({ r, d, day, period, label }) => period === 'ch'
        ? `<figure class="aval-map aval-ch" data-aval-r="CH" data-aval-d="${d}" hidden><p class="muted">Per la Svizzera l'SLF pubblica la cartina sul suo sito.</p><p class="links-row"><a class="btn ghost" href="${esc(r.url)}" target="_blank" rel="noopener">Cartina e bollettino SLF ↗</a></p></figure>`
        : `<figure class="aval-map" data-aval-r="${esc(r.code)}" data-aval-d="${d}" ${r.code === regs[0].code && d === 'today' ? '' : 'hidden'}>
        <a href="${esc(ainevaMapUrl(day, r.code, period, 'jpg'))}" target="_blank" rel="noopener">
          <img src="${esc(ainevaMapUrl(day, r.code, period))}" alt="Cartina AINEVA, ${esc(r.name)}${label ? `, ${label}` : ''}, ${esc(longDay(day))}" loading="lazy"
            onerror="this.closest('figure').classList.add('missing')">
        </a>
        <p class="muted aval-nomap">Cartina non disponibile.</p>
        <figcaption>${esc(longDay(day))}${label ? ` · ${label}` : ''}</figcaption>
      </figure>`,
    )
    .join('');
  return `<div class="aval-picks">${seg('r', 'Regione', regs.map((r) => [r.code, r.name]))}${seg('d', 'Giorno', days.map(([id, text]) => [id, text]))}</div>
    <div class="aval-map-grid aval-map-one">${figs}</div>`;
}

export function overviewSection(ov, places = []) {
  if (!ov) return '<section class="aval-ov"><h2>Panoramica</h2><p class="muted">Carico i bollettini…</p></section>';
  if (!ov.regions.length)
    return '<section class="aval-ov"><h2>Panoramica</h2><p class="muted">Nessun bollettino pubblicato per oggi nelle regioni seguite.</p></section>';
  const rows = [...ov.regions]
    .sort((a, b) => b.max - a.max)
    .map((r) => {
      const arrow = TREND_ARROW[r.tendency] ? `<span class="aval-ov-arrow" aria-hidden="true">${TREND_ARROW[r.tendency]}</span>` : '';
      const range = r.min < r.max ? `<small class="muted">zone da ${r.min} a ${r.max}</small>` : '';
      return `<a class="aval-ov-row" href="${esc(r.url || '#')}" target="_blank" rel="noopener">
        <span class="aval-ov-name"><b>${esc(r.name)}</b>${r.problems.length ? `<small class="muted">${esc(r.problems.join(', '))}</small>` : ''}</span>
        ${range}<span class="dl dl-${r.max}" aria-label="Grado più alto ${r.max}">${r.max}</span>${arrow}
      </a>`;
    })
    .join('');
  return `<section class="aval-ov">
    <h2>Panoramica</h2>
    <div class="aval-ov-list">${rows}</div>
    ${ainevaMaps(ov)}
    <p class="aval-meta">Nella riga il grado più alto tra le micro-zone di ogni regione. Tocca una cartina per ingrandirla. Immagini e bollettini <a href="https://bollettini.aineva.it/bulletin/latest" target="_blank" rel="noopener">AINEVA</a> e SLF, dati CC BY 4.0.</p>
  </section>`;
}


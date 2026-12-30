import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAdvice, judgeDay, stormSummary, withinRadius } from '../js/advice.js';

const M = { snow: 0, rain: 0, windMax: 10, tSnow: -8, tMax: -5, freezingMax: 1500, cloud: 20, tMin: -10 };
const day = (date, snow = 0, over = {}) => ({
  date,
  models: { a: { ...M, snow, ...over }, b: { ...M, snow, ...over } },
  snow: { min: snow, max: snow, median: snow },
  wind: { speed: over.windMax ?? 10 },
  freezingMax: over.freezingMax ?? 1500,
  tMax: over.tMax ?? -5,
});
const win = (status, extra = {}) => ({ status, signals: [], conditions: [], bulletinMax: null, noBulletin: false, ...extra });
const entry = (id, snows, wins, past = [day('p', 10)]) => ({
  id, name: id, elev: 2500,
  summary: { past, days: snows.map((s, i) => day(`d${i}`, s)) },
  windows: wins,
});

test('pericolo: mai consigliato', () => {
  const j = judgeDay(entry('A', [30, 0, 0], [win('chiusa', { bulletinMax: 4 })]), 0);
  assert.equal(j.verdict, 'no');
});
test('pallino della mappa: resta riconoscibile, altrimenti "Apri il posto" va a vuoto', () => {
  const j = judgeDay({ ...entry('pin-a', [20, 0, 0], [win('aperta')]), preset: true }, 0);
  assert.equal(j.preset, true);
});
test('neve fresca senza pericoli: vai', () => {
  const j = judgeDay(entry('A', [20, 0, 0], [win('aperta')]), 0);
  assert.equal(j.verdict, 'vai');
});
test('attenzione (▲): al massimo con cautela', () => {
  const j = judgeDay(entry('A', [20, 0, 0], [win('avvisi', { bulletinMax: 3 })]), 0);
  assert.equal(j.verdict, 'cautela');
  assert.ok(j.reasons.some((r) => r.includes('3')));
});
test('senza neve fresca e senza stazione: cautela', () => {
  const j = judgeDay(entry('A', [0, 0, 0], [win('aperta')], [day('p', 0)]), 0);
  assert.equal(j.verdict, 'cautela');
  assert.ok(j.reasons.some((r) => r.includes('nessuna stazione vicina')));
});
test('stazione con buon fondo, senza neve nuova: vai', () => {
  const e = { ...entry('A', [0, 0, 0], [win('aperta')], [day('p', 0)]), stationBase: { cm: 60, name: 'S', alt: 2500 } };
  assert.equal(judgeDay(e, 0).verdict, 'vai');
});
test('perturbazione: giorno più nevoso e posto più colpito', () => {
  const w = [win('aperta'), win('aperta'), win('aperta')];
  const s = stormSummary([entry('A', [0, 25, 5], w), entry('B', [0, 5, 0], w)]);
  assert.match(s.headline, /domani/);
  assert.ok(s.lines[0].includes('A'));
});
test('senza neve: nessuna nevicata importante', () => {
  const w = [win('aperta'), win('aperta'), win('aperta')];
  assert.match(stormSummary([entry('A', [0, 0, 0], w)]).headline, /Nessuna nevicata/);
});
test('neve in un solo posto: la mediana è zero ma il riassunto non si rompe', () => {
  const w = [win('aperta'), win('aperta'), win('aperta')];
  const s = stormSummary([entry('A', [0, 9, 0], w), entry('B', [0, 0, 0], w), entry('C', [0, 0, 0], w)]);
  assert.match(s.headline, /solo in alcuni posti, domani/);
  assert.match(s.lines[0], /A, circa 9 cm/);
  assert.match(stormSummary([entry('A', [2, 2, 2], w), entry('B', [0, 0, 0], w)]).headline, /solo in alcuni posti/);
});
test('buildAdvice: tre gruppi e ordine', () => {
  const w = [win('aperta'), win('aperta'), win('aperta')];
  const a = buildAdvice([entry('A', [10, 0, 0], w), entry('B', [30, 0, 0], w), entry('C', [30, 0, 0], [win('chiusa'), win('aperta'), win('aperta')])]);
  assert.deepEqual(a.days[0].vai.map((x) => x.id), ['B', 'A']);
  assert.deepEqual(a.days[0].no.map((x) => x.id), ['C']);
});
test('raggio: solo i posti entro i km scelti; senza casa o raggio, tutti', () => {
  const home = { lat: 45.6, lon: 8.91 };
  const list = [{ name: 'vicino', lat: 45.97, lon: 7.95 }, { name: 'lontano', lat: 44.2, lon: 7.57 }];
  assert.deepEqual(withinRadius(list, home, 110).map((e) => e.name), ['vicino']);
  assert.equal(withinRadius(list, home, 0).length, 2);
  assert.equal(withinRadius(list, null, 110).length, 2);
});
test('senza dati: null', () => assert.equal(buildAdvice([]), null));

import { advicePlaces } from '../js/advice.js';
test('posti del consiglio: i pallini già presenti non si ripetono', () => {
  const mine = [{ id: 'cervinia', name: 'Cervinia', lat: 45.936, lon: 7.631, elevations: { meta: 2800 } }];
  const presets = [
    { name: 'Cheneil', lat: 45.8643, lon: 7.6437, region: 'IT-23', elevations: { meta: 2600 } },
    { name: 'Cervinia pin', lat: 45.937, lon: 7.632, region: 'IT-23', elevations: { meta: 2800 } },
  ];
  const l = advicePlaces(mine, presets, (s) => s.toLowerCase());
  assert.deepEqual(l.map((p) => p.id), ['cervinia', 'pin-cheneil']);
  assert.ok(l[1].preset);
});

import { stationBase } from '../js/advice.js';
const NOW = new Date(2026, 11, 9, 18, 0).getTime();
const stz = (n, alt, snow, lat = 45.93, lon = 7.63, ts = '2026-12-09 17:50:00') => ({ n, alt, snow, lat, lon, ts });

test('fondo stazione: quota più vicina, ignora 0, lontane e ferme', () => {
  const list = [stz('alta', 3400, 15), stz('zero', 2800, 0), stz('lontana', 2800, 80, 45.2, 7.0), stz('ferma', 2800, 70, 45.93, 7.63, '2026-12-01 10:00:00'), stz('media', 2600, 40)];
  const b = stationBase({ lat: 45.93, lon: 7.63 }, list, 2800, NOW);
  assert.equal(b.name, 'media');
  assert.equal(stationBase({ lat: 45.93, lon: 7.63 }, [stz('z', 2800, 0)], 2800, NOW), null);
});
test('poco fondo: no; fondo medio: al massimo cautela; nevicata forte rialza', () => {
  const w = [win('aperta'), win('aperta'), win('aperta')];
  const e = (cmSnow, snow) => ({ ...entry('A', [snow, 0, 0], w, [day('p', 0)]), stationBase: { cm: cmSnow, name: 'S', alt: 2500 } });
  assert.equal(judgeDay(e(3, 0), 0).verdict, 'no');
  assert.equal(judgeDay(e(8, 6), 0).verdict, 'cautela');
  assert.equal(judgeDay(e(80, 6), 0).verdict, 'vai');
  assert.equal(judgeDay(e(3, 30), 0).verdict, 'cautela'); // nevicata forte alza di un gradino
});

test('vento molto forte: meglio di no anche con tanta neve', () => {
  const w = [win('aperta'), win('aperta'), win('aperta')];
  const e = entry('A', [30, 0, 0], w);
  e.summary.days[0] = day('d0', 30, { windMax: 70 });
  const j = judgeDay(e, 0);
  assert.equal(j.verdict, 'no');
  assert.match(j.reasons[0], /vento molto forte/);
});
test('stazione molto più in basso: poco fondo non boccia il posto', () => {
  const w = [win('aperta'), win('aperta'), win('aperta')];
  const e = { ...entry('A', [0, 0, 0], w, [day('p', 0)]), elev: 2800, stationBase: { cm: 3, name: 'Bassa', alt: 1900 } };
  assert.equal(judgeDay(e, 0).verdict, 'cautela');
  const e2 = { ...e, stationBase: { cm: 3, name: 'Alta', alt: 2700 } };
  assert.equal(judgeDay(e2, 0).verdict, 'no');
  const e3 = { ...e, stationBase: { cm: 8, name: 'Partenza', alt: 2000 } };
  assert.equal(judgeDay(e3, 0).verdict, 'cautela'); // senza neve nuova: cautela, mai "no"
});

const LEG = { lat: 45.597, lon: 8.915 };
test('senza casa nessun vantaggio', () => {
  const w = [win('aperta'), win('aperta'), win('aperta')];
  assert.equal(judgeDay({ ...entry('V', [20, 0, 0], w), lat: 45.9, lon: 8.9 }, 0).near, false);
});
test('vicino a casa: più in alto; bollettino 3: più in basso', () => {
  const w = [win('aperta'), win('aperta'), win('aperta')];
  const lontano = { ...entry('Lontano', [20, 0, 0], w), lat: 45.9, lon: 7.4 };
  const vicino = { ...entry('Vicino', [20, 0, 0], w), lat: 45.9, lon: 8.9 };
  assert.equal(judgeDay(vicino, 0, LEG).near, true);
  assert.equal(judgeDay(lontano, 0, LEG).near, false);
  assert.ok(judgeDay(vicino, 0, LEG).score > judgeDay(lontano, 0, LEG).score);
  const g3 = { ...entry('G3', [20, 0, 0], [win('avvisi', { bulletinMax: 3 })]), lat: 45.9, lon: 8.9 };
  assert.ok(judgeDay(g3, 0, LEG).score < judgeDay(vicino, 0, LEG).score);
});

test('senza bollettino mai "vai qui"', () => {
  const w = [win('aperta', { noBulletin: true }), win('aperta'), win('aperta')];
  assert.equal(judgeDay(entry('A', [20, 0, 0], w), 0).verdict, 'cautela');
});
test('retrospettiva: neve e vento di due giorni prima, ieri e oggi', () => {
  const w = [win('aperta'), win('aperta'), win('aperta')];
  const e = entry('A', [20, 0, 0], w, [day('p0', 3), day('p1', 5)]);
  const j = judgeDay(e, 0);
  assert.match(j.facts.snow, /^28 cm in 3 giorni \(3 \+ 5 \+ 20\)/);
  assert.match(j.facts.wind, /^fino a 10 km\/h \(10, 10, 10\)/);
  assert.equal(j.facts.bulletin, 'non ancora uscito');
});

// Idee da Meteo Morris (10/12): fondo vecchio, strati di temperatura, giorni nuvolosi o ventosi.
test('fondo vecchio grosso: più punti di uno sottile', () => {
  const base = (cm) => ({ ...entry('A', [20, 0, 0], [win('aperta')], [day('p', 0)]), stationBase: { cm, name: 'S', alt: 2500 } });
  assert.ok(judgeDay(base(120), 0).score > judgeDay(base(30), 0).score);
});
test('tanta neve fresca su fondo sottile: avviso', () => {
  const e = { ...entry('A', [30, 0, 0], [win('aperta')], [day('p', 0)]), stationBase: { cm: 12, name: 'S', alt: 2500 } };
  assert.ok(judgeDay(e, 0).flags.some((f) => f.includes('fondo sottile')));
});
test('neve calda dopo neve fredda: avviso strati', () => {
  const e = entry('A', [0, 0, 0], [win('aperta')], [day('p1', 10, { tSnow: -10 })]);
  e.summary.days[0] = day('d0', 10, { tSnow: -3 });
  assert.ok(judgeDay(e, 0).flags.some((f) => f.includes('strati')));
});
test('giorno nuvoloso: posto alto scende, posto basso sale', () => {
  const mk = (id, top) => {
    const e = { ...entry(id, [10, 0, 0], [win('aperta')]), top };
    e.summary.days[0].cloud = 90;
    return e;
  };
  const sereno = { ...entry('S', [10, 0, 0], [win('aperta')]), top: 3400 };
  sereno.summary.days[0].cloud = 10;
  const alto = judgeDay(mk('H', 3400), 0);
  const basso = judgeDay(mk('L', 1900), 0);
  assert.ok(basso.score > alto.score);
  assert.ok(judgeDay(sereno, 0).score > alto.score); // col sereno nessun premio, ma nemmeno malus
  assert.equal(judgeDay(sereno, 0).score, judgeDay({ ...sereno, top: 1900 }, 0).score); // sereno: la quota non conta
});
test('troppa neve fresca da sola: non boccia, solo avviso', () => {
  const crit = { id: 'critical', level: 'chiusa' };
  const j = judgeDay(entry('A', [40, 0, 0], [win('chiusa', { signals: [crit] })]), 0);
  assert.notEqual(j.verdict, 'no');
  assert.ok(j.flags.some((f) => f.includes('neve fresca')));
  const r = judgeDay(entry('A', [40, 0, 0], [win('chiusa', { signals: [crit, { id: 'rain', level: 'chiusa' }] })]), 0);
  assert.equal(r.verdict, 'no'); // con la pioggia invece sì
});

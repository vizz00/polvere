import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAdvice, judgeDay, stormSummary } from '../js/advice.js';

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
test('neve fresca senza pericoli: vai', () => {
  const j = judgeDay(entry('A', [20, 0, 0], [win('aperta')]), 0);
  assert.equal(j.verdict, 'vai');
});
test('attenzione (▲): al massimo con cautela', () => {
  const j = judgeDay(entry('A', [20, 0, 0], [win('avvisi', { bulletinMax: 3 })]), 0);
  assert.equal(j.verdict, 'cautela');
  assert.ok(j.reasons.some((r) => r.includes('3')));
});
test('senza neve fresca e senza fondo: cautela', () => {
  const j = judgeDay(entry('A', [0, 0, 0], [win('aperta')], [day('p', 0)]), 0);
  assert.equal(j.verdict, 'cautela');
  assert.ok(j.reasons.some((r) => r.includes('fondo scarso')));
});
test('fondo buono senza neve nuova: vai', () => {
  const j = judgeDay(entry('A', [0, 0, 0], [win('aperta')], [day('p', 20), day('q', 20)]), 0);
  assert.equal(j.verdict, 'vai');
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
test('buildAdvice: tre gruppi e ordine', () => {
  const w = [win('aperta'), win('aperta'), win('aperta')];
  const a = buildAdvice([entry('A', [10, 0, 0], w), entry('B', [30, 0, 0], w), entry('C', [30, 0, 0], [win('chiusa'), win('aperta'), win('aperta')])]);
  assert.deepEqual(a.days[0].vai.map((x) => x.id), ['B', 'A']);
  assert.deepEqual(a.days[0].no.map((x) => x.id), ['C']);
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

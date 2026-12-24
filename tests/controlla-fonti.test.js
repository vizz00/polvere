import test from 'node:test';
import assert from 'node:assert/strict';
import { controllaStazioni, fonteDi, FONTI } from '../scripts/controlla-fonti.mjs';

const ORA = Date.parse('2026-12-23T15:00:00Z');
const tutte = () => Object.entries(FONTI).flatMap(([k, f]) => Array.from({ length: f.min }, (_, i) => ({
  id: k === 'asti' ? `x${i}` : `${k}-${i}`, n: `${k} ${i}`, ts: '2026-12-23T14:00:00Z', t: -5, snow: 50, avg: 10, gust: 20,
})));

test('tutto a posto: nessun avviso', () => {
  assert.deepEqual(controllaStazioni(tutte(), ORA), []);
});

test('fonte ferma da ore: avviso solo per quella', () => {
  const l = tutte().map((s) => (fonteDi(s) === 'vda' ? { ...s, ts: '2026-12-23T05:00:00Z' } : s));
  assert.deepEqual(controllaStazioni(l, ORA).map((p) => p.chiave), ['poche-vda']);
});

test('valori impossibili: un sensore no, tre sì', () => {
  const l = tutte();
  l.filter((s) => fonteDi(s) === 'slf')[0].t = 99;
  assert.deepEqual(controllaStazioni(l, ORA), []);
  l.filter((s) => fonteDi(s) === 'slf').slice(1, 3).forEach((s) => { s.snow = 5000; });
  assert.deepEqual(controllaStazioni(l, ORA).map((p) => p.chiave), ['assurdi-slf']);
});

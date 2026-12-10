import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { summarizeRegion, mapSvg, overviewSection } from '../js/avalanche-overview.js';

const bull = JSON.parse(readFileSync(new URL('./fixtures/eaws-2026-11-23-IT-23.it.json', import.meta.url)));
const id = bull.bulletins[0].regions[0].regionID;
const sq = [[[7, 45], [7.1, 45], [7.1, 45.1], [7, 45.1], [7, 45]]];
const geo = {
  features: [
    { properties: { id }, geometry: { type: 'Polygon', coordinates: sq } },
    { properties: { id: 'IT-23-ZZ-99' }, geometry: { type: 'Polygon', coordinates: sq } }, // senza bollettino: saltata
    { properties: { id, end_date: '2020-01-01' }, geometry: { type: 'Polygon', coordinates: sq } }, // vecchia: saltata
  ],
};

test('riassume la regione con grado, problemi e zone', () => {
  const r = summarizeRegion('IT-23', geo, bull, '2026-11-23');
  assert.equal(r.zones.length, 1);
  assert.ok(r.max >= 1 && r.max <= 5);
  assert.equal(r.name, "Valle d'Aosta");
});

test('nessuna zona con bollettino: null', () => {
  assert.equal(summarizeRegion('IT-23', { features: [] }, bull, '2026-11-23'), null);
});

test('disegna mappa e righe', () => {
  const r = summarizeRegion('IT-23', geo, bull, '2026-11-23');
  assert.match(mapSvg([r], [{ name: 'X', lat: 45.05, lon: 7.05 }]), /<circle/);
  const html = overviewSection({ day: '2026-11-23', regions: [r] }, []);
  assert.match(html, /Valle d&#39;Aosta/);
  assert.match(overviewSection(null), /Carico/);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  snowRatio, snowFraction, hourlySnowCm, summarizePoint, rangeText, compass, nextSnowfall, median,
} from '../js/snow.js';

// Risposta reale Open-Meteo del 9/11/2026: Cervinia a 2050 m e 3480 m, 6 modelli, 7 giorni.
const fixture = JSON.parse(readFileSync(new URL('./fixtures/open-meteo-cervinia.json', import.meta.url)));

test('rapporto neve/acqua: 8:1 a 0 °C, 12:1 sotto −8 °C', () => {
  assert.equal(snowRatio(0), 8);
  assert.equal(snowRatio(3), 8);
  assert.equal(snowRatio(-8), 12);
  assert.equal(snowRatio(-20), 12);
  assert.equal(snowRatio(-4), 10);
});

test('frazione neve con zero termico: neve sopra il limite, pioggia sotto', () => {
  // zero termico 2500 → limite neve 2200
  assert.equal(snowFraction(2500, 0, 2500), 1);
  assert.equal(snowFraction(1800, 5, 2500), 0);
  assert.ok(snowFraction(2200, 1, 2500) > 0 && snowFraction(2200, 1, 2500) < 1);
});

test('frazione neve senza zero termico usa la temperatura', () => {
  assert.equal(snowFraction(3000, -3, null), 1);
  assert.equal(snowFraction(1000, 6, null), 0);
});

test('1 mm a −8 °C sopra il limite = 1,2 cm', () => {
  assert.equal(hourlySnowCm(3000, 1, -8, 1500), 1.2);
  assert.equal(hourlySnowCm(3000, 0, -8, 1500), 0);
  assert.equal(hourlySnowCm(3000, null, -8, 1500), 0);
});

test('riassunto giornaliero sui dati reali', () => {
  const low = summarizePoint(fixture[0], 2050);
  const high = summarizePoint(fixture[1], 3480);
  assert.equal(high.days.length, 7);
  // ICON-2I copre circa 3 giorni, MeteoSwiss CH2 circa 5: non devono comparire oltre.
  assert.ok(high.days[0].models.italia_meteo_arpae_icon_2i);
  assert.ok(!high.days[6].models.italia_meteo_arpae_icon_2i);
  // Il totale usa solo i modelli che coprono tutti i 7 giorni.
  assert.ok(!high.total.models.includes('italia_meteo_arpae_icon_2i'));
  assert.ok(high.total.min <= high.total.median && high.total.median <= high.total.max);
  // In cima nevica più che in valle.
  assert.ok(high.total.median > low.total.median);
  // ECMWF non dà lo zero termico, ma il giorno ha comunque un valore dagli altri modelli.
  assert.equal(high.days[0].models.ecmwf_ifs025.freezingMax, null);
  assert.ok(high.days[0].freezingMax > 0);
  assert.ok(high.days[0].wind.speed > 0);
});

test('prossima nevicata', () => {
  const s = summarizePoint(fixture[1], 3480);
  const next = nextSnowfall([{ place: { name: 'Cervinia' }, summary: s }]);
  assert.ok(next);
  assert.ok(next.best.max >= next.best.min);
});

test('testi', () => {
  assert.equal(rangeText({ min: 2.2, max: 13 }), '2–15');
  assert.equal(rangeText({ min: 0.1, max: 0.3 }), '0');
  assert.equal(rangeText(null), 'n.d.');
  assert.equal(compass(0), 'N');
  assert.equal(compass(315), 'NO');
  assert.equal(compass(200), 'S');
  assert.equal(median([3, 1, 2, null]), 2);
});

import { totalRange, gustAt } from '../js/snow.js';
test('totale: somma delle mediane giornaliere e avviso con pochi modelli', () => {
  const mk = (a, b) => ({ models: { x: { snow: a }, y: { snow: b } } });
  const r = totalRange([mk(1, 3), mk(2, 4)], [{ id: 'x' }, { id: 'y' }]);
  assert.equal(r.median, 2 + 3);
  assert.equal(r.few, true);
});
test('raffiche in quota stimate dal vento medio', () => {
  assert.deepEqual(gustAt([20, 90], [10, 40], 3000), [20, 90]);
  assert.deepEqual(gustAt([20, 30], [40, 40], 3000), [60, 60]);
  assert.deepEqual(gustAt([20], [40], 1000), [20]);
});

import { dailyCumulative, chartSeries } from '../js/snow.js';
import { MODELS } from '../js/snow.js';
test('neve cumulata del grafico: a fine giornata coincide con la mediana dei totali del giorno', () => {
  const times = Array.from({ length: 16 }, (_, i) => `2026-12-${23 + Math.floor(i / 8)}T${String((i % 8) * 3).padStart(2, '0')}:00`);
  const at = (k, cm) => times.map((_, i) => (i === k ? cm : 0));
  // Tre modelli, stessa neve in ore diverse; il terzo finisce dopo il primo giorno.
  const c = dailyCumulative(times, [at(1, 10), at(3, 10), at(5, 10).map((x, i) => (i > 7 ? null : x))]);
  assert.equal(c[7], 10);
  assert.equal(c[15], 10);
  assert.ok(c.every((x, i) => !i || x >= c[i - 1]));
});

test('grafici: oggi più sei giorni interi, senza un ultimo giorno a metà', () => {
  const time = Array.from({ length: 240 }, (_, i) => new Date(Date.UTC(2026, 11, 23, i)).toISOString().slice(0, 16));
  const id = MODELS[0].id;
  const h = { time, [`precipitation_${id}`]: time.map(() => 0), [`temperature_2m_${id}`]: time.map(() => -5) };
  const s = chartSeries({ hourly: h, utc_offset_seconds: 0 }, 1400, MODELS, { now: new Date('2026-12-23T15:20:00Z') });
  assert.equal(new Set(s.times.map((t) => t.slice(0, 10))).size, 7);
  assert.equal(s.times.at(-1), '2026-12-29T21:00');
});

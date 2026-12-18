import test from 'node:test';
import assert from 'node:assert/strict';
import { nearStations, minutesAgo, distKm } from '../js/stations.js';
import { compatta } from '../worker/stazioni.js';

const NOW = new Date(2026, 11, 9, 18, 0).getTime();
const cervinia = { lat: 45.936, lon: 7.631 };
const st = (n, alt, lat, lon, ts, extra = {}) => ({ id: n, n, alt, lat, lon, ts, ...extra });

test('minutesAgo legge l\'ora locale della stazione', () => {
  assert.equal(minutesAgo('2026-12-09 17:30:00', NOW), 30);
  assert.equal(minutesAgo(null, NOW), null);
});

test('distKm: Cervinia - Plateau Rosa circa 5 km', () => {
  const d = distKm(cervinia, { lat: 45.934, lon: 7.708 });
  assert.ok(d > 4 && d < 7, String(d));
});

test('nearStations: le 3 più alte vicine (ordinate dal basso), scarta lontane, basse e ferme; aggiunge una con la neve', () => {
  const list = [
    st('a', 3467, 45.934, 7.708, '2026-12-09 17:50:00'),
    st('b', 3125, 45.95, 7.7, '2026-12-09 17:50:00'),
    st('c', 2814, 45.93, 7.68, '2026-12-09 17:50:00'),
    st('d', 2600, 45.94, 7.66, '2026-12-09 17:50:00', { snow: 30 }),
    st('e', 2864, 45.91, 7.68, '2026-11-22 22:00:00'), // ferma
    st('f', 3300, 45.2, 7.0, '2026-12-09 17:50:00'), // lontana
    st('g', 1500, 45.93, 7.63, '2026-12-09 17:50:00'), // bassa
    st('h', 2953, 45.9872, 7.7836, '2026-12-09 17:50:00'), // Gornergratsee: 12 km, altro versante
  ];
  assert.deepEqual(nearStations(cervinia, list, NOW).map((s) => s.id), ['d', 'c', 'b', 'a']);
});

test('compatta: tiene la zona e trasforma i campi', () => {
  const j = { markers: { data: [
    { id: 'x', name: 'Prova', altitude: '3000', lat: '45.9', long: '7.7', latest_values: { system: { timestamp: '2026-12-09 17:00:00' }, temperature: { current: '-5.0' }, wind: { avg_speed_kmh: { current: '20' }, gust_speed_kmh: { current: '30', max: { value: '45' }, direction: { current: { degree: '270' } } } }, rain: { today: '0.0' } } },
    { id: 'y', name: 'Fuori', altitude: '3000', lat: '40', long: '10', latest_values: {} },
    { id: 'z', name: 'Bassa senza neve', altitude: '300', lat: '45.9', long: '7.7', latest_values: {} },
  ] } };
  const r = compatta(j);
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].avg, r[0].gust, r[0].gmax, r[0].dir, r[0].t, r[0].snow], [20, 30, 45, 270, -5, null]);
});

import { slfStazione } from '../worker/stazioni.js';
test('slfStazione: ultima misura, m/s -> km/h, ora UTC', () => {
  const r = slfStazione(['ZER1', 'Platthorn', 3345, 46.05, 7.73], [
    { measure_date: '2026-12-09T10:00:00Z', VW_30MIN_MEAN: 1, VW_30MIN_MAX: 2 },
    { measure_date: '2026-12-09T10:30:00Z', VW_30MIN_MEAN: 10, VW_30MIN_MAX: 15.5, DW_30MIN_MEAN: 270, TA_30MIN_MEAN: -9.2, HS: 44.5 },
  ]);
  assert.deepEqual([r.id, r.avg, r.gust, r.dir, r.t, r.snow], ['slf-ZER1', 36, 55.8, 270, -9.2, 44.5]);
  assert.equal(minutesAgo(r.ts, Date.parse('2026-12-09T11:00:00Z')), 30);
  assert.equal(slfStazione(['X', 'x', 1, 1, 1], []), null);
});

test('nearStations: senza ora di misura la stazione si scarta', () => {
  const l = [{ id: 'a', n: 'a', alt: 3000, lat: 45.934, lon: 7.7, ts: null }];
  assert.equal(nearStations(cervinia, l, NOW).length, 0);
});

import { smnStazione } from '../worker/stazioni.js';
test('smnStazione: ultima riga CSV, m/s -> km/h, ora UTC, neve vuota = null', () => {
  const csv = 'station_abbr;reference_timestamp;tre200s0;fkl010z1;fkl010z0;dkl010z0;htoauts0\r\nGOR;10.12.2026 07:40;-6.9;8.6;9;15;\r\nGOR;10.12.2026 07:50;-6.2;11;7.6;357;\r\n';
  const r = smnStazione(['GOR', 'Gornergrat', 3129, 45.98, 7.78], csv);
  assert.deepEqual([r.id, r.t, r.avg, r.gust, r.dir, r.snow, r.ts], ['smn-GOR', -6.2, 27.4, 39.6, 357, null, '2026-12-10T07:50:00Z']);
  assert.equal(minutesAgo(r.ts, Date.parse('2026-12-10T08:00:00Z')), 10);
  assert.equal(smnStazione(['X', 'x', 1, 1, 1], ''), null);
});

import { lombardiaStazioni } from '../worker/stazioni.js';
test('lombardiaStazioni: media e raffica, m/s -> km/h, ora solare -> UTC', () => {
  // Mezzoldo Passo S. Marco: temperatura 4050, vento 11817 (1 = media, 3 = massimo), direzione 4055
  const righe = [
    { idsensore: '11817', data: '2026-12-10T06:20:00.000', valore: '14.00', idoperatore: '3', stato: 'VA' },
    { idsensore: '11817', data: '2026-12-10T06:20:00.000', valore: '3.60', idoperatore: '1', stato: 'VA' },
    { idsensore: '4050', data: '2026-12-10T06:20:00.000', valore: '1.90', idoperatore: '1', stato: 'VA' },
    { idsensore: '4055', data: '2026-12-10T06:10:00.000', valore: '270', idoperatore: '1', stato: 'VA' },
    { idsensore: '4050', data: '2026-12-10T06:10:00.000', valore: '1.80', idoperatore: '1', stato: 'VA' },
  ];
  const r = lombardiaStazioni(righe).find((s) => s.id === 'lom-146');
  assert.deepEqual([r.t, r.avg, r.gust, r.dir, r.snow], [1.9, 13, 50.4, 270, null]);
  assert.equal(r.ts, '2026-12-10T05:20:00.000Z');
  assert.equal(lombardiaStazioni([]).length, 0);
});

import { neve24 } from '../worker/stazioni.js';
import { snowFall24 } from '../js/stations.js';
test('neve24: somma gli aumenti a passi di 3 ore, ignora l\'assestamento, null senza copertura', () => {
  const H = 3600000, t0 = Date.UTC(2026, 11, 17, 12);
  const pts = (hs) => hs.map((v, i) => ({ ms: t0 + i * H, hs: v }));
  const base = [50, 50, 50, 52, 55, 58, 60, 60, 59, 58, 58, 58, 58, 57, 57, 57, 57, 57, 57, 57, 57, 57, 57, 57, 57];
  assert.equal(neve24(pts(base)), 10); // 50->60 su passi di 3 h, poi solo calo
  assert.equal(neve24(pts([40, 41, 42])), null); // copre solo 2 ore
  assert.equal(neve24([]), null);
});
test('snowFall24: stazione vicina a quota simile con s24', () => {
  const now = Date.UTC(2026, 11, 18, 12);
  const p = { lat: 45.936, lon: 7.631 };
  const mk = (n, alt, lat, lon, s24) => ({ id: n, n, alt, lat, lon, ts: new Date(now - 600000).toISOString(), s24 });
  const r = snowFall24(p, [mk('a', 2600, 45.94, 7.66, 12), mk('b', 3300, 45.93, 7.7, 30), mk("c", 2100, 45.2, 7.0, 99)], 2300, now);
  assert.equal(r.cm, 12);
  assert.equal(snowFall24(p, [mk("b", 3300, 45.93, 7.7, 30)], 2300, now), null);
});

test('nearStations: a Cervinia non entra la stazione di Zermatt (altro Paese, altra valle)', () => {
  const zer = { id: 'slf-ZER4', n: 'Stafelalp (SLF)', alt: 2408, lat: 45.998, lon: 7.7024, ts: new Date(NOW).toISOString() };
  const it = { id: 'a', n: 'Plan Maison', alt: 2600, lat: 45.94, lon: 7.66, ts: '2026-12-09 17:50:00' };
  const names = nearStations({ ...cervinia, region: 'IT-23' }, [zer, it], NOW).map((s) => s.id);
  assert.deepEqual(names, ['a']);
  assert.equal(nearStations({ ...cervinia, region: 'CH' }, [zer], NOW).length, 1);
});

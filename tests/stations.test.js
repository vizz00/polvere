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

test('neve24: oscillazioni e salti del sensore non sono neve; lettura vecchia = null', () => {
  const H = 3600000, t0 = Date.UTC(2026, 11, 22, 14);
  const pts = (s) => s.split(' ').map((v, i) => ({ ms: t0 + i * H, hs: +v }));
  // Letture vere del 23/12, giorno senza neve: Alpe Devero e Valgrisenche Menthieu (salto da 19 a 45).
  assert.equal(neve24(pts('69 66 68 66 66 67 68 69 68 65 65 65 64 65 66 65 66 63 64 64 64 65 63 63 64')), 0);
  assert.equal(neve24(pts('36 40 35 32 33 35 34 36 32 29 29 31 28 23 25 26 29 27 26 19 45 45 45 45 45')), 0);
  const nevicata = pts('50 50 51 53 56 60 63 65 68 70 70 69 69 68 68 68 67 67 67 67 66 66 66 66 66');
  assert.equal(neve24(nevicata), 20);
  assert.equal(neve24(nevicata, t0 + 25 * H), 20);
  assert.equal(neve24(nevicata, t0 + 40 * H), null);
});

test('snowFall24: se nessun modello vede neve il rialzo non conta', () => {
  const now = Date.UTC(2026, 11, 23, 12);
  const s = [{ id: 'a', n: 'a', alt: 2600, lat: 45.94, lon: 7.66, ts: new Date(now).toISOString(), s24: 9 }];
  const p = { lat: 45.936, lon: 7.631 };
  assert.equal(snowFall24(p, s, 2500, now, 0.1).cm, 0);
  assert.equal(snowFall24(p, s, 2500, now, 3).cm, 9);
  assert.equal(snowFall24(p, s, 2500, now).cm, 9);
});

import { snowDepth, nearestSnow } from '../js/stations.js';
import { stationBase } from '../js/advice.js';
test('fondo: una stazione fuori scala rispetto alle vicine non si usa; Dove e pagina del posto scelgono la stessa', () => {
  const now = Date.UTC(2026, 11, 23, 12);
  const mk = (n, alt, lat, lon, snow) => ({ id: n, n, alt, lat, lon, snow, ts: new Date(now).toISOString() });
  const l = [mk('Piccolo San Bernardo', 2183, 45.69, 6.9, 241), mk('Les Suches', 2090, 45.7, 6.94, 37), mk('Grande Tête', 2430, 45.6837, 6.9159, 80)];
  const p = { lat: 45.713, lon: 6.95, region: 'IT-23' };
  assert.equal(nearestSnow(p, l, 2200, now).n, 'Les Suches');
  assert.equal(stationBase(p, l, 2200, now).name, snowDepth(p, l, 2200, now).name);
  assert.equal(stationBase(p, l, 2900, now).name, 'Grande Tête'); // nessuna a quota simile: la più vicina di quota
});

test('arpaStazione: la neve ferma da giorni non passa per attuale', async () => {
  const { arpaStazione, ARPA } = await import('../worker/stazioni.js');
  const ora = Date.UTC(2026, 11, 23, 12), H = 3600000;
  const s = arpaStazione(ARPA[0][0], { neve: [{ ms: ora - 31 * H, v: 65 }], temp: [{ ms: ora - H, v: -3 }] }, ora);
  assert.deepEqual([s.snow, s.s24, s.t], [null, null, -3]);
});

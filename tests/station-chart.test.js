import test from 'node:test';
import assert from 'node:assert/strict';
import { scale, segments, inRange, readAt, xOf, historyHtml } from '../js/station-chart.js';
import { orario, vdaRighe, vdaStazione, vdaSessione, oraUtc, csvPunti, lombardiaPunti, msRoma, astiPunti, storia, VDA } from '../worker/stazioni.js';

const NOW = Date.UTC(2026, 11, 23, 8, 30);
const H = 3600000;

test('scala: numeri tondi, ampiezza minima, neve da zero', () => {
  assert.deepEqual(scale([-6, 7]), { lo: -10, hi: 10, step: 5 });
  const n = scale([12, 26], { floor: 0, minSpan: 20 });
  assert.equal(n.lo, 0);
  assert.ok(n.hi >= 26);
});

test('segmenti: un buco di più di 3 ore stacca la linea', () => {
  const p = [[0, 1], [3600, 2], [7200, null], [30000, 3]];
  assert.equal(segments(p, 1).length, 2);
});

test('intervallo e lettura sotto il dito', () => {
  const p = [[100, 1, 2], [200000, 3, 4]];
  assert.equal(inRange(p, 1, 200100).length, 1);
  assert.equal(readAt(p, xOf(200000, 0, 200000) / 360, 0, 200000)[0], 200000);
});

test('Valle d\'Aosta: colonne riconosciute dal nome, "--" scartato, vento in km/h', () => {
  const json = {
    params: [{ parameter_fullname: 'Temperatura [°C]' }, { parameter_fullname: 'Altezza neve al suolo [cm]' }, { parameter_fullname: 'Velocità Vento Vett. [m/s]' }, { parameter_fullname: 'Direzione Vento Vett. [°N]' }],
    data: [
      { col0: '-4.3', col1: '24.3', col2: '1.0', col3: '25', fulldate: '2026-12-23 07:00:00' },
      { col0: '-3.5', col1: '23.3', col2: '2.0', col3: '--', fulldate: '2026-12-23 08:00:00' },
      { col0: '--', col1: '--', col2: '--', col3: '--', fulldate: '2026-12-23 09:00:00' },
    ],
  };
  const righe = vdaRighe(json);
  assert.equal(righe.length, 2);
  const s = vdaStazione(VDA.find((x) => x[0] === 1730), righe);
  assert.equal(s.id, 'vda-1730');
  assert.equal(s.ts, '2026-12-23T08:00:00.000Z');
  assert.equal(s.avg, 7.2);
  assert.equal(s.gust, null);
  assert.equal(s.snow, 23.3);
});

test('orario: un punto per ora, niente letture più vecchie di 30 giorni', () => {
  const p = orario([{ ms: NOW - 40 * 24 * H, t: 1, hs: 1 }, { ms: NOW - H, t: -1.26, hs: null }, { ms: NOW - H + 60000, t: null, hs: 20.4 }], NOW);
  assert.equal(p.length, 1);
  assert.deepEqual(p[0].slice(1), [-1.3, 20]);
});

test('CSV SLF: coda tagliata a metà ignorata', () => {
  const testa = 'station_code,measure_date,TA_30MIN_MEAN,HS';
  const p = csvPunti(testa, '5,3\nGOR2,2026-12-21 03:00:00+00:00,-11.8,63.3\n', ',', 'measure_date', 'TA_30MIN_MEAN', 'HS', (s) => Date.parse(s.replace(' ', 'T')));
  assert.equal(p.length, 1);
  assert.equal(p[0].hs, 63.3);
});

test('ARPA Lombardia e ora italiana', () => {
  const p = lombardiaPunti([{ idsensore: '207', data: '2026-12-23T05:00:00.000', valore: '82', idoperatore: '1', stato: 'VA' }], 210, 207);
  assert.equal(p[0].hs, 82);
  assert.equal(p[0].ms, Date.UTC(2026, 11, 23, 4));
  assert.equal(msRoma('2026-12-23T09:30:00'), Date.UTC(2026, 11, 23, 8, 30));
});

test('Dati Meteo Asti: legge solo temperatura e neve dal file grande', () => {
  const j = JSON.stringify({ parametersGraphData: [{ timestamp: '2026-12-23T09:00:00', temperature: -4 }], windGraphData: [{ timestamp: 'x' }], snowGraphData: [{ timestamp: '2026-12-23T09:00:00', snowHeight: 30 }] });
  const p = astiPunti(j);
  assert.equal(p.length, 2);
  assert.equal(p[0].ms, Date.UTC(2026, 11, 23, 8));
});

test('storia: identificativo sconosciuto rifiutato senza richieste', async () => {
  for (const id of ['vda-1', 'slf-XXX', '../etc', 'lom-999']) assert.equal(await storia(id), null);
});

test('riquadro: periodi oltre 48 ore spenti se la stazione ne ha 2 soli', () => {
  const html = historyHtml({ source: 'x', maxDays: 2, points: [[NOW / 1000 - 3600, -2, null]] }, 1, NOW / 1000);
  assert.match(html, /data-sh-days="7" aria-pressed="false" disabled/);
  assert.doesNotMatch(html, /data-sh-days="3" aria-pressed="false" disabled/);
  assert.match(html, /non dà la neve al suolo/);
});

test('Valle d\'Aosta: ore richieste sempre tonde', () => {
  assert.equal(oraUtc(NOW), '2026-12-23 08:00:00');
  assert.equal(oraUtc(NOW, true), '2026-12-23 08:59:59');
});

test('Valle d\'Aosta: i cookie si tengono anche attraverso un reindirizzamento', async () => {
  const vero = globalThis.fetch;
  globalThis.fetch = async (url, opt = {}) => (opt.headers?.cookie?.includes('SID=abc')
    ? new Response("x.setRequestHeader('X-CSRF-Token', 'tok');", { headers: [['set-cookie', 'LB=2; path=/']] })
    : new Response(null, { status: 302, headers: [['location', '/altra'], ['set-cookie', 'SID=abc; path=/; HttpOnly'], ['set-cookie', 'LB=1; path=/']] }));
  try {
    const s = await vdaSessione();
    assert.equal(s.token, 'tok');
    assert.equal(s.cookie, 'SID=abc; LB=2');
  } finally {
    globalThis.fetch = vero;
  }
});

test('neve VdA: scarta i salti del sensore, tiene una nevicata vera', async () => {
  const { senzaPicchi, neve24 } = await import('../worker/stazioni.js');
  const righe = (hs) => hs.map((h, i) => ({ ms: i * 3600000, hs: h }));
  // Letture vere di Morgex Lavancher con i salti a 241, 409 e 440 cm.
  const rotte = [160, 160, 159, 160, 241, 160, 159, 151, 409, 160, null, 440, null, 162, 161, 161, 160, 159, 156, 155, 157, 440, 440, null, 157, 158, 157];
  const pulite = senzaPicchi(righe(rotte));
  assert.ok(pulite.every((r) => r.hs == null || r.hs < 170));
  assert.ok(neve24(pulite.map((r) => ({ ms: r.ms, hs: r.hs ?? NaN }))) < 15);
  const nevicata = righe([100, 100, 104, 110, 118, 126, 134, 142, 150, 156, 160, 160, 160, 159]);
  assert.deepEqual(senzaPicchi(nevicata), nevicata);
});

test('Arpa Piemonte: file orari, pioggia dall’API, gruppi entro il limite del Worker', async () => {
  const { ARPA, arpaSerie, arpaStazione, arpaPioggia, orario } = await import('../worker/stazioni.js');
  const file = (nome, valori) => JSON.stringify({ properties: { [nome]: valori } });
  const neve = arpaSerie(file('nivo', {
    '2026-12-23T07:00': { value: 64, valid_type: 'OK' },
    '2026-12-23T08:00': { value: 64, valid_type: 'OK' },
    '2026-12-23T09:00': { value: null, valid_type: 'MMM' },
  }), 'nivo');
  assert.equal(neve.length, 2);
  const st = ARPA.flat().find((s) => s[0] === '003010900');
  const s = arpaStazione(st, { neve, temp: [{ ms: neve[1].ms, v: -6.6 }] });
  assert.equal(s.id, 'arpa-003010900');
  assert.equal(s.snow, 64);
  assert.equal(s.ts, '2026-12-23T08:00:00.000Z');
  const p = arpaPioggia(JSON.stringify({ data: [{ date: '2026-12-20T01:00:00+01:00', cum_rain_1h: 3 }] }));
  assert.deepEqual(orario(p, p[0].ms), [[p[0].ms / 1000, null, null, 3]]);
  for (const g of ARPA) assert.ok(g.reduce((n, x) => n + 2 + 2 * x[5], 0) <= 50);
  const html = historyHtml({ source: 'x', maxDays: 7, points: [[NOW / 1000 - 3600, -2, 60, 1.4]] }, 30, NOW / 1000);
  assert.match(html, /Precipitazioni/);
  assert.match(html, /data-sh-days="7" aria-pressed="true"/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker, { ARPA, SLF, SLF2, VDA, ricorda } from '../worker/stazioni.js';
import { STATIONS_URL, loadStations } from '../js/stations.js';
import { esc } from '../js/esc.js';

const chiedi = (q = '', init) => worker.fetch(new Request(`https://prova.test/${q}`, init));
// Sostituisce la rete: conta le richieste e risponde sempre come dice `f`.
async function conRete(f, fai) {
  const vera = globalThis.fetch;
  const viste = [];
  globalThis.fetch = async (u, o) => { viste.push(String(u)); return f(String(u), o); };
  try { return await fai(viste); } finally { globalThis.fetch = vera; }
}

test('Worker: ogni pagina resta sotto le 50 richieste del piano gratuito, con margine', async () => {
  const pagina = `xhr.setRequestHeader('X-CSRF-Token', 'abc')`;
  for (const q of ['', '?p=2', '?p=3', '?p=4', '?p=5', '?p=6']) {
    await conRete((u) => (u.includes('str_dataview_station') ? new Response(pagina) : new Response('{"data":[]}')), async (viste) => {
      const r = await chiedi(q);
      assert.equal(r.status, 200);
      assert.ok(viste.length > 10 && viste.length <= 40, `${q || '/'}: ${viste.length} richieste`);
    });
  }
  const id = [...ARPA.flat(), ...SLF, ...SLF2, ...VDA].map((s) => s[0]);
  assert.equal(new Set(id).size, id.length); // nessuna stazione ripetuta spostandole tra i gruppi
  assert.deepEqual([ARPA.flat().length, SLF.length + SLF2.length, VDA.length], [47, 58, 33]);
});

test('Worker: la risposta buona si riusa, quella con errore no', async () => {
  let letture = 0;
  const leggi = async () => ({ n: ++letture });
  const a = await ricorda('prova', 60, leggi, { ora: 1000 });
  const b = await ricorda('prova', 60, leggi, { ora: 31000 });
  assert.deepEqual([a.testo, b.testo, b.da, b.resta], ['{"n":1}', '{"n":1}', 'memoria', 30]);
  assert.equal((await ricorda('prova', 60, leggi, { ora: 62000 })).testo, '{"n":2}');
  const guasto = async () => ({ error: 'x', n: ++letture });
  await ricorda('guasto', 60, guasto, { ora: 0 });
  assert.equal((await ricorda('guasto', 60, guasto, { ora: 1 })).da, 'fonte');
});

test('Worker: gli errori non mostrano dettagli tecnici', async () => {
  const log = console.error;
  console.error = () => {};
  try {
    await conRete(() => { throw new Error('dettaglio interno'); }, async () => {
      const r = await chiedi('?h=vda-1730');
      assert.equal(r.status, 502);
      assert.deepEqual(await r.json(), { error: 'fonte non disponibile' });
    });
  } finally { console.error = log; }
  const r = await chiedi('?h=boh');
  assert.equal(r.status, 404);
  assert.deepEqual(await r.json(), { error: 'stazione sconosciuta' });
  assert.equal((await chiedi('', { method: 'POST' })).status, 405);
});

test('app: due schermate insieme leggono le stazioni una volta sola', async () => {
  await conRete(() => new Response('{"stations":[{"id":"slf-X"}]}'), async (viste) => {
    const [a, b] = await Promise.all([loadStations(), loadStations()]);
    assert.equal(viste.length, 6);
    assert.equal(a, b);
    assert.equal(a.stations.length, 1);
  });
});

test('index.html: le fonti usate dal codice sono permesse', () => {
  const csp = /Content-Security-Policy" content="([^"]+)"/.exec(readFileSync(new URL('../index.html', import.meta.url), 'utf8'))[1];
  assert.ok(csp.includes(new URL(STATIONS_URL).origin));
  assert.ok(!/script-src[^;]*unsafe/.test(csp));
});

test('esc: niente HTML dai testi che arrivano da fuori', () => {
  assert.equal(esc(`<b a="1" c='2'>&`), '&lt;b a=&quot;1&quot; c=&#39;2&#39;&gt;&amp;');
  assert.equal(esc(null), '');
});

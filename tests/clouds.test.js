import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cloudFraction, cloudGrid, cloudCells, cloudNear } from '../js/clouds.js';

test('nuvola da umidità: sereno sotto 80%, piena da 95%', () => {
  assert.equal(cloudFraction(70), 0);
  assert.equal(cloudFraction(100), 1);
  assert.ok(Math.abs(cloudFraction(87.5) - 0.5) < 1e-9);
  assert.equal(cloudFraction(null), null);
});

test('griglia: un passo ogni 3 ore, media tra i modelli che hanno il dato', () => {
  const h = {
    time: ['2026-12-16T00:00', '2026-12-16T01:00', '2026-12-16T03:00'],
    relative_humidity_850hPa_a: [95, 0, 80],
    geopotential_height_850hPa_a: [1500, 0, 1500],
    relative_humidity_850hPa_b: [80, 0, null],
    geopotential_height_850hPa_b: [1520, 0, null],
  };
  const g = cloudGrid(h, ['a', 'b'], [850]);
  assert.deepEqual(g.times, ['2026-12-16T00:00', '2026-12-16T03:00']);
  assert.equal(g.layers[0][0].f, 0.5);
  assert.equal(g.layers[0][0].z, 1510);
  assert.equal(g.layers[1][0].f, 0);
});

test('fascia di nuvola vicina alla quota del posto', () => {
  const layers = [{ z: 1500, f: 1 }, { z: 2000, f: 1 }, { z: 3000, f: 0 }, { z: 4000, f: 0 }];
  const cells = cloudCells(layers);
  assert.equal(cells[1].from, 1750);
  assert.equal(cells[1].to, 2500);
  const m = cloudNear(layers, 2400);
  assert.equal(m.top, 2500);
  assert.equal(cloudNear([{ z: 1500, f: 0 }, { z: 2000, f: 0.1 }], 2000), null);
});

import { fractionAt, cloudZones, cloudVerdict } from '../js/clouds.js';

test('mare di nuvole sotto il posto: sopra le nuvole', () => {
  const layers = [{ z: 700, f: 1 }, { z: 1500, f: 1 }, { z: 2000, f: 0.8 }, { z: 3000, f: 0 }, { z: 4200, f: 0 }];
  assert.ok(fractionAt(layers, 1750) > 0.8);
  assert.equal(fractionAt(layers, 100), null);
  assert.equal(cloudVerdict(cloudZones(layers, 2800)), 'sopra');
});

test('dentro, sotto, libero e in mezzo', () => {
  const inside = [{ z: 2000, f: 0 }, { z: 2800, f: 1 }, { z: 3500, f: 0 }];
  assert.equal(cloudVerdict(cloudZones(inside, 2800)), 'dentro');
  const over = [{ z: 1500, f: 0 }, { z: 2500, f: 0 }, { z: 3300, f: 1 }, { z: 4200, f: 1 }];
  assert.equal(cloudVerdict(cloudZones(over, 2500)), 'sotto');
  assert.equal(cloudVerdict(cloudZones([{ z: 1500, f: 0 }, { z: 3500, f: 0 }], 2500)), 'libero');
  const both = [{ z: 1500, f: 1 }, { z: 2500, f: 0 }, { z: 3500, f: 1 }];
  assert.equal(cloudVerdict(cloudZones(both, 2500)), 'in mezzo');
  assert.equal(cloudZones([], 2500), null);
});

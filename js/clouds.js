// Strati di nuvole sopra il posto, stimati dall'umidità ai livelli di pressione dei modelli.
// Non è una misura della base o della cima: i livelli sono a 500-1000 m uno dall'altro, quindi
// il risultato dice "dove l'aria è satura" con quella risoluzione. Calcoli puri: niente rete né DOM.

export const CLOUD_LEVELS = [925, 850, 800, 700, 600, 500];
// Umidità (rispetto all'acqua) sotto cui lo strato è sereno e sopra cui è nuvola piena.
export const RH_CLEAR = 80;
export const RH_CLOUD = 95;

/** Quanta nuvola in uno strato (0-1) dall'umidità relativa. */
export function cloudFraction(rh) {
  if (rh == null) return null;
  return Math.max(0, Math.min(1, (rh - RH_CLEAR) / (RH_CLOUD - RH_CLEAR)));
}

/** Variabili orarie da chiedere a Open-Meteo. */
export function cloudVars(levels = CLOUD_LEVELS) {
  return levels.flatMap((p) => [`relative_humidity_${p}hPa`, `geopotential_height_${p}hPa`]);
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/**
 * Griglia a passi di 3 ore: per ogni passo gli strati { z: quota m, f: nuvola 0-1 } dal basso,
 * come media tra i modelli che hanno il dato. `h` è `hourly` di Open-Meteo con chiavi `_<id>`.
 * Restituisce { times: [...], layers: [[{z,f}...]...] }.
 */
export function cloudGrid(h, modelIds, levels = CLOUD_LEVELS) {
  const out = { times: [], layers: [] };
  if (!h?.time) return out;
  h.time.forEach((t, i) => {
    if (Number(t.slice(11, 13)) % 3 !== 0) return;
    const layers = [];
    for (const p of levels) {
      const zs = [];
      const fs = [];
      for (const id of modelIds) {
        const z = h[`geopotential_height_${p}hPa_${id}`]?.[i];
        const f = cloudFraction(h[`relative_humidity_${p}hPa_${id}`]?.[i]);
        if (z == null || f == null) continue;
        zs.push(z);
        fs.push(f);
      }
      if (fs.length) layers.push({ z: Math.round(mean(zs)), f: Math.round(mean(fs) * 100) / 100, n: fs.length });
    }
    out.times.push(t);
    out.layers.push(layers.sort((a, b) => a.z - b.z));
  });
  return out;
}

/**
 * Celle del grafico per un passo: ogni livello occupa lo spazio fino a metà strada dai vicini.
 * Restituisce [{ from, to, f }] in metri.
 */
export function cloudCells(layers) {
  return layers.map((l, i) => {
    const below = i > 0 ? layers[i - 1].z : l.z - (layers[1] ? (layers[1].z - l.z) : 500);
    const above = i < layers.length - 1 ? layers[i + 1].z : l.z + (i > 0 ? l.z - layers[i - 1].z : 500);
    return { from: (below + l.z) / 2, to: (l.z + above) / 2, f: l.f };
  });
}

/** Fascia di nuvola più vicina alla quota `elev` in un passo: { base, top } o null se il cielo è libero. */
export function cloudNear(layers, elev, min = 0.5) {
  const cells = cloudCells(layers).filter((c) => c.f >= min);
  if (!cells.length) return null;
  const merged = [];
  for (const c of cells) {
    const last = merged[merged.length - 1];
    if (last && c.from <= last.top + 1) last.top = c.to;
    else merged.push({ base: c.from, top: c.to });
  }
  const dist = (m) => (elev >= m.base && elev <= m.top ? 0 : Math.min(Math.abs(elev - m.base), Math.abs(elev - m.top)));
  return merged.sort((a, b) => dist(a) - dist(b))[0];
}

/** Nuvola (0-1) a quota `z`: interpolata tra i livelli; null fuori dai livelli disponibili. */
export function fractionAt(layers, z) {
  if (!layers.length || z < layers[0].z || z > layers[layers.length - 1].z) return null;
  const j = layers.findIndex((l) => l.z >= z);
  if (j <= 0) return layers[0].f;
  const a = layers[j - 1];
  const b = layers[j];
  return a.f + ((b.f - a.f) * (z - a.z)) / (b.z - a.z || 1);
}

export const ZONE_AT = 150; // m intorno alla quota del posto: "alla tua quota"
export const ZONE_REACH = 1500; // m sopra e sotto considerati

/**
 * Dove sono le nuvole rispetto al posto: { above, at, below } con la nuvola massima (0-1)
 * sopra, alla quota e sotto. null se il passo non ha dati.
 */
export function cloudZones(layers, elev) {
  if (!layers?.length) return null;
  const maxIn = (from, to) => {
    let m = 0;
    let seen = false;
    for (let z = from; z <= to; z += 50) {
      const f = fractionAt(layers, z);
      if (f == null) continue;
      seen = true;
      m = Math.max(m, f);
    }
    return seen ? m : null;
  };
  return {
    above: maxIn(elev + ZONE_AT, elev + ZONE_REACH),
    at: maxIn(elev - ZONE_AT, elev + ZONE_AT),
    below: maxIn(Math.max(0, elev - ZONE_REACH), elev - ZONE_AT),
  };
}

/** Frase per un passo: dentro, sopra, sotto le nuvole o cielo libero. */
export function cloudVerdict(z, min = 0.5) {
  if (!z) return null;
  if ((z.at ?? 0) >= min) return 'dentro';
  const above = (z.above ?? 0) >= min;
  const below = (z.below ?? 0) >= min;
  if (above && below) return 'in mezzo';
  if (below) return 'sopra';
  if (above) return 'sotto';
  return 'libero';
}

/** Corridoi di nuvola di un passo: [{ base, top, f }] in metri (passo 50 m); f = quanto è fitta (0-1, media). */
export function cloudSegments(layers, min = 0.25) {
  if (!layers?.length) return [];
  const out = [];
  let cur = null;
  for (let z = layers[0].z; z <= layers[layers.length - 1].z; z += 50) {
    const f = fractionAt(layers, z);
    if (f != null && f >= min) {
      if (!cur) out.push((cur = { base: z, top: z, sum: 0, n: 0 }));
      cur.top = z;
      cur.sum += f;
      cur.n++;
    } else cur = null;
  }
  return out.map((c) => ({ base: c.base, top: c.top, f: c.sum / c.n }));
}

/** Parola per quanto è fitta una nuvola. */
export const density = (f) => (f >= 0.85 ? 'fitta' : f >= 0.6 ? 'media' : 'rada');

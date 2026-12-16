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

// Preferenze salvate nel browser (localStorage): nessun account.
const KEY = 'mm.prefs.v1';

const DEFAULTS = {
  favorites: [], // posti con la stella, in ordine: stanno in alto
  // places: tutti i miei posti (cercati o aggiunti); alla prima apertura è vuoto. Lo crea js/app.js.
  band: 'meta',
  aspects: {}, // versanti scelti per posto: { [id]: ['N', 'NE'] }
  sort: 'mio', // 'mio' | 'last24' | 'd1_5' | 'd6_10' | 'powder'
  chart: 'snowTotal', // grafico scelto nel dettaglio
  chartModel: '', // '' = tutti (mediana), altrimenti id del modello
  windowsOpen: false, // sezione Prossimi 3 giorni aperta nella pagina del posto
  radius: 0, // scheda Dove: km massimi da casa (0 = tutti)
};

export function loadPrefs() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export function savePrefs(prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* ignorato */
  }
}

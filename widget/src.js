// Widget iPhone (app Scriptable). Due widget in uno script, scelti dal campo "Parameter":
//   casa               meteo di casa (Legnano), senza neve né valanghe
//   classifica [km]    posti vicini per neve dei prossimi 3 giorni (km in linea d'aria, di base 130)
const APP_URL = 'https://vizz00.github.io/polvere/';
const HOME = { id: 'casa', name: 'Legnano', lat: 45.597, lon: 8.917, elevations: { valle: 199 }, single: true };
const RADIUS_KM = 130;

const C = {
  bg: new Color('#0a1530'), bg2: new Color('#13214a'), text: new Color('#f2f7ff'), muted: new Color('#93a6cf'),
  ice: new Color('#8fe3ff'), warn: new Color('#ffb35c'),
};
const { loadForecast, loadAdviceForecast, advicePlaces, withinRadius, roundCm, PRESETS, LEGNANO, slug } = P;

const WD = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
const weekday = (iso) => WD[new Date(`${iso}T12:00:00Z`).getUTCDay()];
const deg = (t) => (t == null ? '–' : `${Math.round(t) || 0}°`);

/** Icona del cielo, con la stessa idea dell'app: goccia se piove, nuvola solo se è nuvoloso. */
function sky(rain, cloud, tMax) {
  if ((rain ?? 0) >= 1) return tMax != null && tMax <= 1 ? ['snowflake', C.ice] : ['drop.fill', C.ice];
  if ((cloud ?? 0) >= 70) return ['cloud.fill', C.muted];
  if ((cloud ?? 0) >= 40) return ['cloud.sun.fill', C.muted];
  return ['sun.max.fill', C.warn];
}

function text(stack, str, size, color = C.text, weight = 'medium') {
  const t = stack.addText(String(str));
  t.font = weight === 'bold' ? Font.boldRoundedSystemFont(size) : Font.mediumRoundedSystemFont(size);
  t.textColor = color;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.7;
  return t;
}
function symbol(stack, name, size, color) {
  const i = stack.addImage(SFSymbol.named(name).image);
  i.imageSize = new Size(size, size);
  i.tintColor = color;
}
function row(parent) {
  const s = parent.addStack();
  s.layoutHorizontally();
  s.centerAlignContent();
  return s;
}
function column(parent) {
  const s = parent.addStack();
  s.layoutVertically();
  return s;
}

function baseWidget(url, title) {
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [C.bg2, C.bg];
  g.locations = [0, 1];
  w.backgroundGradient = g;
  w.url = url;
  w.setPadding(14, 14, 14, 14);
  const h = row(w);
  text(h, title, 14, C.text, 'bold');
  h.addSpacer();
  text(h, 'p', 15, C.text, 'bold');
  text(h, '.', 15, C.ice, 'bold');
  w.addSpacer(8);
  return w;
}

function failWidget(url, title) {
  const w = baseWidget(url, title);
  text(w, 'Dati non disponibili', 13, C.muted);
  text(w, 'Riprova più tardi', 11, C.muted);
  w.addSpacer();
  return w;
}

// ---------- casa ----------
async function homeData() {
  const data = await loadForecast([HOME]);
  return data.byPlace[HOME.id].valle;
}

/** I prossimi 3 giorni in colonne: giorno, cielo e sotto massima/minima su una riga. */
function nextDays(parent, days, small) {
  days.slice(1, 4).forEach((d, i) => {
    if (i) { if (small) parent.addSpacer(); else parent.addSpacer(12); }
    const c = column(parent);
    text(c, weekday(d.date), 9, C.muted);
    c.addSpacer(3);
    const [ic, col] = sky(d.rain, d.cloud, d.tMax);
    symbol(c, ic, small ? 13 : 15, col);
    c.addSpacer(3);
    text(c, `${deg(d.tMax)}/${deg(d.tMin)}`, small ? 10 : 11, C.text);
  });
}

function homeWidget(s, family) {
  const w = baseWidget(APP_URL, HOME.name);
  const today = s.days[0];
  const now = s.now || {};
  const [icon, color] = sky((now.precip ?? 0) > 0.1 ? 9 : 0, now.cloud, now.temp);
  if (family === 'small') {
    const top = row(w);
    text(top, deg(now.temp ?? today.tMax), 28, C.text, 'bold');
    top.addSpacer(5);
    symbol(top, icon, 20, color);
    top.addSpacer();
    const mm = column(top);
    text(mm, `max ${deg(today.tMax)}`, 11, C.muted);
    text(mm, `min ${deg(today.tMin)}`, 11, C.muted);
    w.addSpacer(9);
    nextDays(row(w), s.days, true);
  } else {
    const top = row(w);
    const left = column(top);
    const big = row(left);
    text(big, deg(now.temp ?? today.tMax), 38, C.text, 'bold');
    big.addSpacer(6);
    symbol(big, icon, 24, color);
    text(left, `max ${deg(today.tMax)}  min ${deg(today.tMin)}`, 12, C.muted);
    const extra = row(left);
    const rain = today.rain ?? 0;
    if (rain >= 0.5) { symbol(extra, 'drop.fill', 11, C.ice); extra.addSpacer(3); text(extra, `${Math.round(rain) || 1} mm`, 12, C.ice); extra.addSpacer(8); }
    const wind = today.wind?.speed;
    if (wind != null) { symbol(extra, 'wind', 12, C.muted); extra.addSpacer(3); text(extra, `${Math.round(wind)} km/h`, 12, C.muted); }
    top.addSpacer();
    nextDays(top, s.days, false);
  }
  w.addSpacer();
  w.refreshAfterDate = new Date(Date.now() + 60 * 60000);
  return w;
}

// ---------- classifica: solo la neve dei prossimi 3 giorni (oggi, domani, dopodomani) ----------
async function rankData(radius) {
  const home = { name: HOME.name, ...LEGNANO };
  const places = withinRadius(advicePlaces([], PRESETS, slug), home, radius);
  if (!places.length) return { empty: true, radius };
  const data = await loadAdviceForecast(places);
  const list = places
    .map((p) => {
      const days = data.byPlace[p.id]?.days?.slice(0, 3);
      if (!days?.length) return null;
      return { name: p.name, cm: roundCm(days.reduce((t, d) => t + (d.snow?.median ?? 0), 0)) };
    })
    .filter((x) => x && x.cm >= 1)
    .sort((a, b) => b.cm - a.cm);
  return { list, radius };
}

// Nomi lunghi accorciati perché stiano su una riga.
function shortName(name, family) {
  const n = name.replace(/\s*\(.*\)/, '').replace('Rifugio', 'Rif.');
  return family === 'small' ? n.replace('Passo del ', 'P. ').replace('Chiesa in ', '').replace('Rif. ', '') : n;
}

function rankWidget(r, family) {
  const w = baseWidget(APP_URL, 'Neve 3 giorni');
  if (r.empty || !r.list.length) {
    text(w, r.empty ? `Nessun posto entro ${r.radius} km` : 'Niente neve in arrivo', 13, C.muted);
    w.addSpacer();
    return w;
  }
  r.list.slice(0, family === 'large' ? 11 : 4).forEach((x, i) => {
    if (i) w.addSpacer(family === 'large' ? 11 : 7);
    const line = row(w);
    text(line, shortName(x.name, family), family === 'small' ? 12 : 14, C.text, 'bold');
    line.addSpacer();
    text(line, `${x.cm} cm`, family === 'small' ? 11 : 13, C.ice, 'bold');
  });
  w.addSpacer();
  w.refreshAfterDate = new Date(Date.now() + 3 * 60 * 60000);
  return w;
}

// ---------- avvio ----------
async function build(mode, family) {
  const [kind, km] = mode.trim().toLowerCase().split(/\s+/);
  const isRank = kind.startsWith('class');
  try {
    return isRank ? rankWidget(await rankData(Number(km) || RADIUS_KM), family) : homeWidget(await homeData(), family);
  } catch (err) {
    console.error(String(err?.stack || err));
    return failWidget(APP_URL, isRank ? 'Neve 3 giorni' : HOME.name);
  }
}

if (config.runsInWidget) {
  Script.setWidget(await build(args.widgetParameter || 'casa', config.widgetFamily || 'medium'));
} else {
  const a = new Alert();
  a.title = 'polvere.';
  a.message = 'Quale anteprima?';
  a.addAction('Casa');
  a.addAction('Classifica');
  a.addCancelAction('Chiudi');
  const i = await a.presentSheet();
  if (i >= 0) await (await build(i === 0 ? 'casa' : 'classifica', 'medium')).presentMedium();
}
Script.complete();

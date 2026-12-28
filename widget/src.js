// Widget iPhone (app Scriptable). Due widget in uno script, scelti dal campo "Parameter":
//   casa               meteo di casa (Legnano), senza neve né valanghe
//   classifica [km]    posti vicini per neve dei prossimi 3 giorni (km in linea d'aria, di base 130)
const APP_URL = 'https://vizz00.github.io/polvere/';
const HOME = { id: 'casa', name: 'Legnano', lat: 45.597, lon: 8.917, elevations: { valle: 199 }, single: true };
const RADIUS_KM = 130;

const C = {
  bg: new Color('#0a1530'), bg2: new Color('#13214a'), text: new Color('#f2f7ff'), muted: new Color('#93a6cf'),
  ice: new Color('#8fe3ff'), line: new Color('#22356a'), warn: new Color('#ffb35c'),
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

/** Riga o colonna centrata: spazi elastici ai due lati. */
function centered(parent, fill) {
  const r = row(parent);
  r.addSpacer();
  fill(r);
  r.addSpacer();
  return r;
}
/** Stack a larghezza fissa con il contenuto allineato a destra. */
function rightCell(parent, width, height, fill) {
  const c = row(parent);
  c.size = new Size(width, height);
  c.addSpacer();
  fill(c);
}

function baseWidget(url, title) {
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [C.bg2, C.bg];
  g.locations = [0, 1];
  w.backgroundGradient = g;
  w.url = url;
  w.setPadding(14, 15, 14, 15);
  const h = row(w);
  text(h, title, 14, C.text, 'bold');
  h.addSpacer();
  text(h, 'p', 15, C.text, 'bold');
  text(h, '.', 15, C.ice, 'bold');
  return w;
}

function failWidget(url, title) {
  const w = baseWidget(url, title);
  w.addSpacer(8);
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

/** I prossimi 3 giorni in tre colonne uguali: giorno, cielo, massima/minima. */
function nextDays(parent, days, small) {
  days.slice(1, 4).forEach((d) => {
    const c = column(parent);
    centered(c, (r) => text(r, weekday(d.date), small ? 10 : 11, C.muted));
    c.addSpacer(small ? 3 : 8);
    const [ic, col] = sky(d.rain, d.cloud, d.tMax);
    centered(c, (r) => symbol(r, ic, small ? 15 : 22, col));
    c.addSpacer(small ? 3 : 8);
    centered(c, (r) => text(r, `${deg(d.tMax)}/${deg(d.tMin)}`, small ? 11 : 12, C.text));
  });
}

function homeWidget(s, family) {
  const w = baseWidget(APP_URL, HOME.name);
  const today = s.days[0];
  const now = s.now || {};
  const [icon, color] = sky((now.precip ?? 0) > 0.1 ? 9 : 0, now.cloud, now.temp);
  const temp = deg(now.temp ?? today.tMax);
  w.addSpacer();
  if (family === 'small') {
    const top = row(w);
    text(top, temp, 40, C.text, 'bold');
    top.addSpacer(7);
    symbol(top, icon, 30, color);
    top.addSpacer();
    // Massima chiara e minima spenta, come nella colonna di ogni giorno.
    const mm = column(top);
    mm.size = new Size(30, 34);
    rightCell(mm, 30, 17, (c) => text(c, deg(today.tMax), 13, C.text, 'bold'));
    rightCell(mm, 30, 17, (c) => text(c, deg(today.tMin), 13, C.muted));
    w.addSpacer();
    rule(w);
    w.addSpacer(8);
    nextDays(row(w), s.days, true);
  } else {
    const body = row(w);
    const left = column(body);
    left.size = new Size(128, 96);
    const big = row(left);
    text(big, temp, 44, C.text, 'bold');
    big.addSpacer(8);
    symbol(big, icon, 32, color);
    big.addSpacer();
    left.addSpacer(4);
    const mm = row(left);
    text(mm, deg(today.tMax), 13, C.text, 'bold');
    text(mm, `/${deg(today.tMin)}`, 13, C.muted);
    mm.addSpacer();
    left.addSpacer(3);
    const extra = row(left);
    const rain = today.rain ?? 0;
    if (rain >= 0.5) { symbol(extra, 'drop.fill', 11, C.ice); extra.addSpacer(3); text(extra, `${Math.round(rain) || 1} mm`, 12, C.ice); extra.addSpacer(8); }
    const wind = today.wind?.speed;
    if (wind != null) { symbol(extra, 'wind', 12, C.muted); extra.addSpacer(4); text(extra, `${Math.round(wind)} km/h`, 12, C.muted); }
    extra.addSpacer();
    const sep = body.addStack();
    sep.size = new Size(1, 74);
    sep.backgroundColor = C.line;
    body.addSpacer(4);
    nextDays(body, s.days, false);
    w.addSpacer();
  }
  w.refreshAfterDate = new Date(Date.now() + 60 * 60000);
  return w;
}

/** Filo orizzontale: separa adesso dai prossimi giorni. */
function rule(parent) {
  const l = parent.addStack();
  l.size = new Size(0, 1);
  l.backgroundColor = C.line;
  l.addSpacer();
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

// Stessa scala della neve dell'app: blu, poi viola quando è tanta.
const snowColor = (cm) => new Color(cm >= 30 ? '#b26bff' : cm >= 20 ? '#8f6bff' : cm >= 10 ? '#6f8dff' : cm >= 5 ? '#4f7cff' : '#3b5bb5');
const BAR = 72;

/** Barra lunga quanto la neve, rispetto al posto che ne ha di più (almeno 30 cm a barra piena). */
function snowBar(parent, cm, top) {
  const track = row(parent);
  track.size = new Size(BAR, 5);
  track.cornerRadius = 2.5;
  track.backgroundColor = C.line;
  const fill = track.addStack();
  fill.size = new Size(Math.max(5, Math.round((BAR * cm) / Math.max(top, 30))), 5);
  fill.cornerRadius = 2.5;
  fill.backgroundColor = snowColor(cm);
  track.addSpacer();
}

function rankWidget(r, family) {
  const w = baseWidget(APP_URL, 'Neve 3 giorni');
  if (r.empty || !r.list.length) {
    w.addSpacer();
    text(w, r.empty ? `Nessun posto entro ${r.radius} km` : 'Niente neve in arrivo', 13, C.muted);
    w.addSpacer();
    return w;
  }
  const small = family === 'small';
  w.addSpacer(small ? 6 : 8);
  r.list.slice(0, family === 'large' ? 10 : 4).forEach((x, i) => {
    if (i) w.addSpacer();
    const line = row(w);
    text(line, shortName(x.name, family), small ? 12 : 14, C.text, i ? 'medium' : 'bold');
    line.addSpacer();
    if (!small) {
      snowBar(line, x.cm, r.list[0].cm);
      line.addSpacer(10);
    }
    rightCell(line, small ? 36 : 44, small ? 16 : 18, (c) => text(c, `${x.cm} cm`, small ? 11 : 13, C.ice, 'bold'));
  });
  w.refreshAfterDate = new Date(Date.now() + 3 * 60 * 60000);
  return w;
}

// ---------- aggiornamento ----------
const SOURCE = 'https://raw.githubusercontent.com/vizz00/polvere/claude/project-thread-oyy6bc/widget/polvere-widget.js';

/** Scarica l'ultima versione e riscrive questo script: vale dal prossimo avvio. */
async function selfUpdate() {
  try {
    const code = await new Request(`${SOURCE}?t=${Date.now()}`).loadString();
    if (!code.startsWith('// Polvere')) return 'Controllo aggiornamenti non riuscito.';
    const local = FileManager.local();
    if (local.readString(module.filename) === code) return 'È l’ultima.';
    local.writeString(module.filename, code);
    return 'Scaricata quella nuova: chiudi e ripremi ▶.';
  } catch {
    return 'Controllo aggiornamenti non riuscito.';
  }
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
  // Dall'app: prima si controlla se c'è una versione nuova di questo script.
  const update = await selfUpdate();
  const a = new Alert();
  a.title = 'polvere.';
  a.message = `Versione ${VERSION}. ${update}\nQuale anteprima?`;
  a.addAction('Casa');
  a.addAction('Classifica');
  a.addCancelAction('Chiudi');
  const i = await a.presentSheet();
  if (i >= 0) await (await build(i === 0 ? 'casa' : 'classifica', 'medium')).presentMedium();
}
Script.complete();

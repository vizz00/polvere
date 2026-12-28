// Quello che il browser ha e Scriptable no, quanto basta ai calcoli dell'app.
const fm = FileManager.local();
const dir = fm.joinPath(fm.documentsDirectory(), 'polvere-widget');
if (!fm.fileExists(dir)) fm.createDirectory(dir);
const file = (k) => fm.joinPath(dir, `${k.replace(/[^\w.-]/g, '_')}.json`);
const localStorage = {
  getItem: (k) => (fm.fileExists(file(k)) ? fm.readString(file(k)) : null),
  setItem: (k, v) => fm.writeString(file(k), String(v)),
  removeItem: (k) => { if (fm.fileExists(file(k))) fm.remove(file(k)); },
};
const setTimeout = (fn, ms) => Timer.schedule(ms, false, fn);
const clearTimeout = (t) => t?.invalidate?.();
class AbortController { constructor() { this.signal = undefined; } abort() {} }
const AbortSignal = {};
class URLSearchParams {
  constructor(obj) { this.obj = obj; }
  toString() { return Object.entries(this.obj).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&'); }
}
const fetch = async (url) => {
  const req = new Request(url);
  req.timeoutInterval = 20;
  const body = await req.loadString();
  const status = req.response?.statusCode ?? 200;
  return { ok: status >= 200 && status < 300, status, json: async () => JSON.parse(body) };
};

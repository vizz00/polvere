// Unisce i calcoli dell'app (js/) e il widget (widget/src.js) in un solo file per Scriptable:
// il widget usa così la stessa logica dell'app. Uso: node scripts/build-widget.js
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const ENTRIES = ['forecast', 'snow', 'advice', 'presets', 'geo'];
const IMPORT = /^import\s*\{([^}]*)\}\s*from\s*'\.\/([\w-]+)\.js';[^\n]*$/gm;

const done = new Set();
const chunks = [];
function add(name) {
  if (done.has(name)) return;
  done.add(name);
  const src = read(`js/${name}.js`);
  for (const m of src.matchAll(IMPORT)) add(m[2]);
  const names = [...src.matchAll(/^export\s+(?:async\s+)?(?:function|const|let)\s+([\w$]+)/gm)].map((m) => m[1]);
  const body = src
    .replace(IMPORT, (_, list) => `const {${list.replace(/\sas\s/g, ': ')}} = P;`)
    .replace(/^export\s+/gm, '');
  if (/^\s*(import|export)\s/m.test(body)) throw new Error(`${name}.js: import/export non gestito`);
  chunks.push(`// ----- js/${name}.js -----\n(() => {\n${body}\nObject.assign(P, { ${names.join(', ')} });\n})();`);
}
ENTRIES.forEach(add);

const out = [
  '// Polvere: widget per Scriptable. File creato da scripts/build-widget.js, non modificarlo a mano.',
  // Ora italiana di costruzione: si legge nell'anteprima per capire quale versione c'è sul telefono.
  `const VERSION = '${new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date())}';`,
  read('widget/shim.js'),
  'const P = {};',
  ...chunks,
  read('widget/src.js'),
].join('\n');
writeFileSync(new URL('widget/polvere-widget.js', root), out);
console.log(`widget/polvere-widget.js: ${Math.round(out.length / 1024)} KB`);

// Controllo automatico delle stazioni: lo esegue GitHub ogni 3 ore (.github/workflows/controlla-fonti.yml).
// Interroga il Worker come fa l'app e, se una fonte non risponde, ha troppo poche stazioni aggiornate o dà
// valori impossibili, apre una segnalazione (issue) su GitHub, che arriva per email. Quando torna tutto a posto la chiude.
// Prova a mano, senza toccare GitHub:  node scripts/controlla-fonti.mjs
import { pathToFileURL } from 'node:url';
import { STATIONS_URL, minutesAgo } from '../js/stations.js';

const TITOLO = 'Stazioni di Polvere: qualcosa non va';
const PAGINE = ['', '?p=2', '?p=3', '?p=4', '?p=5', '?p=6'];

// Per ogni fonte: quante stazioni con una lettura recente (6 ore, se non scritto) servono almeno (circa metà-due terzi del normale).
export const FONTI = {
  asti: { nome: 'Dati Meteo Asti', min: 40 },
  slf: { nome: 'SLF (Svizzera)', min: 40 },
  vda: { nome: "Valle d'Aosta", min: 20 },
  arpa: { nome: 'Arpa Piemonte', min: 30 },
  // Lombardia: i dati aperti arrivano con ore di ritardo, quindi si avvisa solo se è ferma da un giorno.
  lom: { nome: 'ARPA Lombardia', min: 4, ore: 24 },
  smn: { nome: 'MeteoSvizzera', min: 3 },
};
const MAX_ASSURDE = 3; // un sensore guasto ogni tanto è normale; da 3 stazioni della stessa fonte in su si avvisa

export const fonteDi = (s) => (/^(slf|smn|lom|vda|arpa)-/.exec(String(s.id)) || [, 'asti'])[1];

export function assurda(s) {
  const fuori = (v, min, max) => v != null && (v < min || v > max);
  return fuori(s.t, -45, 40) || fuori(s.snow, -20, 800) || fuori(s.avg, 0, 250) || fuori(s.gust, 0, 350);
}

// `stazioni`: tutte quelle ricevute. Restituisce [{ chiave, testo }].
export function controllaStazioni(stazioni, ora = Date.now()) {
  const out = [];
  for (const [k, { nome, min, ore = 6 }] of Object.entries(FONTI)) {
    const sue = stazioni.filter((s) => fonteDi(s) === k);
    const fresche = sue.filter((s) => { const m = minutesAgo(s.ts, ora); return m != null && m <= ore * 60; });
    if (fresche.length < min) out.push({ chiave: `poche-${k}`, testo: `**${nome}**: solo ${fresche.length} stazioni aggiornate nelle ultime ${ore} ore (ne servono almeno ${min}).` });
    const strane = fresche.filter(assurda);
    if (strane.length >= MAX_ASSURDE) {
      const esempi = strane.slice(0, 3).map((s) => `${s.n}: temperatura ${s.t}, neve ${s.snow} cm, vento ${s.avg} km/h`).join('; ');
      out.push({ chiave: `assurdi-${k}`, testo: `**${nome}**: ${strane.length} stazioni con valori impossibili (${esempi}).` });
    }
  }
  return out;
}

async function leggi(url) {
  let ultimo;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      const testo = await r.text();
      if (!r.ok) throw new Error(`errore ${r.status} ${testo.slice(0, 120)}`);
      return JSON.parse(testo);
    } catch (e) {
      ultimo = e;
      await new Promise((ok) => setTimeout(ok, 5000));
    }
  }
  throw ultimo;
}

export async function controlla() {
  const problemi = [];
  const stazioni = [];
  for (const p of PAGINE) {
    try {
      const j = await leggi(STATIONS_URL + p);
      if (j.error) problemi.push({ chiave: `errore${p}`, testo: `Il Worker (\`${p || '/'}\`) segnala un errore: ${String(j.error).slice(0, 200)}` });
      stazioni.push(...(j.stations || []));
    } catch (e) {
      problemi.push({ chiave: `muto${p}`, testo: `Il Worker (\`${p || '/'}\`) non risponde: ${e.message}` });
    }
  }
  if (!stazioni.length) return [{ chiave: 'muto', testo: `Il Worker non risponde: nessuna stazione ricevuta. ${problemi[0]?.testo || ''}` }];
  problemi.push(...controllaStazioni(stazioni));
  // I grafici: si prova la storia di una stazione per fonte.
  for (const [k, { nome }] of Object.entries(FONTI)) {
    const s = stazioni.find((x) => fonteDi(x) === k && x.snow != null) || stazioni.find((x) => fonteDi(x) === k);
    if (!s) continue;
    try {
      const j = await leggi(`${STATIONS_URL}?h=${encodeURIComponent(s.id)}`);
      if (!j.points?.length) throw new Error('nessun dato');
    } catch (e) {
      problemi.push({ chiave: `grafici-${k}`, testo: `**${nome}**: i grafici non si caricano (prova con ${s.n}: ${e.message}).` });
    }
  }
  return problemi;
}

// ---------- Segnalazione su GitHub (solo dentro GitHub Actions) ----------
async function github(metodo, percorso, corpo) {
  const r = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}${percorso}`, {
    method: metodo,
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  if (!r.ok) throw new Error(`GitHub ${metodo} ${percorso}: ${r.status} ${await r.text()}`);
  return r.json();
}

async function segnala(problemi) {
  const chiavi = problemi.map((p) => p.chiave).sort().join(',');
  const aperta = (await github('GET', '/issues?state=open&per_page=100&creator=github-actions%5Bbot%5D')).find((i) => i.title === TITOLO);
  const quando = new Date().toLocaleString('it-IT', { timeZone: 'Europe/Rome', dateStyle: 'short', timeStyle: 'short' });
  const corpo = `Controllo del ${quando}:\n\n${problemi.map((p) => `- ${p.testo}`).join('\n')}\n\nQuesta segnalazione si chiude da sola quando torna tutto a posto. Per sistemare, incolla questo testo a Claude.\n\n<!-- ${chiavi} -->`;
  if (!problemi.length) {
    if (!aperta) return;
    await github('POST', `/issues/${aperta.number}/comments`, { body: `Tutto a posto (${quando}).` });
    await github('PATCH', `/issues/${aperta.number}`, { state: 'closed' });
  } else if (!aperta) {
    const chi = process.env.GITHUB_REPOSITORY_OWNER;
    await github('POST', '/issues', { title: TITOLO, body: `@${chi}\n\n${corpo}`, assignees: [chi] });
  } else if (!aperta.body.includes(`<!-- ${chiavi} -->`)) {
    // Problemi cambiati: un commento (che arriva per email). Se sono gli stessi di prima non si disturba.
    await github('PATCH', `/issues/${aperta.number}`, { body: corpo });
    await github('POST', `/issues/${aperta.number}/comments`, { body: corpo });
  }
}

async function main() {
  let problemi = await controlla();
  if (problemi.length && process.env.GITHUB_TOKEN) {
    // Seconda lettura dopo 10 minuti: un intoppo passeggero non deve mandare email.
    console.log('Problemi alla prima lettura, ricontrollo tra 10 minuti:', problemi.map((p) => p.testo));
    await new Promise((ok) => setTimeout(ok, 600000));
    const di_nuovo = new Set((await controlla()).map((p) => p.chiave));
    problemi = problemi.filter((p) => di_nuovo.has(p.chiave));
  }
  if (process.env.PROVA === 'true') problemi.push({ chiave: 'prova', testo: '**Prova**: questa è una segnalazione finta, per controllare che l\'email ti arrivi. Non c\'è niente di rotto per colpa sua.' });
  console.log(problemi.length ? problemi.map((p) => p.testo).join('\n') : 'Tutto a posto.');
  if (process.env.GITHUB_TOKEN) await segnala(problemi);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

// Data v telefonu (IndexedDB) a srovnání s Google tabulkou. Bez tabulky appka funguje taky, jen neví ceny.
import { noveId, dnesIso, kandidati } from './jadro.js';

let db;
export const polozky = new Map(); // id → { id, t, d }
export const kv = { nast: { predstih: 10 }, spojeni: null, ceny: {}, historie: {}, cenyKdy: 0, rev: 0, odeslano: {}, eany: {}, srovnano: 0, pozadi: 0, chybaCen: '', oznameni: false };
export const stav = { sync: 'klid', chyba: '' };
const posluchaci = new Set();
export const priZmene = (f) => posluchaci.add(f);
let ceka = 0;
export function ohlas() { if (!ceka) ceka = setTimeout(() => { ceka = 0; posluchaci.forEach((f) => f()); }, 0); }

const slib = (r) => new Promise((ok, ne) => { r.onsuccess = () => ok(r.result); r.onerror = () => ne(r.error); });
export async function otevri() {
  const r = indexedDB.open('suplementy', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('polozky', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
  db = await slib(r);
  const t = db.transaction(['polozky', 'kv']), k = t.objectStore('kv');
  const [vse, klice, hodnoty] = await Promise.all([slib(t.objectStore('polozky').getAll()), slib(k.getAllKeys()), slib(k.getAll())]);
  polozky.clear();
  vse.forEach((z) => polozky.set(z.id, z));
  klice.forEach((x, i) => { kv[x] = hodnoty[i]; });
}
const zapis = (sklad, fn) => new Promise((ok, ne) => { const t = db.transaction(sklad, 'readwrite'); fn(t.objectStore(sklad)); t.oncomplete = ok; t.onerror = t.onabort = () => ne(t.error); });
export async function uloz(...klice) { await zapis('kv', (s) => klice.forEach((k) => s.put(kv[k], k))); }

export const seznam = () => [...polozky.values()].filter((z) => !z.d.smazano).map((z) => ({ ...z.d, id: z.id })).sort((a, b) => a.nazev.localeCompare(b.nazev, 'cs'));
export const polozka = (id) => { const z = polozky.get(id); return z && !z.d.smazano ? { ...z.d, id } : null; };
export const podleEanu = (e) => seznam().find((p) => p.eany?.includes(e)) || null;
export async function ulozPolozku(p) {
  const { id = noveId(), ...d } = p, z = { id, t: Math.max(Date.now(), (polozky.get(id)?.t || 0) + 1), d };
  await zapis('polozky', (s) => s.put(z));
  polozky.set(id, z);
  navigator.storage?.persist?.().catch(() => {});
  ohlas(); srovnejBrzy();
  return id;
}

// ---- Katalog výrobků pro hledání bez signálu ----
let katalog;
export const nactiKatalog = () => (katalog ||= fetch('katalog.txt').then((r) => r.text()).then((t) => t.trim().split('\n')).catch((e) => { katalog = null; throw e; }));

// ---- Google tabulka ----
export async function volej(akce, data = {}, limit = 60000, spojeni = kv.spojeni) {
  if (!spojeni) throw new Error('Appka zatím není propojená s tabulkou.');
  const r = await fetch(spojeni.url, {
    method: 'POST', redirect: 'follow', signal: AbortSignal.timeout(limit),
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // bez předběžného dotazu, ten Apps Script neumí
    body: JSON.stringify({ akce, klic: spojeni.klic, ...data }),
  });
  let o;
  try { o = await r.json(); } catch { throw new Error('Google teď appku nepustil k tabulce.'); }
  if (o.chyba) throw new Error(o.chyba);
  return o;
}
async function hlidane() {
  const zive = seznam().filter((p) => p.slug && !p.pauza), kat = await nactiKatalog().catch(() => null);
  if (!kat) return undefined; // skript si nechá, co hlídal dosud
  const mam = [...new Set(zive.map((p) => p.slug))];
  return { mam, podobne: [...new Set(seznam().filter((p) => !p.pauza).flatMap((p) => kandidati(p, kat)))].filter((k) => !mam.includes(k)) };
}
let casovac, bezi = null;
const zkuseno = new Set();
export function srovnejBrzy(za = 1500) { if (kv.spojeni) { clearTimeout(casovac); casovac = setTimeout(srovnej, za); } }
export const srovnej = () => (bezi ||= srovnejTed().finally(() => { bezi = null; ohlas(); }));
async function srovnejTed() {
  if (!kv.spojeni) return;
  if (!navigator.onLine) { stav.sync = 'offline'; return; }
  stav.sync = 'bezi'; ohlas();
  try {
    const zmeny = [...polozky.values()].filter((z) => kv.odeslano[z.id] !== z.t);
    const o = await volej('sync', { od: kv.rev, zmeny, ceny: kv.cenyKdy, hlidat: await hlidane() });
    zmeny.forEach((z) => { kv.odeslano[z.id] = z.t; });
    const prijate = o.polozky.filter((z) => !(polozky.get(z.id)?.t >= z.t));
    prijate.forEach((z) => { polozky.set(z.id, z); kv.odeslano[z.id] = z.t; });
    if (prijate.length) await zapis('polozky', (s) => prijate.forEach((z) => s.put(z)));
    Object.assign(kv, { rev: o.rev, ceny: { ...kv.ceny, ...o.ceny }, cenyKdy: o.cenyKdy, historie: o.historie, pozadi: o.pozadi, chybaCen: o.chyba_cen, srovnano: Date.now() });
    await uloz('odeslano', 'rev', 'ceny', 'cenyKdy', 'historie', 'pozadi', 'chybaCen', 'srovnano');
    stav.sync = 'hotovo'; stav.chyba = '';
    if ([...polozky.values()].some((z) => kv.odeslano[z.id] !== z.t)) srovnejBrzy(300);
    // Co ještě cenu nemá, dostane ji hned a nečeká na hodinové spuštění. Každý výrobek jednou za otevření.
    const chybi = [...new Set(seznam().map((p) => p.slug))].filter((k) => k && !kv.ceny[k] && !zkuseno.has(k)).slice(0, 8);
    if (chybi.length) { chybi.forEach((k) => zkuseno.add(k)); zjistiCeny(chybi).then(() => srovnejBrzy(300)).catch(() => {}); }
  } catch (e) { stav.sync = navigator.onLine ? 'chyba' : 'offline'; stav.chyba = e.message; }
}
export async function propoj(url, klic) {
  const nove = { url, klic };
  await volej('sync', { od: 0 }, 60000, nove);
  Object.assign(kv, { spojeni: nove, rev: 0, cenyKdy: 0, odeslano: {} });
  await uloz('spojeni', 'rev', 'cenyKdy', 'odeslano');
  return srovnej();
}
export async function odpoj() { kv.spojeni = null; stav.sync = 'klid'; await uloz('spojeni'); ohlas(); }
// Ceny hned, na klepnutí.
export async function zjistiCeny(k) {
  const { ceny } = await volej('ceny', { k }, 90000);
  for (const [k, z] of Object.entries(ceny)) if (z.n) kv.ceny[k] = z;
  await uloz('ceny');
  ohlas();
  return ceny;
}

// ---- Čárový kód → název. Databázi Open Food Facts plní lidé, české suplementy v ní často nejsou. ----
export async function nazevZEanu(e) {
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${e}.json?fields=product_name,product_name_cs,brands,quantity,image_front_small_url`, { signal: AbortSignal.timeout(9000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('Databáze čárových kódů neodpovídá.');
  const p = (await r.json()).product, n = p && (p.product_name_cs || p.product_name);
  return n ? { nazev: `${p.brands && !n.toLowerCase().includes(p.brands.split(',')[0].toLowerCase()) ? `${p.brands.split(',')[0]} ` : ''}${n}`, obsah: p.quantity || '', img: p.image_front_small_url || '' } : null;
}

// ---- Záloha do souboru ----
export const zaloha = () => JSON.stringify({ appka: 'suplementy', kdy: dnesIso(), polozky: [...polozky.values()], nast: kv.nast });
export async function obnov(text) {
  let o; try { o = JSON.parse(text); } catch { o = null; }
  if (o?.appka !== 'suplementy' || !Array.isArray(o.polozky) || !o.polozky.every((z) => typeof z?.id === 'string' && z.t > 0 && typeof z.d?.nazev === 'string')) throw new Error('Tohle není záloha téhle appky.');
  const t = Date.now(), nove = o.polozky.map((z) => ({ id: z.id, t, d: z.d }));
  await zapis('polozky', (s) => nove.forEach((z) => s.put(z)));
  nove.forEach((z) => polozky.set(z.id, z));
  ohlas(); srovnejBrzy();
  return nove.filter((z) => !z.d.smazano).length;
}

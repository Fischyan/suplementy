// Výpočty bez obrazovky a bez sítě. Používá je appka, service worker i testy.

export const holy = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const cislo = (s) => { const n = parseFloat(String(s ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
export const noveId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---- Dny ----
const DEN = 864e5;
const naDen = (iso) => Date.UTC(+iso.slice(0, 4), iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DEN;
const zDne = (n) => new Date(n * DEN).toISOString().slice(0, 10);
export const dnesIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const posun = (iso, o) => zDne(naDen(iso) + o);
export const rozdil = (od, do_) => naDen(do_) - naDen(od);
export const denTydne = (iso) => (new Date(naDen(iso) * DEN).getUTCDay() + 6) % 7; // 0 = pondělí
export const DNY = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
const DNY_V = ['v pondělí', 'v úterý', 've středu', 've čtvrtek', 'v pátek', 'v sobotu', 'v neděli'];
export const datum = (iso, s = '') => `${+iso.slice(8, 10)}. ${+iso.slice(5, 7)}.${s && ` ${iso.slice(0, 4)}`}`;
export const kdy = (iso, dnes) => {
  const r = rozdil(dnes, iso);
  return r <= 0 ? 'dnes' : r === 1 ? 'zítra' : r < 14 ? `${DNY_V[denTydne(iso)]} ${datum(iso)}` : datum(iso, iso.slice(0, 4) !== dnes.slice(0, 4) ? 'rok' : '');
};
export const sklonuj = (n, a, b, c) => (n === 1 ? a : n >= 2 && n <= 4 ? b : c);
export const dni = (n) => `${n} ${sklonuj(n, 'den', 'dny', 'dní')}`;

// ---- Spotřeba ----
// Zásoba je zapsaná k ránu dne `od`. Od té doby se odečítá sama podle rozvrhu, kromě dnů, které člověk vynechal.
export const denniDavka = (p) => cislo(p.davka) * (cislo(p.krat) || 1);
export const bereSe = (p, iso) => !p.pauza && denniDavka(p) > 0 && (p.dny || []).includes(denTydne(iso)) && iso >= p.od;
export function zbyva(p, dnes) {
  let z = cislo(p.zasoba);
  const d = denniDavka(p);
  if (!p.pauza) for (let i = 0, n = rozdil(p.od, dnes); i < n && z > 0; i++) { const x = posun(p.od, i); if (bereSe(p, x) && !p.vynech?.[x]) z -= Math.min(z, d); }
  return Math.max(0, Math.round(z * 100) / 100);
}
// První den, na který už nezbude celá dávka. null = nebere se, nebo vydrží přes tři roky.
export function dojde(p, dnes) {
  const d = denniDavka(p);
  if (p.pauza || !d || !p.dny?.length) return null;
  let z = zbyva(p, dnes);
  for (let i = 0; i < 1100; i++) {
    const x = posun(dnes, i);
    if (!bereSe(p, x) || p.vynech?.[x]) continue;
    if (z + 1e-9 < d) return x;
    z -= d;
  }
  return null;
}
export const dnuDo = (p, dnes) => { const x = dojde(p, dnes); return x === null ? null : rozdil(dnes, x); };
// Nový výchozí bod: co zbývá dnes ráno se zapíše jako zásoba. Volá se před každou změnou dávkování nebo zásoby.
export function prepocti(p, dnes) {
  if (p.od > dnes) return { ...p };
  const vynech = Object.fromEntries(Object.entries(p.vynech || {}).filter(([d]) => d >= dnes));
  return { ...p, zasoba: zbyva(p, dnes), od: dnes, vynech };
}
export function dokup(p, dnes, kusu, cena) {
  const n = prepocti(p, dnes);
  n.zasoba = Math.round((n.zasoba + kusu * cislo(p.obsah)) * 100) / 100;
  n.objednano = '';
  if (cena) n.cena = cena;
  n.nakupy = [...(p.nakupy || []), { d: dnes, ks: kusu, c: cena || 0 }].slice(-60);
  return n;
}
export const mesicne = (p) => { const o = cislo(p.obsah), c = cislo(p.cena); return !p.pauza && o && c ? (denniDavka(p) * (p.dny?.length || 0) / 7 * 30.4 * c) / o : 0; };

// ---- Druhy: podle nich se hledají podobné výrobky ----
export const DRUHY = [ // klíč, název, skupina, výraz nad názvem bez diakritiky, obvyklá dávka v g a v kapslích
  ['jidlo', 'Proteinové jídlo', 'Ostatní', /tycink|(^|-)bar(s|-|$)|pancake|palacink|livan|pasta|testovin|chips|cookie|susenk|puding|pudding|kase(-|$)|granola|muesli|peanut|arasid|maslo|chleb|napoj|drink|shake(-|$)|smoothie|nutella|krem/, 1, 1],
  ['gainer', 'Gainer', 'Gainer', /gainer|(^|-)mass(-|$)|mega-mass|true-mass|carbo|sacharid|maltodextrin/, 60, 1],
  ['predtrenink', 'Předtréninkovka', 'Předtréninkovka', /pre-?workout|predtrenink|(^|-)pump|nitro|(^|-)c4-/, 10, 2],
  ['kreatin', 'Kreatin', 'Kreatin', /kreatin|creatin|kre-?alkalyn|creapure/, 5, 3],
  ['kasein', 'Noční protein', 'Protein', /kasein|casein|micelar/, 30, 1],
  ['veganprotein', 'Rostlinný protein', 'Protein', /vegan.*protein|protein.*vegan|(soy|soj|hrach|pea|rice|ryzov|konopn|hemp|plant|rostlin).*protein|protein.*(sojov|hrach|konopn|rostlin)/, 30, 1],
  ['syrovatka', 'Syrovátkový protein', 'Protein', /whey|syrovatk/, 30, 4],
  ['protein', 'Protein', 'Protein', /protein|isolat|izolat|(^|-)iso(-|$)/, 30, 4],
  ['omega369', 'Omega 3-6-9', 'Omega 3', /omega-?3-6-9/, 5, 2],
  ['krill', 'Krill olej', 'Omega 3', /krill/, 5, 2],
  ['omega3', 'Omega 3', 'Omega 3', /omega-?3|rybi-olej|fish-oil|tresc|cod-liver/, 5, 2],
  ['bcaa', 'BCAA', 'Aminokyseliny', /bcaa/, 10, 4],
  ['eaa', 'EAA', 'Aminokyseliny', /(^|-)eaa/, 10, 4],
  ['glutamin', 'Glutamin', 'Aminokyseliny', /glutamin/, 5, 4],
  ['citrulin', 'Citrulin', 'Aminokyseliny', /citrul/, 6, 4],
  ['arginin', 'Arginin', 'Aminokyseliny', /arginin|(^|-)aakg/, 5, 4],
  ['betaalanin', 'Beta-alanin', 'Aminokyseliny', /beta-alanin|carnosyn/, 3, 4],
  ['karnitin', 'Karnitin', 'Spalovače', /karnitin|carnitin/, 2, 2],
  ['kofein', 'Kofein', 'Stimulanty', /kofein|caffein/, 1, 1],
  ['zma', 'ZMA', 'Minerály', /(^|-)zma(-|$)/, 5, 3],
  ['ashwagandha', 'Ashwagandha', 'Ostatní', /ashwagand|ksm-?66/, 1, 1],
  ['elektrolyty', 'Elektrolyty', 'Minerály', /ele[kc]trolyt|iont|hydrat[ei]/, 10, 1],
  ['kolagen', 'Kolagen', 'Klouby', /kolagen|collagen/, 10, 3],
  ['klouby', 'Klouby', 'Klouby', /gluc?kosamin|glucosamin|chondroitin|(^|-)msm(-|$)|kloub|joint|flex/, 10, 3],
  ['multivitamin', 'Multivitamin', 'Vitamíny', /multi-?vit|vita-?min.*(complex|komplex)|daily-vita|(^|-)multi(-|$)/, 5, 1],
  ['horcik', 'Hořčík', 'Minerály', /horcik|magne[sz]/, 5, 2],
  ['zinek', 'Zinek', 'Minerály', /zinek|zinc|zinku/, 1, 1],
  ['vitamind', 'Vitamín D', 'Vitamíny', /vitami?n-?d|(^|-)d3|(^|-)d-3/, 1, 1],
  ['vitaminc', 'Vitamín C', 'Vitamíny', /vitami?n-?c(-|$)|ascorb|(^|-)c-1000/, 1, 1],
  ['vitaminb', 'Vitamín B', 'Vitamíny', /vitami?n-?b|b-komplex|b-complex|(^|-)b12|(^|-)b-12/, 1, 1],
  ['probiotika', 'Probiotika', 'Ostatní', /probioti|lactobac/, 1, 1],
  ['spalovac', 'Spalovač', 'Spalovače', /spalov|burner|thermo|fat-|(^|-)cla(-|$)|forskolin/, 5, 2],
];
const JINY = ['jine', 'Ostatní', 'Ostatní', /$^/, 5, 1];
export const druh = (nazev) => { const h = holy(nazev).replace(/myprotein|(the-)?protein-works/, ''); return (DRUHY.find((d) => d[3].test(h)) || JINY)[0]; };
export const infoDruhu = (k) => { const d = DRUHY.find((x) => x[0] === k) || JINY; return { k: d[0], nazev: d[1], skupina: d[2], davkaG: d[4], davkaKs: d[5] }; };
export const SKUPINY = ['Protein', 'Kreatin', 'Omega 3', 'Vitamíny', 'Minerály', 'Aminokyseliny', 'Předtréninkovka', 'Gainer', 'Spalovače', 'Stimulanty', 'Klouby', 'Ostatní'];
export const JEDNOTKY = { g: ['g', 'g', 'g'], ml: ['ml', 'ml', 'ml'], cps: ['kapsle', 'kapsle', 'kapslí'], ks: ['kus', 'kusy', 'kusů'] };
export const mnozstvi = (n, j) => `${String(Math.round(n * 10) / 10).replace('.', ',')} ${Number.isInteger(n) ? sklonuj(n, ...JEDNOTKY[j]) : JEDNOTKY[j][1]}`;

// Kolik je v balení, z názvu nebo z adresy: „2,5 kg“, „2-5-kg“, „12 x 150 ml“, „120 cps“. Miligramy jsou síla, ne obsah.
export function obsah(text) {
  const t = String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\u00a0/g, ' ').replace(/(^|[ ,(])([1-9]) (\d{3})(?= ?(?:g|ml)(?![a-z]))/g, '$1$2$3').replace(/(\d)-000-(g|ml)(?![a-z])/g, '$1000-$2');
  const kusy = /(?:pocet tablet|pocet kapsli)\D{0,3}(\d+)/.exec(t) || /(\d+)[ -]?(?:sumivych[ -])?(?:cps|kaps[a-z]*|kap|caps?[a-z]*|tbl|tab[a-z]*|tob[a-z]*|softgel[a-z]*|gelcaps?|pastil[a-z]*)(?![a-z])/.exec(t) || /(?:^|[ -])(?:tbl|cps|cap|caps)[ .-](\d+)/.exec(t);
  if (kusy && +kusy[1] > 1) return { n: +kusy[1], j: 'cps' };
  const v = /(?:(\d+)[ -]?x[ -]?)?(\d+)(?:([.,-])(\d{1,3}))?[ -]?(kg|g|ml|l)(?![a-z])/g;
  let nej = null;
  for (let m; (m = v.exec(t));) {
    const velka = m[5] === 'kg' || m[5] === 'l';
    let n = m[4] ? (m[3] !== '-' || (velka && +m[2] < 10) ? parseFloat(`${m[2]}.${m[4]}`) : +m[4]) : +m[2];
    if (velka) n *= 1000;
    n = Math.round(n * (+m[1] || 1) * 100) / 100;
    if (n > 0 && (!nej || n > nej.n)) nej = { n, j: m[5] === 'ml' || m[5] === 'l' ? 'ml' : 'g' };
  }
  if (nej) return nej;
  const ks = /(\d+)[ -]?(?:sacku|sacky|ks|davek|ampul[a-z]*)(?![a-z])/.exec(t);
  return ks ? { n: +ks[1], j: 'ks' } : null;
}

// ---- Naskenovaný kód ----
const soucet = (k) => { const c = [...k].map(Number), z = c.pop(); return (10 - c.reverse().reduce((s, x, i) => s + x * (i % 2 ? 1 : 3), 0) % 10) % 10 === z; };
export function ean(k) {
  k = String(k).replace(/\D/g, '');
  if (![8, 12, 13, 14].includes(k.length) || !soucet(k)) return '';
  return k.length === 8 ? k : k.replace(/^0+(?=\d{13}$)/, '').padStart(13, '0');
}
const PRAZDNA = /^(www|cz|sk|com|eu|qr|q|p|product|produkt|products|cs|en|html?|php|index|https?|utm.*|vyrobek)$/;
export function rozeberKod(text) {
  const t = String(text || '').trim(), e = /^\d+$/.test(t) ? ean(t) : '';
  if (e) return { ean: e };
  const g = /\/01\/(\d{14}|\d{13}|\d{12}|\d{8})(?=\D|$)/.exec(t) || /^(?:\]\w\d)?01(\d{14})/.exec(t);
  if (g && ean(g[1])) return { ean: ean(g[1]) };
  const z = zeZbozi(t);
  if (z) return { slug: z };
  if (/^https?:\/\//i.test(t)) {
    let u; try { u = new URL(t); } catch { return { hledej: '' }; }
    const cast = u.pathname.split('/').map((x) => holy(x.replace(/\.\w+$/, ''))).filter((x) => x && !PRAZDNA.test(x) && /[a-z]{3}/.test(x)).pop() || '';
    const web = holy(u.hostname.replace(/^www\./, '').split('.')[0]);
    return { hledej: (cast.includes(web) ? cast : `${web} ${cast}`).replace(/-/g, ' ').trim(), url: t };
  }
  return { hledej: t.slice(0, 80) };
}
// Adresa výrobku na Zboží.cz → „slug“ nebo „slug?varianta=…“.
export function zeZbozi(t) {
  const m = /zbozi\.cz\/vyrobek\/([a-z0-9-]+)\/?(?:\?[^\s#]*?varianta=([a-z0-9-]+))?/i.exec(t || '');
  return m ? m[1] + (m[2] ? `?varianta=${m[2]}` : '') : '';
}
export const adresaZbozi = (k) => { const [s, v] = k.split('?'); return `https://www.zbozi.cz/vyrobek/${s}/${v ? `?${v}` : ''}`; };

// ---- Katalog (názvy výrobků uložené v telefonu) ----
const MALE = /^(g|kg|mg|ml|l|cps|tbl|kapsli|tablet|x|a|s|pro|na)$/, VELKE = /^(bcaa|eaa|zma|cla|hmb|dha|epa|usn|bsn|msm|cfm|aakg|gaba|mct|d3|k2|b6|b12|c4)$/;
export const nazevZeSlugu = (s) => s.split('?')[0].replace(/(\d)-(\d{1,3})-(kg|l)\b/g, '$1,$2-$3').split('-').map((w) => (VELKE.test(w) ? w.toUpperCase() : MALE.test(w) ? w : w[0]?.toUpperCase() + w.slice(1))).join(' ');
// Obchody píšou totéž česky i anglicky.
const STEJNE = [['kreatin', 'creatin'], ['horcik', 'magne'], ['karnitin', 'carnitin'], ['kolagen', 'collagen'], ['syrovatk', 'whey'], ['zinek', 'zinc'], ['kofein', 'caffein'], ['kasein', 'casein'], ['ashwagand'], ['omega']];
export function hledejVKatalogu(katalog, dotaz, max = 40) {
  const slova = holy(dotaz).split('-').filter(Boolean).map((w) => (w.length > 4 ? w.replace(/(ovy|ove|em|y|u|a|e)$/, '') : w)).map((w) => STEJNE.find((x) => x.some((y) => w.startsWith(y))) || [w]);
  if (!slova.length) return [];
  const vys = [];
  for (const s of katalog) {
    let b = 0, trefy = 0;
    for (const w of slova) {
      const x = w.find((y) => s.includes(y)), i = x ? s.indexOf(x) : -1;
      if (i < 0) continue;
      trefy++; b += i === 0 ? 4 : s[i - 1] === '-' ? 3 : 1;
      const za = s[i + x.length]; if (za === undefined || za === '-') b += 1;
    }
    if (trefy === slova.length || (slova.length > 2 && trefy >= slova.length - 1)) vys.push([b + (trefy === slova.length ? 20 : 0) - s.length / 40, s]);
  }
  return vys.sort((a, b) => b[0] - a[0]).slice(0, max).map((x) => x[1]);
}
const ZNACKY = ['gymbeam', 'vilgain', 'nutrend', 'myprotein', 'amix', 'extrifit', 'scitec', 'optimum', 'reflex', 'prom-in', 'ostrovit', 'olimp', 'biotechusa', 'now-foods', 'mammut', 'swanson', 'weider', 'applied', 'maxxwin', 'aminostar', 'bodylab', 'nutristar', 'natios', 'brainmax', 'survival'];
// Kterých podobných výrobků se má skript ptát na cenu: od každé značky jeden, velikostí co nejblíž.
export function kandidati(p, katalog, max = 12) {
  if (!p.druh || p.druh === 'jine' || p.druh === 'jidlo' || !cislo(p.obsah)) return [];
  const nej = new Map(), vlastni = (p.slug || '').split('?')[0];
  for (const s of katalog) {
    const z = ZNACKY.findIndex((x) => s.startsWith(`${x}-`));
    if (z < 0 || s === vlastni || druh(s) !== p.druh) continue;
    const o = obsah(s);
    if (!o || o.j !== p.jednotka) continue;
    const r = o.n / p.obsah;
    if (r < 0.5 || r > 3) continue;
    const b = Math.abs(Math.log(r)) + s.length / 200 - (/monohydrat|creapure|100-whey|whey-protein|omega-3/.test(s) ? 0.3 : 0);
    if (!nej.has(z) || nej.get(z)[0] > b) nej.set(z, [b, s]);
  }
  return [...nej].sort((a, b) => a[0] - b[0]).slice(0, max).map((x) => x[1][1]);
}

// ---- Ceny ----
// Záznam ze skriptu: { n: název, c: nejnižší cena, o: [[obchod, cena, doprava, skladem]], v: [[varianta, název, cena]], p: [parametry], s: [[klíč, název, cena, [parametry], obrázek]], img, kdy }
export const cenaVyrobku = (p, ceny) => (p.slug && ceny[p.slug]?.c ? ceny[p.slug] : null);
const klicVarianty = (k, v) => `${k.split('?')[0]}?varianta=${v}`;
export function podobne(p, ceny, max = 5) {
  const moje = cenaVyrobku(p, ceny), n = cislo(p.obsah), kusova = (moje ? moje.c : cislo(p.cena)) / n;
  if (!n || !p.druh) return [];
  const vse = new Map();
  const pridej = (k, nazev, cena, param, img, jisty) => {
    if (!cena || k === p.slug) return;
    const o = obsah(nazev) || obsah((param || []).join(', '));
    if (!o || o.j !== p.jednotka || o.n < n * 0.4 || o.n > n * 4 || (!jisty && druh(nazev) !== p.druh)) return;
    const z = { k, nazev, cena, n: o.n, j: o.j, img, kusova: cena / o.n, sila: (param || []).map((x) => /s[ií]la\D*([\d,. \u00a0]+m?c?g)/.exec(x)?.[1]).find(Boolean) || '', vlastni: !!jisty };
    if (!vse.has(k) || vse.get(k).cena > cena) vse.set(k, z);
  };
  for (const [k, z] of Object.entries(ceny)) {
    const stejny = !!p.slug && k.split('?')[0] === p.slug.split('?')[0];
    if (z.v?.length) for (const [v, nv, cv] of z.v) pridej(klicVarianty(k, v), obsah(nv) ? `${z.n.replace(/\s\d[\d,.]*\s?(g|kg|cps|tbl)\.?$/, '')} ${nv}` : `${z.n}, ${nv}`, cv, z.p?.filter((x) => !obsah(x)), z.img, stejny);
    else pridej(k, z.n, z.c, z.p, z.img, stejny);
    for (const [ks, ns, cs, ps, is] of z.s || []) pridej(ks, ns, cs, ps, is, false);
  }
  // Příchutě stejného výrobku se drží jen jednou, tou nejlevnější.
  const podle = new Map();
  for (const z of [...vse.values()].sort((a, b) => a.kusova - b.kusova)) { const kl = `${z.k.split('?')[0]}|${z.n}`; if (!podle.has(kl)) podle.set(kl, z); }
  return [...podle.values()].filter((z) => z.k.split('?')[0] !== p.slug?.split('?')[0] || z.n !== n || z.kusova < kusova).slice(0, max).map((z) => ({ ...z, usetri: kusova ? 1 - z.kusova / kusova : 0 }));
}
export const zaJednotku = (cena, n, j) => (j === 'g' || j === 'ml' ? `${Math.round(cena / n * 1000)} Kč/${j === 'g' ? 'kg' : 'l'}` : `${(cena / n).toFixed(2).replace('.', ',')} Kč/${j === 'cps' ? 'kapsle' : 'kus'}`);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
// Sleva = aspoň o desetinu pod obvyklou cenou z historie. Bez týdne historie se nic netvrdí.
export function sleva(p, ceny, historie) {
  const c = cenaVyrobku(p, ceny), h = historie[p.slug] || [];
  if (!c || h.length < 7) return null;
  const obvykle = median(h.map((x) => x[1]));
  return c.c <= obvykle * 0.9 ? { ted: c.c, obvykle } : null;
}

// ---- Co hlásit ----
export const PREDSTIH = 10;
export function kDokoupeni(polozky, dnes, predstih = PREDSTIH) {
  return polozky.map((p) => ({ p, dnu: dnuDo(p, dnes) })).filter((x) => x.dnu !== null && x.dnu <= predstih).sort((a, b) => a.dnu - b.dnu);
}
export function upozorneni(polozky, ceny, historie, dnes, predstih = PREDSTIH) {
  const ven = [];
  for (const { p, dnu } of kDokoupeni(polozky, dnes, predstih)) {
    if (p.objednano) continue;
    const c = cenaVyrobku(p, ceny), l = podobne(p, ceny, 1).find((x) => x.usetri >= 0.05);
    const radky = [];
    if (c) radky.push(`Stejný stojí ${c.c} Kč${c.o?.[0] ? ` (${c.o[0][0]})` : ''}.`);
    if (l) radky.push(`Levněji vyjde ${l.nazev} za ${l.cena} Kč, o ${Math.round(l.usetri * 100)} % na ${p.jednotka === 'cps' ? 'kapsli' : p.jednotka === 'ks' ? 'kus' : p.jednotka === 'g' ? 'gram' : 'mililitr'}.`);
    ven.push({ klic: `${dnu <= 2 ? 'k' : 'd'}:${p.id}:${p.od}`, titulek: dnu <= 0 ? `Došel ti ${p.nazev}` : `${p.nazev}: zbývá na ${dni(dnu)}`, text: radky.join('\n') || 'Je čas dokoupit.', kam: `#/s/${p.id}` });
  }
  for (const p of polozky) {
    const s = !p.pauza && !p.objednano && sleva(p, ceny, historie);
    if (s) ven.push({ klic: `s:${p.id}:${s.ted}`, titulek: `${p.nazev} zlevnil na ${s.ted} Kč`, text: `Obvykle stojí ${s.obvykle} Kč.`, kam: `#/s/${p.id}` });
  }
  return ven;
}

import * as J from './jadro.js';
import * as D from './data.js';
import * as S from './sken.js';

const $ = (s, k = document) => k.querySelector(s);
const e = (t) => String(t ?? '').replace(/[&<>"']/g, (z) => `&#${z.charCodeAt(0)};`);
// Tečka za datem se nezdvojuje a číslo se neutrhne od jednotky.
const veta = (t) => t.replace(/\.?$/, '.');
const nz = (t) => e(t).replace(/(\d) (g|kg|ml|l|mg|cps|tbl|kapslí|ks)(?![a-zá-ž])/gi, '$1\u00a0$2');
const ik = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  dnes: ik('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  zasoby: ik('<path d="M7 3h10v4H7zM6 7h12v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2zM6 12h12"/>'),
  sken: ik('<path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M7 8v8M10.5 8v8M14 8v8M17 8v8"/>'),
  koupit: ik('<path d="M3 4h2.5l2.3 11h10.4L20.500 7.500H6.200M9 20h.01M17 20h.01"/>'),
  nast: ik('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  zpet: ik('<path d="M15 5l-7 7 7 7"/>'), zavrit: ik('<path d="M6 6l12 12M18 6L6 18"/>'), dal: ik('<path d="M9 5l7 7-7 7"/>'),
  lupa: ik('<circle cx="11" cy="11" r="6.500"/><path d="M16 16l5 5"/>'), svetlo: ik('<path d="M13 3L6 13h5l-1 8 8-11h-5.500z"/>'),
  plus: ik('<path d="M12 5v14M5 12h14"/>'), minus: ik('<path d="M5 12h14"/>'), foto: ik('<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.300"/>'),
  ven: ik('<path d="M9 6h9v9M18 6L7 17"/>'),
};
const dnes = () => J.dnesIso();
const kc = (n) => `${Math.round(n).toLocaleString('cs-CZ')} Kč`;
const jdi = (h) => { if (location.hash === h) kresli(); else location.hash = h; };

let toastCas;
function toast(text, akce, fn) {
  const t = $('#toast');
  t.innerHTML = `<span>${e(text)}</span>${akce ? `<button type="button">${e(akce)}</button>` : ''}`;
  if (fn) $('button', t).onclick = () => { t.className = ''; fn(); };
  t.className = 'je'; clearTimeout(toastCas); toastCas = setTimeout(() => { t.className = ''; }, akce ? 7000 : 3500);
}

// ---- Nádoba: ukazuje, kolik zbývá. Prášek v dóze, kapsle v lahvičce, tekutina v lahvi. ----
let cisloNadoby = 0;
const TVARY = {
  g: ['M14 26h72v78a10 10 0 0 1-10 10H24a10 10 0 0 1-10-10z', 'M10 8h80v14H10z', 26, 114],
  cps: ['M22 40q0-10 10-12h36q10 2 10 12v64a10 10 0 0 1-10 10H32a10 10 0 0 1-10-10z', 'M28 6h44v18H28z', 28, 114],
  ml: ['M40 26v10q-14 6-14 20v48a10 10 0 0 0 10 10h28a10 10 0 0 0 10-10V56q0-14-14-20V26z', 'M38 8h24v14H38z', 36, 114],
};
function nadoba(jednotka, podil, uroven) {
  const [telo, vicko, y0, y1] = TVARY[jednotka] || TVARY.g, id = `n${cisloNadoby++}`, y = y1 - (y1 - y0) * Math.max(0, Math.min(1, podil));
  return `<svg class="nadoba ${uroven}" viewBox="0 0 100 120" aria-hidden="true"><clipPath id="${id}"><path d="${telo}"/></clipPath><path class="telo" d="${telo}"/><g clip-path="url(#${id})">${podil > 0 ? `<path class="napln" d="M0 ${y}q12-5 25 0t25 0t25 0t25 0V120H0z"/>` : ''}<path class="stin" d="M72 0h40v120H72z"/></g><path class="vicko" d="${vicko}"/></svg>`;
}
const uroven = (p, dnu) => (p.pauza || dnu === null ? 'klid' : dnu <= 2 ? 'zle' : dnu <= D.kv.nast.predstih ? 'pozor' : 'ok');
const podil = (p, z) => { const o = J.cislo(p.obsah); return o ? (z > o ? 1 : z / o) : 0; };
const obrazek = (p) => p.foto || p.img || '';
function vizual(p, z, dnu, trida = '') {
  const u = uroven(p, dnu), o = obrazek(p);
  return o ? `<span class="snimek ${u} ${trida}"><img src="${e(o)}" alt="" loading="lazy" decoding="async"><i style="height:${Math.round(podil(p, z) * 100)}%"></i></span>` : `<span class="snimek kresba ${trida}">${nadoba(p.jednotka, podil(p, z), u)}</span>`;
}
const infoP = (p) => { const z = J.zbyva(p, dnes()), dnu = J.dnuDo(p, dnes()); return { z, dnu, u: uroven(p, dnu) }; };
const vydrzi = (p, dnu) => (p.pauza ? 'pozastaveno' : dnu === null ? 'vydrží přes tři roky' : dnu <= 0 ? 'došlo' : `ještě ${J.dni(dnu)}`);
const davkaText = (p) => `${J.mnozstvi(J.cislo(p.davka), p.jednotka)}${J.cislo(p.krat) > 1 ? `, ${p.krat}× denně` : ''}`;
const dnyText = (p) => (p.dny.length === 7 ? 'každý den' : p.dny.map((d) => J.DNY[d]).join(', '));

const prazdno = (nadpis, text) => `<section class="prazdno">${nadoba('g', 0.62, 'ok')}<h2>${nadpis}</h2><p>${text}</p><a class="tlac hlavni" href="#/sken">${I.sken}Naskenovat</a><a class="tlac" href="#/pridat">${I.lupa}Najít podle názvu</a></section>`;

// ---- Instalace do telefonu ----
let instalace = null; // nabídka prohlížeče, přijde jen když appka ještě nainstalovaná není
const nainstalovana = () => matchMedia('(display-mode: standalone)').matches;
const strInstalace = () => (nainstalovana() ? '' : `<section class="instalace"><h2>Appka v telefonu</h2>${instalace ? '<p>Dostane vlastní ikonu, otevírá se na celou obrazovku a funguje bez signálu.</p><button type="button" class="tlac hlavni" data-akce="instalovat">Nainstalovat</button>' : '<p>V Chromu otevři nabídku ⋮ a vyber Přidat na plochu, pak Nainstalovat.</p>'}</section>`);
addEventListener('beforeinstallprompt', (u) => { u.preventDefault(); instalace = u; D.ohlas(); });
addEventListener('appinstalled', () => { instalace = null; toast('Nainstalováno, ikonu najdeš na ploše.'); D.ohlas(); });

// ---- Obrazovky ----
const strany = {
  dnes() {
    const d = dnes(), vse = D.seznam(), den = new Date().toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long' });
    const h = `<header class="vrch"><h1>Dnes</h1><p>${den}</p></header>`;
    if (!vse.length) return h + prazdno('Začni prvním suplementem', 'Naskenuj kód na obalu, zapiš, kolik ho denně bereš, a appka si pohlídá, kdy dojde.') + (instalace ? strInstalace() : '');
    const rada = vse.map((p) => ({ p, ...infoP(p) })).filter((x) => x.dnu !== null).sort((a, b) => a.dnu - b.dnu), prvni = rada[0];
    const beru = vse.filter((p) => J.bereSe(p, d));
    let hero = '';
    if (prvni) {
      const { p, z, dnu } = prvni, zle = dnu <= D.kv.nast.predstih;
      hero = `<a class="hero ${uroven(p, dnu)}" href="#/${zle ? 'koupit' : `s/${p.id}`}"><div><p>${p.objednano ? 'Na cestě' : zle ? 'Je čas dokoupit' : 'Jako první dojde'}</p><strong>${dnu <= 0 ? 'Došlo' : J.dni(dnu)}</strong><p><b>${nz(p.nazev)}</b><br>${dnu <= 0 ? 'Už nezbývá na celou dávku.' : veta(`Dojde ${J.kdy(J.dojde(p, d), d)}`)}</p></div>${nadoba(p.jednotka, podil(p, z), uroven(p, dnu))}</a>`;
    }
    return `${h}${hero}<section><h2>Dnešní dávky</h2>${beru.length ? `<ul class="rady">${beru.map((p) => {
      const i = infoP(p), v = !!p.vynech?.[d], dosel = i.dnu === 0 && !v;
      return `<li class="${v ? 'vynechano' : ''}"><a href="#/s/${p.id}">${vizual(p, i.z, i.dnu)}<span class="popis"><b>${nz(p.nazev)}</b><small>${dosel ? 'došlo, není co vzít' : davkaText(p)}</small></span></a><button type="button" class="vzato" data-akce="vynech" data-id="${p.id}" aria-pressed="${!v}" aria-label="${e(p.nazev)}: ${v ? 'vynecháno' : 'beru'}">${v ? I.zavrit : I.dnes}</button></li>`;
    }).join('')}</ul><p class="drobne">Zásoba se odečítá sama. Když něco dnes vynecháš, klepni na fajfku.</p>` : '<p class="drobne">Na dnešek nemáš naplánované nic.</p>'}</section>${instalace ? strInstalace() : ''}`;
  },

  zasoby() {
    const vse = D.seznam();
    const h = `<header class="vrch"><h1>Zásoby</h1><a class="kulate" href="#/pridat" aria-label="Přidat suplement">${I.plus}</a></header>`;
    if (!vse.length) return h + prazdno('Zatím tu nic není', 'Všechno, co naskenuješ, najdeš tady i bez signálu.');
    const mes = vse.reduce((s, p) => s + J.mesicne(p), 0), rada = vse.map((p) => ({ p, i: infoP(p) })).sort((a, b) => (a.i.dnu ?? 1e4) - (b.i.dnu ?? 1e4));
    return `${h}${mes ? `<p class="souhrn">Měsíčně tě to vyjde na <b>${kc(mes)}</b></p>` : ''}<div class="mriz">${rada.map(({ p, i }) => `<a class="kus ${i.u}" href="#/s/${p.id}">${vizual(p, i.z, i.dnu, 'velky')}<b>${nz(p.nazev)}</b><small>${vydrzi(p, i.dnu)}</small></a>`).join('')}</div>`;
  },

  s(id) {
    const p = D.polozka(id);
    if (!p) return `<header class="vrch"><h1>Nenalezeno</h1></header><p class="drobne"><a href="#/zasoby">Zpátky na zásoby</a></p>`;
    const { z, dnu, u } = infoP(p), d = dnes(), dd = J.denniDavka(p), c = J.cenaVyrobku(p, D.kv.ceny), kon = J.dojde(p, d);
    const pod = J.podobne(p, D.kv.ceny), sl = J.sleva(p, D.kv.ceny, D.kv.historie), hist = D.kv.historie[p.slug] || [], naDavku = J.cislo(p.obsah) && (c?.c || J.cislo(p.cena)) ? (c?.c || J.cislo(p.cena)) / J.cislo(p.obsah) * dd : 0;
    return `<header class="vrch uzky"><button type="button" class="kulate" data-akce="zpet" aria-label="Zpět">${I.zpet}</button><a class="odkaz" href="#/upravit/${id}">Upravit</a></header>
    <section class="detail ${u}">${vizual(p, z, dnu, 'obri')}<div><h1>${nz(p.nazev)}</h1><strong>${p.pauza ? 'Pauza' : dnu === null ? '3 roky+' : dnu <= 0 ? 'Došlo' : J.dni(dnu)}</strong><p>${kon && dnu > 0 ? `${veta(`Dojde ${J.kdy(kon, d)}`)}<br>` : ''}Zbývá ${J.mnozstvi(z, p.jednotka)}${dd && p.dny.length < 7 ? `, na ${J.dni(Math.floor(z / dd))} s dávkou` : ''}.</p></div></section>
    ${p.objednano ? `<p class="souhrn">Objednáno ${J.datum(p.objednano)} Až dorazí, klepni na Přidat balení.</p>` : ''}
    <div class="tlacitka"><button type="button" class="tlac hlavni" data-akce="dokoupil" data-id="${id}">${I.plus}Přidat balení</button><button type="button" class="tlac" data-akce="zasoba" data-id="${id}">Opravit zásobu</button>${p.objednano ? `<button type="button" class="tlac" data-akce="neobjednano" data-id="${id}">Zrušit objednáno</button>` : `<button type="button" class="tlac" data-akce="objednano" data-id="${id}">Objednal jsem</button>`}</div>
    <section><h2>Spotřeba</h2><dl><div><dt>Dávka</dt><dd>${davkaText(p)}</dd></div><div><dt>Kdy</dt><dd>${dnyText(p)}</dd></div><div><dt>Balení</dt><dd>${J.mnozstvi(J.cislo(p.obsah), p.jednotka)}</dd></div>${naDavku ? `<div><dt>Jeden den vyjde na</dt><dd>${naDavku.toFixed(2).replace('.', ',')} Kč</dd></div>` : ''}</dl><div class="tlacitka"><button type="button" class="tlac" data-akce="navic" data-id="${id}">Vzal jsem dávku navíc</button><button type="button" class="tlac" data-akce="pauza" data-id="${id}">${p.pauza ? 'Zase beru' : 'Dát pauzu'}</button></div></section>
    <section><h2>Kde koupit stejný</h2>${!p.slug ? `<p class="drobne">Appka zatím neví, který výrobek na Zboží.cz to je, takže nezná cenu.</p><a class="tlac" href="#/priradit/${id}">${I.lupa}Vybrat výrobek</a>`
      : c ? `${sl ? `<p class="sleva">Teď ve slevě: ${kc(sl.ted)}, obvykle ${kc(sl.obvykle)}.</p>` : ''}<ul class="ceny">${c.o.slice(0, 4).map(([o, x, dop, skl], i) => `<li><span><b>${e(o)}</b><small>${skl ? 'skladem' : 'na objednání'}${dop === null || dop === undefined ? '' : dop ? `, doprava od ${kc(dop)}` : ', doprava zdarma'}</small></span><strong class="${i ? '' : 'nej'}">${kc(x)}</strong></li>`).join('') || `<li><span><b>Od</b></span><strong class="nej">${kc(c.c)}</strong></li>`}</ul>${graf(hist)}<p class="drobne">Cena z ${new Date(c.kdy).toLocaleDateString('cs-CZ')}. <a href="${e(J.adresaZbozi(p.slug))}" target="_blank" rel="noopener">Otevřít na Zboží.cz${I.ven}</a></p>`
        : `<p class="drobne">${D.kv.spojeni ? 'Cena se ještě nestáhla.' : 'Ceny se stahují přes tvoji Google tabulku, ta zatím není propojená.'} <a href="${e(J.adresaZbozi(p.slug))}" target="_blank" rel="noopener">Otevřít na Zboží.cz${I.ven}</a></p>`}</section>
    <section><h2>Podobné výrobky</h2>${pod.length ? `<ul class="ceny">${pod.map((x) => radkaPodobne(x)).join('')}</ul><p class="drobne">Srovnává se cena za ${p.jednotka === 'cps' ? 'kapsli' : p.jednotka === 'ks' ? 'kus' : p.jednotka === 'g' ? 'kilo' : 'litr'}. Složení a sílu si před nákupem zkontroluj.</p>` : '<p class="drobne">Zatím tu není s čím srovnávat.</p>'}${D.kv.spojeni && p.druh !== 'jine' ? `<button type="button" class="tlac" data-akce="hledej-levnejsi" data-id="${id}" ${hledam.has(id) ? 'disabled' : ''}>${hledam.has(id) ? 'Zjišťuju ceny…' : 'Zjistit ceny teď'}</button>` : ''}</section>
    ${p.nakupy?.length ? `<section><h2>Nákupy</h2><dl>${[...p.nakupy].reverse().slice(0, 6).map((n) => `<div><dt>${J.datum(n.d, 'rok')}</dt><dd>${n.ks} ks${n.c ? ` po ${kc(n.c)}` : ''}</dd></div>`).join('')}</dl></section>` : ''}
    <button type="button" class="smazat" data-akce="smazat" data-id="${id}">Odebrat ze zásob</button>`;
  },

  koupit() {
    const d = dnes(), vse = D.seznam(), h = '<header class="vrch"><h1>Koupit</h1></header>';
    if (!vse.length) return h + prazdno('Není co hlídat', 'Přidej, co máš doma, a tady uvidíš, kdy a kde to dokoupit nejlevněji.');
    const ted = J.kDokoupeni(vse, d, D.kv.nast.predstih), ids = new Set(ted.map((x) => x.p.id));
    const slevy = vse.filter((p) => !ids.has(p.id)).map((p) => ({ p, s: J.sleva(p, D.kv.ceny, D.kv.historie) })).filter((x) => x.s);
    const potom = vse.filter((p) => !ids.has(p.id)).map((p) => ({ p, x: J.dojde(p, d) })).filter((x) => x.x).sort((a, b) => (a.x < b.x ? -1 : 1));
    return `${h}${ted.length ? ted.map(({ p, dnu }) => {
      const c = J.cenaVyrobku(p, D.kv.ceny), l = J.podobne(p, D.kv.ceny, 1).find((x) => x.usetri >= 0.03);
      return `<article class="nakup ${uroven(p, dnu)}"><a href="#/s/${p.id}">${vizual(p, J.zbyva(p, d), dnu)}<span class="popis"><b>${nz(p.nazev)}</b><small>${p.objednano ? `objednáno ${J.datum(p.objednano)}` : dnu <= 0 ? 'došlo' : `dojde ${J.kdy(J.posun(d, dnu), d)}`}</small></span></a>
      <ul class="ceny">${c ? `<li><a href="${e(J.adresaZbozi(p.slug))}" target="_blank" rel="noopener"><span><b>Stejný</b><small>${e(c.o[0]?.[0] || 'Zboží.cz')}</small></span><strong>${kc(c.c)}</strong></a></li>` : `<li><span><b>Stejný</b><small>${p.cena ? 'naposledy' : p.slug ? 'cena se ještě nestáhla' : 'výrobek není přiřazený'}</small></span><strong>${p.cena ? kc(p.cena) : '?'}</strong></li>`}${l ? radkaPodobne(l) : ''}</ul>
      <div class="tlacitka"><button type="button" class="tlac hlavni" data-akce="dokoupil" data-id="${p.id}">Mám doma</button>${p.objednano ? '' : `<button type="button" class="tlac" data-akce="objednano" data-id="${p.id}">Objednal jsem</button>`}</div></article>`;
    }).join('') : `<p class="souhrn">Teď není potřeba nic kupovat. Ozve se to ${J.dni(D.kv.nast.predstih)} předem.</p>`}
    ${slevy.length ? `<section><h2>Zlevnilo</h2><ul class="ceny">${slevy.map(({ p, s }) => `<li><a href="#/s/${p.id}"><span><b>${nz(p.nazev)}</b><small>obvykle ${kc(s.obvykle)}</small></span><strong class="nej">${kc(s.ted)}</strong></a></li>`).join('')}</ul></section>` : ''}
    ${potom.length ? `<section><h2>Další na řadě</h2><ul class="ceny">${potom.map(({ p, x }) => `<li><a href="#/s/${p.id}"><span><b>${nz(p.nazev)}</b></span><strong class="klidne">${J.kdy(x, d)}</strong></a></li>`).join('')}</ul></section>` : ''}`;
  },

  pridat(ean) { return strHledani(ean ? `Kód ${e(ean)} zatím neznám. Najdi výrobek a příště ho poznám.` : ''); },
  priradit() { return strHledani('Vyber výrobek, jehož ceny se mají hlídat.'); },
  novy() { return navrh ? strForm() : (setTimeout(() => jdi('#/pridat')), ''); },
  upravit(id) {
    const p = D.polozka(id);
    if (!p) return strany.s(id);
    if (navrh?.id !== id) navrh = { ...J.prepocti(p, dnes()) };
    return strForm();
  },

  nastaveni() {
    const { nast, spojeni, srovnano, pozadi, chybaCen } = D.kv, cas = (t) => new Date(t).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: 'numeric', minute: '2-digit' });
    return `<header class="vrch"><h1>Nastavení</h1></header>${strInstalace()}
    <section><h2>Upozornění</h2><div class="pole radek"><span>Kolik dní předem dokoupit</span>${krokovac('predstih', nast.predstih, 1, 60)}</div>
    ${umiOznameni() ? `<button type="button" class="tlac ${D.kv.oznameni ? '' : 'hlavni'}" data-akce="oznameni">${D.kv.oznameni ? 'Vypnout oznámení' : 'Zapnout oznámení v telefonu'}</button><p class="drobne">${D.kv.oznameni ? 'Telefon se párkrát denně podívá, co dochází a co zlevnilo. Kdy přesně, rozhoduje Android.' : 'Appku si napřed přidej na plochu, jinak Android oznámení na pozadí nepovolí.'}</p>` : '<p class="drobne">Oznámení umí appka na Androidu v Chromu, když je přidaná na ploše.</p>'}</section>
    <section><h2>Ceny a záloha v Google tabulce</h2>${spojeni ? `<p class="drobne">${D.stav.sync === 'chyba' ? `Srovnání se nepovedlo: ${e(D.stav.chyba)}` : srovnano ? `Naposledy srovnáno ${cas(srovnano)}.` : 'Ještě nesrovnáno.'} ${pozadi ? `Ceny se naposledy kontrolovaly ${cas(pozadi)}.` : 'Hlídání cen na pozadí ještě neběželo.'} ${chybaCen ? e(chybaCen) : ''}</p><div class="tlacitka"><button type="button" class="tlac hlavni" data-akce="srovnej">Srovnat teď</button><button type="button" class="tlac" data-akce="odpoj">Odpojit</button></div>` : `<p class="drobne">Bez tabulky appka počítá zásoby a spotřebu, ale nezná ceny. Vlož odkaz, který ukáže nabídka Suplementy v tabulce.</p><form data-form="spojit" class="vlozit"><input id="odkaz" name="odkaz" autocomplete="off" placeholder="Odkaz z tabulky" aria-label="Odkaz z tabulky"><button class="tlac hlavni">Propojit</button></form>`}</section>
    <section><h2>Záloha do souboru</h2><div class="tlacitka"><button type="button" class="tlac" data-akce="zaloha">Uložit zálohu</button><label class="tlac">Obnovit ze zálohy<input type="file" accept=".json,application/json" data-soubor="obnov" hidden></label></div></section>
    <p class="drobne">Ceny a katalog pocházejí ze Zboží.cz, názvy podle čárových kódů z Open Food Facts.</p>`;
  },
};
const radkaPodobne = (x) => `<li><a href="${e(J.adresaZbozi(x.k))}" target="_blank" rel="noopener"><span><b>${nz(x.nazev)}</b><small>${J.zaJednotku(x.cena, x.n, x.j)}${x.sila ? `, síla ${e(x.sila)}` : ''}${x.usetri >= 0.01 ? `, o ${Math.round(x.usetri * 100)} % levnější` : x.usetri <= -0.01 ? `, o ${Math.round(-x.usetri * 100)} % dražší` : ''}</small></span><strong class="${x.usetri >= 0.03 ? 'nej' : ''}">${kc(x.cena)}</strong></a></li>`;
function graf(h) {
  if (h.length < 3) return '';
  const c = h.map((x) => x[1]), min = Math.min(...c), max = Math.max(...c), dny = J.rozdil(h[0][0], h.at(-1)[0]) || 1, r = max - min || 1;
  return `<figure><svg class="graf" viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true"><path d="${h.map(([d, x], i) => `${i ? 'L' : 'M'}${(J.rozdil(h[0][0], d) / dny * 300).toFixed(1)} ${(54 - (x - min) / r * 48).toFixed(1)}`).join('')}"/></svg><figcaption>${min === max ? `Od ${J.datum(h[0][0])} se cena nehnula.` : `Od ${J.datum(h[0][0])} mezi ${kc(min)} a ${kc(max)}.`}</figcaption></figure>`;
}
const krokovac = (n, h, min, max) => `<span class="krok" data-min="${min}" data-max="${max}"><button type="button" data-krok="-1" aria-label="Méně">${I.minus}</button><input name="${n}" id="f-${n}" value="${e(h)}" inputmode="numeric" aria-label="${n === 'predstih' ? 'Dní předem' : 'Počet'}"><button type="button" data-krok="1" aria-label="Více">${I.plus}</button></span>`;

// ---- Hledání v katalogu ----
let dotaz = '', nalezene = [], hledam = new Set();
const strHledani = (uvod) => `<header class="vrch uzky"><button type="button" class="kulate" data-akce="zpet" aria-label="Zpět">${I.zpet}</button></header><div class="hledani"><h1>Najít výrobek</h1>${uvod ? `<p>${uvod}</p>` : ''}<input id="hledej" type="search" autocomplete="off" enterkeyhint="search" placeholder="Třeba gymbeam true whey" value="${e(dotaz)}" aria-label="Název výrobku"></div><div id="vysledky">${strVysledky()}</div>`;
function strVysledky() {
  const rucne = location.hash.startsWith('#/priradit') ? '' : `<button type="button" class="tlac" data-akce="rucne">Zapsat ručně${dotaz && !J.zeZbozi(dotaz) ? ` „${e(dotaz)}“` : ''}</button>`;
  if (!dotaz.trim()) return `<p class="drobne">Hledá se ve 12 tisících suplementech uložených v telefonu, funguje to i bez signálu. Můžeš sem vložit i odkaz ze Zboží.cz.</p>${rucne}`;
  return `<ul class="rady">${nalezene.map((s) => { const o = J.obsah(s); return `<li><button type="button" class="vyber" data-akce="vyber" data-slug="${e(s)}">${nadoba(o?.j === 'ks' ? 'g' : o?.j || 'g', 0.75, 'ok')}<span class="popis"><b>${nz(D.kv.ceny[s]?.n || J.nazevZeSlugu(s))}</b><small>${J.infoDruhu(J.druh(s)).nazev}${D.kv.ceny[s]?.c ? `, od ${kc(D.kv.ceny[s].c)}` : ''}</small></span></button></li>`; }).join('')}</ul>${nalezene.length ? '' : '<p class="drobne">Nic takového v katalogu není. Zkus kratší název, nebo ho zapiš ručně.</p>'}<p class="drobne">Není to ono? <a href="https://www.zbozi.cz/hledej/?q=${encodeURIComponent(dotaz)}" target="_blank" rel="noopener">Hledat na Zboží.cz${I.ven}</a> a výrobek pak nasdílej do téhle appky.</p>${rucne}`;
}
async function hledej(q) {
  dotaz = q;
  const z = J.zeZbozi(q);
  nalezene = z ? [z] : J.hledejVKatalogu(await D.nactiKatalog().catch(() => []), q);
  const v = $('#vysledky'); if (v && dotaz === q) v.innerHTML = strVysledky();
}

// ---- Nový suplement a úpravy ----
let navrh = null, zeSkenu = {}; // zeSkenu: { ean, img } kód čekající na přiřazení
function novyNavrh(z = {}) {
  const o = J.obsah(z.obsahText || '') || J.obsah(z.nazev) || J.obsah(z.slug), dr = z.druh || J.druh(z.nazev || z.slug), i = J.infoDruhu(dr), j = o?.j || 'g';
  navrh = { nazev: z.nazev || '', slug: z.slug || '', druh: dr, obsah: o?.n || '', jednotka: j, davka: j === 'cps' || j === 'ks' ? i.davkaKs : i.davkaG, krat: 1, dny: [0, 1, 2, 3, 4, 5, 6], cena: '', img: z.img || zeSkenu.img || '', foto: '', eany: zeSkenu.ean ? [zeSkenu.ean] : [], plne: 0, nacate: 100 };
}
function strForm() {
  const n = navrh, novy = !n.id, c = n.slug ? D.kv.ceny[n.slug] : null, var_ = c?.v?.length > 1 ? c.v : D.kv.ceny[n.slug?.split('?')[0]]?.v || [], vyb = n.slug?.split('?varianta=')[1] || J.holy(c?.vn);
  const jed = (v, t) => `<option value="${v}" ${n.jednotka === v ? 'selected' : ''}>${t}</option>`;
  return `<header class="vrch uzky"><button type="button" class="kulate" data-akce="zpet" aria-label="Zpět">${I.zpet}</button></header><form data-form="suplement" class="formular" autocomplete="off"><h1>${novy ? 'Přidat do zásob' : 'Upravit'}</h1>
  <div class="pole"><label for="f-nazev">Název</label><input id="f-nazev" name="nazev" value="${e(n.nazev)}" required maxlength="120"></div>
  ${var_.length > 1 ? `<div class="pole"><label for="f-varianta">Příchuť nebo velikost</label><select id="f-varianta" name="varianta">${var_.map(([v, t, x]) => `<option value="${e(v)}" ${v === vyb ? 'selected' : ''}>${e(t)}, ${kc(x)}</option>`).join('')}</select></div>` : ''}
  <div class="pole"><label for="f-druh">Druh</label><select id="f-druh" name="druh">${J.SKUPINY.map((s) => `<optgroup label="${s}">${J.DRUHY.filter((d) => d[2] === s).map((d) => `<option value="${d[0]}" ${d[0] === n.druh ? 'selected' : ''}>${d[1]}</option>`).join('')}${s === 'Ostatní' ? `<option value="jine" ${n.druh === 'jine' ? 'selected' : ''}>Jiné</option>` : ''}</optgroup>`).join('')}</select></div>
  <div class="pole"><label for="f-obsah">V celém balení je</label><span class="dvojice"><input id="f-obsah" name="obsah" inputmode="decimal" value="${e(String(n.obsah).replace('.', ','))}" required><select name="jednotka" id="f-jednotka" aria-label="Jednotka">${jed('g', 'gramů')}${jed('cps', 'kapslí nebo tablet')}${jed('ml', 'mililitrů')}${jed('ks', 'kusů')}</select></span></div>
  <div class="pole"><label for="f-davka">Jedna dávka</label><span class="dvojice"><input id="f-davka" name="davka" inputmode="decimal" value="${e(String(n.davka).replace('.', ','))}" required><span class="pripona" id="pripona">${J.JEDNOTKY[n.jednotka][2]}</span></span></div>
  <div class="pole radek"><span>Kolikrát denně</span>${krokovac('krat', n.krat, 1, 12)}</div>
  <fieldset class="pole"><legend>Které dny</legend><div class="dny">${J.DNY.map((d, i) => `<label><input type="checkbox" name="dny" value="${i}" ${n.dny.includes(i) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div></fieldset>
  ${novy ? `<div class="pole radek"><span>Zavřených balení doma</span>${krokovac('plne', n.plne, 0, 50)}</div><div class="pole nacate"><div id="nadoba">${nadoba(n.jednotka, n.nacate / 100, 'ok')}</div><div><label for="f-nacate">V otevřeném zbývá</label><input id="f-nacate" name="nacate" type="range" min="0" max="100" step="5" value="${n.nacate}"><output id="zbyva-text"></output></div></div>` : ''}
  <div class="pole"><label for="f-cena">Kolik jsi dal za balení (nemusíš)</label><span class="dvojice"><input id="f-cena" name="cena" inputmode="decimal" value="${e(n.cena || '')}"><span class="pripona">Kč</span></span></div>
  <div class="pole fotka">${obrazek(n) ? `<span class="snimek"><img src="${e(obrazek(n))}" alt=""></span>` : ''}<label class="tlac">${I.foto}${obrazek(n) ? 'Vyměnit fotku' : 'Vyfotit (nemusíš)'}<input type="file" accept="image/*" data-soubor="foto" hidden></label>${obrazek(n) ? '<button type="button" class="tlac" data-akce="bez-fotky">Bez fotky</button>' : ''}</div>
  <p class="souhrn" id="odhad"></p><button class="tlac hlavni siroke">${novy ? 'Přidat do zásob' : 'Uložit'}</button></form>`;
}
function ctiForm() {
  const f = $('form[data-form=suplement]');
  if (!f || !navrh) return;
  const x = new FormData(f), c = (k) => J.cislo(x.get(k));
  Object.assign(navrh, { nazev: x.get('nazev').trim(), druh: x.get('druh'), obsah: c('obsah'), jednotka: x.get('jednotka'), davka: c('davka'), krat: Math.max(1, Math.round(c('krat'))), dny: x.getAll('dny').map(Number), cena: c('cena') });
  if (!navrh.id) Object.assign(navrh, { plne: Math.max(0, Math.round(c('plne'))), nacate: c('nacate') });
}
const zasobaNavrhu = () => (navrh.id ? navrh.zasoba : navrh.obsah * (navrh.plne + navrh.nacate / 100));
function prepocitejForm() {
  ctiForm();
  const n = navrh, o = $('#odhad');
  if (!o) return;
  $('#pripona').textContent = J.JEDNOTKY[n.jednotka][2];
  if (!n.id) { $('#nadoba').innerHTML = nadoba(n.jednotka, n.nacate / 100, 'ok'); $('#zbyva-text').textContent = n.obsah ? `asi ${J.mnozstvi(Math.round(n.obsah * n.nacate / 100), n.jednotka)}` : ''; }
  const p = { ...n, zasoba: zasobaNavrhu(), od: dnes(), pauza: false }, x = J.dojde(p, dnes());
  o.textContent = !n.obsah || !n.davka ? 'Doplň obsah balení a dávku.' : !n.dny.length ? 'Vyber aspoň jeden den.' : x ? `Dojde ${J.kdy(x, dnes())}, to je za ${J.dni(J.rozdil(dnes(), x))}.` : 'Vydrží déle než tři roky.';
}
async function vyberVyrobek(slug) {
  const [cast, id] = location.hash.slice(2).split('/');
  if (cast === 'priradit') {
    const p = D.polozka(id);
    if (!p) return;
    await D.ulozPolozku({ ...p, slug }); toast('Výrobek přiřazen.'); history.back();
    dotahni([slug]).then(() => { const q = D.polozka(id), z = D.kv.ceny[slug]; if (q && z?.img && !q.img) D.ulozPolozku({ ...q, img: z.img }); });
    return;
  }
  const z = D.kv.ceny[slug];
  novyNavrh({ slug, nazev: z?.n || J.nazevZeSlugu(slug), obsahText: z && J.obsah(z.vn) ? z.vn : '', img: z?.img });
  jdi('#/novy');
  if (z || !D.kv.spojeni || !navigator.onLine) return;
  toast('Zjišťuju přesný název a cenu…');
  await dotahni([slug]);
  const c = D.kv.ceny[slug];
  if (!c || navrh?.slug !== slug || !location.hash.startsWith('#/novy')) return;
  ctiForm();
  if (navrh.nazev === J.nazevZeSlugu(slug)) navrh.nazev = c.n;
  navrh.img ||= c.img;
  const o = J.obsah(c.vn) || J.obsah(c.n) || J.obsah(c.p.join(', '));
  if (o && !navrh.obsah) { navrh.obsah = o.n; if (navrh.jednotka !== o.j) { navrh.jednotka = o.j; const i = J.infoDruhu(navrh.druh); navrh.davka = o.j === 'cps' || o.j === 'ks' ? i.davkaKs : i.davkaG; } }
  kresli(true);
}
async function dotahni(k) {
  if (!D.kv.spojeni || !navigator.onLine) return;
  try { await D.zjistiCeny(k); } catch (x) { toast(`Ceny se nepodařilo zjistit: ${x.message}`); }
}
async function hledejLevnejsi(p) {
  if (hledam.has(p.id) || !D.kv.spojeni || !navigator.onLine) return;
  hledam.add(p.id); D.ohlas();
  try {
    const kat = await D.nactiKatalog(), stare = (k) => !D.kv.ceny[k] || Date.now() - D.kv.ceny[k].kdy > 2 * 36e5;
    await dotahni([p.slug, ...J.kandidati(p, kat)].filter(Boolean).filter(stare).slice(0, 8));
  } finally { hledam.delete(p.id); D.ohlas(); }
}
async function ulozForm() {
  ctiForm();
  const { plne, nacate, ...p } = navrh, novy = !p.id;
  if (!p.nazev || !p.obsah || !p.davka || !p.dny.length) { prepocitejForm(); toast('Ještě něco chybí: název, obsah balení, dávka nebo den.'); return; }
  if (novy) Object.assign(p, { zasoba: Math.round(p.obsah * (plne + nacate / 100) * 100) / 100, od: dnes(), vynech: {}, nakupy: [] });
  if (!p.cena && p.slug && D.kv.ceny[p.slug]) p.cena = D.kv.ceny[p.slug].c;
  const id = await D.ulozPolozku(p);
  navrh = null; zeSkenu = {}; dotaz = '';
  if (novy) { toast(`${p.nazev} je v zásobách.`, 'Skenovat další', () => jdi('#/sken')); location.replace(`#/s/${id}`); hledejLevnejsi(D.polozka(id)); } else history.back();
}

// ---- Okna ----
let zavriOkno = () => {};
function okno(html, fn) {
  $('#toast').className = '';
  const o = $('#okno'), drive = document.activeElement;
  o.innerHTML = `<form class="list">${html}</form>`; o.hidden = false;
  zavriOkno = () => { o.hidden = true; o.innerHTML = ''; zavriOkno = () => {}; drive?.focus?.(); };
  $('form', o).onsubmit = async (u) => { u.preventDefault(); const d = new FormData(u.target); zavriOkno(); await fn(d); };
  o.onclick = (u) => { if (u.target === o) zavriOkno(); };
  o.focus();
}
const zmen = async (id, fn) => { const p = D.polozka(id); if (p) await D.ulozPolozku(fn(p)); };
function oknoDokoupil(id) {
  const p = D.polozka(id), c = J.cenaVyrobku(p, D.kv.ceny)?.c || p.cena || '';
  okno(`<h2>Přidat balení</h2><p>${e(p.nazev)}, ${J.mnozstvi(J.cislo(p.obsah), p.jednotka)}</p><div class="pole radek"><span>Kolik balení</span>${krokovac('ks', 1, 1, 50)}</div><div class="pole"><label for="f-nc">Cena za jedno</label><span class="dvojice"><input id="f-nc" name="cena" inputmode="decimal" value="${e(c)}"><span class="pripona">Kč</span></span></div><button class="tlac hlavni siroke">Přidat do zásob</button>`, async (d) => {
    await zmen(id, (q) => J.dokup(q, dnes(), Math.max(1, Math.round(J.cislo(d.get('ks')))), J.cislo(d.get('cena'))));
    toast('Přidáno do zásob.');
  });
}
function oknoZasoba(id) {
  const p = D.polozka(id), z = J.zbyva(p, dnes());
  okno(`<h2>Kolik opravdu zbývá?</h2><p>${e(p.nazev)}. Počítej všechna balení dohromady, před dnešní dávkou.</p><div class="pole"><label for="f-z">Zbývá</label><span class="dvojice"><input id="f-z" name="z" inputmode="decimal" value="${e(String(z).replace('.', ','))}"><span class="pripona">${J.JEDNOTKY[p.jednotka][2]}</span></span></div><button class="tlac hlavni siroke">Uložit</button>`, (d) => zmen(id, (q) => ({ ...J.prepocti(q, dnes()), zasoba: Math.max(0, J.cislo(d.get('z'))) })));
}

const akce = {
  zpet() { if (history.length > 1) history.back(); else jdi('#/zasoby'); },
  vynech: ({ id }) => zmen(id, (p) => { const d = dnes(), v = { ...p.vynech }; if (v[d]) delete v[d]; else v[d] = 1; return { ...p, vynech: v }; }),
  dokoupil: ({ id }) => oknoDokoupil(id), zasoba: ({ id }) => oknoZasoba(id),
  async navic({ id }) { await zmen(id, (p) => { const q = J.prepocti(p, dnes()); return { ...q, zasoba: Math.max(0, q.zasoba - J.cislo(p.davka)) }; }); toast('Dávka navíc odečtena.'); },
  async pauza({ id }) { const p = D.polozka(id); await zmen(id, (q) => ({ ...J.prepocti(q, dnes()), pauza: !q.pauza })); toast(p.pauza ? 'Zase se odečítá.' : 'Pozastaveno, zásoba se neodečítá.'); },
  objednano: ({ id }) => zmen(id, (p) => ({ ...p, objednano: dnes() })), neobjednano: ({ id }) => zmen(id, (p) => ({ ...p, objednano: '' })),
  async smazat({ id }) { const p = D.polozka(id); await zmen(id, (q) => ({ ...q, smazano: true })); jdi('#/zasoby'); toast(`${p.nazev} odebráno.`, 'Vrátit', () => D.ulozPolozku({ ...p, smazano: false })); },
  'hledej-levnejsi': ({ id }) => hledejLevnejsi(D.polozka(id)),
  vyber: ({ slug }) => vyberVyrobek(slug),
  rucne() { novyNavrh({ nazev: J.zeZbozi(dotaz) ? '' : dotaz }); jdi('#/novy'); },
  'bez-fotky'() { ctiForm(); navrh.foto = navrh.img = ''; navrh.bezFotky = true; kresli(true); },
  async srovnej() { await D.srovnej(); toast(D.stav.sync === 'hotovo' ? 'Srovnáno.' : D.stav.sync === 'offline' ? 'Jsi offline, srovná se to později.' : `Nepovedlo se: ${D.stav.chyba}`); },
  odpoj: () => D.odpoj(),
  async instalovat() { const n = instalace; instalace = null; await n?.prompt(); D.ohlas(); },
  async zaloha() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([D.zaloha()], { type: 'application/json' })); a.download = `suplementy-${dnes()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  async oznameni() {
    try { await prepniOznameni(); } catch (x) { toast(x.message); }
    kresli(true);
  },
  async svetlo() { sviti = !sviti; await svetlo?.(sviti); },
};
const umiOznameni = () => 'Notification' in window && 'PeriodicSyncManager' in window;
async function prepniOznameni() {
  const r = await navigator.serviceWorker.ready;
  if (D.kv.oznameni) { D.kv.oznameni = false; await D.uloz('oznameni'); await r.periodicSync.unregister('zasoby'); return; }
  if (await Notification.requestPermission() !== 'granted') throw new Error('Oznámení jsou v telefonu zakázaná. Povol je u téhle appky v nastavení.');
  try { await r.periodicSync.register('zasoby', { minInterval: 8 * 36e5 }); } catch { throw new Error('Nejdřív si dej appku na plochu telefonu, pak to půjde zapnout.'); }
  D.kv.oznameni = true; await D.uloz('oznameni');
  r.active?.postMessage('zkontroluj');
}

// ---- Sken ----
let svetlo = null, sviti = false;
async function kresliSken() {
  const o = document.createElement('div');
  o.className = 'skener'; o.innerHTML = `<video playsinline muted></video><div class="ram"></div><div class="nahore"><button type="button" class="kulate" data-akce="zpet" aria-label="Zavřít">${I.zavrit}</button><button type="button" class="kulate" data-akce="svetlo" aria-label="Rozsvítit" hidden>${I.svetlo}</button></div><div class="dole"><p>Namiř na čárový nebo QR kód na obalu</p><form data-form="ean" class="vlozit"><input id="ean" name="ean" inputmode="numeric" autocomplete="off" placeholder="Nebo opiš číslo pod kódem" aria-label="Číslo pod čárovým kódem"><button class="tlac hlavni">Najít</button></form><a class="tlac" href="#/pridat">${I.lupa}Najít podle názvu</a></div>`;
  document.body.append(o);
  try {
    const r = await S.spust($('video', o), naKod);
    svetlo = r.svetlo; sviti = false;
    if (svetlo) $('[data-akce=svetlo]', o).hidden = false;
  } catch (x) { $('p', o).textContent = x.name === 'NotAllowedError' ? 'Kamera je pro tuhle stránku zakázaná. Povol ji v nastavení prohlížeče, nebo opiš číslo pod kódem.' : 'Kamera se nespustila. Opiš číslo pod kódem.'; }
}
function zavriSken() { S.zastav(); svetlo = null; $('.skener')?.remove(); }
async function naKod(text) {
  const k = J.rozeberKod(text);
  zeSkenu = {};
  if (k.slug) { dotaz = ''; location.replace('#/pridat'); return vyberVyrobek(k.slug); }
  if (k.ean) {
    const mam = D.podleEanu(k.ean);
    if (mam) { location.replace(`#/s/${mam.id}`); return setTimeout(() => oknoDokoupil(mam.id), 60); }
    zeSkenu = { ean: k.ean }; dotaz = ''; nalezene = [];
    location.replace(`#/pridat/${k.ean}`);
    if (!navigator.onLine) return undefined;
    toast('Hledám kód…');
    try {
      const n = await D.nazevZEanu(k.ean);
      if (!location.hash.startsWith(`#/pridat/${k.ean}`) || dotaz) return undefined;
      if (!n) return toast('Kód v databázi není. Napiš název, stačí jednou.');
      zeSkenu.img = n.img; toast(`Nejspíš ${n.nazev}`);
      await hledej(n.nazev.split(/\s+/).slice(0, 5).join(' '));
      const h = $('#hledej'); if (h) h.value = dotaz;
    } catch { toast('Databáze kódů neodpověděla. Napiš název.'); }
    return undefined;
  }
  await hledej(k.hledej || '');
  return location.replace('#/pridat');
}

// ---- Kreslení a ovládání ----
const MENU = [['dnes', 'Dnes', 'dnes'], ['zasoby', 'Zásoby', 'zasoby'], ['sken', 'Naskenovat', 'sken'], ['koupit', 'Koupit', 'koupit'], ['nastaveni', 'Nastavení', 'nast']];
let posledni = '';
function kresli(zustan) {
  const [cast, id] = (location.hash.slice(2) || 'dnes').split('/'), hash = location.hash;
  if (cast === 'sken') { if (!$('.skener')) kresliSken(); posledni = hash; return; }
  zavriSken();
  if (hash !== posledni) zavriOkno();
  if (!['novy', 'upravit'].includes(cast)) navrh = null;
  const kolik = J.kDokoupeni(D.seznam(), dnes(), D.kv.nast.predstih).filter((x) => !x.p.objednano).length;
  const aktivni = cast === 's' || cast === 'pridat' ? 'zasoby' : cast;
  $('#menu').innerHTML = MENU.map(([k, t, i]) => `<a href="#/${k}" class="${k}" ${k === aktivni ? 'aria-current="page"' : ''}>${I[i]}<span>${t}</span>${k === 'koupit' && kolik ? `<em aria-label="${kolik} k dokoupení">${kolik}</em>` : ''}</a>`).join('');
  const y = scrollY;
  $('#app').className = cast; $('#app').innerHTML = (strany[cast] || strany.dnes)(id);
  if (['novy', 'upravit'].includes(cast)) prepocitejForm();
  if (cast === 'pridat' || cast === 'priradit') { if (hash !== posledni && !dotaz) $('#hledej').focus({ preventScroll: true }); if (dotaz) hledej(dotaz); }
  scrollTo(0, zustan === true || hash === posledni ? y : 0);
  posledni = hash;
  if (kolik) navigator.setAppBadge?.(kolik).catch(() => {}); else navigator.clearAppBadge?.().catch(() => {});
}
// Změna dat na pozadí nesmí člověku sebrat rozepsané pole.
D.priZmene(() => { if (!/^#\/(novy|upravit|pridat|priradit|sken)/.test(location.hash) && !document.activeElement?.matches?.('#app input')) kresli(true); });
addEventListener('hashchange', () => kresli());

document.addEventListener('click', (u) => {
  const k = u.target.closest('[data-krok]');
  if (k) {
    const s = k.closest('.krok'), i = $('input', s);
    i.value = Math.min(+s.dataset.max, Math.max(+s.dataset.min, Math.round(J.cislo(i.value)) + +k.dataset.krok));
    i.dispatchEvent(new Event('input', { bubbles: true })); return;
  }
  const t = u.target.closest('[data-akce]');
  if (t) Promise.resolve(akce[t.dataset.akce]?.(t.dataset)).catch((x) => toast(x.message));
});
document.addEventListener('input', (u) => {
  const t = u.target;
  if (t.id === 'hledej') hledej(t.value);
  else if (t.name === 'predstih') { const n = Math.round(J.cislo(t.value)); if (n >= 1 && n <= 60) { D.kv.nast = { ...D.kv.nast, predstih: n }; D.uloz('nast'); } } else if (t.name === 'varianta') {
    ctiForm();
    navrh.slug = `${navrh.slug.split('?')[0]}?varianta=${t.value}`;
    const o = J.obsah(t.selectedOptions[0].text.replace(/,[^,]*$/, '')); if (o) { navrh.obsah = o.n; navrh.jednotka = o.j; }
    const s = navrh.slug; D.kv.ceny[s] ? kresli(true) : dotahni([s]).then(() => { if (navrh?.slug === s) { ctiForm(); if (D.kv.ceny[s]?.img) navrh.img = D.kv.ceny[s].img; kresli(true); } });
  } else if (t.closest('form[data-form=suplement]')) prepocitejForm();
});
document.addEventListener('submit', async (u) => {
  const d = u.target.dataset.form;
  if (!d) return;
  u.preventDefault();
  if (d === 'suplement') return ulozForm();
  if (d === 'ean') { const k = J.ean($('#ean').value); if (!k) return toast('To číslo nesedí, zkontroluj ho.'); return naKod(k); }
  if (d === 'spojit') return spojZOdkazu($('#odkaz').value);
});
document.addEventListener('change', async (u) => {
  const d = u.target.dataset.soubor, f = u.target.files?.[0];
  if (!d || !f) return;
  try {
    if (d === 'obnov') toast(`Obnoveno: ${await D.obnov(await f.text())} suplementů.`);
    else { const foto = await zmensi(f); ctiForm(); navrh.foto = foto; kresli(true); }
  } catch (x) { toast(x.message || 'Soubor se nepodařilo načíst.'); }
  u.target.value = '';
});
// Fotka, která se nenačte, uvolní místo nakreslené nádobě.
document.addEventListener('error', (u) => {
  const s = u.target.matches?.('.snimek img') && u.target.closest('.snimek');
  if (!s) return;
  const i = $('i', s);
  s.classList.add('kresba'); s.innerHTML = nadoba('g', i ? parseInt(i.style.height, 10) / 100 : 0.7, ['zle', 'pozor', 'klid'].find((x) => s.classList.contains(x)) || 'ok');
}, true);
document.addEventListener('keydown', (u) => { if (u.key === 'Escape') zavriOkno(); });
async function zmensi(f) {
  const b = await createImageBitmap(f), m = Math.min(1, 420 / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = Math.round(b.width * m); c.height = Math.round(b.height * m);
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
  for (const q of [0.75, 0.55, 0.35]) { const d = c.toDataURL('image/jpeg', q); if (d.length < 38000) return d; } // do buňky tabulky se vejde 50 tisíc znaků
  throw new Error('Fotka je moc velká.');
}
async function spojZOdkazu(t) {
  let u, k;
  try { [u, k] = JSON.parse(atob(decodeURIComponent(/#klic=([^&\s]+)/.exec(t)[1]))); if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) || !k) throw 0; } catch { return toast('Tohle není odkaz z tabulky.'); }
  toast('Propojuju…');
  try { await D.propoj(u, k); toast('Propojeno. Ceny se začnou stahovat.'); } catch (x) { toast(`Nepovedlo se: ${x.message}`); }
  return kresli(true);
}

// ---- Start ----
(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { type: 'module' }).catch(() => {});
  await D.otevri();
  const h = location.hash, q = new URLSearchParams(location.search), sdileno = ['adresa', 'text', 'nazev'].map((k) => q.get(k)).filter(Boolean).join(' ');
  if (h.startsWith('#klic=')) history.replaceState(null, '', './#/nastaveni');
  if (sdileno) { history.replaceState(null, '', './#/pridat'); await hledej(J.zeZbozi(sdileno) ? sdileno : q.get('nazev') || q.get('text') || ''); }
  kresli();
  if (h.startsWith('#klic=')) await spojZOdkazu(h); else D.srovnejBrzy(400);
  // Suplementy bez fotky ji dostanou, jakmile se stáhne cena.
  D.priZmene(() => D.seznam().forEach((p) => { const z = p.slug && !p.img && !p.foto && p.bezFotky !== true && D.kv.ceny[p.slug]?.img; if (z) D.ulozPolozku({ ...p, img: z }); }));
  addEventListener('online', () => D.srovnejBrzy(0));
  let den = dnes();
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (den !== dnes()) { den = dnes(); kresli(true); } D.srovnejBrzy(500); });
})();

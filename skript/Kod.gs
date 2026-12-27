/**
 * Suplementy: úložiště a hlídání cen. Skript patří k tabulce, jejíž list „Appka“ drží data z telefonu.
 * Ceny čte ze stránek výrobků na Zboží.cz, jednou za hodinu a jen u toho, co appka hlídá.
 *
 * @OnlyCurrentDoc
 */
var ADRESA_APPKY = 'https://fischyan.github.io/suplementy/';
var LIST_DATA = 'Appka', LIST_CENY = 'Ceny', LIST_HISTORIE = 'Historie cen', LIST_PREHLED = 'Přehled';
var HODINA = 3600000, DEN = 24 * HODINA;

// ---- Nabídka v tabulce ----
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Suplementy').addItem('Odkaz do telefonu', 'ukazOdkaz').addItem('Zapnout hlídání cen', 'zapni').addToUi();
}
function zapni() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'naPozadi') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('naPozadi').timeBased().everyHours(1).create();
  klic_();
}
function ukazOdkaz() {
  var ui = SpreadsheetApp.getUi(), p = PropertiesService.getScriptProperties(), url = p.getProperty('url');
  if (!url) {
    var o = ui.prompt('Suplementy', 'Vlož adresu webové aplikace, kterou Google ukázal po nasazení (končí na /exec):', ui.ButtonSet.OK_CANCEL);
    if (o.getSelectedButton() !== ui.Button.OK) return;
    url = o.getResponseText().trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) { ui.alert('Tohle není adresa webové aplikace. Musí začínat https://script.google.com/macros/s/ a končit /exec.'); return; }
    p.setProperty('url', url);
  }
  var html = '<p style="font:15px sans-serif">Otevři v telefonu. Kdo odkaz má, uvidí tvoje zásoby.</p><textarea style="width:100%;height:150px" onclick="this.select()">' + odkaz_(url) + '</textarea>';
  ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(460).setHeight(260), 'Suplementy');
}
function odkaz_(url) { return ADRESA_APPKY + '#klic=' + encodeURIComponent(Utilities.base64Encode(JSON.stringify([url, klic_()]))); }
function klic_() {
  var p = PropertiesService.getScriptProperties(), k = p.getProperty('klic');
  if (!k) { k = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); p.setProperty('klic', k); }
  return k;
}

// ---- Vstup z appky ----
// Vedle tohoto souboru je v projektu soubor Vstup.gs, který v repozitáři schválně není:
//   var VSTUP = 'náhodné heslo k nastavení'; var ADRESA_WEBU = 'adresa nasazené webové aplikace, končí /exec';
function doGet(e) {
  if (typeof VSTUP === 'undefined' || !VSTUP || !e || !e.parameter || e.parameter.nastavit !== VSTUP) return ContentService.createTextOutput('Suplementy běží.');
  return nastaveni_();
}
// Stránka k povolení a propojení, kterou jde projít celou z telefonu.
function nastaveni_() {
  var ceny = '', web = typeof ADRESA_WEBU === 'undefined' ? '' : ADRESA_WEBU;
  zapni();
  try { ceny = 'Ceny ze Zboží.cz fungují (zkouška: ' + stahni_('gymbeam-omega-3').c + ' Kč).'; } catch (x) { ceny = 'Ceny se zatím nepodařilo přečíst: ' + (x && x.message || x); }
  var html = '<base target="_top"><style>body{font:18px/1.5 sans-serif;margin:32px 20px;color:#0c2016;background:#edf3ec}a{display:block;margin-top:24px;padding:16px;border-radius:12px;background:#0c2016;color:#fff;text-align:center;text-decoration:none;font-weight:bold}</style><h1>Povoleno</h1><p>' + ceny.replace(/[<>&]/g, '') + '</p>'
    + (web ? '<a href="' + odkaz_(web) + '">Propojit appku</a>' : '<p>Teď se vrať do chatu a napiš <b>hotovo</b>.</p>');
  return HtmlService.createHtmlOutput(html).setTitle('Suplementy').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function doPost(e) {
  var o;
  try {
    var d = JSON.parse(e.postData.contents);
    if (d.klic !== klic_()) o = { chyba: 'Odkaz k tabulce už neplatí.' };
    else if (d.akce === 'sync') o = sync_(d);
    else if (d.akce === 'ceny') o = { ceny: cenyHned_(d.k || []) };
    else o = { chyba: 'Neznámý požadavek.' };
  } catch (x) { o = { chyba: String(x && x.message || x) }; }
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ---- Srovnání: u každého suplementu platí novější zápis ----
function sync_(d) {
  var zamek = LockService.getScriptLock();
  zamek.waitLock(25000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet(), s = list_(ss, LIST_DATA, ['id', 'verze', 'data (needitovat, zapisuje appka)'], true), n = s.getLastRow();
    var radky = n > 1 ? s.getRange(2, 1, n - 1, 3).getValues() : [], kde = {}, rev = 0, ven = [];
    radky.forEach(function (r, i) { if (r[0]) { kde[r[0]] = i; rev = Math.max(rev, +r[1]); } });
    var od = +d.od || 0, zmeneno = false;
    if (od > rev) od = 0;
    var nova = rev + 1;
    (d.zmeny || []).forEach(function (z) {
      if (typeof z.id !== 'string' || !/^[\w-]{1,60}$/.test(z.id) || !(+z.t > 0) || !z.d) return;
      var text = JSON.stringify({ t: +z.t, d: z.d }), i = kde[z.id];
      if (text.length > 49000) throw new Error('Záznam ' + (z.d.nazev || z.id) + ' je moc velký, zmenši mu fotku.');
      if (i !== undefined && JSON.parse(radky[i][2]).t >= +z.t) return;
      if (i === undefined) { i = kde[z.id] = radky.length; radky.push([]); }
      radky[i] = [z.id, nova, text]; zmeneno = true;
      s.getRange(i + 2, 1, 1, 3).setValues([radky[i]]);
    });
    if (zmeneno) { rev = nova; prehled_(ss, radky); }
    radky.forEach(function (r) { if (r[0] && +r[1] > od) { var x = JSON.parse(r[2]); ven.push({ id: String(r[0]), t: x.t, d: x.d }); } });
    if (d.hlidat) PropertiesService.getScriptProperties().setProperty('hlidat', JSON.stringify(hlidane_(d.hlidat)));
    var P = PropertiesService.getScriptProperties(), c = cenyVen_(ss, +d.ceny || 0);
    return { rev: rev, polozky: ven, ceny: c.ceny, cenyKdy: c.kdy, historie: historie_(ss), pozadi: +P.getProperty('pozadi') || 0, chyba_cen: P.getProperty('chybaCen') || '' };
  } finally { SpreadsheetApp.flush(); zamek.releaseLock(); }
}
function list_(ss, nazev, hlavicka, skryt) {
  var s = ss.getSheetByName(nazev);
  if (!s) {
    s = ss.insertSheet(nazev, ss.getNumSheets());
    s.getRange('A:Z').setNumberFormat('@');
    s.getRange(1, 1, 1, hlavicka.length).setValues([hlavicka]);
    if (skryt) s.hideSheet();
  }
  return s;
}
// Čitelná kopie pro člověka.
function prehled_(ss, radky) {
  var h = ['Název', 'Balení', 'Jednotka', 'Dávka', 'Krát denně', 'Zásoba', 'Ke dni', 'Cena balení'], s = list_(ss, LIST_PREHLED, h), r = [h];
  radky.forEach(function (x) {
    if (!x[0]) return;
    var d = JSON.parse(x[2]).d;
    if (!d.smazano) r.push([d.nazev, d.obsah, d.jednotka, d.davka, d.krat, d.zasoba, d.od, d.cena].map(function (y) { return y === undefined || y === null ? '' : String(y); }));
  });
  s.getRange(1, 1, s.getMaxRows(), h.length).clearContent();
  s.getRange(1, 1, r.length, h.length).setValues(r);
}

// ---- Ceny ----
// hlidat: { mam: [klíče toho, co má doma], podobne: [klíče možných náhrad] }. Klíč je „slug“ nebo „slug?varianta=…“.
var KLIC = /^[a-z0-9-]{3,140}(\?varianta=[a-z0-9-]{1,80})?$/;
function hlidane_(h) {
  function cisty(p, max) { return (p || []).filter(function (k, i) { return KLIC.test(k) && p.indexOf(k) === i; }).slice(0, max); }
  return { mam: cisty(h.mam, 40), podobne: cisty(h.podobne, 120) };
}
function adresa_(k) { var x = k.split('?'); return 'https://www.zbozi.cz/vyrobek/' + x[0] + '/' + (x[1] ? '?' + x[1] : ''); }

// Tuhle funkci spouští časový spouštěč. Nepřejmenovávat.
function naPozadi() {
  var P = PropertiesService.getScriptProperties(), konec = Date.now() + 120000;
  P.setProperty('pozadi', String(Date.now()));
  var h = JSON.parse(P.getProperty('hlidat') || '{}'), mam = ctiCeny_(), ted = Date.now(), fronta = [];
  function pridej(ks, stari) { (ks || []).forEach(function (k) { if (fronta.indexOf(k) < 0 && ted - ((mam[k] || {}).zkus || (mam[k] || {}).kdy || 0) > stari) fronta.push(k); }); }
  pridej(h.mam, 20 * HODINA); // co má doma, jednou denně
  pridej(h.podobne, 6 * DEN); // náhrady jednou týdně, po pár kusech za hodinu
  zpracuj_(fronta.slice(0, 15), mam, konec);
}
function cenyHned_(ks) {
  var ven = {}, mam = ctiCeny_(), ptat = hlidane_({ mam: ks }).mam.slice(0, 8);
  zpracuj_(ptat.filter(function (k) { return !(mam[k] && Date.now() - mam[k].kdy < 2 * HODINA); }), mam, Date.now() + 60000);
  mam = ctiCeny_();
  ptat.forEach(function (k) { if (mam[k] && mam[k].kdy) ven[k] = mam[k]; });
  return ven;
}
function zpracuj_(ks, mam, konec) {
  var nove = {}, cile = {}, povedlo = 0, chyba = '';
  ks.forEach(function (k) {
    if (Date.now() > konec) return;
    try {
      var z = stahni_(k);
      if (z) { nove[k] = z; povedlo++; } else nove[k] = { neni: true, kdy: Date.now() };
    } catch (x) { chyba = String(x && x.message || x); cile[k] = mam[k] || {}; cile[k].zkus = Date.now() - 17 * HODINA; } // zkusí se zase za pár hodin, stará cena zůstane
  });
  for (var k in cile) nove[k] = cile[k];
  if (Object.keys(nove).length) ulozCeny_(nove);
  if (ks.length) PropertiesService.getScriptProperties().setProperty('chybaCen', povedlo ? '' : chyba);
}
// Zboží.cz občas vrátí jen prázdnou kostru stránky, napodruhé už bývá celá.
function stahni_(k) {
  var odpovedi = [];
  for (var i = 0; i < 4; i++) {
    if (i) Utilities.sleep(1500 * i);
    var r = UrlFetchApp.fetch(adresa_(k), { muteHttpExceptions: true }), kod = r.getResponseCode();
    if (kod === 404 || kod === 410) return null;
    odpovedi.push(kod + '/' + r.getContentText('UTF-8').length);
    if (kod === 200) { var z = rozeber_(r.getContentText('UTF-8')); if (z) { z.kdy = Date.now(); return z; } }
    else if (kod === 403 || kod === 429) throw new Error('Zboží.cz teď ceny nevydává (' + kod + ').');
  }
  throw new Error('Zboží.cz neodpovědělo celou stránkou (' + odpovedi.join(', ') + ').');
}
function kc_(h) { return Math.round((+h || 0) / 100); }
function obr_(u) { return u ? String(u).replace(/^(https?:)?\/\//, 'https://') : ''; }
function text_(t) { return String(t || '').replace(/\u00a0/g, ' '); }
function rozeber_(html) {
  var m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html), d;
  if (!m) return rozeberHtml_(html);
  try { d = JSON.parse(m[1]).props.pageProps.data; } catch (e) { return null; }
  if (!d || !d.name) return null;
  var nabidky = ((d.offers || {}).items || []).filter(function (o) { return o.price && o.shop && !o.isBargainPurchase; }).map(function (o) {
    return [o.shop.name, kc_(o.price), Math.min.apply(null, [o.minPricePickup, o.minPriceDelivery].filter(function (x) { return x !== null && x !== undefined && x >= 0; }).map(kc_).concat(9999)), o.availability === 'in_stock' ? 1 : 0];
  }).sort(function (a, b) { return a[1] - b[1]; });
  nabidky.forEach(function (n) { if (n[2] === 9999) n[2] = null; });
  var vybrana = d.selectedVariant || {};
  return {
    n: text_(d.name), zn: (d.brand || {}).name || '', vn: text_(vybrana.name),
    c: nabidky.length ? nabidky[0][1] : kc_(d.minPrice),
    o: nabidky.slice(0, 6),
    v: (d.variants || []).map(function (v) { return [v.normalizedName, text_(v.name), kc_(v.price)]; }).slice(0, 40),
    p: (d.parametersBullet || []).map(text_),
    s: (((d.similars || {}).similarProducts || {}).products || []).filter(function (x) { return x.minPrice && x.url; }).map(function (x) {
      return [String(x.url).replace(/^.*\/vyrobek\//, '').replace(/\/(\?|$)/, '$1'), text_(x.name), kc_(x.minPrice), (x.parameters || []).map(text_), obr_(x.image)];
    }).slice(0, 15),
    img: obr_((d.images || [])[0])
  };
}
// Serverům Googlu posílá Zboží.cz hotovou stránku bez datového bloku. Název a značka jsou v popisu pro vyhledávače,
// nabídky, balení a podobné výrobky se čtou ze značek; za názvem třídy bývá náhodná přípona, proto se hledá jen začátek.
function rozeberHtml_(html) {
  var vyrobek = null;
  (html.match(/<script type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/g) || []).forEach(function (b) {
    try { [].concat(JSON.parse(b.replace(/^<script[^>]*>|<\/script>$/g, ''))).forEach(function (x) { if (x && x['@type'] === 'Product') vyrobek = x; }); } catch (e) { /* jiný popis */ }
  });
  if (!vyrobek || !vyrobek.name) return null;
  function sekce(id) { var i = html.indexOf('id="' + id + '"'); if (i < 0) return ''; var k = html.indexOf('<section', i); return html.slice(i, k < 0 ? html.length : k); }
  function casti(h, znacka) { return h.split(znacka).slice(1); }
  function cisty(t) { return text_(String(t || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')).trim(); }
  function prvek(h, trida) { var x = new RegExp('<(\\w+)[^>]*class="[^"]*' + trida + '[^"]*"[^>]*>([\\s\\S]*?)</\\1>').exec(h); return x ? cisty(x[2]) : ''; }
  function cislo(t) { var x = /(\d[\d ]*)(?:,\d+)? Kč/.exec(text_(t)); return x ? +x[1].replace(/ /g, '') : /zdarma/i.test(t) ? 0 : null; }
  var nabidky = casti(sekce('product-offers') || sekce('product-top-offers'), '<article').map(function (h) {
    var doprava = (h.match(/<li[^>]*>(?:Doprava|Osobní odběr)[\s\S]*?<\/li>/g) || []).map(function (x) { return cislo(cisty(x)); }).filter(function (x) { return x !== null; });
    return [prvek(h, 'ProductOffer_shopName__'), cislo(prvek(h, 'ProductOfferPrice_root__')), doprava.length ? Math.min.apply(null, doprava) : null, /availability--available/.test(h) ? 1 : 0];
  }).filter(function (n) { return n[0] && n[1]; }).sort(function (a, b) { return a[1] - b[1]; });
  var nabidka = [].concat(vyrobek.offers || []), c = nabidky.length ? nabidky[0][1] : Math.round(nabidka.reduce(function (x, o) { return x || +o.lowPrice || +o.price; }, 0) || 0);
  var baleni = casti(sekce('varianty'), '<li').map(function (h) { return [(/[?&]varianta=([a-z0-9-]+)/.exec(h) || [])[1], cisty((/<h6>([\s\S]*?)<\/h6>/.exec(h) || [])[1]), cislo(prvek(h, 'VariantItem_price__')), /VariantsList_item--selected/.test(h)]; }).filter(function (v) { return v[0]; });
  var obrazek = [].concat(vyrobek.image || [])[0];
  return {
    n: cisty(vyrobek.name), zn: cisty((vyrobek.brand || {}).name), vn: (baleni.filter(function (v) { return v[3]; })[0] || [])[1] || '',
    c: c, o: nabidky.slice(0, 6),
    v: baleni.map(function (v) { return [v[0], v[1], v[2] || 0]; }).slice(0, 40),
    p: prvek(html, 'ProductIntroduction_descriptionMobile__').split(', ').filter(String),
    s: casti(sekce('podobne-vyrobky'), '<article').filter(function (h) { return !/SponsoredLabel_/.test(h); }).map(function (h) {
      return [((/href="\/vyrobek\/([^"]+)"/.exec(h) || [])[1] || '').replace(/\/(\?|$)/, '$1'), prvek(h, 'ProductCarouselItem_productName__'), cislo(prvek(h, 'ProductCarouselItem_price__')), prvek(h, 'ProductCarouselItem_description__').split(', ').filter(String), obr_(cisty((/<img[^>]*src="([^"]+)"/.exec(h) || [])[1]).split('?')[0])];
    }).filter(function (x) { return KLIC.test(x[0]) && x[2]; }).slice(0, 15),
    img: obr_(typeof obrazek === 'string' ? obrazek : (obrazek || {}).contentUrl)
  };
}
function listCeny_() { return list_(SpreadsheetApp.getActiveSpreadsheet(), LIST_CENY, ['klíč', 'kdy', 'data'], true); }
function ctiCeny_() {
  var s = listCeny_(), n = s.getLastRow(), o = {};
  if (n > 1) s.getRange(2, 1, n - 1, 3).getValues().forEach(function (r) { if (r[0]) try { o[r[0]] = JSON.parse(r[2]); } catch (e) { /* stáhne se znovu */ } });
  return o;
}
function ulozCeny_(nove) {
  var zamek = LockService.getScriptLock();
  zamek.waitLock(25000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet(), s = listCeny_(), n = s.getLastRow(), kde = {}, dalsi = Math.max(n, 1) + 1, ted = Date.now(), hist = [];
    if (n > 1) s.getRange(2, 1, n - 1, 1).getValues().forEach(function (r, i) { if (r[0]) kde[r[0]] = i + 2; });
    var den = Utilities.formatDate(new Date(), 'Europe/Prague', 'yyyy-MM-dd');
    for (var k in nove) {
      s.getRange(kde[k] || dalsi++, 1, 1, 3).setValues([[k, String(ted), JSON.stringify(nove[k])]]);
      if (nove[k].c && !nove[k].zkus) hist.push([k, den, String(nove[k].c)]);
    }
    var h = list_(ss, LIST_HISTORIE, ['klíč', 'den', 'cena'], true);
    if (hist.length) h.getRange(h.getLastRow() + 1, 1, hist.length, 3).setValues(hist);
  } finally { SpreadsheetApp.flush(); zamek.releaseLock(); }
}
function cenyVen_(ss, od) {
  var s = listCeny_(), n = s.getLastRow(), o = {}, kdy = od;
  if (n > 1) s.getRange(2, 1, n - 1, 3).getValues().forEach(function (r) {
    if (!r[0] || +r[1] <= od) return;
    try { var z = JSON.parse(r[2]); if (z.n) o[r[0]] = z; kdy = Math.max(kdy, +r[1]); } catch (e) { /* stáhne se znovu */ }
  });
  return { ceny: o, kdy: kdy };
}
// Historie jen u toho, co má doma: klíč → [[den, cena]], poslední půlrok, jedna cena za den.
function historie_(ss) {
  var s = ss.getSheetByName(LIST_HISTORIE), o = {}, mam = JSON.parse(PropertiesService.getScriptProperties().getProperty('hlidat') || '{}').mam || [];
  if (!s || s.getLastRow() < 2) return o;
  s.getRange(2, 1, s.getLastRow() - 1, 3).getValues().forEach(function (r) {
    if (mam.indexOf(r[0]) < 0) return;
    var h = o[r[0]] = o[r[0]] || [], den = String(r[1]);
    if (h.length && h[h.length - 1][0] === den) h[h.length - 1][1] = +r[2]; else h.push([den, +r[2]]);
  });
  for (var k in o) o[k] = o[k].slice(-180);
  return o;
}

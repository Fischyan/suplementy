import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as J from '../js/jadro.js';

const katalog = fs.readFileSync(new URL('../katalog.txt', import.meta.url), 'utf8').trim().split('\n');
const p = (x) => ({ id: 'a', nazev: 'Kreatin', obsah: 500, jednotka: 'g', davka: 5, krat: 1, dny: [0, 1, 2, 3, 4, 5, 6], zasoba: 50, od: '2026-12-27', druh: 'kreatin', ...x });

test('zásoba ubývá podle rozvrhu a vynechané dny se nepočítají', () => {
  assert.equal(J.zbyva(p(), '2026-12-27'), 50);
  assert.equal(J.zbyva(p(), '2026-12-30'), 35);
  assert.equal(J.zbyva(p({ vynech: { '2026-12-28': 1 } }), '2026-12-30'), 40);
  assert.equal(J.zbyva(p({ krat: 2 }), '2026-12-30'), 20);
  assert.equal(J.zbyva(p(), '2027-02-01'), 0);
  assert.equal(J.zbyva(p({ pauza: true }), '2027-02-01'), 50);
});
test('den, kdy dojde', () => {
  assert.equal(J.dojde(p(), '2026-12-27'), '2027-01-06');
  assert.equal(J.dnuDo(p(), '2026-12-30'), 7);
  assert.equal(J.dojde(p({ zasoba: 3 }), '2026-12-27'), '2026-12-27');
  assert.equal(J.dojde(p({ dny: [0] }), '2026-12-27'), '2027-03-08'); // 27. 12. 2026 je neděle, bere se v pondělí
  assert.equal(J.dojde(p({ pauza: true }), '2026-12-27'), null);
});
test('přechod na letní čas nerozhodí dny', () => {
  assert.equal(J.posun('2027-03-27', 2), '2027-03-29');
  assert.equal(J.rozdil('2026-10-24', '2026-10-26'), 2);
  assert.equal(J.denTydne('2026-12-27'), 6);
});
test('dokoupení přičte k tomu, co ještě zbývá', () => {
  const n = J.dokup(p({ objednano: '2026-12-28' }), '2026-12-30', 2, 399);
  assert.deepEqual([n.zasoba, n.od, n.cena, n.objednano, n.nakupy.length], [1035, '2026-12-30', 399, '', 1]);
});
test('obsah balení z názvů i adres', () => {
  const t = { 'gymbeam-hydro-whey-dh-32-2-5-kg': [2500, 'g'], 'fitsport-100-3x-550-g': [1650, 'g'], 'maxx-gain-15-10-000-g': [10000, 'g'], 'whey-80-2250-g': [2250, 'g'], 'iso-100-900-g': [900, 'g'], 'Whey 80 900 g': [900, 'g'],
    'Vilgain Creatin 180 cps.': [180, 'cps'], 'Bez příchuti, kapsle, 180 tbl., 180 g': [180, 'cps'], '2,27 kg': [2270, 'g'], '1 000 g': [1000, 'g'], 'now-1000-mg-100-softgels': [100, 'cps'], 'amix-tbl-120': [120, 'cps'], 'kapsle, počet tablet 90': [90, 'cps'], 'Kolagen 12 x 25 ml': [300, 'ml'] };
  for (const [k, [n, j]] of Object.entries(t)) assert.deepEqual(J.obsah(k), { n, j }, k);
  assert.equal(J.obsah('walmark-horcik-200-mg'), null);
  assert.equal(J.obsah('GymBeam Omega 3'), null);
});
test('druh podle názvu, značka Myprotein nemate', () => {
  const t = { 'Myprotein Creatine Monohydrate': 'kreatin', 'Myprotein Impact Whey': 'syrovatka', 'GymBeam Omega 3': 'omega3', 'Nutrend Casein': 'kasein', 'Vilgain Hořčík bisglycinát': 'horcik', 'GymBeam True Mass': 'gainer', 'Vitamin D3 2000 IU': 'vitamind' };
  for (const [k, d] of Object.entries(t)) assert.equal(J.druh(k), d, k);
});
test('čárové a QR kódy', () => {
  assert.deepEqual(J.rozeberKod('4006381333931'), { ean: '4006381333931' });
  assert.equal(J.ean('4006381333931'), '4006381333931');
  assert.equal(J.ean('4006381333932'), '');
  assert.equal(J.ean('036000291452'), '0036000291452');
  assert.deepEqual(J.rozeberKod('https://id.gs1.org/01/04006381333931/10/ABC'), { ean: '4006381333931' });
  assert.deepEqual(J.rozeberKod('https://www.zbozi.cz/vyrobek/gymbeam-omega-3/?varianta=60-cps'), { slug: 'gymbeam-omega-3?varianta=60-cps' });
  assert.equal(J.rozeberKod('https://gymbeam.cz/true-whey-protein-gymbeam.html').hledej, 'true whey protein gymbeam');
});
test('hledání v katalogu, česky i anglicky', () => {
  assert.equal(J.hledejVKatalogu(katalog, 'gymbeam true whey')[0], 'gymbeam-true-whey-protein-1000-g');
  assert.ok(J.hledejVKatalogu(katalog, 'nutrend kreatin').some((s) => s.startsWith('nutrend-creatine-monohydrate')));
  assert.deepEqual(J.hledejVKatalogu(katalog, '  '), []);
});
test('náhrady jsou stejného druhu a jednotky', () => {
  const k = J.kandidati(p({ slug: 'vilgain-kreatin-monohydrat-500-g' }), katalog);
  assert.ok(k.length > 6);
  for (const s of k) { assert.equal(J.druh(s), 'kreatin'); assert.equal(J.obsah(s).j, 'g'); }
});
const ceny = {
  'a-kreatin-500-g': { n: 'A Kreatin 500 g', c: 400, o: [['Obchod', 400, 65, 1]], v: [], p: ['500 g'], s: [['b-kreatin-500-g', 'B Kreatin 500 g', 300, ['prášek', '500 g'], ''], ['c-whey-1000-g', 'C Whey 1000 g', 100, ['1000 g'], ''], ['d-kreatin-100-cps', 'D Kreatin 100 cps', 50, [], '']] },
  'e-kreatin-1-kg': { n: 'E Kreatin 1 kg', c: 700, o: [], v: [], p: [], s: [] },
};
test('levnější náhrady se srovnají podle ceny za gram', () => {
  const r = J.podobne(p({ slug: 'a-kreatin-500-g' }), ceny);
  assert.deepEqual(r.map((x) => [x.k, Math.round(x.usetri * 1000)]), [['b-kreatin-500-g', 250], ['e-kreatin-1-kg', 125]]);
});
test('větší balení stejného výrobku se nabídne, stejné s jinou příchutí jen když je levnější', () => {
  const c = { 'g-omega-3?varianta=60-cps': { n: 'G Omega 3', c: 107, o: [], p: ['Kapsle', 'počet tablet 60'], s: [], v: [['60-cps', '60 cps.', 107], ['120-cps', '120 cps.', 120]] } };
  const r = J.podobne(p({ druh: 'omega3', jednotka: 'cps', obsah: 60, slug: 'g-omega-3?varianta=60-cps' }), c);
  assert.deepEqual(r.map((x) => x.k), ['g-omega-3?varianta=120-cps']);
});
test('upozornění včas, s cenou stejného i levnějšího, a po objednání mlčí', () => {
  const x = p({ slug: 'a-kreatin-500-g', zasoba: 40 }), u = J.upozorneni([x], ceny, {}, '2026-12-27', 10);
  assert.equal(u.length, 1);
  assert.match(u[0].titulek, /zbývá na 8 dní/);
  assert.match(u[0].text, /Stejný stojí 400 Kč \(Obchod\)[\s\S]*B Kreatin 500 g za 300 Kč, o 25 %/);
  assert.equal(J.upozorneni([{ ...x, objednano: '2026-12-27' }], ceny, {}, '2026-12-27').length, 0);
  assert.equal(J.upozorneni([{ ...x, zasoba: 400 }], ceny, {}, '2026-12-27').length, 0);
});
test('sleva se hlásí až proti historii', () => {
  const x = p({ slug: 'a-kreatin-500-g', zasoba: 400 }), h = (c) => ({ 'a-kreatin-500-g': Array.from({ length: 8 }, (_, i) => [`2026-12-1${i}`, c]) });
  assert.deepEqual(J.sleva(x, ceny, h(500)), { ted: 400, obvykle: 500 });
  assert.equal(J.sleva(x, ceny, h(420)), null);
  assert.equal(J.sleva(x, ceny, {}), null);
});

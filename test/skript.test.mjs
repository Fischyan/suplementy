import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spustSkript } from './tabulka.mjs';

const stranky = JSON.parse(fs.readFileSync(new URL('./stranky.json', import.meta.url), 'utf8'));
export const html = (d) => `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: d ? { data: d } : {} } })}</script></html>`;
const odp = (kod, t = '') => ({ getResponseCode: () => kod, getContentText: () => t });
const start = (fetch) => { const s = spustSkript({}, { fetch }), klic = s.klic(); return { ...s, post: (o) => s.post({ klic, ...o }), surove: s.post }; };
const web = (u) => { const d = stranky[/vyrobek\/([^/]+)/.exec(u)[1]]; return d ? odp(200, html(d)) : odp(404); };

test('bez klíče nic nevydá', () => {
  const s = start(web);
  assert.ok(s.surove({ akce: 'sync', klic: 'x' }).chyba);
  assert.ok(s.surove('nesmysl').chyba);
});
test('srovnání: novější zápis vyhrává a druhé zařízení dostane jen změny', () => {
  const s = start(web), z = (t, nazev) => [{ id: 'a1', t, d: { nazev, obsah: 500 } }];
  assert.equal(s.post({ akce: 'sync', zmeny: z(10, 'Kreatin') }).polozky.length, 1);
  const r = s.post({ akce: 'sync', od: 1, zmeny: z(5, 'Starý') });
  assert.equal(r.polozky.length, 0);
  assert.equal(s.post({ akce: 'sync' }).polozky[0].d.nazev, 'Kreatin');
  assert.equal(s.post({ akce: 'sync', od: 1, zmeny: z(20, 'Nový') }).rev, 2);
  assert.equal(s.sheets['Přehled'].h[1][0], 'Nový');
});
test('přečte cenu, obchody, varianty i podobné', () => {
  const o = start(web).post({ akce: 'ceny', k: ['vilgain-kreatin-monohydrat-500-g', 'neni-takovy'] }).ceny;
  const z = o['vilgain-kreatin-monohydrat-500-g'];
  assert.equal(z.n, 'Vilgain Kreatin monohydrát 500 g');
  assert.equal(z.c, 399);
  assert.equal(z.o[0][0], 'vilgain.cz');
  assert.ok(z.v.length >= 2 && z.s.length > 5);
  assert.ok(z.s.every((x) => /^[a-z0-9-]+(\?varianta=[a-z0-9-]+)?$/.test(x[0]) && x[2] > 0), JSON.stringify(z.s.map((x) => x[0])));
  assert.ok(o['neni-takovy'].neni);
});
test('přečte i hotovou stránku bez datového bloku, jakou dostávají servery Googlu', () => {
  const s = start(() => odp(200, fs.readFileSync(new URL('./stranka-google.html', import.meta.url), 'utf8')));
  const z = s.post({ akce: 'ceny', k: ['gymbeam-omega-3'] }).ceny['gymbeam-omega-3'];
  assert.deepEqual([z.n, z.zn, z.vn, z.c, z.p], ['GymBeam Omega 3', 'GymBeam', '60 cps.', 107, ['Kapsle', 'počet tablet 60']]);
  assert.deepEqual(z.o, [['Fit & Zdraví', 107, 0, 0], ['Alza.cz', 119, 49, 1]]);
  assert.deepEqual(z.v, [['60-cps', '60 cps.', 107], ['240-cps', '240 cps.', 1279]]);
  assert.deepEqual(z.s, [['mycomedica-reishi?varianta=90-cps', 'MycoMedica Reishi, 90 cps.', 515, ['Kapsle', 'počet tablet 90'], 'https://d25-a.sdn.cz/d_25/c_img_H_Ck/mU3Bfbg.png']]);
  assert.equal(z.img, 'https://d25-a.sdn.cz/d_25/c_img_gR_DQ/oKQ6VS.webp');
});
test('prázdná kostra stránky se zkusí znovu', () => {
  let n = 0;
  const s = start((u) => (n++ < 2 ? odp(200, html(null)) : web(u)));
  assert.equal(s.post({ akce: 'ceny', k: ['gymbeam-omega-3'] }).ceny['gymbeam-omega-3'].c, 107);
  assert.equal(n, 3);
});
test('na pozadí stahuje jen hlídané, jednou denně, a výpadek nesmaže starou cenu', () => {
  let n = 0, spadlo = false;
  const s = start((u) => { n++; return spadlo ? odp(503) : web(u); });
  s.post({ akce: 'sync', hlidat: { mam: ['gymbeam-omega-3', '../zle'], podobne: ['vilgain-kreatin-monohydrat-500-g'] } });
  s.ctx.naPozadi(); assert.equal(n, 2);
  s.ctx.naPozadi(); assert.equal(n, 2);
  const o = s.post({ akce: 'sync' });
  assert.equal(Object.keys(o.ceny).length, 2);
  assert.equal(o.historie['gymbeam-omega-3'][0][1], 107);
  assert.equal(Object.keys(s.post({ akce: 'sync', ceny: o.cenyKdy }).ceny).length, 0);
  // den nato web neodpovídá
  const r = s.sheets.Ceny.h.find((x) => x[0] === 'gymbeam-omega-3'), z = JSON.parse(r[2]); z.kdy -= 25 * 36e5; r[2] = JSON.stringify(z);
  spadlo = true; s.ctx.naPozadi();
  const po = s.post({ akce: 'sync' });
  assert.equal(po.ceny['gymbeam-omega-3'].c, 107);
  assert.match(po.chyba_cen, /Zboží/);
});
test('stránka nastavení se ukáže jen s heslem a bez něj neprozradí klíč', () => {
  const s = start(web), html = [];
  s.ctx.HtmlService = { createHtmlOutput: (h) => { html.push(h); return { setTitle() { return this; }, addMetaTag() { return this; } }; } };
  const spoustece = [];
  s.ctx.ScriptApp = { getProjectTriggers: () => [], newTrigger: (f) => ({ timeBased: () => ({ everyHours: () => ({ create: () => spoustece.push(f) }) }) }) };
  const jdi = (n) => s.ctx.doGet({ parameter: n === undefined ? {} : { nastavit: n } });
  jdi('x'); jdi(); jdi('undefined'); s.ctx.doGet();
  assert.equal(html.length, 0);
  s.ctx.VSTUP = 'tajne'; jdi('x'); jdi(); assert.equal(html.length, 0);
  jdi('tajne');
  assert.deepEqual(spoustece, ['naPozadi']);
  assert.match(html[0], /107 Kč/); assert.doesNotMatch(html[0], /klic=/);
  s.ctx.ADRESA_WEBU = 'https://script.google.com/macros/s/abc/exec'; jdi('tajne');
  assert.match(html[1], /suplementy\/#klic=/);
});

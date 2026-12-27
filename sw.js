// Celá appka se uloží do telefonu, takže se otevře i bez signálu. Zásoby drží IndexedDB.
import { upozorneni, dnesIso } from './js/jadro.js';
import * as D from './js/data.js';

const VERZE = 'suplementy-v1', FOTKY = 'suplementy-fotky';
const SOUBORY = ['./', 'app.css', 'manifest.webmanifest', 'ikona.svg', 'ikona-192.png', 'ikona-512.png', 'katalog.txt',
  'js/app.js', 'js/jadro.js', 'js/data.js', 'js/sken.js', 'vendor/zbar.js', 'vendor/zbar.wasm', 'fonty/archivo.woff2', 'fonty/archivo-ext.woff2'];
const JE_FOTKA = /^https:\/\/([\w-]+\.sdn\.cz|images\.openfoodfacts\.org)\//;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERZE).then((c) => c.addAll(SOUBORY.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Na stejné doméně běží i jiné appky, jejich uložené kopie se nesmí smazat.
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => /^suplementy-v\d+$/.test(x) && x !== VERZE).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (JE_FOTKA.test(u.href) && e.request.destination === 'image') {
    e.respondWith(caches.open(FOTKY).then(async (c) => {
      const mam = await c.match(u.href);
      if (mam) return mam;
      const r = await fetch(e.request);
      if (r.ok || r.type === 'opaque') c.put(u.href, r.clone()).catch(() => {});
      return r;
    }));
    return;
  }
  if (u.origin !== location.origin) return;
  const klic = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(VERZE).then((c) => c.match(klic, { ignoreSearch: true })).then((o) => o || fetch(e.request)));
});

// Párkrát denně se telefon podívá, co dochází a co zlevnilo, i když je appka zavřená. Zapíná se v Nastavení.
async function zkontroluj() {
  await D.otevri();
  if (!D.kv.oznameni) return;
  if (D.kv.spojeni) await D.srovnej(); // bez signálu se hlásí podle toho, co telefon ví
  const vse = upozorneni(D.seznam(), D.kv.ceny, D.kv.historie, dnesIso(), D.kv.nast.predstih), videno = D.kv.videno || [];
  for (const u of vse.filter((x) => !videno.includes(x.klic)).slice(0, 4)) {
    await self.registration.showNotification(u.titulek, { body: u.text, icon: 'ikona-192.png', tag: u.klic, data: u.kam });
  }
  D.kv.videno = vse.map((x) => x.klic);
  await D.uloz('videno');
}
self.addEventListener('periodicsync', (e) => { if (e.tag === 'zasoby') e.waitUntil(zkontroluj()); });
self.addEventListener('message', (e) => { if (e.data === 'zkontroluj') e.waitUntil(zkontroluj()); });
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((o) => (o[0] ? o[0].navigate(`./${e.notification.data}`).then((w) => w.focus()) : self.clients.openWindow(`./${e.notification.data}`))));
});

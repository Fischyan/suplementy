# Suplementy

Appka do telefonu, která hlídá zásoby suplementů: naskenuješ kód, zapíšeš denní dávku a ona včas řekne, co dochází, kde to stojí nejmíň a co podobného vyjde levněji. Funguje i bez signálu.

V tomhle repozitáři je jen prázdná appka. **Žádné zásoby ani spotřeba tu nejsou.** Ty drží telefon a soukromá Google tabulka majitele.

- `index.html`, `app.css`, `js/`: appka bez sestavování, nasazuje ji GitHub Pages z větve `gh-pages` (`git push origin main main:gh-pages`)
- `js/jadro.js`: všechny výpočty (spotřeba, obsah balení, druhy, srovnání cen, upozornění), bez sítě a bez obrazovky
- `sw.js`: ukládá appku do zařízení a posílá oznámení; při každé změně souborů zvedni `VERZE`
- `katalog.txt`: adresy suplementů na Zboží.cz pro hledání offline, vybrané z veřejné mapy webu (`zbozi.cz/sitemap/index.xml`, soubory `d*.xml.gz`)
- `skript/Kod.gs`: Apps Script k tabulce (úložiště a ceny). Čte jen stránky `/vyrobek/`, vyhledávání Zboží.cz robotům zakazuje. Časový spouštěč volá každou hodinu `naPozadi`: co je doma, kontroluje jednou denně, možné náhrady jednou týdně
- `vendor/`: čtečka kódů [zbar-wasm](https://github.com/undecaf/zbar-wasm) (LGPL 2.1), použije se tam, kde ji nemá prohlížeč
- `fonty/`: [Archivo](https://github.com/Omnibus-Type/Archivo) (SIL OFL 1.1)

Zkoušky: `npm test`

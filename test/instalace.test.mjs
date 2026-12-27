import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
// Id se skládá z domény, ne ze složky. „./“ by bylo stejné jako u Knihovny a Android by appky bral jako jednu.
test('appka má vlastní id, i když na doméně běží další', () => {
  const m = JSON.parse(fs.readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(new URL(m.id, 'https://fischyan.github.io').href, 'https://fischyan.github.io/suplementy/');
});

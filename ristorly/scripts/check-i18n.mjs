// Static i18n check (no dependencies): every key used in code exists in English, and
// translations only use known keys and the same {placeholders} as English.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../src/', import.meta.url).pathname;
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const parse = (file) => {
  const src = readFileSync(file, 'utf8');
  const map = {};
  for (const m of src.matchAll(/^\s*'([\w.]+)':\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"),?\s*$/gm)) map[m[1]] = (m[2] ?? m[3]).replace(/\\'/g, "'");
  return map;
};
const en = parse(root + 'i18n/messages/en.ts');
const problems = [];

// 1. keys used in code
const used = new Set();
for (const f of walk(root).filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes('/messages/'))) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\b(?:t|tp)\(\s*'([\w.]+)'/g)) used.add(m[1].replace(/$/, ''));
  for (const m of src.matchAll(/'((?:v|err|msg)\.\w+)'/g)) used.add(m[1]);
  for (const m of src.matchAll(/labelKey: '([\w.]+)'/g)) used.add(m[1]);
  for (const m of src.matchAll(/pageTitle\('([\w.]+)'\)/g)) used.add(m[1]);
}
const dynamic = { 'role.': ['owner', 'manager', 'cashier', 'waiter', 'kitchen', 'inventory_manager'], 'sub.status.': ['trialing', 'active', 'past_due', 'grace', 'expired', 'canceled'] };
for (const [p, vs] of Object.entries(dynamic)) vs.forEach((v) => used.add(p + v));
for (const k of used) {
  if (en[k] === undefined && en[k + '.one'] === undefined) problems.push(`missing in en: ${k}`);
}
// 2. translations
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
for (const lang of ['lg', 'sw']) {
  const tr = parse(root + `i18n/messages/${lang}.ts`);
  let n = 0;
  for (const [k, v] of Object.entries(tr)) {
    n++;
    if (en[k] === undefined) problems.push(`${lang}: unknown key ${k}`);
    else if (ph(en[k]) !== ph(v)) problems.push(`${lang}: placeholder mismatch in ${k}`);
  }
  console.log(`${lang}: ${n}/${Object.keys(en).length} keys translated (rest fall back to English)`);
}
console.log(`keys in en: ${Object.keys(en).length}, used in code: ${used.size}`);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('i18n check OK');

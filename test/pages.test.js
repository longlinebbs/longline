// The browser's files: whatever one of them takes from another is really there. A page with one wrong name in it does not open at all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
const root = path.join(import.meta.dirname, '..'), files = [path.join(root, 'web'), ...readdirSync(path.join(root, 'modules')).map(m => path.join(root, 'modules', m, 'web'))].filter(existsSync).flatMap(d => readdirSync(d).filter(f => f.endsWith('.js')).map(f => path.join(d, f)));
const gives = src => { const out = new Set(); for (const [, kind, rest] of src.matchAll(/(?:^|;)\s*export (async function\*?|function\*?|class|const|let) (.*)$/gm)) { if (/^[cl](onst|et)/.test(kind)) { for (const m of rest.matchAll(/(?:^|, )([\w$]+)(?= =|,|;)/g)) out.add(m[1]); for (const m of (rest.match(/^\{([^}]*)\}/)?.[1] || '').matchAll(/\w+/g)) out.add(m[0]); } else out.add(rest.match(/^[\w$]+/)[0]); } for (const m of src.matchAll(/^\s*export \{([^}]*)\}/gm)) for (const x of m[1].split(',')) out.add(x.trim().split(' as ').pop()); return out; };
test('every name a page file takes from another is there', () => {
  let n = 0; for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/^import (?:\w+, )?\{([^}]*)\} from '([^']+)'/gm)) { const from = m[2].startsWith('/') ? path.join(root, 'web', m[2]) : path.join(path.dirname(f), m[2]); if (!existsSync(from)) { assert.ok(m[2].startsWith('/'), `${f}: ${m[2]} is not there`); continue; } const has = gives(readFileSync(from, 'utf8')); for (const x of m[1].split(',').map(s => s.trim().split(' as ')[0]).filter(Boolean)) { n++; assert.ok(has.has(x), `${path.relative(root, f)} takes ${x} from ${m[2]}, which does not give it`); } }
  assert.ok(n > 200, String(n));
});
test('a class that code puts on a list has no other use', () => {
  const at = f => readFileSync(path.join(root, 'modules/desktop/web', f), 'utf8'), name = at('strip.js').match(/classList\.add\('([\w-]+)'\)/)[1]; for (const m of at('desktop.css').matchAll(new RegExp(`\\.${name}(?![\\w-])(\\S*)`, 'g'))) assert.match(m[1], /^\.more-[lr]::/, 'it gives a list its arrows, and must not change how the list lies'); for (const f of files) if (!f.endsWith('strip.js')) assert.ok(!readFileSync(f, 'utf8').includes(name), f);
});

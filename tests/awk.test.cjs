// Tests for the original AWK Quest game (now at awk/games/awk/index.html).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'awk', 'games', 'awk', 'index.html'), 'utf8');
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)?.[1];
assert.ok(script, 'inline game script exists');
const sandbox = { document: { getElementById: () => ({ addEventListener() {} }), addEventListener() {} }, setTimeout() {} };
vm.createContext(sandbox);
vm.runInContext(script, sandbox);
const { levels, MiniAwk } = vm.runInContext('({ levels, MiniAwk })', sandbox);

assert.equal(levels.length, 24, 'AWK Quest keeps its original 24 levels');
assert.deepEqual(Array.from(levels, x => x.id), Array.from({ length: 24 }, (_, i) => i + 1));
assert.ok(levels.every(x => x.mission.en && x.mission.ko && x.hints.en.length === 3 && x.hints.ko.length === 3));
assert.match(html, /href="\.\.\/\.\.\/"/, 'AWK game links back to the arcade hub');
assert.doesNotMatch(html, /UnixSimulator|kind:"unix"/, 'no Unix-command content inside the AWK game');
for (const level of levels) {
  const answer = level.hints.en[2].replace(/^Answer: /, '');
  const result = new MiniAwk().execute(answer, level.data);
  assert.equal(result.error, undefined, `AWK level ${level.id}: ${result.error}`);
  assert.equal(result.output, level.expected, `AWK level ${level.id}`);
}
console.log(`PASS: AWK Quest, ${levels.length} levels, EN/KO data, answers verified`);

// Tests for the arcade hub: landing links, shared engine, and the three
// simulated-command games (lsof / processes / services).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

// --- hub links to four separate games ---
const hub = read('awk/index.html');
for (const route of ['games/lsof/', 'games/grep/', 'games/processes/', 'games/services/', 'games/awk/']) {
  assert.match(hub, new RegExp(`href=["']${route}["']`), `hub links to ${route}`);
  assert.ok(fs.existsSync(path.join(root, 'awk', route, 'index.html')), `${route} is a standalone page`);
}
assert.match(hub, /Newly added · 방금 추가됨/, 'hub keeps the recently-added list');

// --- each simulated game ---
const engine = read('awk/games/shared/engine.js');
const GAMES = { lsof: 5, grep: 6, processes: 5, services: 5 };
for (const [dir, levelCount] of Object.entries(GAMES)) {
  const html = read(`awk/games/${dir}/index.html`);
  assert.match(html + engine, /simulated/, `${dir} labels itself simulated`);
  assert.match(html, /new TerminalGame\(GAME\)/, `${dir} uses the shared engine`);
  const ctx = { JSON };
  vm.createContext(ctx);
  vm.runInContext(engine, ctx);
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  for (const s of inline) vm.runInContext(s, ctx);
  const { GAME, TerminalGame } = vm.runInContext('({ GAME, TerminalGame })', ctx);
  assert.equal(GAME.levels.length, levelCount, `${dir} level count`);
  assert.ok(GAME.levels.every(lv => lv.mission.en && lv.mission.ko && lv.hints.en.length === 3 && lv.hints.ko.length === 3), `${dir} bilingual`);
  for (const [i, lv] of GAME.levels.entries()) {
    const game = new TerminalGame(GAME);
    game.idx = i;
    const answer = lv.hints.en[2].replace(/^Answer: /, '');
    const r = game.check(answer);
    assert.equal(r.error, undefined, `${dir} level ${lv.id} answer error: ${r.error}`);
    assert.ok(r.ok, `${dir} level ${lv.id}: answer output/state mismatch (out=${JSON.stringify(r.out)}, stateOk=${r.stateOk})`);
    // every game rejects shell chaining and unknown commands
    const bad = game.check(`${answer} ; rm -rf /`);
    assert.ok(bad.error || !bad.ok, `${dir} level ${lv.id}: chained command must not pass`);
    const junk = game.check('rm -rf /');
    assert.ok(junk.error || !junk.ok, `${dir}: rm must not pass`);
  }
}

// --- game-specific semantics ---
const loadGame = dir => {
  const html = read(`awk/games/${dir}/index.html`);
  const ctx = { JSON };
  vm.createContext(ctx);
  vm.runInContext(engine, ctx);
  for (const s of [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])) vm.runInContext(s, ctx);
  const { GAME, TerminalGame } = vm.runInContext('({ GAME, TerminalGame })', ctx);
  return { GAME, TerminalGame };
};
const proc = loadGame('processes');
{
  const { GAME, TerminalGame } = proc;
  const g = new TerminalGame(GAME);
  g.idx = 1; // SIGTERM ignored on stuck webapp
  const soft = g.check('kill 4242');
  assert.ok(soft.out === '' && !soft.ok && !soft.stateOk, 'SIGTERM on stuck process runs but does not solve');
  g.idx = 2;
  const wrong = g.check('pkill webapp');
  assert.ok(wrong.out === '' && !wrong.ok, 'pkill webapp leaves workers running => not solved');
  g.idx = 0;
  const badPid = g.check('kill 99999');
  assert.ok(badPid.error, 'kill unknown PID errors like real kill');
}
const lsof = loadGame('lsof');
{
  const { GAME, TerminalGame } = lsof;
  const g = new TerminalGame(GAME);
  g.idx = 0;
  assert.ok(g.check('lsof -i :9999').error, 'lsof no-listener error');
  g.idx = 3;
  assert.equal(g.check('lsof -i :3000').ok, false, '-t variant required for PID-only level');
}
const svc = loadGame('services');
{
  const { GAME, TerminalGame } = svc;
  const g = new TerminalGame(GAME);
  g.idx = 0;
  assert.ok(g.check('systemctl status missing.service').error, 'unknown unit errors like systemctl');
  g.idx = 2;
  const touched = g.check('systemctl stop nginx.service'); // right syntax, wrong target
  assert.ok(touched.out === '' && !touched.ok, 'stopping the wrong unit must not solve');
}
const grep = loadGame('grep');
{
  const { GAME, TerminalGame } = grep;
  const g = new TerminalGame(GAME);
  g.idx = 0;
  assert.ok(g.check('grep -r aaaa SAMPLE.txt').error, 'unsupported grep flag rejected');
  assert.ok(g.check('cat OTHER.txt | grep aaaa').error, 'unknown file errors like cat');
  assert.ok(g.check('cat SAMPLE.txt | sort | grep a').error, 'multi-pipe chaining rejected');
  const nm = g.check('grep zzz SAMPLE.txt');
  assert.ok(nm.out === '' && !nm.ok, 'no match => empty output, not solved');
  // line-number prefixes: match lines get ':', context lines get '-'
  g.idx = 4;
  const r = g.check('cat SAMPLE.txt | grep -n -B2 "aaaa"');
  assert.ok(r.ok && /^2-/.test(r.out) && /\n4:WARN/.test(r.out), 'grep -n uses : for matches and - for context');
}
console.log('PASS: hub + 4 simulated games (' + Object.values(GAMES).reduce((a, b) => a + b, 0) + ' levels) + semantics + rejections');

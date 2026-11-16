// Headless smoke test: the shared engine's boot -> type -> submit -> solve flow,
// using a minimal DOM stub (no browser available in this sandbox).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const engine = read('awk/games/shared/engine.js');

function makeDom() {
  const els = new Map();
  const el = id => {
    if (!els.has(id)) els.set(id, {
      id, textContent: '', innerHTML: '', value: '', disabled: false,
      style: {}, className: '', onclick: null,
      classList: { add(c) { this._s = this._s || new Set(); this._s.add(c); }, remove(c) { (this._s = this._s || new Set()).delete(c); }, contains(c) { return (this._s || new Set()).has(c); } },
      addEventListener(ev, fn) { this._handlers = this._handlers || {}; this._handlers[ev] = fn; },
      focus() {}
    });
    return els.get(id);
  };
  return { document: { getElementById: el, addEventListener() {} }, setTimeout(fn) { fn(); } };
}

for (const dir of ['lsof', 'grep', 'processes', 'services']) {
  const LEVEL_COUNT = { lsof: 5, grep: 6, processes: 5, services: 5 }[dir];
  const html = read(`awk/games/${dir}/index.html`);
  const dom = makeDom();
  const ctx = { JSON, document: dom.document, setTimeout: dom.setTimeout };
  vm.createContext(ctx);
  vm.runInContext(engine, ctx);
  for (const s of [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])) vm.runInContext(s, ctx);

  // boot already ran (page boots when document exists)
  const input = dom.document.getElementById('terminalInput');
  assert.ok(!input.disabled, `${dir}: input enabled at start`);
  assert.match(dom.document.getElementById('missionText').textContent, /.+/, `${dir}: mission rendered`);
  assert.equal(dom.document.getElementById('progressText').textContent, `Level 1 / ${LEVEL_COUNT}`);

  // wrong command shows an error, level stays open
  input.value = 'rm -rf /';
  const game = vm.runInContext('game', ctx);
  game.submit();
  assert.equal(dom.document.getElementById('resultHeader').textContent, 'Error');
  assert.ok(!game.levelSolved, `${dir}: junk input does not solve`);

  // right answer solves level 1, score increases, Enter (not mouse) advances
  const answer = game.levels[0].hints.en[2].replace(/^Answer: /, '');
  input.value = answer;
  game.submit();
  assert.ok(game.levelSolved, `${dir}: answer solves level 1`);
  assert.ok(game.score > 0, `${dir}: score awarded`);
  assert.equal(input.disabled, false, `${dir}: input stays live after solving`);
  assert.equal(dom.document.getElementById('btnNext').style.display, '');
  assert.equal(dom.document.getElementById('successMsg').classList.contains('visible'), true);
  // scenario file name is always visible (grep game has a file; others do not)
  const fileLine = dom.document.getElementById('scenarioFile').textContent;
  if (dir === 'grep') assert.equal(fileLine, '\ud83d\udcc4 \ud30c\uc77c \u00b7 File: SAMPLE.txt', `${dir}: file name shown`);
  else assert.equal(fileLine, '', `${dir}: no spurious file line`);

  // Enter advances to level 2 without clicking Next
  input._handlers.keydown({ key: 'Enter', preventDefault() {} });
  assert.equal(game.idx, 1);
  assert.equal(dom.document.getElementById('progressText').textContent, `Level 2 / ${LEVEL_COUNT}`);
  if (dir === 'grep') assert.equal(dom.document.getElementById('scenarioFile').textContent, '\ud83d\udcc4 \ud30c\uc77c \u00b7 File: SAMPLE.txt', `${dir}: file name persists on later levels`);
  game.showHint(); game.showHint(); game.showHint();
  assert.match(dom.document.getElementById('hintText').textContent, /(Answer|정답): /, `${dir}: hint 3 shows answer`);
  assert.equal(dom.document.getElementById('btnHint').disabled, true);

  // Enter key through the wired handler works too
  input.value = game.levels[1].hints.en[2].replace(/^Answer: /, '');
  input._handlers.keydown({ key: 'Enter', preventDefault() {} });
  assert.ok(game.levelSolved, `${dir}: Enter key submits`);

  // run the whole game to completion
  while (game.idx < game.levels.length - 1) {
    game.next();
    input.value = game.levels[game.idx].hints.en[2].replace(/^Answer: /, '');
    game.submit();
  }
  game.next(); // past last level
  const complete = dom.document.getElementById('app');
  assert.match(complete.innerHTML, /Quest complete!/, `${dir}: completion screen rendered`);
  assert.equal(game.solved, LEVEL_COUNT, `${dir}: all levels solved`);
}
console.log('PASS: engine boot/submit/hint/complete flow for all 4 command games');

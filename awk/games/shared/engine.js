// Shared quiz engine for the command-arcade games (lsof / processes / services).
// Pages define `GAME = { title, levels, run(command, world) }` and boot us.
// All commands run against a per-level simulated world, never a real shell.
class TerminalGame {
  constructor(cfg) {
    this.cfg = cfg;
    this.levels = cfg.levels;
    this.idx = 0; this.lang = 'en';
    this.hintIdx = 0; this.hintsUsed = 0;
    this.solved = 0; this.skipped = 0; this.score = 0;
    this.levelSolved = false;
  }
  freshWorld(lv) { return JSON.parse(JSON.stringify(lv.world)); }
  run(command, world) {
    try { return this.cfg.run(command, world); }
    catch (e) { return { error: 'Execution error: ' + e.message }; }
  }
  check(command) {
    const lv = this.levels[this.idx];
    const world = this.freshWorld(lv);
    const r = this.run(command, world);
    if (r.error) return { error: r.error };
    const norm = s => String(s).split('\n').map(l => l.trimEnd()).join('\n').replace(/\n+$/, '');
    const out = r.output === undefined ? '' : String(r.output);
    const stateOk = !lv.expect || !!lv.expect(world);
    return { ok: norm(out) === norm(lv.expected) && stateOk, out, stateOk };
  }
  // ---------- UI ----------
  boot() {
    const app = document.getElementById('app');
    app.innerHTML = `
      <div class="top">
        <a class="hub" href="../../">&larr; Arcade hub</a>
        <div class="topmeta"><span id="progressText"></span><span class="score">Score: <span id="scoreValue">0</span></span><button class="btn mini" id="btnLang">KO</button></div>
      </div>
      <h1 class="game-title" id="gameTitle">${this.cfg.title}</h1>
      <div class="level-row"><span class="level-title" id="levelTitle"></span><span class="level-badge" id="levelBadge"></span></div>
      <div class="mission"><span class="prompt-symbol">$ </span><span id="missionText"></span></div>
      <div class="panels">
        <div class="panel"><div class="panel-label">Scenario</div><div class="data" id="scenarioText"></div><div class="scenario-file" id="scenarioFile"></div></div>
        <div class="panel"><div class="panel-label">Expected Output</div><div class="data expected" id="expectedOutput"></div></div>
      </div>
      <div class="term" id="terminalBox">
        <div class="term-bar"><i class="dot r"></i><i class="dot y"></i><i class="dot g"></i><span>bash (simulated)</span></div>
        <div class="term-input"><span class="prompt-symbol">$</span><input type="text" id="terminalInput" autocomplete="off" spellcheck="false" placeholder="type a command..."></div>
      </div>
      <div class="result" id="resultArea" style="display:none">
        <div class="result-header" id="resultHeader">Your Output</div>
        <pre class="data" id="userOutput"></pre>
      </div>
      <div class="msg ok" id="successMsg"></div>
      <div class="msg fail" id="failMsg"></div>
      <div class="hint-box" id="hintBox"><div class="hint-label">Hint <span id="hintLevel">1</span>/3</div><div id="hintText"></div></div>
      <div class="actions">
        <button class="btn" id="btnHint">Hint</button>
        <button class="btn" id="btnReset">Reset</button>
        <button class="btn" id="btnSkip">Skip</button>
        <button class="btn next" id="btnNext" style="display:none">Next Level &rarr;</button>
      </div>`;
    const $ = id => document.getElementById(id);
    $('terminalInput').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); this.submit(); } });
    $('btnHint').onclick = () => this.showHint();
    $('btnReset').onclick = () => this.resetLevel();
    $('btnSkip').onclick = () => { if (!this.levelSolved) this.skipped++; this.next(); };
    $('btnNext').onclick = () => this.next();
    $('btnLang').onclick = () => this.toggleLang();
    this.loadLevel();
  }
  t(key) { return { next: 'Next Level →', hint: 'Hint', noHints: 'No more hints', success: 'Correct! (+{p}pt)', fail: 'Not quite — check the diff.', complete: 'Quest complete!', playAgain: 'Play Again' }[key]; }
  loadLevel() {
    const $ = id => document.getElementById(id);
    const lv = this.levels[this.idx];
    this.levelSolved = false; this.hintIdx = 0;
    $('progressText').textContent = `Level ${this.idx + 1} / ${this.levels.length}`;
    $('levelTitle').textContent = lv.title;
    const badge = $('levelBadge'); badge.textContent = lv.difficulty; badge.className = 'level-badge ' + lv.difficulty;
    $('missionText').textContent = lv.mission[this.lang];
    $('scenarioText').textContent = lv.input;
    const fname = (lv.world && lv.world.filename) || this.cfg.file || '';
    $('scenarioFile').textContent = fname ? '\ud83d\udcc4 \ud30c\uc77c \u00b7 File: ' + fname : '';
    $('expectedOutput').textContent = lv.expected === '' ? '(no output)' : lv.expected;
    $('terminalInput').value = ''; $('terminalInput').disabled = false;
    $('resultArea').style.display = 'none';
    $('successMsg').classList.remove('visible'); $('failMsg').classList.remove('visible');
    $('hintBox').classList.remove('visible');
    $('btnNext').style.display = 'none';
    $('btnHint').style.display = ''; $('btnHint').textContent = this.t('hint'); $('btnHint').disabled = false;
    $('scoreValue').textContent = this.score;
    setTimeout(() => $('terminalInput').focus(), 100);
  }
  fail(msg) {
    const f = document.getElementById('failMsg');
    f.textContent = msg; f.classList.add('visible');
  }
  submit() {
    if (this.levelSolved) { this.next(); return; }
    const $ = id => document.getElementById(id);
    const input = $('terminalInput').value.trim();
    if (!input) return;
    const r = this.check(input);
    $('resultArea').style.display = 'block';
    if (r.error) {
      $('resultHeader').textContent = 'Error';
      $('userOutput').textContent = r.error; $('userOutput').className = 'data error';
      this.fail(r.error); return;
    }
    $('resultHeader').textContent = 'Your Output';
    $('userOutput').textContent = r.out === '' ? '(no output)' : r.out;
    $('userOutput').className = 'data';
    if (r.ok) {
      $('userOutput').className = 'data user-output';
      this.levelSolved = true; this.solved++;
      const pts = Math.max(100 - this.hintIdx * 25, 10);
      this.score += pts; $('scoreValue').textContent = this.score;
      $('successMsg').textContent = this.t('success').replace('{p}', pts);
      $('successMsg').classList.add('visible'); $('failMsg').classList.remove('visible');
      $('terminalInput').focus();
      $('btnNext').style.display = ''; $('btnHint').style.display = 'none';
    } else {
      this.fail(this.t('fail'));
      const el = $('terminalBox'); el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 300);
    }
  }
  showHint() {
    if (this.levelSolved) return;
    const $ = id => document.getElementById(id);
    const lv = this.levels[this.idx];
    const hints = lv.hints[this.lang];
    if (this.hintIdx >= hints.length) return;
    $('hintLevel').textContent = this.hintIdx + 1;
    $('hintText').textContent = hints[this.hintIdx];
    $('hintBox').classList.add('visible');
    this.hintIdx++; this.hintsUsed++;
    if (this.hintIdx >= hints.length) { $('btnHint').textContent = this.t('noHints'); $('btnHint').disabled = true; }
    else $('btnHint').textContent = `Hint (${this.hintIdx}/${hints.length})`;
  }
  resetLevel() {
    const $ = id => document.getElementById(id);
    $('terminalInput').value = ''; $('terminalInput').disabled = false;
    $('resultArea').style.display = 'none';
    $('successMsg').classList.remove('visible'); $('failMsg').classList.remove('visible');
    if (!this.levelSolved) { this.hintIdx = 0; $('hintBox').classList.remove('visible'); $('btnHint').textContent = this.t('hint'); $('btnHint').disabled = false; }
    $('terminalInput').focus();
  }
  next() {
    this.idx++;
    if (this.idx >= this.levels.length) { this.showComplete(); return; }
    this.loadLevel();
  }
  showComplete() {
    const app = document.getElementById('app');
    app.innerHTML = `<div class="complete">
      <h1>${this.t('complete')}</h1>
      <div class="final-score">${this.score}</div>
      <p class="dim">Total score</p>
      <div class="stats">
        <div class="stat"><div class="stat-value">${this.solved}</div><div class="stat-label">Solved</div></div>
        <div class="stat"><div class="stat-value">${this.skipped}</div><div class="stat-label">Skipped</div></div>
        <div class="stat"><div class="stat-value">${this.hintsUsed}</div><div class="stat-label">Hints</div></div>
      </div>
      <a class="btn" href="../../">← Arcade hub</a>
      <button class="btn next" id="btnReplay">${this.t('playAgain')}</button>
    </div>`;
    document.getElementById('btnReplay').onclick = () => {
      this.idx = 0; this.score = 0; this.hintIdx = 0; this.hintsUsed = 0; this.solved = 0; this.skipped = 0;
      this.boot();
    };
  }
  toggleLang() {
    this.lang = this.lang === 'en' ? 'ko' : 'en';
    const $ = id => document.getElementById(id);
    $('btnLang').textContent = this.lang === 'en' ? 'KO' : 'EN';
    const lv = this.levels[this.idx];
    $('missionText').textContent = lv.mission[this.lang];
    if (this.hintIdx > 0 && $('hintBox').classList.contains('visible')) $('hintText').textContent = lv.hints[this.lang][this.hintIdx - 1];
  }
}

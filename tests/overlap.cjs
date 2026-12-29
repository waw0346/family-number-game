// 숫자 소리와 다른 소리의 겹침 시험 (v3.2.0): 숫자가 나오는 동안(시작 ~ 끝 + 0.15초) 다른 말소리·효과음·배경음악이 0건인지, 숫자가 끊기지 않는지.
// 소리를 내는 모든 일(말하기, 녹음 숫자, 발진기·잡음 재생, 배경음악 크기)에 시각을 찍어 기록한 뒤 구간끼리 비교한다.
// 사용: node tests/overlap.cjs [게임 폴더]   (예전 판 폴더를 주면 겹치는 횟수를 볼 수 있음)
const path = require('path');
const {serve, open, sleep} = require('./lib.cjs');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; if (fail < 40) console.log('  ✗ ' + m); } };
const REST = 150;

// 가짜 말소리: 실제 기기처럼 말하는 동안 speaking이고, 줄을 서서 말하고, cancel이면 끊긴다. 길이는 글자 수로(숫자 약 0.6초)
const INIT = ({badDecode, noEnd}) => `(() => {
  const L = window.__o = {say: [], node: [], bgm: [], fx: []}, now = () => performance.now(), NUM = /^(zero|one|two|three|four|five|six|seven|eight|nine|[0-9])[.!]?$/i;
  let cur = null, q = []; const next = () => { if (cur || !q.length) return; const u = q.shift(), t = now(), e = {text: u.text, digit: NUM.test(u.text.trim()), a: t, b: t + 330 + u.text.length * 60, cut: false}; if (!u.text.trim()) { setTimeout(() => u.onend && u.onend({}), 1); return next(); }
    L.say.push(e); cur = {u, e, id: setTimeout(() => { cur = null; if (!${!!noEnd}) u.onend && u.onend({}); next(); }, e.b - t)}; u.onstart && setTimeout(() => u.onstart && u.onstart({}), 20); };
  const ss = {get speaking() { return !!cur; }, get pending() { return q.length > 0; }, resume() {}, onvoiceschanged: null, getVoices: () => [{name: 'Google US English', lang: 'en-US'}],
    speak(u) { q.push(u); next(); }, cancel() { q = []; if (cur) { clearTimeout(cur.id); cur.e.b = now(); cur.e.cut = true; const u = cur.u; cur = null; setTimeout(() => u.onerror && u.onerror({error: 'interrupted'}), 5); } }};
  Object.defineProperty(window, 'speechSynthesis', {value: ss, configurable: true}); window.SpeechSynthesisUtterance = function (t) { this.text = String(t); };
  const at = (n, t) => now() + Math.max(0, (t || 0) - n.context.currentTime) * 1000;
  // 배경음악 악기인지는 이어진 끝(BGM.bus)으로 가린다
  const conn = AudioNode.prototype.connect; AudioNode.prototype.connect = function (d, ...a) { (this.__to = this.__to || []).push(d); return conn.call(this, d, ...a); };
  const toFx = (n, k = 0) => k < 9 && (n.__to || []).some(d => typeof AC !== 'undefined' && AC && d === AC.fx || toFx(d, k + 1));
  const toBgm = (n, k = 0) => k < 9 && (n.__to || []).some(d => d === window.__bus || d.__isBus || toBgm(d, k + 1));
  for (const C of [OscillatorNode, AudioBufferSourceNode]) { const st = C.prototype.start, sp = C.prototype.stop;
    C.prototype.start = function (t, ...r) { if (this.context instanceof AudioContext) { let d = false; try { d = Object.values(DIGIT_BUF).includes(this.buffer); } catch (e) {} const a = at(this, t); this.__e = {digit: d, a, b: a + (this.buffer ? this.buffer.duration * 1000 : 400), cut: false, n: this}; L.node.push(this.__e); } return st.call(this, t, ...r); };
    C.prototype.stop = function (t) { if (this.__e) { const b = at(this, t); if (b < this.__e.b - 5 && this.buffer) this.__e.cut = true; if (!this.buffer || b < this.__e.b) this.__e.b = b; } return sp.call(this, t); }; }
  if (${!!badDecode}) BaseAudioContext.prototype.decodeAudioData = () => Promise.reject(new DOMException('시험', 'EncodingError'));
  let an = null, buf = new Float32Array(1024); setInterval(() => { try { const t = now(); if (typeof BGM !== 'undefined') { if (BGM.bus) BGM.bus.__isBus = true; L.bgm.push([t, BGM.bus ? BGM.bus.gain.value : 0]); }
    if (typeof AC !== 'undefined' && AC && AC.fx) { if (!an) { an = AC.createAnalyser(); an.fftSize = 1024; conn.call(AC.fx, an); } an.getFloatTimeDomainData(buf); let m = 0; for (let i = 512; i < 1024; i++) m = Math.max(m, Math.abs(buf[i])); L.fx.push([t, m]); } } catch (e) {} }, 10);
  window.__result = () => ({say: L.say, bgm: L.bgm, fx: L.fx, hasFx: !!(AC && AC.fx), node: L.node.filter(e => !toBgm(e.n)).map(({digit, a, b, cut, n}) => ({digit, a, b, cut, fx: toFx(n)}))});
})()`;

(async () => {
  const sv = await serve(ROOT), T = {win: 0, say: 0, fx: 0, bgm: 0, cut: 0, gapIn: [], gapOut: []};
  const run = async o => { const r = await open(sv.url, {w: o.n > 2 ? 820 : 390, h: o.n > 2 ? 1180 : 844, init: INIT(o)}), {pg} = r;
    await pg.evaluate(([o]) => { S.opt.sound = true; if ('bgm' in S.opt) S.opt.bgm = true; S.forceEv = o.ev; window.__phase = []; let last = '';
      setInterval(() => { if (S.phase !== last) { last = S.phase; __phase.push([last, performance.now()]); } }, 10);
      const g = typeof GRADE_START !== 'undefined' ? GRADE_START : null, nl = launchEvent; launchEvent = function (t) { if (g) S.players.forEach(P => { P.idx = g[(o.grade || 1) - 1]; }); return nl.call(this, t); };
      // 다른 사람이 건드림: 숫자를 듣는 동안 아무 버튼이나 누르고(잠겨 있어도), 끝나기 전 3·2에 틀린 답과 맞는 답을 누름
      const tapAny = () => { const b = [...document.querySelectorAll('.choices .ch, #btnSkip, .peek')]; if (b.length) { const x = b[Math.floor(Math.random() * b.length)]; for (const k of ['pointerdown', 'pointerup']) x.dispatchEvent(new PointerEvent(k, {bubbles: true, pointerId: 77})); } };
      if (o.touch) setInterval(() => { if (S.phase === 'audio-listen' || S.phase === 'rhythm-count') { tapAny(); say('Come on!'); sGood(3); sBad(); clap(6, .07); } }, 370);   // 아무 소리나 끼어들게 함(게임이 막아야 함)
      const bc = bigCount; bigCount = (t, h) => { bc(t, h); const k = parseInt(document.querySelector('#count').textContent); if (!(o.touch || o.act) || S.phase === 'rhythm-count' || !(k <= 3)) return;
        if (o.act && k === 3) setTimeout(() => { if (o.act === 'music') { const b = document.querySelector('[data-act="bgm"]'); b.click(); setTimeout(() => b.click(), 120); } else { let h = true; Object.defineProperty(document, 'hidden', {get: () => h, configurable: true}); document.dispatchEvent(new Event('visibilitychange')); setTimeout(() => { h = false; document.dispatchEvent(new Event('visibilitychange')); }, 700); } }, 100);
        setTimeout(() => { const p = k === 3 ? 0 : 1; if (!o.touch || !S.players[p] || S.players[p].isBot || S.done && S.done[p]) return; const q = S.q[p]; if (S.phase === 'flash' && k > 1) { const v = p === 0 ? q.choices.find(c => c !== q.answer) : q.answer; onPick(p, String(v), [...document.querySelectorAll(`#panel${p} .ch`)].find(b => b.dataset.v === String(v)), false); }
          else if (S.phase === 'audio') { const d = p === 0 ? S.aud.seq[S.aud.pos[0]] % 9 + 1 : S.aud.seq[S.aud.pos[p]]; onPick(p, String(d), [...document.querySelectorAll(`#panel${p} .ch`)].find(b => b.dataset.v === String(d)), false); }
          else if (S.phase === 'hunt') { onPick(p, String(q.nums[0]), document.querySelector(`#panel${p} .ch`), false); if (k < 3) document.querySelector(`#panel${p} .chk`).click(); } }, 250); };
      if (o.n > 1) document.querySelector('#btnQuick').onclick = () => { ttsUnlock(); initSetup(o.n); startGame(); }; }, [o]);
    await pg.click('#btnQuick');
    await pg.waitForFunction(ev => __phase.some(x => x[0] === ev), o.ev, {timeout: 40000}).catch(() => ok(false, o.name + ': 돌발이 시작되지 않음'));
    if (o.ev !== 'rhythm') await pg.waitForFunction(() => S.evEnded || __phase.filter(x => x[0] === 'normal').length > 1, null, {timeout: 45000}).catch(() => ok(false, o.name + ': 돌발이 끝나지 않음')); await sleep(o.ev === 'rhythm' ? 1500 : 3500);
    const l = await pg.evaluate(() => ({...__result(), g: AC && AC.fx ? [AC.fx.gain.value, BGM.bus && !BGM.hold && !digitBusy() ? BGM.bus.gain.value / BGM_LEVEL : 1] : [1, 1], back: typeof digitBusy !== 'function' || S.phase !== 'normal' || (() => { const n = __o.node.length; tone(500, .3); return __o.node.length > n; })(), phase: __phase, len: S.aud && S.aud.seq.length})), errs = r.log.errors, forms = r.log.forms; await r.br.close();
    const D = [...l.say.filter(e => e.digit).map(e => ({...e, tts: true})), ...l.node.filter(e => e.digit)].sort((x, y) => x.a - y.a), hit = (e, w) => e.a < w.b + REST && e.b > w.a + 1;
    const c = {win: D.length, say: 0, fx: 0, bgm: 0, cut: D.filter(w => w.cut).length};
    for (const w of D) { c.say += l.say.filter(e => !e.digit && hit(e, w)).length;
      // 효과음: 효과음 길(AC.fx)이 있으면 그 길에서 구간 동안 실제로 들린 것(-50dB보다 큼)이 있는지로, 없는 예전 판은 겹친 재생 수로 셈
      c.fx += l.hasFx ? (l.fx.some(x => x[0] > w.a + 15 && x[0] < w.b + REST - 25 && x[1] > .003) ? 1 : 0) + l.node.filter(e => !e.digit && !e.fx && hit(e, w)).length   /* 효과음 길을 거치지 않은 소리는 숫자를 못 피하므로 바로 겹침 */ : l.node.filter(e => !e.digit && hit(e, w)).length;
      if (l.bgm.some(x => x[0] > w.a + 15 && x[0] < w.b + REST - 25 && x[1] > .02)) c.bgm++; }
    const listen = l.phase.find(x => x[0] === 'audio-listen'), before = D[0] && l.say.filter(e => !e.digit && e.a < D[0].a && !o.touch).pop(), lastD = listen && D.filter(w => w.a > listen[1]).slice(0, l.len).pop(), after = lastD && l.say.find(e => /tap the numbers/i.test(e.text) && e.a > listen[1]);
    const gi = before ? Math.round(D[0].a - before.b) : null, go = after ? Math.round(after.a - lastD.b) : null;
    console.log(`· ${o.name}: 숫자 ${c.win}번 | 겹침 - 말소리 ${c.say}, 효과음 ${c.fx}, 배경음악 ${c.bgm} | 끊긴 숫자 ${c.cut}${o.ev !== 'flash' && o.ev !== 'hunt' && gi !== null ? ` | 안내 말 끝 → 첫 숫자 ${gi}ms` : ''}${go !== null ? ` | 마지막 숫자 끝 → 다음 안내 ${go}ms` : ''}`);
    for (const k of Object.keys(c)) if (!(k === 'cut' && o.act === 'hide')) T[k] += c[k];
    ok(c.win >= (o.ev === 'audio' ? l.len : 3), o.name + ': 숫자가 다 나옴 ' + c.win); ok(!c.say, o.name + ': 말소리 겹침 ' + c.say); ok(!c.fx, o.name + ': 효과음 겹침 ' + c.fx); ok(!c.bgm, o.name + ': 배경음악 겹침 ' + c.bgm); ok(!c.cut || o.act === 'hide' && c.cut === 1, o.name + ': 끊긴 숫자 ' + c.cut);   /* 다른 앱에 가면 말소리를 끄므로 읽던 숫자 하나는 끊길 수 있음 */
    if (o.ev === 'audio' && gi !== null) ok(gi >= 380, o.name + ': 안내 말 뒤 0.4초 ' + gi); if (o.ev === 'rhythm' && gi !== null) ok(gi >= 380 && gi < (o.noEnd ? 2500 : 1500), o.name + ': 안내 말 뒤 0.4초 ' + gi); if (go !== null) ok(go >= 290 && go < (o.touch ? 2500 : 1500), o.name + ': 마지막 숫자 뒤 0.3초 ' + go);
    ok(l.g[0] > .98 && (o.ev === 'rhythm' || l.g[1] > .25), `${o.name}: 끝난 뒤 소리 크기가 돌아옴 ${l.g}`); ok(l.back, o.name + ': 끝난 뒤 효과음이 남');
    ok(!errs.length && !forms, `${o.name}: 오류·통계 ${errs} ${forms}`); };
  const J = [];
  for (const [tag, x] of [['녹음', {}], ['기기 음성', {badDecode: true}]]) {
    J.push({name: `숫자 기억 초1 혼자, ${tag}`, ev: 'audio', n: 1, grade: 1, ...x}, {name: `숫자 기억 초5 혼자, 끼어들기, ${tag}`, ev: 'audio', n: 1, grade: 5, touch: true, ...x}, {name: `숫자 기억 2인, 끼어들기, ${tag}`, ev: 'audio', n: 2, grade: 1, touch: true, ...x}, {name: `숫자 기억 4인 초5, ${tag}`, ev: 'audio', n: 4, grade: 5, ...x},
      {name: `3·2·1 번개 혼자, ${tag}`, ev: 'flash', n: 1, ...x}, {name: `3·2·1 번개 3인, 오답·정답, ${tag}`, ev: 'flash', n: 3, touch: true, ...x}, {name: `3·2·1 사냥 2인, 채점, ${tag}`, ev: 'hunt', n: 2, touch: true, ...x},
      {name: `박자 혼자, ${tag}`, ev: 'rhythm', n: 1, ...x}, {name: `박자 2인, 끼어들기, ${tag}`, ev: 'rhythm', n: 2, touch: true, ...x}); }
  J.push({name: '숫자 기억, 말 끝 신호가 없는 기기', ev: 'audio', n: 1, noEnd: true}, {name: '박자, 말 끝 신호가 없는 기기', ev: 'rhythm', n: 1, noEnd: true});
  for (const act of ['music', 'hide']) for (const badDecode of [false, true]) J.push({name: `3·2·1 중 ${act === 'music' ? '음악 껐다 켬' : '다른 앱에 갔다 옴'}, ${badDecode ? '기기 음성' : '녹음'}`, ev: 'flash', n: 2, act, badDecode});
  J.push({name: '숫자 기억, 기기 음성, 끝 신호 없음', ev: 'audio', n: 1, noEnd: true, badDecode: true}, {name: '3·2·1 번개, 기기 음성, 끝 신호 없음', ev: 'flash', n: 1, noEnd: true, badDecode: true});
  const ONLY = process.argv[3]; if (ONLY) J.splice(0, J.length, ...J.filter(o => o.name.includes(ONLY)));   // 둘째 값: 이름에 이 글자가 든 상황만
  let i = 0; await Promise.all([0, 1, 2].map(async () => { while (i < J.length) { const o = J[i++]; try { await run(o); } catch (e) { ok(false, o.name + ': ' + e.message.split('\n')[0]); } } }));
  sv.close(); console.log(`숫자 ${T.win}번 · 겹침: 말소리 ${T.say}, 효과음 ${T.fx}, 배경음악 ${T.bgm} · 끊긴 숫자 ${T.cut}`); console.log(`통과 ${pass}, 실패 ${fail}`); process.exit(fail ? 1 : 0);
})();

// 점수 검산: 끝 화면에 보이는 점수 = (한 번에 맞힌 수) ÷ (풀 기회가 있었던 수) × 100 인지, 게임 기록을 보지 않고 '시험이 실제로 누른 것'만 따로 세어 비교한다.
// 사용: node tests/score.cjs [무작위 판 수=3000] [게임 폴더]   (게임 폴더를 바꾸면 예전 버전에서 재현해 볼 수 있음)
const path = require('path');
const {serve, open, sleep} = require('./lib.cjs');
const GAMES = +(process.argv[2] || 3000), ROOT = path.resolve(process.argv[3] || path.join(__dirname, '..'));

// 1) 가짜 시계: 타이머를 바로바로 돌려 몇 분짜리 판을 순식간에 끝냄 (게임 코드는 그대로)
const CLOCK = () => {
  let T = 1000, id = 1; const q = new Map();
  window.setTimeout = (f, ms = 0, ...a) => { q.set(id, {t: T + Math.max(0, +ms || 0), f, a}); return id++; };
  window.setInterval = (f, ms = 0, ...a) => { q.set(id, {t: T + Math.max(1, +ms || 0), f, a, ev: Math.max(1, +ms || 0)}); return id++; };
  window.clearTimeout = window.clearInterval = i => { q.delete(i); };
  performance.now = () => T;
  window.__run = ms => { const end = T + ms; for (;;) { let b = null, bi; for (const [i, x] of q) if (x.t <= end && (!b || x.t < b.t)) { b = x; bi = i; } if (!b) break; T = Math.max(T, b.t); if (b.ev) b.t += b.ev; else q.delete(bi); if (typeof b.f === 'function') b.f(...b.a); } T = end; };
  window.__now = () => T;
  window.confirm = () => true; window.alert = () => {};
};

// 2) 놀이꾼: 버튼만 누르고, 누른 것과 화면에 보이는 것(로봇 칸의 초록·빨강)만으로 점수를 따로 셈
const DRIVER = () => {
  const rnd = Math.random, pickOf = a => a[Math.floor(rnd() * a.length)];
  const btns = p => [...document.querySelectorAll(`#panel${p} .choices .ch`)];
  const live = p => btns(p).filter(b => !b.disabled);
  const press = (p, right) => { const q = S.q[p], b = live(p); if (!b.length) return false;
    if (q.kind === 'nflash') { const a = [...q.answer]; if (!right) a[a.length - 1] = String((+a[a.length - 1] + 1) % 10); if (b.length < 12 || S.nf[p]) return false; a.forEach(d => btns(p).find(x => x.textContent === d).click()); return true; }
    const t = b.find(x => (x.dataset.v === q.answer) === right); if (!t) return false; t.click(); return true; };
  // plan(k, n): k번째 문제에서 사람마다 {act:'right'|'wrong'|'none', at:ms}. next: Next를 누를 때(ms). ev(type): 돌발에서 사람마다 'right'|'wrong'|'none'
  window.__play = ({setup, plan, ev, maxQ = 1e9, quitAt = 1e9, quitIn = 0}) => {
    S.phase = 'idle'; setup(); const H = S.players.map((P, i) => i).filter(i => !S.players[i].isBot), bot = S.players.findIndex(P => P.isBot), solo = H.length === 1;
    const C = H.map(() => ({ok: 0, wrong: 0, skip: 0, bot: 0, first: 0, evN: 0, evOk: 0}));
    let cur = null, k = 0, evk = null, guard = 0; const t0 = __now();
    const settle = why => { H.forEach((p, i) => { const s = cur.st[i]; if (s) C[i][s]++; else if (why === 'quit') return; else C[i][why]++; }); cur = null; };
    const evSettle = quit => { if (!evk) return; H.forEach((p, i) => { const e = evk.st[i]; if (e == null) { if (!quit) C[i].evN++; else if (evk.type === 'rhythm' && evk.missed[i]) C[i].evN++; } else { C[i].evN++; if (e) C[i].evOk++; } }); evk = null; };
    while (S.phase !== 'end' && guard++ < 60000) {
      const el = document.querySelector('#btnSkip');
      if (S.phase === 'normal') {
        if (evk) evSettle(false);
        if (S.active && (!cur || cur.key !== S.qStart)) { if (cur) settle(cur.closed || 'skip'); if (k >= maxQ) break; cur = {key: S.qStart, t: __now(), st: H.map(() => null), plan: plan(k++, H.length), closed: null, ct: 0}; }
        if (cur) { const dt = __now() - cur.t, open = !cur.closed;
          if (open && bot >= 0) { const bb = btns(bot); if (bb.some(b => b.classList.contains('wrong'))) cur.botWrong = true; /* 로봇이 틀리면 정답 칸도 초록이 되므로 빨강을 먼저 봄 */ else if (bb.some(b => b.classList.contains('right'))) { cur.closed = solo ? 'bot' : 'first'; cur.ct = __now(); } }
          H.forEach((p, i) => { const a = cur.plan.who[i]; if (cur.st[i] || a.act === 'none' || dt < a.at || a.used) return; const late = cur.closed ? __now() - cur.ct : -1; if (late > 300) return;
            if (press(p, a.act === 'right')) { a.used = 1; cur.st[i] = a.act === 'right' ? 'ok' : 'wrong'; if (a.act === 'right' && !cur.closed) { cur.closed = solo ? 'ok' : 'first'; cur.ct = __now(); } } });
          if (S.active && !cur.closed && dt >= cur.plan.next) { settle('skip'); el.click(); continue; } }
      } else if (['flash', 'hunt', 'rhythm', 'audio'].includes(S.phase)) {
        if (cur) settle(cur.closed || 'skip');
        if (!evk) evk = {type: S.phase, t: __now(), st: H.map(() => null), plan: H.map(() => ({act: ev(S.phase), at: 200 + rnd() * 3500, bad: Math.floor(rnd() * 5)})), missed: H.map(() => false), beat: -1, hits: H.map(() => 0)};
        const dt = __now() - evk.t;
        if (S.phase === 'rhythm') { if (S.rh.i !== evk.beat) { H.forEach((p, i) => { if (evk.beat >= 0 && evk.hits[i] < evk.beat + 1) evk.missed[i] = true; }); evk.beat = S.rh.i; evk.bt = __now(); }
          if (S.rh.i < 5 && __now() - evk.bt >= 300) H.forEach((p, i) => { const a = evk.plan[i]; if (a.done === evk.beat) return; a.done = evk.beat; if (a.act === 'none') return; const good = a.act === 'right' || evk.beat !== a.bad; press(p, good); if (good) evk.hits[i]++; else evk.missed[i] = true; if (evk.hits[i] === 5) evk.st[i] = true; }); }
        else H.forEach((p, i) => { const a = evk.plan[i]; if (a.act === 'none' || a.used || dt < a.at) return; a.used = 1;
          if (S.phase === 'flash') { if (press(p, a.act === 'right')) evk.st[i] = a.act === 'right'; }
          else if (S.phase === 'audio') { const seq = S.aud.seq, bad = a.bad % seq.length; for (let j = 0; j < seq.length; j++) { const d = a.act === 'wrong' && j === bad ? seq[j] % 9 + 1 : seq[j]; live(p).find(b => b.textContent === String(d) || b.dataset.v === String(d)).click(); if (d !== seq[j]) break; } evk.st[i] = a.act === 'right'; }
          else { const T = [...S.q[p].targets], non = S.q[p].nums.filter(v => !S.q[p].targets.has(v)), hit = v => btns(p).find(b => +b.dataset.v === v).click(); let m = [...T];
            if (a.act === 'wrong') { const w = Math.floor(rnd() * 3); if (w === 0) m.push(non[0]); else if (w === 1) m = T.length > 1 ? T.slice(1) : [non[0]]; else m = [...T.slice(1), non[0]]; }
            else { hit(non[0]); hit(non[0]); }   /* 표시했다가 해제해도 정답 */
            m.forEach(hit); evk.st[i] = a.act === 'right'; if (rnd() < .7) document.querySelector(`#panel${p} .chk`).click(); else evk.st[i] = evk.st[i] ? 'time' : 'timeX'; } });
      }
      if (evk) evk.st.forEach((s, i) => { if (typeof s === 'string' && S.done[H[i]]) evk.st[i] = s === 'time'; });
      if (__now() - t0 >= quitAt) break;
      __run(50);
    }
    if (S.phase !== 'end') { if (evk) evk.st = evk.st.map(s => typeof s === 'string' ? null : s);   /* 표시만 하고 채점 전 */
      if (cur) { if (cur.closed) settle(cur.closed); else settle('quit'); } evSettle(!S.evEnded); /* 시간이 끝난 바로 그 순간이면 끝난 돌발로 셈 */ finishNow(); }
    else { if (cur) settle(cur.closed || 'skip'); evSettle(false); }
    __run(1200); return {C, k};
  };
  window.__read = () => { const boxes = [...document.querySelectorAll('#levels .lvbox')].filter(b => /Score/.test(b.textContent)), num = (r, t) => { const m = t.match(r); return m ? +m[1] : 0; };
    return boxes.map(b => { const t = b.textContent.replace(/\s+/g, ' '), s = (t.match(/Score (\d+|-)/) || [])[1], m = t.match(/\((\d+) of (\d+) correct/), q = t.match(/Questions (\d+)\/(\d+)/), e = t.match(/Surprise events (\d+)\/(\d+)/);
      return {sc: s, ok: m ? +m[1] : 0, n: m ? +m[2] : 0, cel: /💯/.test(b.querySelector('.lvs + .lvbar') ? t.split('Score')[1].split('(')[0] : t), wrong: num(/· (\d+) wrong/, t), skip: num(/· (\d+) skipped/, t), bot: num(/· (\d+) taken by/, t), miss: num(/· (\d+) events? missed/, t), first: num(/Not counted: (\d+)/, t), q: q ? [+q[1], +q[2]] : null, e: e ? [+e[1], +e[2]] : null, msg: (b.querySelector('.smsg') || {}).textContent || ''}; }); };
  // 정의대로 따로 계산
  window.__want = c => { const n = c.ok + c.wrong + c.skip + c.bot + c.evN, ok = c.ok + c.evOk; let sc = '-'; if (n) { sc = Math.floor(100 * ok / n + 0.5); if (ok < n && sc > 99) sc = 99; } return {sc: String(sc), ok, n}; };
  window.__reset = () => { localStorage.removeItem('fnpg_profiles'); localStorage.removeItem('fnpg_history'); };
};

const strict = !process.argv[3];
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; if (fail < 25) console.log('  ✗ ' + m); } };

(async () => {
  const sv = await serve(ROOT); let forms = 0; const errs = [];
  const O = async o => { const r = await open(sv.url, {w: 412, h: 869, ...o}), c = r.br.close.bind(r.br); r.end = async () => { forms += r.log.forms; errs.push(...r.log.errors); await c(); }; return r; };

  console.log('1. 정해진 답 순서 (끝 화면 점수와 기대값)');
  { const r = await O({init: CLOCK}), {pg} = r; await pg.evaluate(DRIVER); await pg.evaluate(s => { window.__strict = s; BOTS.turtle.acc = 1; }, strict);
    // R 정답, W 틀림, N 건너뜀(Next), B 로봇이 먼저, X 상대가 먼저
    const run = o => pg.evaluate(o => { __reset(); Object.assign(S.opt, {flash: false, hunt: false, audio: false, rhythm: false}); S.target = 1000;
      const seq = o.seq, r = __play({maxQ: seq.length, setup: () => { if (o.daily) startDaily(); else { initSetup(o.n || 1); if (o.ev) S.forceEv = o.ev; startGame(); } }, ev: () => o.evAct || 'right',
        plan: k => { const c = seq[k]; return {next: c === 'N' ? 500 : 1e9, who: (o.n || 1) === 1 ? [{act: c === 'R' ? 'right' : c === 'W' ? 'wrong' : 'none', at: 200}] : [{act: c === 'X' || c === 'N' ? 'none' : c === 'R' ? 'right' : 'wrong', at: 200}, {act: c === 'X' || c === 'W' ? 'right' : 'none', at: 900}]}; }});
      const read = __read()[0], nm = S.players[0].name; __run(3200); const ot = document.querySelector('#ov').textContent, cele = document.querySelector('#ov').classList.contains('show') && /Perfect/.test(ot) && ((o.n || 1) === 1 || ot.includes(nm)); const pr = Object.values(load(STORE.prof, {})), glory = document.querySelector('#winText').textContent; __run(4000);
      return {read, C: r.C, cele, perfect: pr.map(p => p.perfect || 0), badge: pr.map(p => !!(p.badges || {}).pf), glory, tl: pr.map(p => p.tl.at(-1).acc)}; }, o);
    for (const [name, o, sc, cel] of [
      ['10문제 모두 정답', {seq: 'RRRRRRRRRR'}, '100', true],
      ['10문제 중 7정답 3틀림', {seq: 'RRRRRRRWWW'}, '70', false],
      ['7정답 2틀림 1건너뜀', {seq: 'RRWRRNRRWR'}, '70', false],
      ['2문제만 맞히고 8문제 건너뜀', {seq: 'RRNNNNNNNN'}, '20', false],
      ['1문제만 맞히고 4문제 건너뜀', {seq: 'RNNNN'}, '20', false],
      ['모두 건너뜀', {seq: 'NNNNN'}, '0', false],
      ['3정답 3문제는 거북이가 먼저', {seq: 'RBRBRB'}, '50', false],
      ['2문제 모두 정답(3문제 미만은 💯 없음)', {seq: 'RR'}, '100', false],
      ['2인: 내가 3개, 상대가 먼저 4개', {n: 2, seq: 'RXXRXXR'}, '100', true],
      ['2인: 3정답 1틀림 2건너뜀, 상대가 먼저 2개', {n: 2, seq: 'RRXWNRNX'}, '50', false],
      ['숫자 사냥 성공 + 4정답', {seq: 'RRRR', ev: 'hunt', evAct: 'right'}, '100', true],
      ['숫자 사냥 실패 + 4정답', {seq: 'RRRR', ev: 'hunt', evAct: 'wrong'}, '80', false],
      ['숫자 사냥 안 누름 + 4정답', {seq: 'RRRR', ev: 'hunt', evAct: 'none'}, '80', false],
      ['박자 놀이 실패 + 4정답', {seq: 'RRRR', ev: 'rhythm', evAct: 'wrong'}, '80', false],
      ['소리 기억 실패 + 4정답', {seq: 'RRRR', ev: 'audio', evAct: 'wrong'}, '80', false],
      ['구구단 번개 실패 + 4정답', {seq: 'RRRR', ev: 'flash', evAct: 'wrong'}, '80', false],
      ['오늘의 5분 10개 정답', {daily: true, seq: 'RRRRRRRRRR'}, '100', true],
      ['오늘의 5분 7정답 3틀림', {daily: true, seq: 'RRRRWWWRRR'}, '70', false]]) {
      const g = await run(o), a = g.read; if (!a) { ok(false, name + ' 끝 화면 점수 없음'); continue; }
      console.log(`   ${a.sc === sc && g.cele === cel ? '✓' : '✗'} ${name}: 화면 ${a.sc}${a.cel ? ' 💯' : ''} (${a.ok}/${a.n}) · 기대 ${sc}${cel ? ' 💯' : ''}${o.daily ? ' · ' + g.glory : ''}`);
      ok(a.sc === sc, `${name}: ${a.sc} ≠ ${sc}`); ok(g.cele === cel && a.cel === cel, `${name}: 축하 화면 ${g.cele}/${a.cel} ≠ ${cel}`); ok(g.badge[0] === (sc === '100' && a.n >= 5) || !strict, `${name}: 만점 배지 ${g.badge}`); if (strict) ok(String(g.tl[0]) === sc, `${name}: 기록 점수 ${g.tl[0]}`);
      if (o.daily) ok(g.glory === `${[...o.seq].filter(c => c === 'R').length} / 10 correct`, '오늘의 5분 문구 ' + g.glory); }
    // 풀이 기회 0: 2인에서 상대가 모두 먼저
    if (strict) { const g = await run({n: 2, seq: 'XXXX'}); console.log(`   ${g.read.sc === '-' ? '✓' : '✗'} 2인: 상대가 모두 먼저: 화면 ${g.read.sc}`); ok(g.read.sc === '-' && !g.cele && !g.read.cel && !g.read.msg && !g.badge[0], '기회 0 ' + JSON.stringify(g)); }
    // 틀린 뒤 로봇 차례에 바로 끝내기
    const q = await pg.evaluate(() => { __reset(); S.target = 1000; __play({maxQ: 1e9, quitAt: 9000, setup: () => { initSetup(1); startGame(); }, ev: () => 'right', plan: k => ({next: 1e9, who: [{act: k < 3 ? 'right' : 'wrong', at: 200}]})}); const a = __read()[0]; __run(9000); return a; });
    console.log(`   ${q.sc === '75' ? '✓' : '✗'} 3정답 뒤 1틀림, 거북이 차례에 Finish: 화면 ${q.sc} (${q.ok}/${q.n}) · 기대 75`); ok(q.sc === '75', '틀리고 바로 끝내기 ' + q.sc);
    // 오답 복습
    for (const [seq, sc, stop] of [['RRRRR', '100'], ['RRWRW', '60'], ['RNRWN', '40'], ['NNNN', '0'], ['RRWRRRR', '67', 3], ['RR', '100']]) { const v = await pg.evaluate(({seq, stop}) => { __reset(); const P = {Me: {games: 1, wins: 0, losses: 0, draws: 0, correct: 0, evOk: 0, evTry: 0, best: 5, idx: 5, first: 1, last: 1, ld: 68, wrong: [...seq].map((_, i) => ({text: `${i + 2} × 7`, answer: String(i * 7 + 14), choices: [String(i * 7 + 14), '1', '2', '3'], lv: 5, c: '곱셈', t: 1, n: 1}))}}; save(STORE.prof, P); startReview('Me');
        for (let i = 0; i < (stop || seq.length); i++) { __run(300); const b = v => [...document.querySelectorAll('#panel0 .ch')].find(x => (x.dataset.v === S.q[0].answer) === v).click(); if (seq[i] === 'N') { document.querySelector('#btnSkip').click(); continue; } if (seq[i] === 'W') { b(false); __run(200); } b(true); __run(1800); }
        if (stop) finishNow(); const t = document.querySelector('#glory').textContent + ' | ' + document.querySelector('#winText').textContent; __run(900); const cele = document.querySelector('#ov').classList.contains('show'); __run(4000); return {t, cele}; }, {seq, stop});
      const got = (v.t.match(/Score (\d+|-)/) || [])[1], good = got === sc && v.cele === (sc === '100' && seq.length >= 3); console.log(`   ${good ? '✓' : '✗'} 오답 복습 ${seq}${stop ? ` (${stop}문제 뒤 끝냄)` : ''}: ${v.t}`); ok(good, `오답 복습 ${seq} ${JSON.stringify(v)}`); }
    // 2차 검산에서 찾은 것: 앞 판을 틀리고 끝낸 뒤 복습의 Number Flash, 복습 뒤 공유 카드 점수, 중간 끝 확인 창
    if (strict) { const v = await pg.evaluate(() => { __reset(); S.phase = 'idle'; S.target = 1000; initSetup(2); startGame(); __run(4000); const q0 = answeredAny(); for (let i = 0; i < 80 && !S.first[0]; i++) { const b = [...document.querySelectorAll('#panel0 .ch')].filter(b => !b.disabled); if (S.q[0].kind === 'nflash') { if (b.length) [...S.q[0].answer].forEach((d, j, a) => [...document.querySelectorAll('#panel0 .ch')].find(x => x.textContent === (j === a.length - 1 ? String((+d + 1) % 10) : d)).click()); } else b.find(x => x.dataset.v !== S.q[0].answer).click(); __run(100); }
        const q1 = answeredAny(); finishNow(); const nm = S.players[0].name, P = load(STORE.prof, {}); P[nm].wrong = [{text: '🔢', full: true, answer: '712', choices: ['712', '713', '721', '722'], lv: 0, c: '숫자 플래시', kind: 'nflash', hint: '', t: 1, n: 1}]; save(STORE.prof, P); startReview(nm); __run(4000); const live = [...document.querySelectorAll('#panel0 .ch')].filter(b => !b.disabled).length;
        [...'712'].forEach(d => { const b = [...document.querySelectorAll('#panel0 .ch')].find(x => x.textContent === d); if (b) b.click(); }); __run(2500); const T = [], f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t) { T.push(t); }; shareCanvas(S.players[0]); CanvasRenderingContext2D.prototype.fillText = f; return {q0, q1, live, end: document.querySelector('#glory').textContent, card: T.find(t => /Score/.test(t))}; });
      const good = !v.q0 && v.q1 && v.live === 12 && /Score 100/.test(v.end) && /Score 100 \(1 of 1/.test(v.card); console.log(`   ${good ? '✓' : '✗'} 복습 Number Flash·공유 카드·끝내기 확인: ${v.end} · ${v.card}`); ok(good, JSON.stringify(v)); }
    await r.end(); }

  console.log(`2. 무작위 ${GAMES}판`);
  const W = 4, per = Math.ceil(GAMES / W), tot = {games: 0, people: 0, bad: 0, q: 0, ev: 0, hundred: 0, dash: 0, falseHundred: 0, kinds: {}, ex: []};
  await Promise.all([...Array(W)].map(async () => { const r = await O({init: CLOCK, w: 820, h: 1180}), {pg} = r; await pg.evaluate(DRIVER); await pg.evaluate(s => { window.__strict = s; }, strict);
    for (let left = per; left > 0; left -= 25) { const x = await pg.evaluate(cnt => { const T = {games: 0, people: 0, bad: 0, q: 0, ev: 0, hundred: 0, dash: 0, falseHundred: 0, kinds: {}, ex: []}, rnd = Math.random, one = a => a[Math.floor(rnd() * a.length)];
        for (let g = 0; g < cnt; g++) { __reset(); const mode = one(['1', '1', '1', '2', '2', '3', '4', '2v2', 'daily']), n = mode === 'daily' ? 1 : mode === '2v2' ? 4 : +mode, skill = one([0, .3, .6, .85, 1]), lazy = one([0, 0, .15, .5]), quit = rnd() < .25 ? 3000 + rnd() * 60000 : 1e9;
          Object.assign(S.opt, {flash: rnd() < .8, hunt: rnd() < .8, audio: rnd() < .8, rhythm: rnd() < .8, vanish: rnd() < .5, slow: rnd() < .3, handicap: rnd() < .5}); S.target = one([3, 5, 7, 11]);
          const act = () => rnd() < lazy ? 'none' : rnd() < skill ? 'right' : 'wrong';
          const res = __play({quitAt: quit, setup: () => { if (mode === 'daily') return startDaily(); initSetup(n); if (n > 1) SETUP.fmt = mode === '2v2' ? '2v2' : 'ffa'; if (mode === '2v2') SETUP.teams = [0, 0, 1, 1]; SETUP.bot = one(Object.keys(BOTS)); SETUP.cards.forEach(c => { c.name = c.name || ''; c.penalty = rnd() < .3; c.grade = c.grade; }); if (rnd() < .3) S.forceEv = one(['flash', 'hunt', 'audio', 'rhythm']); startGame(); S.players.forEach(P => { P.idx = P.startIdx = P.maxIdx = Math.floor(rnd() * 68); }); if (S.players.some(P => P.isBot)) S.players[1].idx = S.players[0].idx; },
            ev: act, plan: (k, m) => { const base = 1700 + rnd() * 8000; return {next: rnd() < lazy ? 2500 + rnd() * 5000 : n === 1 && mode !== 'daily' ? 40000 : 16000, who: [...Array(m)].map(() => ({act: act(), at: rnd() < .3 ? base + rnd() * 250 : 1700 + rnd() * 9000}))}; }});
          T.games++; T.kinds[mode] = (T.kinds[mode] || 0) + 1; if (document.querySelector('.screen.active').id !== 'end') { const any = res.C.some(c => __want(c).n + c.first); if (any) { T.bad++; T.ex.push(mode + ' 끝 화면 없음 ' + JSON.stringify(res.C)); } __run(9000); continue; }
          const R = __read(), prof = load(STORE.prof, {}), hum = S.players.filter(P => !P.isBot);
          res.C.forEach((c, i) => { const w = __want(c), a = R[i], pr = prof[hum[i].name]; T.people++; T.q += w.n; T.ev += c.evN; if (w.sc === '100') T.hundred++; if (w.sc === '-') T.dash++; if (a && a.sc === '100' && w.sc !== '100') T.falseHundred++;
            const full = window.__strict, bad = !a || a.sc !== w.sc || (w.n && (a.ok !== w.ok || a.n !== w.n)) || (full && (a.wrong !== c.wrong || a.skip !== c.skip || a.bot !== c.bot || a.miss !== c.evN - c.evOk || a.first !== c.first || a.cel !== (w.sc === '100' && w.n >= 3) || (a.q && (a.q[0] !== c.ok || a.q[1] !== w.n - c.evN)) || (c.evN && (!a.e || a.e[0] !== c.evOk || a.e[1] !== c.evN)) || (pr.perfect || 0) !== (w.sc === '100' && w.n >= 5 ? 1 : 0) || String(pr.tl[0].acc == null ? '-' : pr.tl[0].acc) !== w.sc));
            if (bad) { T.bad++; if (T.ex.length < 3) T.ex.push(mode + (quit < 1e9 ? ' 중간 끝 ' : ' ') + JSON.stringify({want: w, c, a, perfect: pr.perfect, tl: pr.tl[0].acc})); } });
          const cel = res.C.some(c => { const w = __want(c); return w.sc === '100' && w.n >= 3; }); __run(3200); const shown = document.querySelector('#ov').classList.contains('show') && /Perfect score/.test(document.querySelector('#ov').textContent); if (window.__strict && shown !== cel) { T.bad++; T.ex.push('💯 축하 ' + shown + ' ≠ ' + cel); } __run(5000); }
        return T; }, Math.min(25, left)); for (const k of ['games', 'people', 'bad', 'q', 'ev', 'hundred', 'dash', 'falseHundred']) tot[k] += x[k]; Object.entries(x.kinds).forEach(([k, v]) => tot.kinds[k] = (tot.kinds[k] || 0) + v); tot.ex.push(...x.ex); if (left === per) await pg.evaluate(() => 0); }
    await r.end(); }));
  console.log(`   ${tot.games}판 ${JSON.stringify(tot.kinds)}\n   사람 ${tot.people}명의 점수, 문제 ${tot.q}개(돌발 ${tot.ev}번 포함), 100점 ${tot.hundred}, '-' ${tot.dash}\n   화면 점수가 계산과 다름 ${tot.bad}, 그중 잘못된 100점 ${tot.falseHundred}`); tot.ex.slice(0, 6).forEach(e => console.log('   예: ' + e)); ok(!tot.bad, '무작위 불일치 ' + tot.bad);

  ok(!errs.length, '페이지 오류 ' + errs.slice(0, 3)); ok(!forms, '통계 전송 ' + forms);
  console.log(`통과 ${pass}, 실패 ${fail} · 페이지 오류 ${errs.length} · 통계 전송 ${forms}건`); sv.close(); process.exitCode = fail ? 1 : 0;
})();

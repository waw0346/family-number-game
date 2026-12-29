// 판 점수(먼저 몇 점 내기의 점수) 검산 (v3.2.0): 점수는 '먼저 맞힌 일반 문제 수 + 맞힌 돌발 퀴즈 수' × 그 편의 기본 점수뿐이다.
// 상대 점수를 보고 뛰어오르는 일이 없는지, 시험이 실제로 누른 것만으로 따로 세어 끝 화면 점수와 비교한다.
// 사용: node tests/points.cjs [무작위 판 수=3000] [게임 폴더]   (v3.1.1 폴더를 주면 '역전의 기회' 점프가 재현됨)
const path = require('path');
const {serve, open} = require('./lib.cjs'), {CLOCK, DRIVER} = require('./play.cjs');
const GAMES = +(process.argv[2] || 3000), ROOT = path.resolve(process.argv[3] || path.join(__dirname, '..'));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; if (fail < 30) console.log('  ✗ ' + m); } };
(async () => {
  const sv = await serve(ROOT); let forms = 0; const errs = [];
  const O = async () => { const r = await open(sv.url, {init: CLOCK, w: 820, h: 1180}); await r.pg.evaluate(DRIVER); await r.pg.evaluate(() => { window.__strict = true; }); r.end = async () => { forms += r.log.forms; errs.push(...r.log.errors); await r.br.close(); }; return r; };
  console.log('1. 두 번째 도전: 1점 대 4점에서');
  const r = await O();
  for (const [name, o] of Object.entries({'혼자(거북이)': {n: 1}, '2인 개인전': {n: 2}, '2 대 2 팀전': {n: 4, fmt: '2v2', teams: [0, 0, 1, 1]}, '1 대 3 (혼자인 편은 기본 3점)': {n: 4, fmt: '1v3', teams: [0, 1, 1, 1]}}))
    for (const type of ['flash', 'hunt', 'audio', 'rhythm']) for (const act of ['right', 'wrong']) for (const again of [true, false]) {
      const v = await r.pg.evaluate(([o, type, act, again]) => { __reset(); S.phase = 'idle'; S.target = 15; initSetup(o.n); if (o.fmt) { SETUP.fmt = o.fmt; SETUP.teams = [...o.teams]; } startGame(); __run(4000); newPhase(); const bot = S.players.findIndex(p => p.isBot);
        S.sides[0].score = 1; S.sides[1].score = 4; if (again) S.players[0].rvPend = type; launchEvent(type); const card = document.querySelector('#ov').textContent; if (bot >= 0) S.done[bot] = true;   /* 로봇은 쉬게 함: 사람 점수만 봄 */
        const press = (p, d) => onPick(p, String(d), [...document.querySelectorAll(`#panel${p} .ch`)].find(b => b.dataset.v === String(d)), false);
        for (let t = 0; S.phase !== type && t < 40000; t += 100) __run(100); const fb0 = document.querySelector('#panel0 .fb').textContent;
        if (type === 'flash') { const q = S.q[0]; press(0, act === 'right' ? q.answer : q.choices.find(c => c !== q.answer)); }
        else if (type === 'hunt') { const q = S.q[0]; [...q.targets].slice(act === 'right' ? 0 : 1).forEach(x => press(0, x)); if (!q.sel.size) press(0, q.nums.find(x => !q.targets.has(x))); document.querySelector('#panel0 .chk').click(); }
        else if (type === 'audio') { const q = S.aud.seq; if (act === 'right') q.forEach(d => press(0, d)); else press(0, q[0] % 9 + 1); }
        else for (let b = 0; b < 5; b++) { const q = S.q[0]; press(0, act === 'right' || b !== 2 ? q.answer : q.choices.find(c => c !== q.answer)); for (let t = 0; S.phase === 'rhythm' && S.rh.i === b && t < 5000; t += 50) __run(50); }
        for (let t = 0; S.phase !== 'normal' && t < 40000; t += 100) __run(100);
        return {bot: bot >= 0, s: S.sides.map(x => x.score), pts: S.sides[0].pts, ok: S.players[0].evOk, tr: S.players[0].evTry, text: card + fb0}; }, [o, type, act, again]);
      const want = 1 + (act === 'right' ? v.pts : 0), good = v.s[0] === want && (v.s[1] === 4 || v.bot && type === 'rhythm' && v.s[1] === 5) &&   /* 박자 놀이는 로봇도 자기 칸에서 함께 하므로 +1이 있을 수 있음 */ v.ok === (act === 'right' ? 1 : 0) && v.tr === 1 && !/omeback|ahead|atch-up/.test(v.text) && (!again || /Second chance/.test(v.text));
      ok(good, `${name} · ${type} · ${act} · ${again ? '두 번째 도전' : '첫 도전'}: ${JSON.stringify(v)} 기대 ${want}:4`); if (again && type === 'flash') console.log(`   ${good ? '✓' : '✗'} ${name}, 구구단 번개 ${act === 'right' ? '맞힘' : '틀림'}: 1:4 → ${v.s.join(':')} (기본 ${v.pts}점)`); }
  await r.end();

  console.log(`2. 무작위 ${GAMES}판: 끝 화면 점수 = 따로 센 점수`);
  const T = {games: 0, sides: 0, bad: 0, ev: 0, ex: [], none: 0, team: 0};
  await Promise.all([0, 1, 2].map(async () => { for (let left = Math.ceil(GAMES / 3); left > 0; left -= 50) { const r = await O(), list = await r.pg.evaluate(cnt => { const out = [], rnd = Math.random, one = a => a[Math.floor(rnd() * a.length)];
      for (let g = 0; g < cnt; g++) { __reset(); document.querySelector('#board').innerHTML = ''; const mode = one(['1', '1', '2', '2', '3', '4', '3ffa', '4ffa', '2v2', '1v3', '1v2']), n = mode === '1v2' ? 3 : mode.includes('v') ? 4 : parseInt(mode), skill = [...Array(n)].map(() => one([.2, .5, .8, 1])), evs = one([.2, .5, .9]);
        Object.assign(S.opt, {flash: rnd() < .8, hunt: rnd() < .8, audio: rnd() < .6, rhythm: rnd() < .6, vanish: false, slow: false, handicap: rnd() < .6}); S.target = one([7, 11, 15, 15]);
        const res = __play({quitAt: rnd() < .2 ? 5000 + rnd() * 90000 : 1e9, ev: () => rnd() < evs ? 'right' : 'wrong', setup: () => { initSetup(n); if (mode.includes('v')) { SETUP.fmt = mode; SETUP.teams = mode === '2v2' ? [0, 0, 1, 1] : n === 3 ? [0, 1, 1] : [0, 1, 1, 1]; } else if (mode.includes('ffa')) SETUP.fmt = 'ffa'; startGame(); },
          plan: (k, m) => ({next: n === 1 ? 40000 : 16000, who: [...Array(m)].map((_, i) => ({act: rnd() < .1 ? 'none' : rnd() < skill[i] ? 'right' : 'wrong', at: 1700 + rnd() * 9000}))})});
        out.push({mode, seq: res.seq, evs: res.evs, hc: S.opt.handicap, board: Object.fromEntries([...document.querySelectorAll('#board .brow')].map(b => [b.querySelector('.nm').textContent, parseInt(b.querySelector('.pt').textContent)])), sides: S.sides.map(x => ({name: x.name, m: x.members.filter(p => !S.players[p].isBot), n: x.members.length}))}); __run(8000); }
      return out; }, Math.min(50, left)); await r.end();
    for (const g of list) { T.games++; T.ev += g.evs.length;
      if (!Object.keys(g.board).length) { T.none++; ok(!g.seq.join('') && !g.evs.length, '끝 화면이 없는데 푼 문제가 있음'); continue; }   /* 한 문제도 풀기 전에 그만두면 끝 화면이 없다 */ const big = Math.max(...g.sides.map(s => s.n)); g.sides.filter(s => s.m.length).forEach(s => { T.sides++; const pts = g.hc && g.sides.some(x => x.n > 1) ? Math.round(big / s.n) : 1; if (pts > 1) T.team++;
      const want = pts * (s.m.reduce((a, p) => a + [...g.seq[p]].filter(c => c === 'R').length, 0) + g.evs.filter(e => s.m.some(p => e.ok[p])).length), key = Object.keys(g.board).find(k => k.includes(s.name)), got = g.board[key];
      if (got !== want) { T.bad++; if (T.ex.length < 4) T.ex.push(JSON.stringify({...g, side: s.name, got, want})); } }); } } }));
  console.log(`   ${T.games}판 · 사람 편 ${T.sides} · 돌발 ${T.ev}번 · 배려 점수 받은 편 ${T.team} · 풀기 전에 그만둔 판 ${T.none} · 점수 다름 ${T.bad}`); T.ex.forEach(e => console.log('   예: ' + e.slice(0, 500))); ok(!T.bad, '점수 다름 ' + T.bad); ok(T.games >= GAMES, '판 수');
  ok(!errs.length, '페이지 오류 ' + errs.slice(0, 3)); ok(!forms, '통계 전송 ' + forms);
  console.log(`통과 ${pass}, 실패 ${fail} · 페이지 오류 ${errs.length} · 통계 전송 ${forms}건`); sv.close(); process.exitCode = fail ? 1 : 0;
})();

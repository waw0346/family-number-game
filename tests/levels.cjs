// 단계 규칙 검산 (v3.2.0): 구간 자유 선택, 판 점수 60 이하 자동 하향, 실제로 통과한 단계만 보상.
// 게임이 저장한 값(profiles)을, '시험이 실제로 누른 것'과 끝 화면에 보이는 점수·승패만으로 따로 계산한 값과 비교한다.
// 사용: node tests/levels.cjs [무작위 판 수=3000]
const path = require('path');
const {serve, open} = require('./lib.cjs'), {CLOCK, DRIVER} = require('./play.cjs');
const GAMES = +(process.argv[2] || 3000), ROOT = path.join(__dirname, '..');
const START = [0, 6, 12, 18, 23, 28, 33, 38, 43, 48, 53, 58, 63], TOP = 67;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; if (fail < 30) console.log('  ✗ ' + m); } }, eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} ≠ 기대 ${JSON.stringify(b)}`);

/* 규칙을 게임 코드와 따로 다시 적은 것 (게임 함수를 부르지 않음) */
const NEED = 10;
function expect({start, streak = 0, done, seq, score, n, seen, daily, solo, won}) {
  let i = start, s = streak, miss = 0, crown = false; const D = new Set(done);
  for (const c of seq) {
    if (c === 'R') { miss = 0; s++; if (i === TOP) { if (crown) s = 0; else if (s >= NEED) { crown = true; s = 0; } } else if (s >= NEED) { D.add(i); i++; s = 0; } }
    else { s = 0; if (++miss === 2) { if (i > 0) { i--; miss = 0; } } } }
  const end = i; let next = i;
  let near = false;
  if (!daily) { const roomy = end <= start && end < TOP, low = n >= 5 && score <= 60, down = Math.max(0, Math.min(end, start) - 1);
    if (solo) { if (won && roomy && n >= 5 && score >= 70) next = end + 1; else if (low) next = down; else near = won && roomy && n >= 5; }
    else if (won) { if (roomy && seen >= 5) next = end + 1; } else if (low) next = down; }
  if (next === end + 1) D.add(end);
  return {end, next, crown, near, streak: next === end ? s : 0, done: [...D].sort((a, b) => a - b)};
}
module.exports = {expect};

/* 화면 안에서: 정해진 답 순서로 한 판. R 정답 W 틀림 N 건너뜀 X 상대가 먼저 */
const RUN = o => { const seqs = o.seq, n = seqs.length; Object.assign(S.opt, {flash: false, hunt: false, audio: false, rhythm: false, vanish: false}); S.target = o.target || 1000;
  if (!o.keep) { __reset(); localStorage.removeItem('fnpg_setups'); localStorage.removeItem('fnpg_setup'); localStorage.removeItem('fng_club'); if (o.prof) save(STORE.prof, o.prof); }
  const r = __play({maxQ: seqs[0].length, ev: () => 'right', setup: () => { if (o.daily) return startDaily(); initSetup(n); if (o.fmt) { SETUP.fmt = o.fmt; SETUP.teams = [...o.teams]; } SETUP.bot = 'turtle'; BOTS.turtle.acc = 1; (o.names || []).forEach((x, i) => { SETUP.cards[i].name = x; }); (o.grade || []).forEach((g, i) => { if (g) Object.assign(SETUP.cards[i], {grade: g, resume: false}); }); startGame(); if (o.lose) S.sides[1].score = 900; /* 이겨서 오르는 규칙이 섞이지 않게 진 판으로 */ },
    plan: k => ({next: seqs.every(s => 'NX'.includes(s[k])) ? 500 : n > 1 && !seqs.some(s => s[k] === 'R') ? 6000 : 1e9, who: seqs.map(s => ({act: s[k] === 'R' ? 'right' : s[k] === 'W' ? 'wrong' : 'none', at: s[k] === 'W' ? 200 : n > 1 ? 6000 : 900}))})});
  const P = load(STORE.prof, {}), hum = S.players.filter(p => !p.isBot);
  const v = {names: hum.map(p => p.name), start: hum.map(p => p.startIdx), end: hum.map(p => p.idx), idx: hum.map(p => P[p.name].idx), prof: hum.map(p => P[p.name]), sc: __read().map(x => x.sc), msg: [...document.querySelectorAll('#gains .gain')].map(b => ((b.querySelector('.nextmsg') || {}).textContent || '').replace(/\u00a0/g, ' ')), flip: document.querySelector('#flipCard').textContent.replace(/\u00a0/g, ' '), res: hum.map(p => p.result), seq: r.seq, gain: document.querySelector('#gains').textContent, brain: [...document.querySelectorAll('#levels .bp')].map(b => +b.textContent.match(/Brain Power (\d+)/)[1])};
  __run(8000); return v; };
const pr = (idx, o = {}) => ({games: 5, wins: 1, losses: 4, draws: 0, correct: 20, evOk: 0, evTry: 0, best: idx, idx, first: 1, last: 1, ld: 68, ...o});
const upto = n => [...Array(n)].map((_, i) => i);

(async () => {
  const sv = await serve(ROOT); let forms = 0; const errs = [];
  const O = async o => { const r = await open(sv.url, {w: 390, h: 844, ...o}), c = r.br.close.bind(r.br); r.end = async () => { forms += r.log.forms; errs.push(...r.log.errors); await c(); }; return r; };

  console.log('1. 구간 고르기 (메뉴에서 실제로 누름)');
  { const r = await O({}), {pg} = r; await pg.click('#btnMenu'); await pg.click('#mLevel');
    const lock = () => pg.evaluate(() => [...document.querySelectorAll('#grades0 .tog')].map(b => b.disabled)), sel = () => pg.evaluate(() => [...document.querySelectorAll('#grades0 .tog')].findIndex(b => b.classList.contains('sel')) + 1);
    eq(await lock(), [...Array(13)].map((_, i) => i >= 7), '처음 온 사람: 1~7 열림, 8~13 잠김'); eq(await sel(), 1, '고르지 않으면 1구간 표시');
    ok(/Analyze2부터는 Analyze1을\(를\) 마치면/.test(await pg.innerText('#gdesc0')), '잠금 안내 ' + await pg.innerText('#gdesc0'));
    for (let g = 1; g <= 7; g++) { await pg.click(`#grades0 .tog:nth-child(${g})`); eq(await sel(), g, g + '구간 고름'); await pg.click('#btnSetupBack'); await pg.click('#btnMenuBack'); await pg.click('#btnQuick'); eq(await pg.evaluate(() => [S.players[0].idx, S.players[0].startIdx, S.players[0].top]), [START[g - 1], START[g - 1], 0], g + '구간 Step 1에서 시작, 두뇌파워 기준 0'); await pg.reload(); await pg.click('#btnMenu'); await pg.click('#mLevel'); }
    // 새 이름: 구간을 먼저 고르고 이름을 나중에 적어도 고른 구간 그대로
    await pg.click('#btnSetupBack'); await pg.click('#mPeople'); await pg.click('#grades1 .tog:nth-child(5)'); await pg.fill('#cards input[data-i="1"]', 'Zoe'); await pg.click('#btnStart'); eq(await pg.evaluate(() => S.players.map(p => [p.name, p.idx]).slice(1)), [['Zoe', 23]], '2인: 구간 고른 뒤 이름 적기'); eq(await pg.evaluate(() => S.players[0].idx), 0, '2인: 고르지 않은 새 사람은 처음부터');
    await r.end(); }
  { const r = await O({storage: {fnpg_profiles: {A: pr(40), B: pr(2), C: pr(33, {done: []}), D: pr(33, {done: [37]})}, fng_ladder68: '1'}}), {pg} = r;
    eq(await pg.evaluate(() => ['A', 'B', 'C', 'D'].map(n => maxGradeOf(load(STORE.prof, {})[n]))), [8, 7, 7, 8], '잠금: 예전 기록은 그대로 인정, 고르기만 한 사람은 8구간 잠김, Analyze1을 통과하면 8구간 열림'); await r.end(); }

  const r = await O({init: CLOCK, w: 820, h: 1180}), {pg} = r; await pg.evaluate(DRIVER); await pg.evaluate(() => { window.__strict = true; });
  const run = o => pg.evaluate(RUN, o);
  console.log('2. 60점 이하 하향 (정해진 답)');
  const show = (n, v, good) => console.log(`   ${good ? '✓' : '✗'} ${n}: 점수 ${v.sc} · ${v.start} → 끝 ${v.end} → 다음 ${v.idx}${v.msg.filter(Boolean).length ? ' · ' + v.msg.filter(Boolean).join(' / ') : ''}`);
  const T = async (name, o, want, msg = []) => { const v = await run(o); const good = JSON.stringify(v.idx) === JSON.stringify(want) && v.msg.every((m, i) => msg[i] ? msg[i].test(m) : !m); show(name, v, good); ok(good, `${name}: ${JSON.stringify([v.sc, v.start, v.end, v.idx, v.msg])} 기대 ${want}`); return v; };
  await T('구간 4를 고르고 4/10 (40점)', {seq: ['RWRNRWRNNN'], grade: [4]}, [17], [/^Score 40 · Next time you start one step easier: Explore1 · Step 1 → Discover2 · Step 6 🌱$/]);
  await T('60점이면 내려감', {seq: ['RRWRRWRRNN'], prof: {Me: pr(20)}}, [19], [/Score 60/]);
  await T('61점이면 안 내려감 (11/18)', {seq: ['RRWRRWRRWRRWRRWRNN'], lose: true, prof: {Me: pr(20)}}, [20]);
  await T('풀 기회 4문제면 안 내려감', {seq: ['NNNN'], prof: {Me: pr(20)}}, [20]);
  await T('풀 기회 5문제면 내려감', {seq: ['NNNNN'], prof: {Me: pr(20)}}, [19], [/Explore1 · Step 3 → Step 2 🌱/]);
  await T('맨 아래에서는 더 안 내려감', {seq: ['NNNNN'], prof: {Me: pr(0)}}, [0]);
  await T('판 안에서 한 단계 내려간 뒤 60 이하: min(끝, 시작) − 1', {seq: ['WWNNN'], prof: {Me: pr(20)}}, [18], [/Explore1 · Step 2 → Step 1/]);
  { const v = await run({seq: ['RRWRRWRRWR', 'WNNWNNWNWN'], names: ['Ann', 'Ben'], prof: {Ann: pr(20), Ben: pr(20)}}); show('2인: Ann 70점, Ben 0점', v, true); eq([v.sc, v.idx[0] === v.end[0] + 1, v.idx[1] === Math.max(0, Math.min(20, v.end[1]) - 1), /one step up/.test(v.msg[0]), /easier/.test(v.msg[1]), /Ben: Score 0/.test(v.flip)], [['70', '0'], true, true, true, true, true], '2인: 진 사람만 하향(이긴 사람은 오름), 반대편 카드에도 안내'); }
  await T('오늘의 5분은 안 내려감', {daily: true, seq: ['RWRWRWRWRW'], prof: {Me: pr(20)}}, [20]);
  { const v = await pg.evaluate(() => { __reset(); save(STORE.prof, {Me: {games: 1, wins: 0, losses: 0, draws: 0, correct: 0, evOk: 0, evTry: 0, best: 20, idx: 20, first: 1, last: 1, ld: 68, wrong: [1, 2, 3, 4, 5, 6].map(i => ({text: `${i} × 7`, answer: String(i * 7), choices: [String(i * 7), '1', '2', '3'], lv: 5, c: '곱셈', t: 1, n: 1}))}}); startReview('Me'); for (let i = 0; i < 6; i++) { __run(300); document.querySelector('#btnSkip').click(); } __run(4000); return [document.querySelector('#glory').textContent.match(/Score (\d+)/)[1], load(STORE.prof, {}).Me.idx]; }); eq(v, ['0', 20], '오답 복습 0점은 안 내려감'); }
  { await run({seq: ['NNNNN'], grade: [4]}); const v = await run({keep: true, seq: ['R']}); eq(v.start, [17], '구간을 직접 고른 판 뒤 이어서 하기는 내려간 단계에서'); }

  console.log('3. 높은 구간을 골라도 보상이 공짜로 늘지 않음');
  { let v = await run({seq: ['RWRRWR'], grade: [7]}); eq([v.start, v.brain, v.prof[0].done], [[33], [100], []], '구간 7을 골라 한 판: 두뇌파워 100 그대로'); ok(!/animal card/.test(v.gain), '카드 없음 ' + v.gain);
    v = await run({keep: true, seq: ['RRRRRRRRRR'], grade: [7]}); eq([v.brain[0], v.prof[0].done], [105, [33]], '오른 만큼만 +5'); ok(!/animal card/.test(v.gain), '두 번째 판도 카드 없음');
    eq(await pg.evaluate(() => cardsOf(load(STORE.prof, {}).Me).filter(Boolean).length), 0, '동물 카드 0장');
    // 예전 기록: 이미 받은 것은 그대로
    v = await run({seq: ['RWRRWR'], prof: {Me: pr(14, {best: 20})}, grade: [7]}); eq([v.brain, await pg.evaluate(() => cardsOf(load(STORE.prof, {}).Me).filter(Boolean).length), v.prof[0].done], [[200], 3, upto(20)], '예전 기록(최고 20): 두뇌파워 200, 카드 3장 그대로');
    ok(!/New best/.test(await pg.evaluate(() => document.querySelector('#stats').textContent)), "고르기만 한 것은 '새 최고 단계'가 아님"); }
  { // 내보낸 파일을 다시 불러와도 통과 기록이 합쳐짐
    const v = await pg.evaluate(() => { const a = mergeClub({idx: 33, best: 33, done: [33], last: 2}, {idx: 8, best: 8, last: 1}); return a.done.sort((x, y) => x - y); }); eq(v, [...upto(8), 33], '기록 불러오기: 통과 기록 합치기');
    eq(await pg.evaluate(() => [doneOf({idx: 3, best: 5, done: [1, 1, -2, 99, 'x', 2.5, 4]}), doneOf({idx: 3, best: 5}), doneOf(undefined)]), [[1, 4], upto(5), []], '망가진 값 거르기'); }

  console.log('4. 연속 정답 10개');
  const R10 = 'R'.repeat(10), S = async (name, o, want) => { const v = await run({lose: !o.names && !o.daily, ...o}), got = v.idx.map((x, i) => [v.end[i], x, v.prof[i].streak]), good = JSON.stringify(got) === JSON.stringify(want); console.log(`   ${good ? '✓' : '✗'} ${name}: [끝, 다음, 이어질 연속] ${JSON.stringify(got)}`); ok(good, `${name}: ${JSON.stringify(got)} 기대 ${JSON.stringify(want)}`); return v; };
  await S('10연속이면 오르고 연속은 0', {seq: [R10], prof: {Me: pr(20)}}, [[21, 21, 0]]);
  await S('9연속 뒤 틀리면 안 오르고 0', {seq: ['R'.repeat(9) + 'W'], prof: {Me: pr(20)}}, [[20, 20, 0]]);
  await S('9연속은 9로 이어짐', {seq: ['R'.repeat(9)], prof: {Me: pr(20)}}, [[20, 20, 9]]);
  { const v = await S('구간 마지막 Step에서 10연속이면 다음 구간', {seq: [R10], prof: {Me: pr(5)}}, [[6, 6, 0]]); ok(/animal card: 🐥/.test(v.gain), '통과한 구간의 동물 카드 ' + v.gain); }
  { const v = await S('맨 끝에서 10연속이면 완주', {seq: [R10], prof: {Me: pr(67)}}, [[67, 67, 0]]); ok(v.prof[0].mastered && (await pg.evaluate(() => load(STORE.hall, []).length)) >= 1, '명예의 전당'); }
  await S('맨 끝에서 9연속은 완주 아님', {seq: ['R'.repeat(9)], prof: {Me: pr(67)}}, [[67, 67, 9]]);
  await S('연속 2오답이면 내려감(점수 80)', {seq: ['RRRRWWRRRR'], prof: {Me: pr(20)}}, [[19, 19, 4]]);
  await S('7연속으로 끝냄', {seq: ['RRRRRRR'], prof: {Me: pr(20)}}, [[20, 20, 7]]); await S('  → 이어서 하기 3문제로 오름', {keep: true, seq: ['RRR']}, [[21, 21, 0]]);
  await S('저장된 연속 9 + 1문제', {seq: ['R'], prof: {Me: pr(20, {streak: 9})}}, [[21, 21, 0]]);
  await S('연속이 저장되지 않은 예전 기록은 0부터', {seq: ['R'], prof: {Me: pr(20)}}, [[20, 20, 1]]);
  await S('망가진 연속 값은 0부터', {seq: ['R'], prof: {Me: pr(20, {streak: 'x'})}}, [[20, 20, 1]]);
  await S('다른 구간을 고르면 0부터', {seq: ['R'], prof: {Me: pr(20, {streak: 9})}, grade: [1]}, [[0, 0, 1]]);
  await S('2인: 상대가 먼저 맞힌 문제는 영향 없음', {seq: ['RRRXXRRRRRRR', 'XXXRRXXXXXXX'], names: ['Ann', 'Ben'], prof: {Ann: pr(20), Ben: pr(20, {streak: 3})}}, [[21, 21, 0], [20, 20, 5]]);
  await S('건너뜀은 연속을 끊지 않음', {seq: ['RRRRRNRRRRR'], prof: {Me: pr(20)}}, [[21, 21, 0]]);
  await S('오늘의 5분 정답도 연속에 들어감', {daily: true, seq: [R10], prof: {Me: pr(20)}}, [[21, 21, 0]]);
  { const v = await S('10연속으로 올랐지만 점수 50: 통과는 인정, 다음 시작은 min(끝, 시작) − 1', {seq: [R10 + 'N'.repeat(10)], prof: {Me: pr(20)}}, [[21, 19, 0]]); eq([v.prof[0].done.includes(20), v.brain], [true, [205]], '통과 인정'); console.log('     ' + v.msg); }
  { const v = await pg.evaluate(() => { __reset(); Object.assign(S.opt, {flash: true, hunt: true, audio: true, rhythm: true}); save(STORE.prof, {Me: {games: 1, wins: 0, losses: 0, correct: 0, evOk: 0, evTry: 0, best: 20, idx: 20, streak: 4, ld: 68}}); S.target = 1000; __play({maxQ: 0, setup: () => { initSetup(1); S.forceEv = 'hunt'; startGame(); }, ev: () => 'right', plan: () => ({next: 1e9, who: [{act: 'none', at: 0}]})}); return [S.players[0].evOk, load(STORE.prof, {}).Me.streak]; }); eq(v, [1, 4], '돌발 게임 성공은 연속에 안 들어감'); }
  { // 화면: 게임 중 Streak, 7개부터 안내, 10개 때 알림 하나
    const v = await pg.evaluate(() => { __reset(); Object.assign(S.opt, {flash: false, hunt: false, audio: false, rhythm: false}); S.target = 1000; save(STORE.prof, {Me: {games: 1, wins: 0, losses: 0, correct: 0, evOk: 0, evTry: 0, best: 20, idx: 20, streak: 5, run: 5, ld: 68}}); S.phase = 'idle'; initSetup(1); startGame(); const out = [], T = showToast; let n = 0; showToast = (a, b) => { n++; out.push('알림 ' + a + ' / ' + b); T(a, b); };
      for (let i = 0; i < 5; i++) { for (let g = 0; g < 200 && !(S.active && S.phase === 'normal' && [...document.querySelectorAll('#panel0 .ch')].some(b => !b.disabled)); g++) __run(50); out.push(document.querySelector('#panel0 .stk b').textContent); onPick(0, S.q[0].answer, null, false); out.push(document.querySelector('#panel0 .fb').textContent.replace(/ 🐢.*/, '')); __run(1700); } showToast = T; finishNow(); const e = document.querySelector('#levels').textContent.match(/Streak \d+\/\d+/)[0]; __run(8000); return {out, n, e}; });
    console.log('   ' + v.out.join(' | ')); eq(v.n, 1, '알림은 하나만'); ok(v.out[0] === 'Streak 5/10' && !/more to/.test(v.out[1]) && /3 more to level up!/.test(v.out[3]) && /2 more/.test(v.out[5]) && /1 more/.test(v.out[7]), '안내 ' + v.out); ok(v.out.some(x => /알림 🔥 10 in a row! \/ ⬆ One step up/.test(x)), '10개 알림 합침'); eq(v.e, 'Streak 0/10', '끝 화면'); }

  console.log('5. 이겨서 오르기');
  const G = async (name, o, want, res, msg) => { const v = await run(o); const good = JSON.stringify(v.idx) === JSON.stringify(want) && (!res || JSON.stringify(v.res) === JSON.stringify(res)) && v.msg.every((m, i) => msg && msg[i] ? msg[i].test(m) : !m); show(name + ' ' + v.res, v, good); ok(good, `${name}: ${JSON.stringify([v.sc, v.res, v.start, v.end, v.idx, v.msg])} 기대 ${want}`); return v; };
  const me = (i, o) => ({Me: pr(i, o)}), AB = (a, b) => ({Ann: pr(a), Ben: pr(b)}), two = ['Ann', 'Ben'];
  // 혼자 하기: 점수가 거북이보다 많으면 이김(거북이가 맞히는 문제는 T)
  await G('혼자: 이김 + 6/7 (86점) → 오름', {seq: ['RRRWRRR'], prof: me(7), target: 6}, [8], ['win'], [/^🏆 You won with Score 86! Next time you start one step up: Discover1 · Step 2 → Step 3$/]);
  await G('혼자: 이김 + 70점(7/10) → 오름', {seq: ['RRNRRNRRNR'], prof: me(7), target: 7}, [8], ['win'], [/Score 70!/]);
  await G('혼자: 이김 + 64점(7/11) → 그대로', {seq: ['RRNRRNRNRNR'], prof: me(7), target: 7}, [7], ['win'], [/^You won! Get 70 or more to move up$/]);
  await G('혼자: 이김 + 55점(6/11) → 하향', {seq: ['RNRNRNRNRNR'], prof: me(7), target: 6}, [6], ['win'], [/Score 55 · Next time you start one step easier/]);
  await G('혼자: 짐 → 안 오름', {seq: ['RRRBBBBB'].map(x => x.replace(/B/g, 'T')), prof: me(7), target: 5}, [6], ['lose'], [/easier/]);
  await G('혼자: 비김 → 안 오름', {seq: ['RRRRRRTTTTTT'], prof: me(7)}, [6], ['draw'], [/Score 50/]);
  await G('혼자: 이김, 풀 기회 4문제 → 안 오름', {seq: ['RRRR'], prof: me(7), target: 4}, [7], ['win']);
  await G('혼자: 이김, 5문제에서 Finish → 오름', {seq: ['RRRRR'], prof: me(7)}, [8], ['win'], [/one step up/]);
  await G('혼자: 연속 10개로 이미 오름 → 더 안 오름', {seq: ['R'.repeat(11)], prof: me(7), target: 11}, [8], ['win']);
  { const v = await G('혼자: 구간 마지막 Step에서 이김 → 다음 구간, 카드', {seq: ['RRRRRRR'], prof: me(5), target: 7}, [6], ['win'], [/Little starters · Step 6 → Discover1 · Step 1/]); ok(/animal card: 🐥/.test(v.gain) && v.brain[0] === 130 && v.prof[0].streak === 0, '승리로 통과한 구간 보상·연속 0 ' + JSON.stringify([v.gain, v.brain, v.prof[0].streak])); }
  { const v = await G('맨 끝 단계에서 이김 → 그대로, 완주 아님', {seq: ['RRRRRRR'], prof: me(67), target: 7}, [67], ['win']); eq([!!v.prof[0].mastered, v.prof[0].streak], [false, 7], '완주는 연속 10개로만'); }
  { const v = await G('2인: 이긴 사람 25점 → 오름·하향 면제, 진 사람 0점 → 하향', {seq: ['RWNRWNNN', 'WWNNWWNN'], names: two, prof: AB(7, 9)}, [8, 6], ['win', 'lose'], [/🏆 You won with Score 25!/, /easier/]); ok(/Ann: 🏆 You won/.test(v.flip) && /Ben: Score 0/.test(v.flip), '반대편 카드 ' + v.flip); }
  await G('2인: 비김 → 안 오름', {seq: ['RXRXRXRX', 'XRXRXRXR'], names: two, prof: AB(7, 9)}, [7, 9], ['draw', 'draw']);
  await G('2인: 4문제에서 끝 → 안 오름', {seq: ['RRRR', 'XXXX'], names: two, prof: AB(7, 9)}, [7, 9], ['win', 'lose']);
  await G('2 대 2: 이긴 팀 모두 오름(한 명은 한 문제도 못 맞힘)', {seq: ['RRRRRR', 'XXXXXX', 'XXXXXX', 'XXXXXX'], names: ['Ann', 'Ben', 'Cho', 'Dan'], fmt: '2v2', teams: [0, 0, 1, 1], prof: {Ann: pr(7), Ben: pr(20), Cho: pr(9), Dan: pr(10)}}, [8, 21, 9, 10], ['win', 'win', 'lose', 'lose'], [/one step up/, /^🏆 You won! Next time/]);
  { await run({seq: ['RRRRRRR'], prof: me(7), target: 7}); const w = await run({keep: true, seq: ['R']}); eq(w.start, [8], '이어서 하기는 올라간 단계에서'); }
  await G('오늘의 5분은 이겨서 오르지 않음', {daily: true, seq: ['RRRRRRRWRR'], prof: me(7)}, [7], ['done']);

  console.log('6. 2차 검산에서 찾아 고친 것');
  { const v = await pg.evaluate(async P => { const out = {}, tidy = () => { __reset(); localStorage.removeItem('fnpg_hall'); S.phase = 'idle'; }, one = () => { initSetup(1); Object.assign(SETUP.cards[0], {name: 'Me', resume: true}); startGame(); __run(4000); };
      tidy(); save(STORE.hall, []); showRecords(); const scr = document.querySelector('.screen.active').textContent; out.rec = scr.includes('$' + '{'); out.txt = /Step 5에서 10번 연속 정답/.test(scr);
      // 완주한 뒤 끝내지 않고 Save만 눌러도 완주가 남고, 판을 끝내도 두 번 적히지 않음
      tidy(); save(STORE.hall, []); save(STORE.prof, {Me: {...P, idx: 67, best: 67, streak: 9}}); one(); adapt(0, true); saveProgress(); saveProgress(); out.save = [!!load(STORE.prof, {}).Me.mastered, load(STORE.hall, []).length]; S.players[0].log = [{lv: 67, c: '덧셈', r: 'ok', ms: 900}]; finishNow(); __run(3000); out.hall = load(STORE.hall, []).length; out.note = /Hall of Fame/.test(document.querySelector('#end').textContent); __run(4000);
      // 칭찬 연속 10개인데 단계 연속은 3개: '10 in a row!'라고 하지 않음
      const toast = (run, streak) => { tidy(); save(STORE.prof, {Me: {...P, idx: 7, best: 7, run, streak}}); one(); adapt(0, true); runUp(0); const t = document.querySelector('#runToast').textContent; __run(3000); return t; }; out.t1 = toast(9, 2); out.t2 = toast(9, 9);
      // 이상한 단계 값이 든 기록 파일
      tidy(); const f = new File([JSON.stringify({profiles: Object.fromEntries([['A', 99], ['B', -3], ['C', 5.5]].map(([n, idx]) => [n, {...P, idx, best: undefined}]))})], 'r.json'), FR = FileReader; window.FileReader = class { readAsText() { this.result = window.__txt; this.onload(); } }; window.__txt = await f.text(); const dt = new DataTransfer(); dt.items.add(f); const i = document.querySelector('#importFile'); i.files = dt.files; i.dispatchEvent(new Event('change')); window.FileReader = FR; const q = load(STORE.prof, {}); out.imp = ['A', 'B', 'C'].map(n => [q[n].idx, q[n].best]); return out; }, pr(5));
    ok(!v.rec && v.txt, '명예의 전당 안내 글자'); eq([...v.save, v.hall, v.note], [true, 1, 1, true], '완주 저장'); ok(/^🔥 10 without a miss!/.test(v.t1), '단계와 다른 연속 칭찬 ' + v.t1); ok(/^🔥 10 in a row!.*One step up/.test(v.t2), '오름 칭찬 ' + v.t2); eq(v.imp.map(x => x[0]), [67, 0, 6], '이상한 단계 값 불러오기'); ok(v.imp.every(x => Number.isInteger(x[1])), '최고 단계 값 ' + JSON.stringify(v.imp)); console.log('   ' + JSON.stringify(v)); }

  console.log(`7. 무작위 ${GAMES}판: 저장 단계 = 따로 계산한 값`); await r.end();
  const W = 4, tot = {games: 0, people: 0, bad: 0, down: 0, up: 0, same: 0, crown: 0, ex: []};
  await Promise.all([...Array(W)].map(async (_, w) => { for (let left = Math.ceil(GAMES / W); left > 0; left -= 50) { const r = await O({init: CLOCK, w: 820, h: 1180}), {pg} = r; await pg.evaluate(DRIVER); await pg.evaluate(() => { window.__strict = true; });
      const list = await pg.evaluate(cnt => { const out = [], rnd = Math.random, one = a => a[Math.floor(rnd() * a.length)];
        for (let g = 0; g < cnt; g++) { __reset(); const mode = one(['1', '1', '1', '2', '2', '3', '4', '2v2', '1v3', 'daily']), n = mode === 'daily' ? 1 : mode.includes('v') ? 4 : +mode, skill = one([.2, .5, .7, .9, 1]), lazy = one([0, 0, .15, .4]);
          Object.assign(S.opt, {flash: rnd() < .5, hunt: rnd() < .5, audio: rnd() < .5, rhythm: rnd() < .5, vanish: false, slow: false, handicap: rnd() < .5}); S.target = one([5, 7, 11, 15]);
          const names = ['Ann', 'Ben', 'Cho', 'Dan'].slice(0, n), P = {}, start = [];
          names.forEach((nm, i) => { const idx = rnd() < .15 ? one([0, 1, 66, 67]) : Math.floor(rnd() * 68), done = rnd() < .3 ? null : [...Array(68).keys()].filter(() => rnd() < .5); P[nm] = {games: 3, wins: 0, losses: 0, draws: 0, correct: 0, evOk: 0, evTry: 0, best: idx, idx, first: 1, last: 1, ld: 68, ...(done ? {done} : {}), ...(rnd() < .5 ? {streak: Math.floor(rnd() * 10)} : {})}; }); save(STORE.prof, P);
          const act = () => rnd() < lazy ? 'none' : rnd() < skill ? 'right' : 'wrong', pick = names.map(() => rnd() < .3 ? 1 + Math.floor(rnd() * 13) : 0);
          const res = __play({quitAt: rnd() < .25 ? 3000 + rnd() * 60000 : 1e9, ev: act, setup: () => { if (mode === 'daily') { localStorage.setItem('fng_club', 'Ann'); localStorage.removeItem('fnpg_setups'); localStorage.removeItem('fnpg_setup'); return startDaily(); } initSetup(n); if (n > 1) SETUP.fmt = mode.includes('v') ? mode : 'ffa'; if (mode === '2v2') SETUP.teams = [0, 0, 1, 1]; if (mode === '1v3') SETUP.teams = [0, 1, 1, 1]; SETUP.bot = one(Object.keys(BOTS));
              names.forEach((nm, i) => Object.assign(SETUP.cards[i], {name: nm, resume: !pick[i], grade: pick[i] || 1})); startGame(); },
            plan: (k, m) => { const base = 1700 + rnd() * 8000; return {next: rnd() < lazy ? 2500 + rnd() * 5000 : n === 1 && mode !== 'daily' ? 40000 : 16000, who: [...Array(m)].map(() => ({act: act(), at: rnd() < .3 ? base + rnd() * 250 : 1700 + rnd() * 9000}))}; }});
          if (document.querySelector('.screen.active').id !== 'end') { __run(8000); continue; }
          const now = load(STORE.prof, {}), box = [...document.querySelectorAll('#gains .gain')], scr = __read(), board = [...document.querySelectorAll('#board .brow')].map(b => ({t: b.querySelector('.nm').textContent, pt: parseInt(b.querySelector('.pt').textContent)}));
          out.push({mode, names, pick, before: P, after: names.map(nm => now[nm]), start: S.players.filter(p => !p.isBot).map(p => p.startIdx), end: S.players.filter(p => !p.isBot).map(p => p.idx), seq: res.seq, C: res.C, scr, board, sides: S.sides.map(sd => ({score: sd.score, m: sd.members.filter(m => !S.players[m].isBot)})), msg: box.map(b => (b.querySelector('.nextmsg') || {}).textContent || ''), tl: names.map(nm => now[nm].tl.at(-1))}); __run(8000); }
        return out; }, Math.min(50, left)); await r.end();
      for (const g of list) { tot.games++; g.names.forEach((nm, i) => { tot.people++; const b = g.before[nm], done0 = b.done || upto(Math.max(b.best, b.idx)); let mg = 7; while (mg < 13 && done0.includes(START[mg] - 1)) mg++;
          const start = g.pick[i] && g.mode !== 'daily' ? START[Math.min(g.pick[i], mg) - 1] : b.idx, c = g.C[i], n = c.ok + c.wrong + c.skip + c.bot + c.evN, okN = c.ok + c.evOk, score = n ? (okN === n ? 100 : Math.min(99, Math.floor(100 * okN / n + .5))) : null, max = Math.max(...g.sides.map(s => s.score)), my = g.sides.find(s => s.m.includes(i));
          const e = expect({start, streak: start === b.idx ? b.streak || 0 : 0, done: done0, seq: g.seq[i], score, n, seen: n + c.first, daily: g.mode === 'daily', solo: g.names.length === 1, won: my.score === max && !g.sides.every(s => s.score === max)}), a = g.after[i];
          const got = {start: g.start[i], end: g.end[i], next: a.idx, crown: !!a.mastered, done: [...a.done].sort((x, y) => x - y), tl: g.tl[i].to, ...(e.streak != null ? {streak: a.streak} : {})}, want = {start, end: e.end, next: e.next, crown: e.crown, done: e.done, tl: e.end, ...(e.streak != null ? {streak: e.streak} : {})};
          const msgOK = e.next === e.end ? !g.msg[i] || /Get 70/.test(g.msg[i]) === !!e.near && !!e.near : !!g.msg[i]; if (e.next < e.end) tot.down++; else if (e.next > e.end) tot.up++; else tot.same++; if (e.crown) tot.crown++;
          if (JSON.stringify(got) !== JSON.stringify(want) || !msgOK) { tot.bad++; if (tot.ex.length < 4) tot.ex.push(JSON.stringify({mode: g.mode, seq: g.seq[i], score, n, scr: g.scr[i] && g.scr[i].sc, got: {...got, done: got.done.length}, want: {...want, done: want.done.length}, msg: g.msg[i]})); } }); } } }));
  console.log(`   ${tot.games}판 · 사람 ${tot.people}명: 다음 판 내려감 ${tot.down}, 올라감 ${tot.up}, 그대로 ${tot.same}, 완주 ${tot.crown} · 계산과 다름 ${tot.bad}`); tot.ex.forEach(e => console.log('   예: ' + e)); ok(!tot.bad, '무작위 불일치 ' + tot.bad); ok(tot.games >= GAMES * .8, '판 수 ' + tot.games);
  ok(!errs.length, '페이지 오류 ' + errs.slice(0, 3)); ok(!forms, '통계 전송 ' + forms);
  console.log(`통과 ${pass}, 실패 ${fail} · 페이지 오류 ${errs.length} · 통계 전송 ${forms}건`); sv.close(); process.exitCode = fail ? 1 : 0;
})();

// 화면 시험: 첫 화면 무스크롤, 카드 1~2번에 시작, 메뉴 전 항목, 옛 기록 유지, 1~4인 완주, 숫자 사냥 Check, 거의 동시 정답, 통계 전송 0
// 사용: node tests/ui.cjs
const path = require('path');
const {serve, open, together, sleep} = require('./lib.cjs');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✗ ' + m); } };
const SIZES = [[360, 800], [412, 869], [402, 874], [1366, 768], [360, 640], [390, 844], [320, 568], [800, 360], [820, 1180]];
const prof = (o = {}) => ({games: 12, wins: 7, losses: 5, correct: 80, evOk: 6, evTry: 10, best: 20, idx: 14, last: Date.now() - 864e5, ld: 68, stars: 45, av: '🐼', run: 0, wrong: [{text: '7 × 8', answer: '56', choices: ['56', '54', '63', '48'], lv: 10, n: 2, t: Date.now(), c: '곱셈'}],
  lv: {13: {n: 10, ok: 6, wrong: 3, late: 1, ms: 30000, mc: 9}}, cat: {'곱셈': {n: 10, ok: 6, wrong: 3, late: 1, ms: 30000, mc: 9}}, ev: {'hunt:소수': {n: 4, ok: 1}}, tl: [{t: Date.now(), mode: '2인 대결', from: 12, to: 14, acc: 70, avg: 3000, dur: 200000, res: 'win'}], raw: [], days: {}, badges: {}, hats: ['🎀'], ...o});
const OLD = {fnpg_profiles: {'지우': prof(), Grandma: prof({idx: 3, best: 3, av: undefined})}, fnpg_setup: {n: 2, names: ['Grandma', '지우'], grades: [1, 3], rels: ['할머니', '손주'], fmt: 'ffa', teams: [0, 1], tcol: [0, 1], pcol: [0, 1], pens: [false, true], face: true}, fng_club: '지우', fng_ladder68: '1',
  fnpg_history: [{t: Date.now(), mode: '2인 대결', dur: 90000, sides: [{name: 'Blue Team', score: 7, win: true, members: [{name: '지우'}]}, {name: 'White Team', score: 3, members: [{name: 'Grandma'}]}]}], fnpg_hall: [{t: Date.now(), name: '지우', games: 40, steps: 53}]};
const active = pg => pg.evaluate(() => document.querySelector('.screen.active').id);
const overflow = pg => pg.evaluate(() => { const a = document.querySelector('.screen.active'); return Math.max(document.documentElement.scrollWidth - innerWidth, a.scrollWidth - a.clientWidth); });
const BACKS = '[data-back],#btnSetupBack,#btnFbBack,#btnRecBack,#btnClubBack,#btnDetailBack';

(async () => {
  const sv = await serve(path.join(__dirname, '..')); let forms = 0; const errs = [];
  const O = async o => { const r = await open(sv.url, o), c = r.br.close.bind(r.br); r.end = async () => { forms += r.log.forms; errs.push(...r.log.errors); await c(); }; return r; };

  console.log('1. 첫 화면: 스크롤 없음');
  for (const [w, h] of SIZES) for (const storage of [null, OLD]) {
    const r = await O({w, h, touch: w < 1000, storage}), {pg} = r;
    const fit = () => pg.evaluate(() => { const a = document.querySelector('#start'), b = [...a.querySelectorAll('button')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect());
      return {sc: Math.max(document.documentElement.scrollHeight - innerHeight, a.scrollHeight - a.clientHeight), out: b.filter(x => x.bottom > innerHeight + 1 || x.right > innerWidth + 1 || x.top < 0 || x.left < 0).length, n: a.querySelectorAll('#homeCards .hcard:not([hidden])').length, small: b.filter(x => x.height < 44).length}; });
    let f = await fit(); ok(f.sc <= 1 && !f.out && !f.small, `${w}x${h} ${storage ? '옛 손님' : '새 손님'} ${JSON.stringify(f)}`); ok(f.n === (storage ? 4 : 3), `카드 수 ${f.n}`); ok(await overflow(pg) <= 0, `${w}x${h} 가로 넘침`);
    await pg.click('#btnTogether'); f = await fit(); ok(f.sc <= 1 && !f.out, `${w}x${h} 인원 고르기 ${JSON.stringify(f)}`); await r.end();
  }

  console.log('2. 카드 한두 번에 시작');
  for (const [w, h] of SIZES.slice(0, 4)) for (const [name, taps, n] of [['solo', ['#btnQuick'], 2], ['daily', ['#btnDaily'], 1], ['2인', ['#btnTogether', '[data-n="2"]'], 2], ['3인', ['#btnTogether', '[data-n="3"]'], 3], ['4인', ['#btnTogether', '[data-n="4"]'], 4], ['continue', ['#btnContinue'], 2]]) {
    const r = await O({w, h, touch: w < 1000, storage: OLD}), {pg} = r;
    for (const t of taps) await (w < 1000 ? pg.tap('#start ' + t) : pg.click('#start ' + t));
    await sleep(150); const s = await pg.evaluate(() => ({a: document.querySelector('.screen.active').id, n: S.players.length, names: S.players.map(p => p.name), idx: S.players.map(p => p.idx), pen: S.players.map(p => !!p.penalty)}));
    ok(s.a === 'game' && s.n === n, `${w} ${name} → ${JSON.stringify(s)}`);
    if (name === 'solo' || name === 'daily') ok(s.names[0] === '지우' && s.idx[0] === 14, `${name} 이어서 ${s.names} ${s.idx}`);
    if (name === 'continue') ok(s.names.join() === 'Grandma,지우' && s.idx.join() === '3,14' && s.pen[1], `continue ${JSON.stringify(s)}`);
    ok(await overflow(pg) <= 0, `${w} ${name} 경기 화면 가로 넘침`); await r.end();
  }

  console.log('3. 메뉴: 모두 열림, 한글, 뒤로');
  const eng = new Set();
  for (const [w, h] of [[360, 800], [390, 844], [1366, 768]]) for (const storage of [null, OLD]) {
    const r = await O({w, h, touch: w < 1000, storage}), {pg} = r; await pg.click('#btnMenu'); ok(await active(pg) === 'menu', '메뉴 열림'); ok(await overflow(pg) <= 0, w + ' 메뉴 넘침');
    const scan = async () => (await pg.evaluate(() => document.querySelector('.screen.active').innerText.split('\n').map(x => x.trim()).filter(x => /[A-Za-z]{3}/.test(x) && !/[가-힣]/.test(x)))).forEach(x => eng.add(x)); await scan();
    for (const [b, id] of [['mLevel', 'setup'], ['mChar', 'setup'], ['mPeople', 'setup'], ['mOptions', 'options'], ['btnRecords', 'records'], ['btnClub', 'club'], ['mPractice', 'practice'], ['mInstall', 'install'], ['btnFb', 'feedback'], ['mHelp', 'help']]) {
      await pg.click('#' + b); ok(await active(pg) === id, `${b} → ${await active(pg)}`); ok(await overflow(pg) <= 0, `${w} ${b} 가로 넘침 ${await overflow(pg)}`); await scan();
      if (b === 'btnRecords' && storage) { await pg.click('.dbtn'); ok(await active(pg) === 'detail', '자세히'); ok(await overflow(pg) <= 0, w + ' 자세히 넘침'); await scan(); await pg.click('#btnDetailBack'); await pg.click('#btnRecClub'); ok(await active(pg) === 'club', '기록→클럽'); await pg.click('#btnClubBack'); ok(await active(pg) === 'records', '클럽→기록'); }
      await pg.locator('.screen.active').locator(BACKS).first().click(); ok(await active(pg) === 'menu', `${b} 뒤로 → ${await active(pg)}`);
    }
    ok(await pg.evaluate(() => { const a = document.querySelector('#btnKakao'); return a.offsetParent && a.href.includes('pf.kakao.com/_yxbVeX'); }), '카카오톡 링크'); ok(await pg.evaluate(() => document.querySelector('#verNote').innerText.includes('v3.1.1')), '버전');
    await pg.click('#btnMenuBack'); ok(await active(pg) === 'start', '메뉴→처음'); await r.end();
  }
  console.log('   메뉴에서 한글이 없는 줄(단계·사람 이름만 있어야 함): ' + [...eng].join(' | '));

  console.log('4. 고른 것 기억, 설치한 사람에게 안내 숨김');
  { const r = await O({storage: OLD}), {pg} = r; await pg.click('#btnMenu'); await pg.click('#mLevel'); await pg.locator('#cards .grades .tog').first().click(); await pg.click('#btnSetupBack'); await pg.click('#mChar'); await pg.click('#meRow [data-e="🦊"]'); await pg.click('#fmtRow [data-b="fox"]'); await pg.click('#btnSetupBack');
    await pg.click('#mOptions'); await pg.locator('#opts .opt').nth(5).click(); await pg.click('#optTarget'); await pg.reload(); await sleep(200);
    await pg.click('#btnQuick'); const s = await pg.evaluate(() => ({idx: S.players[0].idx, av: S.players[0].av, bot: S.players[1].name, van: S.opt.vanish, t: S.target, P: JSON.parse(localStorage.fnpg_profiles)}));
    ok(s.idx === 0, '고른 단계로 시작 ' + s.idx); ok(s.av === '🦊' && /Fox/i.test(s.bot), `캐릭터 ${s.av} ${s.bot}`); ok(s.van === false && s.t === 11, `설정 ${s.van} ${s.t}`); ok(s.P['지우'].idx === 14 && s.P['지우'].wins === 7 && s.P['지우'].stars === 45, '기록 유지');
    await pg.evaluate(() => localStorage.setItem('fng_installed', '1')); await pg.reload(); await pg.click('#btnMenu'); ok(!(await pg.isVisible('#mInstall')), '설치 뒤 숨김'); await r.end(); }

  console.log('5. 1~4인 경기를 끝까지 (돌발 게임 포함)');
  await Promise.all([1, 2, 3, 4].map(async n => { const r = await O({w: 820, h: 1180, storage: {...OLD, fnpg_opts: {target: 5, opt: {vanish: false}}}}), {pg} = r;
    await pg.evaluate(n => { initSetup(n); S.forceEv = ['flash', 'hunt', 'rhythm', 'audio'][n - 1]; startGame(); window.__seen = new Set();
      setInterval(() => { __seen.add(S.phase); PI().forEach(p => { if (S.players[p].isBot) return; const q = S.q[p], b = [...document.querySelectorAll(`#panel${p} .choices .ch`)].filter(x => !x.disabled); if (!b.length || !q) return;
        if (S.phase === 'hunt') { if (S.done[p]) return; b.filter(x => q.targets.has(+x.dataset.v) && !q.sel.has(+x.dataset.v)).forEach(x => x.click()); document.querySelector(`#panel${p} .chk`).click(); }
        else if (S.phase === 'audio') { const k = (S.aud.pos || S.aud.at || [])[p]; b[(S.aud.seq[k || 0] || 1) - 1].click(); }
        else if (q.kind === 'nflash' && S.phase === 'normal') { const x = b.find(x => x.dataset.v === q.answer[(S.nf[p] || '').length] || x.textContent === q.answer[(S.nf[p] || '').length]); if (x) x.click(); }
        else { const x = b.find(x => x.dataset.v === q.answer); if (x && Math.random() < .5) x.click(); } }); }, 120); }, n);
    const done = await pg.waitForFunction(() => S.phase === 'end', null, {timeout: 170000}).then(() => true, () => false); ok(done, `${n}인 완주 (${await pg.evaluate(() => [...__seen].join(',') + ' ' + S.phase)})`);
    if (done) { await pg.waitForFunction(() => document.querySelector('.screen.active').id === 'end', null, {timeout: 9000}).catch(() => {}); const v = await pg.evaluate(() => ({a: document.querySelector('.screen.active').id, g: JSON.parse(localStorage.fnpg_profiles), club: localStorage.fng_club})); ok(v.a === 'end', '끝 화면'); ok(v.g['지우'].wins >= 7 && v.g.Grandma.games >= 12, '기록 유지·추가'); ok(v.club === '지우', '혼자 하기 이름 그대로 ' + v.club); } await r.end(); }));

  console.log('6. 숫자 사냥: 표시 → 해제 → Check');
  { const r = await O({w: 412, h: 869}), {pg} = r; await pg.evaluate(() => { initSetup(2); S.forceEv = 'hunt'; startGame(); }); await pg.waitForFunction(() => S.phase === 'hunt', null, {timeout: 20000});
    const q = await pg.evaluate(() => PI().map(p => ({t: [...S.q[p].targets], f: S.q[p].nums.find(v => !S.q[p].targets.has(v))}))), tap = (p, v) => pg.tap(`#panel${p} .ch[data-v="${v}"]`), st = p => pg.evaluate(p => ({sel: [...S.q[p].sel], done: !!S.done[p], ok: S.players[p].evOk}), p);
    await tap(0, q[0].f); let s = await st(0); ok(s.sel.length === 1 && !s.done, '틀린 수를 눌러도 바로 틀림 처리하지 않음'); await tap(0, q[0].f); s = await st(0); ok(!s.sel.length, '다시 누르면 해제');
    for (const v of q[0].t) await tap(0, v); s = await st(0); ok(!s.done && s.sel.length === q[0].t.length, '모두 표시해도 Check 전에는 채점 안 함'); await pg.tap('#panel0 .chk'); s = await st(0); ok(s.done && s.ok === 1, 'Check로 성공');
    await tap(1, q[1].t[0]); ok(!(await st(1)).done, '다른 사람은 계속'); await pg.waitForFunction(() => S.done[1], null, {timeout: 16000}); s = await st(1); ok(s.done && s.ok === 0, '시간이 끝나면 표시한 것으로 채점'); await r.end(); }

  console.log('7. 거의 동시에 정답: 둘 다 인식, 점수는 먼저 맞힌 사람');
  for (const kind of ['normal', 'nflash']) for (const gap of [0, 60, 150]) { const r = await O({w: 412, h: 869}), {pg, cdp} = r; await pg.evaluate(() => { S.opt.vanish = false; initSetup(2); startGame(); }); await pg.waitForFunction(() => S.phase === 'normal', null, {timeout: 20000});
    const pts = await pg.evaluate(k => PI().map(p => { S.q[p] = k === 'nflash' ? nflashQ(1) : add(3, 4); S.qText[p] = S.q[p].text; renderPanel(p, 'normal'); if (k === 'nflash') { document.querySelector(`#panel${p} .q`).innerHTML = nfSlots(p); setBtns(p, true); [...S.q[p].answer].slice(0, -1).forEach(d => nfKey(p, d)); }
      const w = k === 'nflash' ? S.q[p].answer.slice(-1) : S.q[p].answer, b = [...document.querySelectorAll(`#panel${p} .choices .ch`)].find(x => x.dataset.v === w || x.textContent === w), c = b.getBoundingClientRect(); return {x: c.x + c.width / 2, y: c.y + c.height / 2}; }), kind);
    await together(cdp, pts, {gap}); await sleep(60); const s = await pg.evaluate(() => ({used: S.late && S.late.used, sc: S.sides.map(x => x.score), fb: PI().map(p => document.querySelector(`#panel${p} .fb`).textContent)}));
    ok(s.used && s.used.every(Boolean) && s.sc.reduce((a, b) => a + b) === 1, `${kind} ${gap}ms ${JSON.stringify(s)}`); if (gap === 60) console.log(`   ${kind}: ${s.fb.join('  /  ')}`); await r.end(); }

  console.log('8. 2차 검산에서 찾은 것 (다시 생기지 않게)');
  { let r = await O({storage: OLD}), {pg} = r; await pg.click('#btnMenu'); await pg.click('#mLevel'); await pg.click('#whoRow [data-who=""]'); await pg.click('#btnSetupBack'); await pg.click('#btnMenuBack'); ok(/Discover2 · Step 3/.test(await pg.innerText('#hsSolo')), "'새 이름'만 누르고 나와도 하던 사람 그대로: " + await pg.innerText('#hsSolo'));
    await pg.click('#btnMenu'); await pg.click('#mPeople'); await pg.click('#countRow [data-n="4"]'); await pg.click('#fmtRow [data-f="2v2"]'); await pg.evaluate(() => { SETUP.teams = [0, 0, 0, 0]; }); await pg.click('#btnSetupBack'); await pg.click('#btnMenuBack'); await pg.click('#btnTogether'); await pg.click('#homePick [data-n="4"]'); ok(await active(pg) === 'game', '팀이 한쪽으로 몰린 설정에서도 바로 시작'); await r.end();
    const P = JSON.parse(JSON.stringify(OLD)); P.fng_club = 'Grandma'; P.fnpg_profiles['지우'].tl.push({t: Date.now() - 1000, mode: '혼자 (거북이와 대결)', from: 13, to: 14, acc: 80, avg: 2000, dur: 1000, res: 'win'}); r = await O({storage: P}); ok(/Discover2 · Step 3/.test(await r.pg.innerText('#hsSolo')), '예전 판에서 올라온 뒤 마지막으로 혼자 한 사람'); 
    await r.pg.evaluate(() => { SETUP.n = 3; initSetup(3); ['A', 'A', 'A2'].forEach((n, i) => SETUP.cards[i].name = n); startGame(); }); ok(await r.pg.evaluate(() => new Set(S.players.map(p => p.name)).size) === 3, '같은 이름이 겹치지 않음'); await r.end();
    r = await O({storage: OLD}); pg = r.pg; await pg.click('#btnMenu'); await pg.click('#btnRecords'); for (const x of ['{"profiles":{"X":null}}', '5', '[]', '{"a":1}']) { await pg.setInputFiles('#importFile', {name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(x)}); await sleep(120); } ok(await pg.evaluate(() => Object.keys(JSON.parse(localStorage.fnpg_profiles)).length) === 2, '망가진 기록 파일'); await r.end();
    r = await O({storage: OLD}); pg = r.pg; await pg.evaluate(() => { const P = load(STORE.prof, {}), w = P['지우'].wrong[0]; P['지우'].wrong = ['7 × 8', '6 × 8', '9 × 8'].map((t, i) => ({...w, text: t, answer: String([56, 48, 72][i]), choices: [String([56, 48, 72][i]), '1', '2', '3']})); save(STORE.prof, P); startReview('지우'); }); await sleep(300); await pg.evaluate(() => [...document.querySelectorAll('#panel0 .ch')].find(b => b.dataset.v === S.q[0].answer).click()); await sleep(200); await pg.click('#btnSkip'); ok(await pg.evaluate(() => S.review.i) === 1, '오답 복습에서 Next가 한 문제를 건너뛰지 않음'); await r.end(); }

  ok(!errs.length, '페이지 오류 ' + errs.slice(0, 5)); ok(forms === 0, '통계 전송 ' + forms);
  console.log(`통과 ${pass}, 실패 ${fail} · 페이지 오류 ${errs.length} · 통계 전송 ${forms}건`); sv.close(); process.exitCode = fail ? 1 : 0;
})();

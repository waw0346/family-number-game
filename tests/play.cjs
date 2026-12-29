// 시험 공통: 가짜 시계와 버튼만 누르는 놀이꾼 (score.cjs, levels.cjs가 함께 씀)
// 1) 가짜 시계: 타이머를 바로바로 돌려 몇 분짜리 판을 순식간에 끝냄 (게임 코드는 그대로)
exports.CLOCK = () => {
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
exports.DRIVER = () => {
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
    const seq = H.map(() => ''), evs = []; let cur = null, k = 0, evk = null, guard = 0; const t0 = __now();
    const settle = why => { H.forEach((p, i) => { const s = cur.st[i]; if (s) C[i][s]++; else if (why === 'quit') return; else C[i][why]++; }); cur = null; };
    const evSettle = quit => { if (!evk) return; H.forEach((p, i) => { const e = evk.st[i]; if (e == null) { if (!quit) C[i].evN++; else if (evk.type === 'rhythm' && evk.missed[i]) C[i].evN++; } else { C[i].evN++; if (e) C[i].evOk++; } }); evs.push({type: evk.type, ok: evk.st.map(e => e === true)}); evk = null; };   /* evs: 돌발마다 사람별 성공(quit 때 채점 전은 false) */
    while (S.phase !== 'end' && guard++ < 60000) {
      const el = document.querySelector('#btnSkip');
      if (S.phase === 'normal') {
        if (evk) evSettle(false);
        if (S.active && (!cur || cur.key !== S.qStart)) { if (cur) settle(cur.closed || 'skip'); if (k >= maxQ) break; cur = {key: S.qStart, t: __now(), st: H.map(() => null), plan: plan(k++, H.length), closed: null, ct: 0}; }
        if (cur) { const dt = __now() - cur.t, open = !cur.closed;
          if (open && bot >= 0) { const bb = btns(bot); if (bb.some(b => b.classList.contains('wrong'))) cur.botWrong = true; /* 로봇이 틀리면 정답 칸도 초록이 되므로 빨강을 먼저 봄 */ else if (bb.some(b => b.classList.contains('right'))) { cur.closed = solo ? 'bot' : 'first'; cur.ct = __now(); } }
          H.forEach((p, i) => { const a = cur.plan.who[i]; if (cur.st[i] || a.act === 'none' || dt < a.at || a.used) return; const late = cur.closed ? __now() - cur.ct : -1; if (late > 300) return;
            if (press(p, a.act === 'right')) { a.used = 1; cur.st[i] = a.act === 'right' ? 'ok' : 'wrong'; if (!cur.closed) seq[i] += a.act === 'right' ? 'R' : 'W'; if (a.act === 'right' && !cur.closed) { cur.closed = solo ? 'ok' : 'first'; cur.ct = __now(); } } });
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
    __run(1200); return {C, k, seq, evs};
  };
  window.__read = () => { const boxes = [...document.querySelectorAll('#levels .lvbox')].filter(b => /Score/.test(b.textContent)), num = (r, t) => { const m = t.match(r); return m ? +m[1] : 0; };
    return boxes.map(b => { const t = b.textContent.replace(/\s+/g, ' '), s = (t.match(/Score (\d+|-)/) || [])[1], m = t.match(/\((\d+) of (\d+) correct/), q = t.match(/Questions (\d+)\/(\d+)/), e = t.match(/Surprise events (\d+)\/(\d+)/);
      return {sc: s, ok: m ? +m[1] : 0, n: m ? +m[2] : 0, cel: /💯/.test(b.querySelector('.lvs + .lvbar') ? t.split('Score')[1].split('(')[0] : t), wrong: num(/· (\d+) wrong/, t), skip: num(/· (\d+) skipped/, t), bot: num(/· (\d+) taken by/, t), miss: num(/· (\d+) events? missed/, t), first: num(/Not counted: (\d+)/, t), q: q ? [+q[1], +q[2]] : null, e: e ? [+e[1], +e[2]] : null, msg: (b.querySelector('.smsg') || {}).textContent || ''}; }); };
  // 정의대로 따로 계산
  window.__want = c => { const n = c.ok + c.wrong + c.skip + c.bot + c.evN, ok = c.ok + c.evOk; let sc = '-'; if (n) { sc = Math.floor(100 * ok / n + 0.5); if (ok < n && sc > 99) sc = 99; } return {sc: String(sc), ok, n}; };
  window.__reset = () => { localStorage.removeItem('fnpg_profiles'); localStorage.removeItem('fnpg_history'); };
};

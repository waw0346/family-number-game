// 소리 숫자 기억의 빠르기 시험 (v3.2.0): 숫자가 끝나고 다음 숫자까지 쉬는 시간(보통 0.3초, 천천히 0.7초), 겹침 없음, 누르는 시간이 줄지 않음.
// 사용: node tests/pace.cjs [게임 폴더]
const path = require('path'); const {serve, open} = require('./lib.cjs');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..')); let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✗ ' + m); } };
const INIT = ({voice = 'none', bad}) => `(() => { const L = window.__p = {d: [], show: [], cd: null}, now = () => performance.now(), W = ['zero','one','two','three','four','five','six','seven','eight','nine']; let busy = null; const V = '${voice}';
  const st = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (t, ...a) { let d = -1; try { d = +Object.keys(DIGIT_BUF).find(k => DIGIT_BUF[k] === this.buffer); } catch (e) {} if (d >= 0) { const s = now() + Math.max(0, (t || 0) - this.context.currentTime) * 1000; L.d.push([d, s, s + this.buffer.duration * 1000]); } return st.call(this, t, ...a); };
  ${bad ? "BaseAudioContext.prototype.decodeAudioData = () => Promise.reject(new DOMException('시험', 'EncodingError'));" : ''}
  const q = [], next = () => { if (busy || !q.length) return; const u = q.shift(); if (V === 'late' && !u.__late) { u.__late = 1; busy = u; u.__t = setTimeout(() => { busy = null; q.unshift(u); next(); }, 1000); return; } const s = now(), len = 350 + u.text.length * 50; if (V === 'mute' || !u.text.trim()) return; busy = u; const e = [W.indexOf(u.text), s, s + len]; if (e[0] >= 0) L.d.push(e); setTimeout(() => u.onstart && u.onstart({}), 10); u.__t = setTimeout(() => { busy = null; if (V !== 'noend') u.onend && u.onend({}); next(); }, len); };
  Object.defineProperty(window, 'speechSynthesis', {value: {get speaking() { return !!busy; }, get pending() { return !!q.length; }, resume() {}, cancel() { q.length = 0; if (busy) { clearTimeout(busy.__t); if (W.includes(busy.text) && V !== 'late') L.cut = 1; busy = null; } }, getVoices: () => V === 'none' ? [] : [{name: 'Google US English', lang: 'en-US'}], speak(u) { q.push(u); next(); }}, configurable: true}); window.SpeechSynthesisUtterance = function (t) { this.text = t; };
  document.addEventListener('DOMContentLoaded', () => new MutationObserver(() => { const s = S.phase === 'audio-listen' && document.querySelector('#panel0 .q .slot'), v = s ? +s.textContent : 0; if (v !== L.v) { if (L.v) L.show[L.show.length - 1][2] = now(); if (v) L.show.push([v, now(), 0]); L.v = v; } }).observe(document.body, {subtree: true, childList: true})); })()`;
(async () => {
  const sv = await serve(ROOT), GR = {4: 1, 5: 2, 6: 3, 8: 7, 10: 10}, J = [];
  for (const len of [4, 5, 6, 8, 10]) J.push({len, name: '녹음'});
  J.push({len: 5, name: '녹음, 천천히', slow: true}, {len: 10, name: '녹음, 천천히', slow: true}, {len: 6, name: '녹음 + 화면 숫자', showDigits: true}, {len: 6, name: '녹음, 2인', n: 2},
    {len: 6, name: '기기 음성(끝 신호 옴)', voice: 'ok', bad: true}, {len: 6, name: '기기 음성, 천천히', voice: 'ok', bad: true, slow: true}, {len: 6, name: '기기 음성(끝 신호 안 옴)', voice: 'noend', bad: true},
    {len: 6, name: '화면만(음성 없음)', bad: true}, {len: 6, name: '화면만, 천천히', bad: true, slow: true}, {len: 6, name: '화면만(소리 끔)', sound: false}, {len: 6, name: '기기 음성이 안 나옴 → 화면', voice: 'mute', bad: true});
  const out = []; J.push({len: 6, name: '기기 음성이 1초 늦음 → 화면', voice: 'late', bad: true}); let i = 0;
  await Promise.all([0, 1].map(async () => { while (i < J.length) { const id = i, o = J[i++], r = await open(sv.url, {w: 390, h: 844, init: INIT(o)}), {pg} = r, nm = `${o.len}자리 ${o.name}`;
    try { await pg.evaluate(([o, g]) => { S.opt.sound = o.sound !== false; S.opt.slow = !!o.slow; S.opt.showDigits = !!o.showDigits; S.forceEv = 'audio'; const sa = startAudio; startAudio = function () { S.players.forEach(P => { P.idx = GRADE_START[g - 1]; }); return sa.apply(this, arguments); };
        const rc = runCountdown; runCountdown = s => { if (S.phase === 'audio') __p.cd = [s, performance.now()]; return rc(s); }; if (o.n) document.querySelector('#btnQuick').onclick = () => { initSetup(o.n); startGame(); }; }, [o, GR[o.len]]);
      await pg.click('#btnQuick'); await pg.waitForFunction(() => __p.cd, null, {timeout: 60000}); const l = await pg.evaluate(() => ({...__p, seq: S.aud.seq}));
      const snd = l.d.length > 0, ev = (snd ? l.d : l.show).slice(0, o.len), gap = o.slow ? 700 : 300, gaps = ev.slice(1).map((x, k) => Math.round(x[1] - ev[k][2])), start = ev.slice(1).map((x, k) => Math.round(x[1] - ev[k][1]));
      const old = Math.round(6 + o.len * 1.5) + (o.slow ? 4 : 0), hear = l.cd[1] - ev[0][1] + ((o.voice === 'mute' || o.voice === 'late') ? 760 : 0),   /* 소리가 안 난 것을 알아차리는 0.76초 */
        oldHear = o.len * 1300 + 300, tot = hear / 1000 + l.cd[0], oldTot = oldHear / 1000 + old;
      ok(ev.map(x => x[0]).join() === l.seq.join() && l.seq.length === o.len, `${nm}: 순서 ${ev.map(x => x[0])} / ${l.seq}`); ok(!l.cut, nm + ': 끊긴 숫자');
      if (snd && o.voice !== 'noend') ok(gaps.every(g => Math.abs(g - gap) <= 50), `${nm}: 쉬는 시간 ${gaps}`);
      if (o.voice === 'noend') ok(gaps.every(g => g > 200) && start.every(s => s <= 1200 + gap + 150), `${nm}: 최대 1.2초 기다림 ${start}`);
      if (!snd) { ok(start.slice((o.voice === 'mute' || o.voice === 'late') ? 1 : 0).every(s => Math.abs(s - ((o.voice === 'mute' || o.voice === 'late') ? 0 : 600 + gap)) <= 50 || (o.voice === 'mute' || o.voice === 'late') && s < 1300), `${nm}: 화면 간격 ${start}`); ok(ev.every(x => !x[2] || x[2] - x[1] > 600), `${nm}: 보이는 시간`); ok(gaps.every(g => g >= 60), `${nm}: 겹쳐 보임 ${gaps}`); }
      if (o.voice === 'late') ok(!l.d.length, nm + ': 늦은 말소리가 뒤늦게 나옴 ' + l.d.length);
      if (o.showDigits) ok(l.show.map(x => x[0]).join() === l.seq.join() && l.show.every((x, k) => Math.abs(x[1] - l.d[k][1]) < 110 && (!x[2] || x[2] >= l.d[k][2])), `${nm}: 화면이 소리와 함께 ${JSON.stringify(l.show)}`);
      ok(l.cd[0] >= old, `${nm}: 누르는 시간 ${l.cd[0]} < ${old}`); ok(l.cd[0] === old + Math.max(0, Math.round((oldHear - hear - (snd ? 60 : 0)) / 1000)) || Math.abs((oldHear - hear) / 1000 % 1 - .5) < .1, `${nm}: 더한 시간 ${l.cd[0] - old}`); ok(l.cd[1] - ev[ev.length - 1][2] >= 280 || !snd, `${nm}: 마지막 숫자 뒤 ${l.cd[1] - ev[ev.length - 1][2]}`);
      ok(!r.log.errors.length && !r.log.forms, `${nm}: 오류·통계 ${r.log.errors}`);
      out[id] = `| ${o.len} | ${o.name} | ${snd ? (Math.min(...gaps) + '~' + Math.max(...gaps)) : '화면 ' + Math.min(...start) + '~' + Math.max(...start) + ' 간격'} | ${(oldHear / 1000).toFixed(1)} → ${(hear / 1000).toFixed(1)} | ${old} → ${l.cd[0]} | ${oldTot.toFixed(1)} → ${tot.toFixed(1)} |`;
    } catch (e) { ok(false, nm + ': ' + e.message.split('\n')[0]); } await r.br.close(); } }));
  console.log('| 자리 | 상황 | 쉬는 시간(ms) | 듣는 시간(초) 전 → 후 | 누르는 시간(초) 전 → 후 | 합계(초) 전 → 후 |\n|---|---|---|---|---|---|\n' + out.join('\n')); console.log(`통과 ${pass}, 실패 ${fail}`); sv.close(); process.exit(fail ? 1 : 0);
})();

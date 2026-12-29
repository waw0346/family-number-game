// 숫자 소리 시험(소리 숫자 기억): 녹음 숫자가 실제로 재생되는지, 순서·간격·크기, 소리를 못 낼 때 화면 숫자로 넘어가는지.
// 사용: node tests/audio.cjs [게임 폴더] [digits|countdown]   (둘째 값을 주면 그 부분만: 숫자 기억 / 3·2·1)
//    (예전 판 폴더를 주면 고치기 전 상태를 볼 수 있음. 소리가 전혀 없으면 '재생 0번'으로 나옴)
const path = require('path');
const {serve, open, sleep} = require('./lib.cjs');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✗ ' + m); } };
const NOTE = '🔇 No sound? Numbers are shown on screen', WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

// 브라우저 안에서 소리 내는 일을 모두 적어 둠. voice: none(영어 음성 없음) · ok(말함) · mute(음성은 있는데 소리가 시작되지 않음)
const INIT = ({voice, badDecode, suspended}) => `(() => {
  const L = window.__l = {src: [], speak: [], show: [], sub: [], peak: []}, V = ${JSON.stringify(voice)};
  const conn = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (d, ...a) { if (d instanceof AudioDestinationNode && this.context instanceof AudioContext) { const an = this.context.createAnalyser(); an.fftSize = 2048; conn.call(this, an); const b = new Float32Array(2048);
      setInterval(() => { an.getFloatTimeDomainData(b); let m = 0, e = 0; for (const x of b) { m = Math.max(m, Math.abs(x)); e += x * x; } L.peak.push([performance.now(), m, Math.sqrt(e / 2048)]); }, 25); }
    if (this instanceof AudioBufferSourceNode && d instanceof GainNode) this.__g = d; return conn.call(this, d, ...a); };
  const st = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { let d = -1; try { d = +Object.keys(DIGIT_BUF).find(k => DIGIT_BUF[k] === this.buffer) } catch (e) {} if (d >= 0) L.src.push({t: performance.now(), d, len: this.buffer.duration, gain: this.__g && this.__g.gain.value, state: this.context.state}); return st.apply(this, a); };
  ${badDecode ? "BaseAudioContext.prototype.decodeAudioData = () => Promise.reject(new DOMException('시험: 디코딩 실패', 'EncodingError'));" : ''}
  ${suspended ? "AudioContext.prototype.resume = () => new Promise(() => {}); Object.defineProperty(AudioContext.prototype, 'state', {get: () => 'suspended'});" : ''}
  L.sess = []; Object.defineProperty(navigator, 'audioSession', {value: {set type(v) { if (v !== L.sess[L.sess.length - 1]) L.sess.push(v); }}});
  const ss = {speaking: false, pending: false, cancel() {}, resume() {}, onvoiceschanged: null, getVoices: () => V === 'none' ? [] : [{name: 'Google US English', lang: 'en-US'}],
    speak(u) { L.speak.push({t: performance.now(), text: u.text}); if (V === 'ok') setTimeout(() => u.onstart && u.onstart({}), 30); }};
  Object.defineProperty(window, 'speechSynthesis', {value: ss, configurable: true});
  window.SpeechSynthesisUtterance = function (t) { this.text = t; };
  document.addEventListener('DOMContentLoaded', () => new MutationObserver(() => { if (S.phase !== 'audio-listen') return;
    const s = document.querySelector('#panel0 .q .slot'); if (s && s !== L.last) { L.last = s; L.show.push(+s.textContent); } const t = document.querySelector('#panel0 .sub').textContent; if (t !== L.sub[L.sub.length - 1]) L.sub.push(t); }).observe(document.body, {subtree: true, childList: true, characterData: true}));
})()`;

async function play(url, {name, grade = 1, n = 1, voice = 'none', badDecode, suspended, sound = true, w = 390, h = 844, stall = 0}) {
  const r = await open(url, {w, h, init: INIT({voice, badDecode, suspended})}), {pg} = r;
  await pg.evaluate(([grade, sound, n]) => { S.opt.sound = sound; const o = startAudio; startAudio = function () { S.players.forEach(P => { P.idx = GRADE_START[grade - 1]; }); return o.apply(this, arguments); }; S.forceEv = 'audio'; if (n > 1) document.querySelector('#btnQuick').onclick = () => { ttsUnlock(); initSetup(n); startGame(); }; }, [grade, sound, n]);
  await pg.click('#btnQuick'); if (!await pg.evaluate(() => ['intro', 'audio-listen'].includes(S.phase))) await pg.waitForFunction(() => S.phase === 'intro', null, {timeout: 8000});
  await pg.waitForFunction(() => S.phase === 'audio-listen', null, {timeout: 9000, polling: 20});
  if (stall) await pg.evaluate(ms => setTimeout(() => { const t = performance.now(); while (performance.now() - t < ms); }, 1500), stall);   // 휴대폰이 잠깐 멈춘 것처럼
  const bgm = await pg.evaluate(() => !!BGM.bus), over = [];
  while (await pg.evaluate(() => S.phase) === 'audio-listen') { over.push(await pg.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...PI().map(p => { const e = document.querySelector(`#panel${p} .sub`); return e.scrollWidth - e.clientWidth; })))); await sleep(200); }
  const seq = await pg.evaluate(() => S.aud.seq);
  for (const d of seq) { for (let p = 0; p < n; p++) await pg.evaluate(([p, d]) => onPick(p, String(d), [...document.querySelectorAll(`#panel${p} .ch`)].find(b => b.dataset.v === String(d)), false), [p, d]); await sleep(60); }
  await sleep(300);
  const l = await pg.evaluate(() => ({src: __l.src, speak: __l.speak, show: __l.show, sub: __l.sub, peak: __l.peak, won: S.done[0] && S.players[0].evOk, next: S.phase}));
  // 돌발이 끝난 뒤 다음 문제로 넘어가는 것까지 = 1판 끝 (로봇이 최대 8초 뒤에 끝내고 2.2초 쉬므로 넉넉히)
  await pg.waitForFunction(() => S.phase === 'normal', null, {timeout: 15000}).catch(() => ok(false, name + ': 다음 문제로 넘어가지 않음'));
  const sess = await pg.evaluate(() => __l.sess.join()); ok(sess === (sound ? 'auto,playback,auto' : 'auto'), `${name}: 아이폰 무음 스위치 대비 ${sess}`);
  const errors = r.log.errors, forms = r.log.forms; await r.br.close();
  ok(l.won === 1, `${name}: 맞힌 것으로 기록`); ok(!errors.length, `${name}: 오류 ${errors}`); ok(!forms, `${name}: 통계 전송`); ok(Math.max(...over) <= 1, `${name}: 글자 넘침 ${Math.max(...over)}px`); ok(!bgm, `${name}: 듣는 동안 배경음악이 멈춰 있어야 함`);
  const words = l.speak.map(x => x.text).filter(x => WORDS.includes(x)), gaps = l.src.slice(1).map((x, i) => Math.round(x.t - l.src[i].t));
  const loud = l.src.map(x => +Math.max(0, ...l.peak.filter(q => q[0] >= x.t && q[0] <= x.t + 900).map(q => q[1])).toFixed(2)), rms = l.src.map(x => +Math.max(0, ...l.peak.filter(q => q[0] >= x.t && q[0] <= x.t + 900).map(q => q[2])).toFixed(3));
  console.log(`· ${name}\n    문제 ${seq.join('')} | 녹음 재생 ${l.src.length}번 ${l.src.map(x => x.d).join('')} | 기기 말소리 숫자 ${words.length}번 | 화면 숫자 ${l.show.join('') || '없음'} | 안내 "${l.sub[l.sub.length - 1]}"`);
  if (l.src.length) console.log(`    간격 ${gaps.join(', ')}ms | 길이 ${l.src.map(x => x.len.toFixed(2)).join(', ')}초 | gain ${l.src[0].gain} | 출력 최고점 ${loud.join(', ')} | RMS ${rms.join(', ')}`);
  return {seq, l, words, gaps, loud};
}
const same = (a, b) => a.join() === b.join();
const heard = (r, name) => { ok(same(r.l.src.map(x => x.d), r.seq), `${name}: 녹음이 문제 순서대로`); ok(r.gaps.every((g, i) => Math.abs(g - r.l.src[i].len * 1000 - 300) < 150), `${name}: 소리가 끝나고 0.3초 뒤 다음 숫자 ${r.gaps}`); ok(r.l.src.every(x => x.len < 1.2 && x.state === 'running'), `${name}: 겹치지 않음`); ok(r.loud.every(x => x > .3 && x <= 1), `${name}: 실제 출력 ${r.loud}`); ok(!r.words.length, `${name}: 기기 말소리와 겹치지 않음`); ok(!r.l.sub.includes(NOTE), `${name}: 안내가 없어야 함`); };
const shown = (r, name, note = true) => { ok(!r.l.src.length, `${name}: 녹음 재생 없음`); ok(same(r.l.show, r.seq), `${name}: 화면 숫자 ${r.l.show} / ${r.seq}`); ok(r.l.sub.includes(NOTE) === note, `${name}: 안내 ${r.l.sub}`); };

(async () => {
  const PART = process.argv[3] || '', sv = await serve(ROOT), T = PART === 'countdown' ? [] : [
    [{name: '초1, 영어 음성 없는 기기', grade: 1}, (r, n) => { heard(r, n); ok(r.seq.length === 4 && !r.l.show.length, n + ': 4개, 숫자 안 보임'); }],
    [{name: '초2, 영어 음성 없는 기기', grade: 2}, (r, n) => { heard(r, n); ok(r.seq.length === 5, n + ': 5개'); }],
    [{name: '고등(10개), 영어 음성 있는 기기', grade: 10, voice: 'ok'}, (r, n) => { heard(r, n); ok(r.seq.length === 10, n + ': 10개'); }],
    [{name: '2인, 영어 음성 없는 기기', n: 2}, heard],
    [{name: '듣는 중 화면이 3.5초 멈춤', grade: 2, stall: 3500}, (r, n) => { ok(same(r.l.src.map(x => x.d), r.seq), n + ': 순서대로'); ok(r.gaps.every((g, i) => g > r.l.src[i].len * 1000 + 200) && Math.max(...r.gaps) > 2500, n + ': 남은 숫자가 겹쳐 나오지 않음 ' + r.gaps); }],
    [{name: '디코딩 실패 + 영어 음성 있음', badDecode: true, voice: 'ok'}, (r, n) => { ok(!r.l.src.length && same(r.words, r.seq.map(d => WORDS[d])), n + ': 기기 말소리로 ' + r.words); ok(!r.l.sub.includes(NOTE) && !r.l.show.length, n + ': 안내 없음'); }],
    [{name: '디코딩 실패 + 영어 음성 없음', badDecode: true}, shown],
    [{name: '디코딩 실패 + 음성은 있으나 소리가 안 나옴', badDecode: true, voice: 'mute'}, shown],
    [{name: '소리 장치가 안 켜짐 + 영어 음성 없음, 4인 태블릿', suspended: true, n: 4, w: 820, h: 1180}, shown],
    [{name: '디코딩 실패 + 영어 음성 없음, 2인 작은 휴대폰', badDecode: true, n: 2, w: 320, h: 568}, shown],
    [{name: '소리 설정 끔', sound: false, voice: 'ok'}, (r, n) => { shown(r, n, false); ok(!r.l.speak.length || r.l.speak.every(x => !x.text.trim()), n + ': 말소리 없음'); }]];
  let i = 0; await Promise.all([0, 1].map(async () => { while (i < T.length) { const [o, chk] = T[i++]; try { chk(await play(sv.url, o), o.name); } catch (e) { ok(false, o.name + ': ' + e.message.split('\n')[0]); } } }));

  // v3.2.0: 끝나기 전 3·2·1(구구단 번개를 풀지 않고 시간 끝까지)과 구구단 박자의 3·2·1. 녹음 → 기기 말소리 → 화면의 큰 숫자
  const three = async (ev, o) => { const nm = `${ev === 'rhythm' ? '박자 3·2·1' : '끝나기 전 3·2·1'}, ${o.name}`, r = await open(sv.url, {w: o.w || 390, h: o.h || 844, init: INIT(o)}), {pg} = r;
    await pg.evaluate(([ev, sound, n]) => { S.opt.sound = sound; S.forceEv = ev; window.__big = []; const f = bigCount; bigCount = (t, h) => { f(t, h); const c = document.querySelector('#count'), g = getComputedStyle(c); __big.push([+c.textContent, performance.now(), g.display !== 'none' && c.classList.contains('go')]); };
      const e = eventTimeout; eventTimeout = () => { window.__timeout = 1; e(); }; if (n > 1) document.querySelector('#btnQuick').onclick = () => { ttsUnlock(); initSetup(n); startGame(); }; }, [ev, o.sound !== false, o.n || 1]);
    await pg.click('#btnQuick');
    if (o.stall) { await pg.waitForFunction(() => __big.some(b => b[0] === 3), null, {timeout: 25000, polling: 20}); await pg.evaluate(ms => { const t = performance.now(); while (performance.now() - t < ms); }, o.stall); }
    await pg.waitForFunction(ev === 'rhythm' ? () => S.phase === 'rhythm' : () => window.__timeout, null, {timeout: 25000}); await sleep(900);
    const l = await pg.evaluate(() => ({src: __l.src, speak: __l.speak.map(x => x.text), big: __big.filter(b => b[0] <= 3), forms: 0})), errs = r.log.errors, forms = r.log.forms; await r.br.close();
    const rec = l.src.map(x => x.d).join(''), words = l.speak.filter(x => WORDS.includes(x)).join(' '), late = l.src.map(x => Math.min(...l.big.filter(b => b[0] === x.d).map(b => Math.abs(b[1] - x.t))));
    console.log(`· ${nm}: 녹음 ${rec || '없음'} | 기기 말소리 ${words || '없음'} | 화면 ${l.big.map(b => b[0]).join('')} | 숫자와 소리 차이 ${late.map(Math.round).join(', ') || '-'}ms`);
    ok(l.big.map(b => b[0]).join('') === '321' && l.big.every(b => b[2]), nm + ': 화면의 큰 숫자 ' + JSON.stringify(l.big)); ok(rec === (o.sound !== false && !o.badDecode && !o.suspended ? '321' : ''), nm + ': 녹음 ' + rec); ok(words === (o.badDecode && o.voice === 'ok' && o.sound !== false ? 'three two one' : ''), nm + ': 기기 말소리 ' + words);
    ok(late.every(x => x < 60), nm + ': 숫자와 소리가 함께 ' + late); ok(!errs.length && !forms, nm + ': 오류·통계 ' + errs + forms); };
  const V = [{name: '영어 음성 없는 기기', voice: 'none'}, {name: '녹음 실패, 기기 음성 있음', badDecode: true, voice: 'ok'}, {name: '녹음·음성 모두 안 됨, 2인', badDecode: true, voice: 'none', n: 2}, {name: '소리 장치 꺼짐', suspended: true, voice: 'none'}, {name: '소리 설정 끔', voice: 'ok', sound: false}], J = (PART === 'digits' ? [] : ['flash', 'rhythm']).flatMap(e => V.map(o => [e, o])); let j = 0;
  await Promise.all([0, 1].map(async () => { while (j < J.length) { const [e, o] = J[j++]; try { await three(e, o); } catch (x) { ok(false, `${e} ${o.name}: ${x.message.split('\n')[0]}`); } } }));

  // 설정의 소리 시험: one, two, three
  const r = await open(sv.url, {init: INIT({voice: 'none'})}); await r.pg.evaluate(() => { document.querySelector('#btnSoundTest').click(); }); await r.pg.mouse.click(5, 5); await sleep(4200);
  const t = await r.pg.evaluate(() => ({d: __l.src.map(x => x.d), m: document.querySelector('#soundMsg').textContent, s: S.opt.showDigits})); console.log('· 설정의 소리 시험: 녹음', t.d.join(''), '|', t.m); ok(same(t.d, [1, 2, 3]) && !t.s, '소리 시험'); await r.br.close();
  sv.close(); console.log(`통과 ${pass}, 실패 ${fail}`); process.exit(fail ? 1 : 0);
})();

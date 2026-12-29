// 소리 깨끗함 측정 (v3.2.0): 게임의 소리 함수를 그대로 OfflineAudioContext에 연주시켜 마지막 출력(스피커로 가는 신호)을 잰다.
// 기준: 최고점 -1dBFS 이하 / 시작 '딱' 소리(0.02ms 사이 튀는 정도) 최고점의 10% 이하 / 숫자 10개 크기 차이 1.5 LU 이하 / 숫자 앞뒤가 조용히 시작·끝
// 사용: node tests/sound.cjs [게임 폴더]    (사람 귀로 듣는 시험을 대신하지는 못한다)
const path = require('path'); const {serve, open} = require('./lib.cjs');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..')); let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✗ ' + m); } };
const SND = {정답: ['sGood(0)', 1], '정답(연속 7)': ['sGood(7)', 1], 오답: ['sBad()', 1], '돌발 알림': ['sAlarm()', 1], '초읽기 9': ['sTick(9)', .6], 심장: ['heartbeat()', .8], 종: ['sDing()', 1], 휙: ['sWhoosh()', .8], 축하: ['fanfare()', 2.2], '박수 1번': ['clap(1,0)', .5], '박수 14번': ['clap(14,.07)', 1.5],
  '박자 딱(강)': ['drum(true)', .5], '박자 딱(약)': ['drum(false)', .5], '누름 소리': ["tone(700,.06,'triangle',.15)", .4], '축하+박수 22번': ['fanfare();clap(14,.07);clap(8,.08)', 2.4], '4명 동시 정답+박수': ['for(let i=0;i<4;i++){sGood(i*2);clap(6,.07)}', 1.2], '4명 오답+정답+종': ['for(let i=0;i<4;i++)sBad();sGood(7);sDing()', 1.2]};
for (let t = 0; t < 5; t++) SND['배경음악 ' + (t + 1)] = [`{const b=AC.createGain();b.gain.value=BGM_LEVEL;b.connect(AC.out);const th=BGM_THEMES[${t}];let n=1.55;for(let i=0;i<4;i++){bgmBar(AC,b,th,i,1,n);n+=240/th.bpm}}`, 8];
const kw = x => { const f = (x, b, a) => { const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  return f(f(x, [1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, .73248077421585]), [1, -2, 1], [-1.99004745483398, .99007225036621]); };   // ITU-R BS.1770 가중(48kHz)
const loud = x => { const y = kw(x), n = 19200; let s = 0, m = 0; for (let i = 0; i < y.length; i++) { s += y[i] ** 2; if (i >= n) s -= y[i - n] ** 2; m = Math.max(m, s); } return -.691 + 10 * Math.log10(m / n + 1e-12); }, dB = v => 20 * Math.log10(Math.max(v, 1e-6));
(async () => {
  const sv = await serve(ROOT), r = await open(sv.url, {init: () => { const O = OfflineAudioContext; window.__N = 1;   // 실제처럼 1.5초 켜 둔 뒤 소리를 냄(막 켠 압축기는 처음에 소리를 줄임)
    window.AudioContext = window.webkitAudioContext = function () { const c = new O(1, Math.ceil(48000 * (__N + 1.5)), 48000); Object.defineProperty(c, 'state', {get: () => 'running'}); Object.defineProperty(c, 'currentTime', {get: () => 1.5}); return c; };
    for (const C of [OscillatorNode, AudioBufferSourceNode]) { const st = C.prototype.start; C.prototype.start = function (t, ...a) { return st.call(this, t === undefined ? 1.5 : t, ...a); }; }
    let s = 7; window.__seed = () => { s = 7; }; Math.random = () => { s = s * 16807 % 2147483647; return s / 2147483647; }; }});
  await r.pg.waitForFunction(() => typeof digitsReady === 'function' && digitsReady(), null, {timeout: 15000});
  const rec = async (c, n) => new Float32Array(new Uint8Array(Buffer.from(await r.pg.evaluate(async ([c, n]) => { __N = n; __seed(); AC = null; BGM.bus = null; if (typeof DV !== 'undefined') DV.until = 0; ac(); (0, eval)(c); const x = (await AC.startRendering()).getChannelData(0).slice(71040), u = new Uint8Array(x.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, [c, n]), 'base64')).buffer);
  const row = (k, x, dgt) => { let p = 0, on = -1, off = 0; for (const v of x) p = Math.max(p, Math.abs(v)); for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > p * .02) { if (on < 0) on = i; off = i; } let j = 0; for (let i = Math.max(1, on - 48); i < on + 48; i++) j = Math.max(j, Math.abs(x[i] - x[i - 1])); j = j / p * 100;
    const L = loud(x); console.log(`${k.padEnd(14)} 최고점 ${dB(p).toFixed(1)}dBFS | 크기 ${L.toFixed(1)} | 시작 튐 ${j.toFixed(1)}%`); ok(dB(p) <= -1, `${k}: 최고점 ${dB(p).toFixed(2)}`); if (!k.startsWith('배경')) ok(j <= 10, `${k}: 시작 튐 ${j.toFixed(1)}%`); return L; };
  const L = []; for (let d = 0; d < 10; d++) L.push(row('숫자 ' + d, await rec(`playDigit(${d})`, 1.3))); const gap = Math.max(...L) - Math.min(...L); console.log(`숫자 10개 크기 차이 ${gap.toFixed(2)} LU`); ok(gap <= 1.5, '숫자 크기 차이 ' + gap);
  const edge = await r.pg.evaluate(() => Object.entries(DIGIT_BUF).map(([d, b]) => { const x = b.getChannelData(0), m = a => Math.max(...a.map(Math.abs)), n = Math.round(b.sampleRate * .002), q = Math.round(b.sampleRate * .01); let dc = 0; for (const v of x) dc += v / x.length; return [d, m(x.slice(0, n)), m(x.slice(-n)), dc, b.duration, m(x.slice(0, q))]; }));
  for (const [d, a, b, dc, len] of edge) { ok(a < .002 && b < .002, `숫자 ${d}: 앞뒤 2ms ${a} ${b}`); ok(Math.abs(dc) < .001, `숫자 ${d}: DC ${dc}`); ok(len < 1, `숫자 ${d}: 길이 ${len}`); }
  for (const [k, [c, n]] of Object.entries(SND)) row(k, await rec(c, n));
  ok(!r.log.errors.length, '오류 ' + r.log.errors); await r.br.close(); sv.close(); console.log(`통과 ${pass}, 실패 ${fail}`); process.exit(fail ? 1 : 0);
})();

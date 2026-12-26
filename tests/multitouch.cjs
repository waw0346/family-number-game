// 2~4인이 서로 다른 손가락(touch id)으로 동시에 눌렀을 때 모두 인식되는지 확인.
// 사용: node tests/multitouch.cjs [게임 폴더]   (예전 판 폴더를 주면 고치기 전 상태를 잴 수 있음)
// 끝에 '한 손가락' 대조 시험도 한다: 예전 판도 한 명만 누르면 인식되므로, 예전 판의 실패가 시험 도구 탓이 아님을 보여 준다.
const path = require('path');
const {serve, open, together} = require('./lib.cjs');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const KINDS = ['normal-wrong', 'normal-right', 'nflash', 'flash', 'hunt', 'audio', 'rhythm'];
const EV = ['flash', 'hunt', 'audio', 'rhythm'];

(async () => {
  const sv = await serve(root); const sum = {}; let bad = 0, total = 0;
  for (const n of [2, 3, 4, 1]) for (const kind of KINDS) for (const gap of n === 1 ? [0] : [0, 40]) {   // n=1: 두 명 경기에서 한 손가락만 (대조)
    const {br, pg, cdp, log} = await open(sv.url, {w: n > 2 ? 820 : 412, h: n > 2 ? 1180 : 869});
    const ev = EV.includes(kind) ? kind : null;
    await pg.evaluate(([n, ev]) => {
      window.__p = [];
      const o = onPick; onPick = function (p, v, b, f) { if (!f) __p.push(p); return o.apply(this, arguments); };
      const k = nfKey; nfKey = function (p) { __p.push(p); return k.apply(this, arguments); };
      S.opt.vanish = false; S.opt.showDigits = true; initSetup(Math.max(2, n)); if (ev) S.forceEv = ev; startGame();
    }, [n, ev]);
    await pg.waitForFunction(ph => S.phase === ph, ev || 'normal', {timeout: 30000, polling: 20});
    if (!ev) await pg.evaluate(k => PI().forEach(p => {
      S.q[p] = k === 'nflash' ? nflashQ(1) : add(3, 4); S.qText[p] = S.q[p].text; renderPanel(p, 'normal');
      if (k === 'nflash') { document.querySelector(`#panel${p} .q`).innerHTML = nfSlots(p); setBtns(p, true); }
    }), kind);
    await pg.waitForTimeout(100);
    const pts = await pg.evaluate(k => {
      __p.length = 0;
      return PI().map(p => {
        const bs = [...document.querySelectorAll(`#panel${p} .choices .ch`)], q = S.q[p]; let b;
        if (k === 'normal-wrong') b = bs.find(x => x.dataset.v !== q.answer);
        else if (k === 'hunt') b = bs.find(x => q.targets.has(+x.dataset.v));
        else if (k === 'audio') b = bs[S.aud.seq[0] - 1];
        else if (k === 'nflash') b = bs[p];
        else b = bs.find(x => x.dataset.v === q.answer);
        const r = b.getBoundingClientRect(); return {x: r.x + r.width / 2, y: r.y + r.height / 2};
      });
    }, kind);
    await together(cdp, n === 1 ? pts.slice(0, 1) : pts, {gap});
    await pg.waitForTimeout(80);
    const got = await pg.evaluate(() => new Set(__p).size), ok = got === n && !log.errors.length;
    if (n > 1) { total++; if (!ok) bad++; }
    (sum[kind] = sum[kind] || []).push(`${n === 1 ? '한 손가락(대조)' : `${n}인/${gap}ms`} ${got}/${n}${log.errors.length ? ' 오류:' + log.errors[0] : ''}`);
    await br.close();
  }
  Object.entries(sum).forEach(([k, v]) => console.log(k.padEnd(13), v.join('  ')));
  console.log(`합계(동시 터치) ${total}가지 중 모두 인식 ${total - bad}, 빠짐 ${bad}`);
  sv.close(); process.exitCode = bad ? 1 : 0;
})();

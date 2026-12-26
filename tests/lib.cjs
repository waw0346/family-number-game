// 시험 공통 도구: 정적 서버 + 외부 요청 차단(통계 폼으로 가는 요청 수를 셈) + 서로 다른 touch id로 동시에 누르기
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const MIME = {'.html':'text/html; charset=utf-8', '.json':'application/json', '.png':'image/png', '.webmanifest':'application/manifest+json', '.jpg':'image/jpeg'};

exports.serve = root => new Promise(res => {
  const s = http.createServer((q, r) => {
    let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
    fs.readFile(path.join(root, u), (e, b) => {
      if (e) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, {'content-type': MIME[path.extname(u)] || 'text/plain'}); r.end(b);
    });
  });
  s.listen(0, () => res({url: `http://localhost:${s.address().port}/`, close: () => s.close()}));
});

exports.open = async (base, opt = {}) => {
  const {w = 360, h = 800, touch = true, scale = 1, storage = null, query = '?notrack&theme=space', ua, init} = opt;
  const br = await chromium.launch();
  const ctx = await br.newContext({viewport: {width: w, height: h}, hasTouch: touch, isMobile: touch, deviceScaleFactor: scale, ...(ua ? {userAgent: ua} : {})});
  const log = {errors: [], forms: 0};
  await ctx.route('**/*', r => {
    const u = r.request().url();
    if (u.startsWith(base) || u.startsWith('blob:') || u.startsWith('data:')) return r.continue();
    if (/docs\.google\.com\/forms/.test(u)) log.forms++;
    return r.abort();
  });
  if (storage) await ctx.addInitScript(s => {
    if (localStorage.getItem('__t')) return;
    localStorage.setItem('__t', '1');
    Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)));
  }, storage);
  if (init) await ctx.addInitScript(init);
  const pg = await ctx.newPage();
  pg.on('pageerror', e => log.errors.push(e.message));
  pg.on('dialog', d => d.accept().catch(() => {}));
  await pg.goto(base + query, {waitUntil: 'domcontentloaded'});
  await pg.waitForTimeout(200);
  return {br, ctx, pg, log, cdp: touch ? await ctx.newCDPSession(pg) : null};
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
exports.sleep = sleep;
// 손가락마다 다른 id. gap(ms) 간격으로 하나씩 내려놓고(먼저 누른 손가락은 그대로 누른 채) hold 뒤 함께 뗌
exports.together = async (cdp, pts, {gap = 0, hold = 60} = {}) => {
  const P = pts.map((p, i) => ({x: p.x, y: p.y, id: i + 1, radiusX: 8, radiusY: 8, force: 1}));
  if (!gap) await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: P});
  else for (let i = 1; i <= P.length; i++) { await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: P.slice(0, i)}); await sleep(gap); }
  await sleep(hold);
  await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
};

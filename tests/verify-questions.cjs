// 문제 검산: 게임의 모든 문제 생성기로 문제를 만들고, '문제 글'만 보고 답을 따로 다시 계산한다.
// 확인: 보기 글자가 서로 다름 / 값으로 따져도 맞는 보기가 정확히 1개 / 그 보기가 게임의 정답과 같음 / 숫자 사냥은 정답 집합이 정확히 하나
// 사용: node tests/verify-questions.cjs [단계마다 만들 문제 수, 기본 1000]
const path = require('path');
const {serve, open} = require('./lib.cjs');
const N = +process.argv[2] || 1000;

/* ---- 식 계산기 (게임 코드와 따로 만듦) ---- */
const near = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
function calc(src, env = {}) {
  let s = src.replace(/[−–]/g, '-').replace(/(\d),(?=\d{3})/g, '$1').replace(/\s+/g, ''), i = 0;
  const eat = t => s.startsWith(t, i) ? (i += t.length, true) : false, need = t => { if (!eat(t)) throw Error(`'${t}' 없음: ${src}`); };
  const expr = () => { let v = term(); for (;;) { if (eat('+')) v += term(); else if (eat('-')) v -= term(); else return v; } };
  const starts = () => /[\d(πa-z√∛_]/.test(s[i] || '');
  const term = () => { let v = unary(); for (;;) { if (eat('×') || eat('·')) v *= unary(); else if (eat('÷') || eat('/')) v /= unary(); else if (starts()) v *= power(); else return v; } };
  const unary = () => eat('-') ? -unary() : power();
  const fact = n => n < 2 ? 1 : n * fact(n - 1);
  const angle = () => { const m = /^(\d+)°/.exec(s.slice(i)); if (m) { i += m[0].length; return m[1] * Math.PI / 180; } const r = /^(\d*)π(?:\/(\d+))?/.exec(s.slice(i)); if (r) { i += r[0].length; return (+r[1] || 1) * Math.PI / (+r[2] || 1); } throw Error('각: ' + src); };
  const power = () => { let b = atom(); while (s[i] === '^') { i++; need('{'); const e = expr(); need('}'); b = b ** e; } if (s[i] === '!') { i++; b = fact(b); } if (s[i] === '°') i++; return b; };
  const atom = () => {
    const m = /^\d+(\.\d+)?/.exec(s.slice(i)); if (m) { i += m[0].length; return +m[0]; }
    if (eat('(')) { const v = expr(); need(')'); return v; }
    if (eat('√')) return Math.sqrt(atom());
    if (eat('π')) return Math.PI;
    { const q = /^(sin|cos|tan)\^\{(\d)\}/.exec(s.slice(i)); if (q) { i += q[0].length; return Math[q[1]](angle()) ** q[2]; } }
    if (eat('sin')) return Math.sin(angle()); if (eat('cos')) return Math.cos(angle()); if (eat('tan')) return Math.tan(angle());
    if (eat('log')) { let b = 10; if (eat('_{')) { b = expr(); need('}'); } return Math.log(s[i] === '(' ? atom() : atom()) / Math.log(b); }
    if (eat('_{')) { const n = expr(); need('}'); const k = s[i++]; need('_{'); const r = expr(); need('}'); return fact(n) / fact(n - r) / (k === 'C' ? fact(r) : 1); }
    const c = s[i]; if (c in env) { i++; return env[c]; }
    throw Error(`모르는 글자 '${c}': ${src}`);
  };
  const v = expr(); if (i < s.length) throw Error('남은 글자 ' + s.slice(i) + ' : ' + src); return v;
}
const gcd = (a, b) => b ? gcd(b, a % b) : Math.abs(a), prime = n => { if (n < 2) return false; for (let k = 2; k * k <= n; k++) if (n % k === 0) return false; return true; };
const whole = (x, k) => { const r = Math.round(x ** (1 / k)); return r ** k === x; }, pow = (b, v) => { while (v > 1 && v % b === 0) v /= b; return v === 1; };
const fac = n => n < 2 ? 1 : n * fac(n - 1), C = (n, r) => fac(n) / fac(r) / fac(n - r);
const range = (a, b) => Array.from({length: b - a + 1}, (_, k) => a + k), sum = a => a.reduce((x, y) => x + y, 0);
const tok = t => (/^\[\[(\w+)\./.exec(t) || [])[1];
// 정적분: 구간을 잘게 나눈 심프슨 공식(다항식·1/x에서 오차가 아주 작음)
const integ = (f, a, b) => { const n = 4000, h = (b - a) / n; let s = f(a) + f(b); for (let k = 1; k < n; k++) s += f(a + k * h) * (k % 2 ? 4 : 2); return s * h / 3; };
const diff = (f, x) => { const h = 1e-3; return (f(x - 2 * h) - 8 * f(x - h) + 8 * f(x + h) - f(x + 2 * h)) / (12 * h); };
const round6 = v => Math.abs(v - Math.round(v)) < 1e-4 ? Math.round(v) : v;
const NUM = '(−?[\\d,]+)';

/* 돌려주는 것: {v: 값} 또는 {ok: 보기 글 → 맞는지} */
function solve(text, full) {
  const t = text, L = t.split('\n'), last = L[L.length - 1]; let m;
  const n = s => calc(s), num = (re, f) => { const r = re.exec(t); if (r) m = {v: f(...r.slice(1).map(x => x === undefined ? x : n(x)))}; return !!r; };
  const pick = (re, f) => { const r = re.exec(t); if (r) m = {ok: c => f(n(c), ...r.slice(1).map(n))}; return !!r; };
  // 모양
  const SH = {triangle: 'tri', square: 'sq', rectangle: 'rect', circle: 'circ', pentagon: 'pent'};
  if ((m = /^Which one is the\n(\w+)\?$/.exec(t))) { const k = SH[m[1]]; return {ok: c => tok(c) === k || (k === 'rect' && tok(c) === 'sq')}; }   // 정사각형도 직사각형이므로 함께 나오면 틀린 문제로 잡음
  if ((m = /^How many (\w+)s\?\n/.exec(t))) { const k = SH[m[1]], a = t.match(/\[\[\w+/g).map(x => x.slice(2)); return {v: a.filter(x => x === k || (k === 'rect' && x === 'sq')).length}; }
  if (/^Which shape\nis different/.test(t)) return {odd: true};
  if ((m = /^Find the same shape\n\[\[(\w+)\./.exec(t))) { const k = m[1]; return {ok: c => tok(c) === k}; }
  // 고르기(수의 성질)
  if (pick(/^Which one is even\?$/, v => v % 2 === 0) || pick(/^Which one is odd\?$/, v => v % 2 === 1)
    || pick(/^Which one is\na multiple of (\d+)\?$/, (v, k) => v % k === 0) || pick(/^Which one is NOT\na multiple of (\d+)\?$/, (v, k) => v % k !== 0)
    || pick(/^Which one shares no factor\nwith (\d+) \(except 1\)\?$/, (v, k) => gcd(v, k) === 1) || pick(/^Which one is\na factor of (\d+)\?$/, (v, k) => k % v === 0)
    || pick(/^Which one is\na perfect square\?$/, v => whole(v, 2)) || pick(/^Which one is (?:a\n)?prime(?: number)?\?$/, prime) || pick(/^Which one is a\nprime number\?$/, prime) || pick(/^Which one is NOT\na prime number\?$/, v => !prime(v))
    || pick(/^Divide by (\d+)\nWhich one leaves remainder (\d+)\?$/, (v, k, r) => v % k === r) || pick(/^√□ is a whole number/, v => whole(v, 2)) || pick(/^Which one is a cube\?/, v => whole(v, 3))
    || pick(/^Which one is\na power of (\d+)\?$/, (v, b) => pow(b, v)) || pick(/^log_\{(\d+)\} x is a whole number\nx = \?$/, (v, b) => pow(b, v))
    || pick(/^(−?\d+), (−?\d+), −?\d+, −?\d+, …\nWhich number is in this/, (v, a, b) => (v - a) % (b - a) === 0 && (v - a) / (b - a) >= 0)) return m;
  // 넓이와 부피
  const ar = 'Area = \\? \\(cm\\^\\{2\\}\\)$', vo = 'Volume = \\? \\(cm\\^\\{3\\}\\)$', P = Math.PI, r = s => new RegExp('^' + s.replace(/#/g, NUM));
  if (num(r('Trapezoid\nbases #, #, height # \\(cm\\)\n' + ar), (a, b, h) => (a + b) * h / 2) || num(r('Parallelogram\nbase # cm, height # cm\n' + ar), (a, b) => a * b) || num(r('Rectangle\n# cm by # cm\n' + ar), (a, b) => a * b)
    || num(r('Rhombus\ndiagonals # cm, # cm\n' + ar), (a, b) => a * b / 2) || num(r('Triangle\nbase # cm, height # cm\n' + ar), (a, b) => a * b / 2) || num(r('Circle \\(π = 3.14\\)\nradius # cm\n' + ar), a => 3.14 * a * a)
    || num(r('Sphere\nradius # cm\n' + vo), a => 4 / 3 * P * a ** 3) || num(r('Cylinder\nradius #, height # \\(cm\\)\n' + vo), (a, h) => P * a * a * h) || num(r('Cone\nradius #, height # \\(cm\\)\n' + vo), (a, h) => P * a * a * h / 3)
    || num(r('Cube\nedge # cm\n' + vo), a => a ** 3) || num(r('Box\n# by # by # \\(cm\\)\n' + vo), (a, b, c) => a * b * c) || num(r('Prism\nbase area # cm\\^\\{2\\}, height # cm\n' + vo), (a, h) => a * h)) return m;
  // 활용
  if (num(r('# coins: 100 and 500 won\n# won in total\nHow many 500'), (k, w) => range(0, k).filter(x => x * 500 + (k - x) * 100 === w)[0])
    || num(r('Two numbers\nsum #, difference #\nBigger'), (s, d) => (s + d) / 2) || num(r('Two numbers\nsum #, difference #\nSmaller'), (s, d) => (s - d) / 2)
    || num(r('# apples \\+ 1 pear = # won\n1 apple \\+ 1 pear = # won\n1 apple = \\? won'), (k, a, b) => (a - b) / (k - 1)) || num(r('# chickens and rabbits\n# legs in total\nHow many rabbits'), (k, l) => range(0, k).filter(x => 4 * x + 2 * (k - x) === l)[0])
    || num(r('Points \\(#, #\\), \\(#, #\\)\nSlope'), (a, b, c, d) => (d - b) / (c - a)) || num(r('Right triangle\nhypotenuse #, one leg #\n'), (c, a) => Math.sqrt(c * c - a * a)) || num(r('Right triangle\nlegs # and #\n'), Math.hypot)) return m;
  if ((m = /^y = ([^\n]*x[^\n]*)\nWhen x = (−?\d+), y = \?$/.exec(t))) return {v: calc(m[1], {x: n(m[2])})};
  if ((m = /^When x = (−?\d+)\n(.*) = \?$/.exec(t))) return {v: calc(m[2], {x: n(m[1])})};
  // 부등식
  if ((m = /^(.*) (<|≤|>|≥) (.*)\n(Greatest|Smallest) integer x = \?$/.exec(t))) { const ok = x => { const a = calc(m[1], {x}), b = calc(m[3], {x}); return {'<': a < b, '≤': a <= b, '>': a > b, '≥': a >= b}[m[2]]; }, a = range(-300, 300).filter(ok); return {v: m[4] === 'Greatest' ? a[a.length - 1] : a[0]}; }
  // □ 채우기: 여러 x 값에서 양쪽이 같은지
  if (t.includes('□')) { const [a, b] = t.replace(/\n/g, ' ').split('='); return {ok: c => [2, 3, 5, 7].every(x => near(calc(a.replace('□', `(${c})`), {x, a: x}), calc(b.replace('□', `(${c})`), {x, a: x})))}; }
  // 이차방정식·이차함수
  const quad = e => { const c = calc(e, {x: 0}), p = calc(e, {x: 1}), q = calc(e, {x: -1}); return [(p + q) / 2 - c, (p - q) / 2, c]; };
  if ((m = /^(x\^\{2\}.*) = 0\n(Product|Sum) of the roots = \?$/.exec(t))) { const [a, b, c] = quad(m[1]); return {v: m[2] === 'Sum' ? -b / a : c / a}; }
  if ((m = /^(x\^\{2\}.*) = 0\n(Bigger|Smaller) root = \?$/.exec(t))) { const [a, b, c] = quad(m[1]), d = Math.sqrt(b * b - 4 * a * c); return {v: (-b + (m[2] === 'Bigger' ? d : -d)) / 2 / a}; }
  if ((m = /^(.*) = 0\nDiscriminant D = \?$/.exec(t))) { const [a, b, c] = quad(m[1]); return {v: b * b - 4 * a * c}; }
  if ((m = /^(.*) = 0\nroots α and β\nα\^\{2\} \+ β\^\{2\} = \?$/.exec(t))) { const [a, b, c] = quad(m[1]); return {v: (b * b - 2 * a * c) / a / a}; }
  if ((m = /^y = (.*x\^\{2\}.*)\n(Minimum|Maximum) value = \?$/.exec(t))) { const [a, b, c] = quad(m[1]); if ((a > 0) !== (m[2] === 'Minimum')) throw Error('최대·최소가 없음 ' + t); return {v: c - b * b / 4 / a}; }
  if ((m = /^y = (.*x\^\{2\}.*)\nx of the vertex = \?$/.exec(t))) { const [a, b] = quad(m[1]); return {v: -b / 2 / a}; }
  // 다항식·복소수
  if ((m = /^Divide (x.*)\nby \(x (.) (\d+)\)\nRemainder/.exec(t))) return {v: calc(m[1], {x: m[2] === '+' ? -m[3] : +m[3]})};
  if ((m = /^(x.*) \+ k\nis divisible by \(x (.) (\d+)\)/.exec(t))) return {v: -calc(m[1], {x: m[2] === '+' ? -m[3] : +m[3]})};
  if ((m = /^(\(x.*\))\nConstant term = \?$/.exec(t))) return {v: calc(m[1], {x: 0})};
  if ((m = /^(\(x.*\))\nCoefficient of x\^\{2\} = \?$/.exec(t))) { const f = x => calc(m[1], {x}); return {v: (f(1) + f(-1)) / 2 - f(0)}; }
  if ((m = /^i\^\{(\d+)\} = \?$/.exec(t))) { const w = ['1', 'i', '−1', '−i'][m[1] % 4]; return {ok: c => c === w}; }
  const cx = s => { const q = /^(−?\d+) ([+−]) (\d*)i$/.exec(s); return [n(q[1]), (q[2] === '+' ? 1 : -1) * (q[3] === '' ? 1 : +q[3])]; };
  if ((m = /^\((.*i)\)\((.*i)\)(\nReal part)?(\nImaginary part)? = \?$/.exec(t))) { const [a, b] = cx(m[1]), [c, d] = cx(m[2]), re = a * c - b * d, im = a * d + b * c; if (m[4]) return {v: im}; if (!m[3] && im) throw Error('실수가 아님 ' + t); return {v: re}; }
  // 삼각함수: 한 주기를 촘촘히 재서 최대·최소, 주기는 정의로 확인
  if ((m = /^y = (.*(?:sin|cos|tan).*)\n(Period|Maximum − Minimum|Maximum|Minimum) = \?$/.exec(t))) {
    const q = /(sin|cos|tan) ?(\d*)x/.exec(m[1]), k = +q[2] || 1, f = x => calc(m[1].replace(q[0], '(w)'), {w: Math[q[1]](k * x)});
    if (m[2] === 'Period') { const same = p => range(1, 40).every(j => near(f(j * .173 + p), f(j * .173))); return {ok: c => { const p = calc(c); return p > 0 && same(p) && !range(2, 12).some(d => same(p / d)); }}; }
    const y = range(0, 360 * 4).map(j => f(j * Math.PI / 720 / k)), hi = Math.max(...y), lo = Math.min(...y); return {v: m[2] === 'Maximum' ? hi : m[2] === 'Minimum' ? lo : hi - lo}; }
  if ((m = /^(sin|cos|tan) θ = (.*?)  \(0° < θ < 90°\)\nθ = \?$/.exec(t))) return {ok: c => { const d = calc(c); return d > 0 && d < 90 && near(Math[m[1]](d * Math.PI / 180), n(m[2])); }};
  if ((m = /^(sin|cos|tan) θ = (.*)\n\(0° < θ < 90°\)\n(sin|cos|tan) θ = \?$/.exec(t))) return {v: Math[m[3]](Math[{sin: 'asin', cos: 'acos', tan: 'atan'}[m[1]]](n(m[2])))};
  // 수열
  if ((m = /^Arithmetic sequence\nfirst term (.*), difference (.*)\nSum of the first (\d+) terms/.exec(t))) return {v: sum(range(0, m[3] - 1).map(k => n(m[1]) + k * n(m[2])))};
  if ((m = /^(.*), …\n\((arithmetic|geometric) sequence\)\n(\d+)(?:st|nd|rd|th) term = \?$/.exec(t))) { const a = m[1].split(', ').map(n), ar_ = m[2] === 'arithmetic', d = ar_ ? a[1] - a[0] : a[1] / a[0]; if (a.some((x, k) => k && !near(x, ar_ ? a[k - 1] + d : a[k - 1] * d))) throw Error('수열 아님 ' + t); return {v: ar_ ? a[0] + (m[3] - 1) * d : a[0] * d ** (m[3] - 1)}; }
  if ((m = /^1 \+ 2 \+ 3 \+ … \+ (\d+) = \?$/.exec(t))) return {v: sum(range(1, +m[1]))};
  if ((m = /^a_\{1\} = (.*)\na_\{n\+1\} = (.*)a_\{n\}(.*)\na_\{(\d+)\} = \?$/.exec(t))) { let a = n(m[1]); for (let k = 1; k < m[4]; k++) a = calc(`${m[2]}(${String(a).replace('-', '−')})${m[3]}`); return {v: a}; }
  if ((m = /^a_\{n\} = (.*)\na_\{1\} \+ a_\{2\} \+ … \+ a_\{(\d+)\} = \?$/.exec(t))) return {v: sum(range(1, +m[2]).map(k => calc(m[1], {n: k})))};
  if ((m = /^1 \+ 2 \+ 4 \+ 8 \+ … \+ 2\^\{(\d+)\}\n= \?$/.exec(t))) return {v: sum(range(0, +m[1]).map(k => 2 ** k))};
  if ((m = /^1\^\{(\d)\} \+ 2\^\{\1\} \+ 3\^\{\1\} \+ … \+ (\d+)\^\{\1\}\n= \?$/.exec(t))) return {v: sum(range(1, +m[2]).map(k => k ** m[1]))};
  if ((m = /^(\d+)\^\{x\} = (\d+)\n(\d+)\^\{x\} = \?$/.exec(t))) return {v: m[3] ** (Math.log(m[2]) / Math.log(m[1]))};
  // 경우의 수
  if ((m = /^(\d+) people stand in a row\nHow many ways\?$/.exec(t))) return {v: fac(+m[1])};
  if (num(/^(\d+) shirts, (\d+) pairs of pants, (\d+) hats\nHow many outfits\?$/, (a, b, c) => a * b * c) || num(/^(\d+) shirts, (\d+) pairs of pants\nHow many outfits\?$/, (a, b) => a * b) || num(/^(\d+) people all shake hands\nwith each other once/, a => sum(range(0, a - 1)))
    || num(/^A set has (\d+) elements\nHow many subsets\?$/, a => 2 ** a) || num(/^(\d+) people sit around\na round table/, a => fac(a - 1)) || num(/^Go (\d+) right and (\d+) up/, (a, b) => C(a + b, a))
    || num(/^How many zeros are at\nthe end of (\d+)! \?$/, a => { let p = 1n; for (let k = 2; k <= a; k++) p *= BigInt(k); return /0*$/.exec(String(p))[0].length; }) || num(/^How many factors\ndoes (\d+) have\?$/, a => range(1, a).filter(k => a % k === 0).length)
    || num(/^Greatest common factor of\n(\d+) and (\d+)\n= \?$/, gcd) || num(/^Least common multiple of\n(\d+) and (\d+)\n= \?$/, (a, b) => a * b / gcd(a, b))) return m;
  if ((m = /^Arrange the letters of\n(\w+)\nHow many ways\?$/.exec(t))) { const c = {}; [...m[1]].forEach(x => c[x] = (c[x] || 0) + 1); return {v: Object.values(c).reduce((a, k) => a / fac(k), fac(m[1].length))}; }
  if ((m = /^x \+ y \+ z = (\d+)\n\(x, y, z are integers ≥ (\d)\)/.exec(t))) { let k = 0; for (let x = +m[2]; x <= m[1]; x++) for (let y = +m[2]; x + y <= m[1]; y++) if (m[1] - x - y >= m[2]) k++; return {v: k}; }
  if ((m = /^Last digit of (\d+)\^\{(\d+)\} = \?$/.exec(t))) return {v: Number(BigInt(m[1]) ** BigInt(m[2]) % 10n)};
  if ((m = /^Divide (\d+)\^\{(\d+)\} by (\d+)\nRemainder = \?$/.exec(t))) return {v: Number(BigInt(m[1]) ** BigInt(m[2]) % BigInt(m[3]))};
  // 미적분: 식을 외우지 않고 숫자로 다시 잼
  const fx = e => { const g = e.replace(/^e\^\{(\d+)x\}/, 'E'), k = (/^e\^\{(\d+)x\}/.exec(e) || [])[1]; return x => k ? calc(g.replace('E', '(w)'), {w: Math.exp(k * x), x}) : calc(e, {x}); };
  if ((m = /^f\(x\) = (.*)\nf ?′\((−?\d+)\) = \?$/.exec(t))) return {v: round6(diff(fx(m[1]), n(m[2])))};
  if ((m = /^f\(x\) = (.*)\nLocal (maximum|minimum) value = \?$/.exec(t))) { const f = fx(m[1]), s = m[2] === 'maximum' ? 1 : -1, g = range(-2000, 2000).map(k => k / 100), a = g.filter(x => s * f(x) >= s * f(x - .01) && s * f(x) >= s * f(x + .01)); if (a.length !== 1) throw Error('극값 ' + a + t); let x = a[0]; for (let k = 0; k < 40; k++) { const h = 1e-4; x -= diff(f, x) / ((diff(f, x + h) - diff(f, x - h)) / 2 / h); } return {v: round6(f(x))}; }
  if ((m = /^lim_\{x→(∞|−?\d+)\} (.*)\n= \?$/.exec(t))) { const e = m[2]; if (/sin/.test(e)) { const q = /^\(sin (\d*)x\) ÷ \((sin )?(\d*)x\)$/.exec(e), x = 1e-5; return {v: round6(Math.sin((q[1] || 1) * x) / (q[2] ? Math.sin((q[3] || 1) * x) : (q[3] || 1) * x))}; }
    if (m[1] === '∞') return {v: round6(calc(e, {x: 1e7}))}; const a = n(m[1]); return {v: round6((calc(e, {x: a + 1e-4}) + calc(e, {x: a - 1e-4})) / 2)}; }
  if ((m = /^∫_\{(.*?)\}\^\{(.*?)\} (.*) dx = \?$/.exec(t))) { const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', lim = s => s[0] === 'e' ? Math.exp(s.length > 1 ? SUP.indexOf(s[1]) : 1) : n(s); return {v: round6(integ(x => calc(m[3], {x}), lim(m[1]), lim(m[2])))}; }
  if ((m = /^Area between\ny = (\d*)x\((\d+) − x\) and the x-axis\n= \?$/.exec(t))) return {v: round6(integ(x => (m[1] || 1) * x * (m[2] - x), 0, +m[2]))};
  // 확률과 통계: 모든 경우를 직접 셈
  if (num(/^X ~ B\((\d+), 1\/(\d+)\)\nVariance V\(X\) = \?$/, (k, d) => k * (d - 1) / d / d) || num(/^X ~ B\((\d+), 1\/(\d+)\)\nMean E\(X\) = \?$/, (k, d) => k / d)) return m;
  if ((m = /^Flip (\d+) coins\nP\((exactly|at least) (\d+) heads?\) = \?$/.exec(t))) { const T = 2 ** m[1]; return {v: range(0, T - 1).filter(b => { const h = b.toString(2).split('1').length - 1; return m[2] === 'exactly' ? h === +m[3] : h >= m[3]; }).length / T}; }
  if ((m = /^(\d+) red and (\d+) blue balls\nPick 2 balls at once\nP\((both red|both blue|one of each|different colors)\) = \?$/.exec(t))) { const a = +m[1], b = +m[2], A = range(0, a + b - 1); let k = 0, T = 0; A.forEach(i => A.forEach(j => { if (i < j) { T++; const u = (i < a) + (j < a); if (m[3] === 'both red' ? u === 2 : m[3] === 'both blue' ? u === 0 : u === 1) k++; } })); return {v: k / T}; }
  if ((m = /^Roll two dice\nP\(sum = (\d+)\) = \?$/.exec(t))) return {v: range(0, 35).filter(k => (k % 6) + 1 + Math.floor(k / 6) + 1 === +m[1]).length / 36};
  if ((m = /^Mean of\n(.*)\n= \?$/.exec(t))) { const a = m[1].split(', ').map(n); return {v: sum(a) / a.length}; }
  // 벡터
  if (num(/^Vectors \((.*), (.*)\) and \((.*), y\)\nare perpendicular/, (a, b, c) => -a * c / b) || num(/^Distance between\n\((.*), (.*)\) and \((.*), (.*)\)\n= \?$/, (a, b, c, d) => Math.hypot(a - c, b - d))
    || num(/^a = \((.*?), (.*?)\), b = \((.*?), (.*?)\)\na · b = \?$/, (a, b, c, d) => a * c + b * d) || num(/^a = \((.*?), (.*?), (.*?)\)\nLength \|a\| = \?$/, (a, b, c) => Math.hypot(a, b, c))) return m;
  if ((m = /^Distance from \((.*), (.*)\)\nto the line (.*) = 0\n= \?$/.exec(t))) { const f = (x, y) => calc(m[3], {x, y}), c = f(0, 0); return {v: Math.abs(f(n(m[1]), n(m[2]))) / Math.hypot(f(1, 0) - c, f(0, 1) - c)}; }
  // 방정식: 보기를 넣어 봄
  if ((m = /^([\s\S]*)\n([xy]) = \?$/.exec(t))) { const eq = m[1].split('\n').map(e => e.split('=')), v = m[2], o = v === 'x' ? 'y' : 'x', two = eq.length > 1;
    return {ok: c => (two ? range(-150, 150) : [0]).some(w => eq.every(([a, b]) => { try { const E = {[v]: n(c), [o]: w}; return near(calc(a, E), calc(b, E)); } catch (e) { return false; } }))}; }
  // 그냥 계산
  const e = full ? /^([\s\S]*?)\s*= \?$/.exec(t) : [0, t]; if (e) return {v: calc(e[1].replace(/\n/g, ' '))};
  throw Error('푸는 방법 없음: ' + JSON.stringify(t));
}

function check(q, caps) {
  if (new Set(q.choices).size !== q.choices.length) return '보기가 겹침';
  if (q.choices.filter(c => c === q.answer).length !== 1) return '정답이 보기에 1번이 아님';
  let good;
  if (q.kind === 'cap') { let m;
    if ((m = /^(.*) is the capital of\nwhich country\?$/.exec(q.text))) good = q.choices.filter(c => caps.some(x => x.n === c && x.cap === m[1]));
    else if ((m = /^\S+ (.*)\nCapital city\?$/.exec(q.text))) good = q.choices.filter(c => caps.some(x => x.n === m[1] && x.cap === c)); else return '글 형식'; }
  else { const s = solve(q.text, q.full);
    if (s.odd) { const k = q.choices.map(tok); good = q.choices.filter((c, i) => k.filter(x => x === k[i]).length === 1); if (new Set(k).size !== 2) return '모양 종류가 둘이 아님'; }
    else if (s.ok) good = q.choices.filter(s.ok);
    else good = q.choices.filter(c => { try { return near(calc(c), s.v); } catch (e) { return false; } }); }
  if (good.length !== 1) return `맞는 보기 ${good.length}개 [${good}]`;
  return good[0] === q.answer ? '' : `게임 정답 ${q.answer}, 다시 푼 답 ${good[0]}`;
}
const HUNT = [[/^Find all the primes$/, prime], [/^Find the multiples of (\d+)$/, (v, k) => v % k === 0], [/^Find the factors of (\d+)$/, (v, k) => k % v === 0], [/^Find the perfect squares$/, v => whole(v, 2)], [/^No common factor with (\d+)$/, (v, k) => gcd(v, k) === 1],
  [/^Find the powers of 2$/, v => pow(2, v)], [/^Find the even numbers$/, v => v % 2 === 0], [/^Find the odd numbers$/, v => v % 2 === 1], [/^Find the ×(\d+) table numbers$/, (v, k) => v % k === 0 && v >= k && v <= 9 * k]];
function checkHunt(q) {
  const r = HUNT.map(([re, f]) => [re.exec(q.title), f]).find(x => x[0]); if (!r) return '제목을 모름 ' + q.title;
  const good = q.nums.filter(v => r[1](v, +r[0][1]));
  if (q.nums.length !== 9 || new Set(q.nums).size !== 9) return '숫자 9개가 서로 다르지 않음';
  if (!good.length || good.length === 9) return '정답이 없거나 전부 정답';
  return [...good].sort().join() === [...q.targets].sort().join() ? '' : `정답 집합 다름 ${good} / ${q.targets}`;
}

(async () => {
  const sv = await serve(path.join(__dirname, '..')), {br, pg, log} = await open(sv.url);
  const caps = await pg.evaluate(() => CAPS.map(c => ({n: c.n, cap: c.cap})));
  const groups = {}, bad = [], tally = (g, e, q) => { const o = groups[g] = groups[g] || {n: 0, bad: 0}; o.n++; if (e) { o.bad++; bad.push(`${g}: ${e} :: ${JSON.stringify(q)}`); } };
  const safe = (f, ...a) => { try { return f(...a); } catch (e) { return e.message; } };
  for (let lv = 0; lv < 68; lv++) (await pg.evaluate(([lv, N]) => Array.from({length: N}, () => { const q = LADDER[lv](); return {text: q.text, full: !!q.full, answer: q.answer, choices: q.choices, kind: q.kind}; }), [lv, N])).forEach(q => tally('사다리 68단계', safe(check, q, caps), {lv: lv + 1, ...q}));
  for (const k of ['odd', 'cap', 'prime', 'match', 'nflash']) for (let g = 1; g <= 13; g++) (await pg.evaluate(([k, g, N]) => Array.from({length: N}, () => { const q = KIND_GEN[k](g); return {text: q.text, full: true, answer: q.answer, choices: q.choices, kind: q.kind}; }), [k, g, N])).forEach(q => {
    if (k === 'nflash') { const d = q.text.replace('🔢 ', ''); tally('퀴즈 nflash', /^\d{4,8}$/.test(d) && !/(\d)\1/.test(d) && d === q.answer ? '' : '숫자 다름', q); } else tally('퀴즈 ' + k, safe(check, q, caps), {g, ...q}); });
  for (let lv = 0; lv < 68; lv++) { const r = await pg.evaluate(([lv, N]) => { const keep = S.players; S.players = [{idx: lv}]; const F = [], H = [];
      for (let i = 0; i < N; i++) { const q = genFlash(0).q; F.push({text: q.text, full: !!q.full, answer: q.answer, choices: q.choices}); const h = genHunt(0); H.push({title: h.title, nums: h.nums, targets: [...h.targets]}); } S.players = keep; return {F, H}; }, [lv, Math.ceil(N / 2)]);
    r.F.forEach(q => tally('돌발 구구단 번개', safe(check, q, caps), {lv: lv + 1, ...q})); r.H.forEach(q => tally('돌발 숫자 사냥(정답 여러 개)', safe(checkHunt, q), {lv: lv + 1, ...q})); }
  (await pg.evaluate(() => { const o = []; for (let r = 0; r < 20; r++) for (let t = 2; t <= 9; t++) for (let k = 1; k <= 9; k++) o.push(Q(`${t} ${X} ${k}`, t * k, [t * (k + 1), t * (k - 1)], {f: t})); return o.map(q => ({text: q.text, full: !!q.full, answer: q.answer, choices: q.choices})); })).forEach(q => tally('돌발 구구단 박자', safe(check, q, caps), q));
  let T = 0; Object.entries(groups).forEach(([k, o]) => { T += o.n; console.log(`${k.padEnd(18)} ${String(o.n).padStart(7)}문제  오류 ${o.bad}`); });
  console.log(`합계 ${T.toLocaleString()}문제, 오류 ${bad.length}  (페이지 오류 ${log.errors.length}, 통계 전송 ${log.forms})`); bad.slice(0, 25).forEach(b => console.log(b));
  await br.close(); sv.close(); process.exitCode = bad.length || log.errors.length || log.forms ? 1 : 0;
})();

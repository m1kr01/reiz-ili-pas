// Расчёты в фоне, чтобы экран не замирал.
importScripts('engine.js');
const E = self.Engine;
const ready = Promise.all([fetch('data.json').then(r => r.json()), fetch('eq.bin').then(r => r.arrayBuffer())]).then(([d, b]) => E.init(d, b));

// банк и остаток стека на текущей улице: до флопа + закрытые круги
function line(a) {
  const jam = a.line.type === 'jam', rc = E.reach(a.q, jam ? { ...a.line, type: 'open', size: 999 } : a.line); if (jam) { const r = E.pre({ ...a.q, hand: 0 }).range; if (r) rc.he = r } let pot = a.pot0 || rc.pot + (a.opp - 1) * rc.size, stack = rc.stack; const hist = [];
  for (const d of a.hist) { const put = Math.min(stack, d.raise || d.bet || 0); hist.push({ n: 3 + hist.length, pot, stack, done: d }); pot += put * (1 + a.opp); stack = Math.max(0, stack - put) }
  return { pot, stack, ip: rc.ip, bf: rc.bf, size: rc.size, me: rc.me, he: E.widen(rc.he, a.k), hist, mMe: E.mass(rc.me), mHe: E.mass(E.widen(rc.he, a.k)) };
}
const FN = {
  pre: q => E.pre(q),
  press: q => E.press(q),
  line: a => { const { me, he, hist, ...r } = line(a); return r },
  post: a => { const L = line(a), r = E.post({ hero: a.hero, board: a.board, me: L.me, he: L.he, pot: L.pot, stack: L.stack, ip: L.ip, bf: L.bf, opp: a.opp, my: Math.min(a.my, L.stack), his: Math.min(a.his, L.stack), hist: L.hist, iters: a.iters }); return { ...r, pot: L.pot, stack: L.stack, ip: L.ip, bf: L.bf } },
  deal
};
const pick = (...a) => a[Math.random() * a.length | 0], rr = (a, b) => a + Math.random() * (b - a);
function deal(ctx) {
  for (let g = 0; ; g++) try {
    const n = ctx ? ctx.n : pick(5, 6, 7, 8, 9), x = Math.random(), sit = x < .5 || n === 2 ? 'first' : x < .75 ? 'raise' : x < .9 ? 'jam' : 're';
    const bub = ctx ? ctx.icm : Math.random() < .35, d = ctx ? ctx.avg : sit === 'jam' ? rr(7, 24) : rr(8, 60);
    const q = ctx ? { ...ctx } : { n, sb: .5, anteType: 'bb', ante: 1, icm: bub, left: bub ? 10 : 60, avg: d, pays: [30, 19, 13.5, 10, 8, 6.5, 5, 4.2, 3.8], oppIcm: false };
    if (!ctx) q.stacks = Array.from({ length: n }, () => Math.round(d * rr(.55, 1.6))); q.acts = Array(n).fill(null); q.jamK = 1; q.myOpen = null;
    if (sit === 'first') q.hero = Math.random() * (n - 1) | 0;
    else if (sit === 're') { q.hero = Math.random() * (n - 1) | 0; q.acts[q.hero + 1 + (Math.random() * (n - 1 - q.hero) | 0)] = { t: 'r' } }
    else { q.hero = 1 + (Math.random() * (n - 1) | 0); q.acts[Math.random() * q.hero | 0] = { t: sit === 'jam' ? 'j' : 'r' } }
    if (sit === 're' && q.stacks[q.hero] < 17) continue;
    // рука ближе к границе решения, чтобы вопросы были не пустыми
    q.hand = 0; const r = E.pre(q); if (r.free) continue; const w = [], ev = r.ev; let t = 0; const ab = ev ? [...ev].map(Math.abs).sort((a, b) => a - b)[60] || 1 : 1;
    for (let h = 0; h < 169; h++) { const top = Math.max(...r.mix.slice(h * 4, h * 4 + 4)); t += E.CW[h] * (ev ? .06 + Math.exp(-Math.abs(ev[h]) / ab * 1.2) : top < .97 ? 1 : .15); w.push(t) }
    const u = Math.random() * t; q.hand = w.findIndex(z => z > u); return { q, r: E.pre(q) };
  } catch (e) { if (g > 40) throw e }
}
onmessage = async e => { const { id, fn, a } = e.data; try { await ready; postMessage({ id, r: FN[fn](a) }) } catch (x) { postMessage({ id, err: String(x && x.stack || x) }) } };

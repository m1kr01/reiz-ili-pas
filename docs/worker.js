// Расчёты в фоне, чтобы экран не замирал.
importScripts('engine.js', 'coach.js');
const E = self.Engine, C = self.Coach;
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
  post: a => { const L = line(a), r = E.post({ hero: a.hero, board: a.board, me: L.me, he: L.he, pot: L.pot, stack: L.stack, ip: L.ip, bf: L.bf, opp: a.opp, my: Math.min(a.my, L.stack), his: Math.min(a.his, L.stack), hist: L.hist, iters: a.iters, deep: a.deep }); return { ...r, pot: L.pot, stack: L.stack, ip: L.ip, bf: L.bf } },
  train: a => train(a)
};
// вопрос тренажёра вместе с готовым разбором; spot — повтор старой раздачи, go — следующий шаг уже начатой
const askPost = (a, c, st) => { const L = C.lineOf(a), r = E.post({ hero: a.hero, board: a.board, me: L.me, he: L.he, pot: L.pot, stack: L.stack, ip: L.ip, bf: L.bf, opp: 1, my: Math.min(a.my, L.stack), his: Math.min(a.his, L.stack), hist: L.hist, iters: { 3: 360, 4: 360, 5: 400 }[a.board.length], hi: 220, deep: 1 }); if (r.err || !r.resp) return null; Object.assign(r, { pot: L.pot, stack: L.stack, ip: L.ip, bf: L.bf }); return { t: 'post', q: a.q, spot: a, c, r, x: C.post(a, r), h: C.history(a), st, go: 1 } };
const askPre = d => { const r = E.pre(d.q); return { t: 'pre', q: d.q, c: d.c, r, x: C.pre(d.q, r), go: C.canPlay(d.q, r) } };
function train({ topic, hard, ctx, spot, go }) {
  if (go) { const { st, end } = go.pre ? C.play(C.begin(go.pre.q, go.pre.c, go.k)) : C.play(go.st || C.resume(go.spot, go.c, go.v), go.act), a = C.spotOf(st); return !end && askPost(a, st.c, st) || { t: 'end', q: st.q, spot: a, c: st.c, v: st.v, end: end || { how: 'none' }, h: end ? C.history(a, end) : C.history(a) } }
  if (spot) return spot.a && askPost(spot.a, spot.c) || askPre(spot.q ? spot : C.dealPre('def', hard, ctx));
  if (topic === 'full') { const d = C.dealFull(hard, ctx); if (d) return askPre(d); topic = 'push' }
  if (topic === 'post') { for (let i = 0; i < 4; i++) { const d = C.dealPost(hard, ctx), z = d && askPost(d.a, d.c); if (z) return z } topic = 'def' }
  return askPre(C.dealPre(topic, hard, ctx));
}
onmessage = async e => { const { id, fn, a } = e.data; try { await ready; postMessage({ id, r: FN[fn](a) }) } catch (x) { postMessage({ id, err: String(x && x.stack || x) }) } };

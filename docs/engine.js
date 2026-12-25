// Расчётное ядро. Без интернета и без зависимостей; работает в воркере и в node (тесты).
(root => {
'use strict';
const R = 'AKQJT98765432', B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const ru = (x, d = 1) => (+x.toFixed(d)).toString().replace('.', ',');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------- руки 13x13: h = строка*13+столбец, 0 = туз, столбец > строки — одна масть
const hs = h => { const a = h / 13 | 0, b = h % 13; return { a: Math.min(a, b), b: Math.max(a, b), s: b > a, p: a === b } };
const hn = h => { const x = hs(h); return R[x.a] + R[x.b] + (x.p ? '' : x.s ? 's' : 'o') };
const hi = (a, b, s) => a === b ? a * 14 : s ? Math.min(a, b) * 13 + Math.max(a, b) : Math.max(a, b) * 13 + Math.min(a, b);
const CW = Array.from({ length: 169 }, (_, h) => { const x = hs(h); return x.p ? 6 : x.s ? 4 : 12 });
const COMB = Array.from({ length: 169 }, (_, h) => { const x = hs(h), a = (12 - x.a) * 4, b = (12 - x.b) * 4, o = []; for (let i = 0; i < 4; i++)for (let j = 0; j < 4; j++) if (x.p ? i < j : x.s ? i === j : i !== j) o.push([a + i, b + j]); return o });
const Q = new Float32Array(169 * 169), N = new Float32Array(169 * 169);
for (let i = 0; i < 169; i++)for (let j = 0; j < 169; j++) { let c = 0; for (const x of COMB[i]) for (const y of COMB[j]) if (x[0] !== y[0] && x[0] !== y[1] && x[1] !== y[0] && x[1] !== y[1]) c++; N[i * 169 + j] = c / CW[i] }
let DB = null, ORD = null;
function init(data, eqbuf) {
  DB = {}; for (const k in data) DB[k] = data[k];
  const u = new Uint16Array(eqbuf); let k = 0;
  for (let i = 0; i < 169; i++) { Q[i * 170] = .5; for (let j = i + 1; j < 169; j++) { const e = u[k++] / 65535; Q[i * 169 + j] = e; Q[j * 169 + i] = 1 - e } }
  // общий порядок силы для олл-инов: шансы против широкого диапазона баттона
  const p = freq(look('o6', 25, 1, 1), 1, 3), e = eqv(p); ORD = [...Array(169).keys()].sort((x, y) => e[y] - e[x]);
}
const mass = p => { let t = 0; for (let h = 0; h < 169; h++) t += CW[h] * p[h]; return t / 1326 };
// шансы каждой руки против диапазона p
function eqv(p) { const o = new Float64Array(169); for (let i = 0; i < 169; i++) { let a = 0, b = 0; for (let j = 0; j < 169; j++) { const w = N[i * 169 + j] * p[j]; a += w; b += w * Q[i * 169 + j] } o[i] = a ? b / a : .5 } return o }

// ---------- готовые таблицы: плавный переход между стеками, анте и давлением выплат
const DEP = [15, 20, 25, 30, 40, 60, 100], BFS = [1, 1.3, 1.7], dc = {};
function dec(s) { let d = dc[s]; if (d) return d; d = new Float32Array(169 * 4); for (let h = 0; h < 169; h++) { const v = B64.indexOf(s[2 * h]) * 64 + B64.indexOf(s[2 * h + 1]), a = v / 121 | 0, b = (v / 11 | 0) % 11, c = v % 11; d[h * 4] = 10 - a - b - c; d[h * 4 + 1] = a; d[h * 4 + 2] = b; d[h * 4 + 3] = c } return dc[s] = d }
function span(A, x, log) { x = clamp(x, A[0], A[A.length - 1]); let i = 0; while (i < A.length - 2 && x > A[i + 1]) i++; const f = log ? Math.log : v => v, t = (f(x) - f(A[i])) / (f(A[i + 1]) - f(A[i])); return [[A[i], 1 - t], [A[i + 1], t]].filter(z => z[1] > 1e-6) }
// {m: частоты [рука*4+действие], ev: выгода против паса в ББ}
function look(key, S, an, bf, minS = 15) {
  const m = new Float32Array(676), ev = new Float32Array(169); let has = 0;
  for (const [s, w1] of span(DEP, Math.max(S, minS), 1)) for (const [a, w2] of span([0, 1], an)) for (const [b, w3] of span(BFS, bf)) {
    const e = DB[`${a}_${Math.round(b * 100)}`][`${key}_${s}`]; if (!e) throw Error('нет таблицы ' + key + ' ' + s);
    const w = w1 * w2 * w3, d = dec(Array.isArray(e) ? e[0] : e); for (let i = 0; i < 676; i++) m[i] += w * d[i] / 10;
    if (Array.isArray(e)) { has = 1; for (let h = 0; h < 169; h++) ev[h] += w * Math.sinh((B64.indexOf(e[1][h]) - 31) / 7.5) / 8 }
  }
  return { m, ev: has ? ev : null };
}
const freq = (t, ...as) => { const p = new Float32Array(169); for (let h = 0; h < 169; h++)for (const a of as) p[h] += t.m[h * 4 + a]; return p };
// уже / шире: k — во сколько раз изменить ширину
function widen(p, k) { if (k === 1) return p; const o = new Float32Array(169), T = Math.min(1, mass(p) * k) * 1326; let t = 0; if (k > 1) { o.set(p); t = mass(p) * 1326 } for (const h of ORD) { const add = Math.min(k > 1 ? 1 - p[h] : p[h], (T - t) / CW[h]); if (add <= 0) { if (t >= T - 1e-6) break; continue } o[h] += add; t += add * CW[h] } return o }

// ---------- места за столом
const pn = (p, n) => { const i = 9 - n + p; if (n === 2) return p ? 'BB' : 'SB'; if (p === 0 && i <= 3) return 'UTG'; return ['UTG', 'UTG+1', 9 - n === 1 ? 'UTG+1' : 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'][i] };
const osz = (idx, S, hu) => idx === 7 && !hu ? (S <= 20 ? 2.5 : 3) : S <= 25 ? 2 : S <= 30 ? 2.1 : S <= 50 ? 2.2 : S <= 60 ? 2.3 : 2.4;
const tmul = (i, j, S, hu) => i === 7 && !hu ? (S <= 25 ? 2.5 : 3) : j < 7 ? (S <= 25 ? 2.5 : S <= 50 ? 3 : 3.2) : j === 7 ? (S <= 25 ? 2.75 : S <= 50 ? 3.6 : 4.2) : (S <= 25 ? 2.75 : S <= 50 ? 3.8 : 4.5);
const half = x => Math.round(x * 2) / 2;

// ---------- ICM: сколько стоит стек в долях призов (модель Мальмута — Харвилла)
// st — стеки за столом; ещё cnt игроков со стеком avg; pays — выплаты по местам, в сумме 100
function icm(st, cnt, avg, pays) {
  const out = st.map(() => 0), al = [], bust = []; st.forEach((s, i) => s > 1e-6 ? al.push(i) : bust.push(i));
  const m = al.length + cnt, K = Math.min(pays.length, m); if (bust.length) { let t = 0; for (let i = 0; i < bust.length; i++)t += pays[m + i] || 0; for (const i of bust) out[i] = t / bust.length }
  if (al.length === 1 && !cnt) { out[al[0]] = pays[0] || 0; return out }
  let tot = cnt * avg; for (const i of al) tot += st[i]; const r = al.map(i => st[i] / tot), ra = avg / tot; let mn = cnt ? ra : 1; for (const x of r) if (x < mn) mn = x;
  const dx = .3, x1 = Math.log(45 / mn), P = new Float64Array(K), q = r.map(() => 0);
  for (let x = -10; x < x1; x += dx) {
    const t = Math.exp(x), base = new Float64Array(K);
    if (cnt) { const lq = -ra * t, pq = -Math.expm1(lq); const lp = Math.log(pq); let lc = 0; for (let k = 0; k < K && k <= cnt; k++) { base[k] = Math.exp(lc + k * lp + (cnt - k) * lq); lc += Math.log((cnt - k) / (k + 1)) } } else base[0] = 1;
    for (let i = 0; i < r.length; i++)q[i] = -Math.expm1(-r[i] * t);
    for (let i = 0; i < r.length; i++) {
      const f = r[i] * Math.exp(-r[i] * t) * t * dx; if (f < 1e-14) continue; P.set(base);
      for (let j = 0; j < r.length; j++)if (j !== i) for (let k = K - 1; k >= 0; k--)P[k] = P[k] * (1 - q[j]) + (k ? P[k - 1] * q[j] : 0);
      let v = 0; for (let k = 0; k < K; k++)v += P[k] * pays[k]; out[al[i]] += f * v;
    }
  }
  return out;
}

// ---------- обстановка: стеки в порядке хода (последние двое — SB и BB), всё в ББ
function table(q) {
  const n = q.n, S = q.stacks, post = S.map(() => 0), ante = S.map(() => 0);
  S.forEach((s, i) => { ante[i] = Math.min(s, q.anteType === 'each' ? q.ante : q.anteType === 'bb' && i === n - 1 ? q.ante : 0) });
  post[n - 1] = Math.min(1, S[n - 1] - ante[n - 1]); post[n - 2] = Math.min(q.sb, S[n - 2] - ante[n - 2]);
  const an = ante.reduce((a, b) => a + b, 0), cnt = q.icm ? Math.max(0, q.left - n) : 0, tot = S.reduce((a, b) => a + b, 0);
  const lin = st => st.map(x => 100 * x / tot), val = q.icm && q.pays.length ? st => icm(st, cnt, q.avg, q.pays) : lin;
  const rest = S.map((s, i) => s - ante[i]);
  // раздать банк: put — вложения всех (без анте), C — [[место, сила руки]…] дошедшие до вскрытия; побочные банки и возврат лишнего
  const settle = (put, C) => {
    const st = rest.map((x, i) => x - put[i]); let lo = 0, dead = an;
    for (const l of [...new Set(C.map(c => put[c[0]]))].sort((a, b) => a - b)) { let pot = dead; dead = 0; for (const x of put) pot += Math.min(x, l) - Math.min(x, lo); const el = C.filter(c => put[c[0]] >= l), mx = Math.max(...el.map(c => c[1])), W = el.filter(c => c[1] === mx); for (const w of W) st[w[0]] += pot / W.length; lo = l }
    put.forEach((x, i) => { if (x > lo) st[i] += x - lo }); return st;
  };
  const end = (put, w, o) => settle(put, o === undefined ? [[w, 2]] : [[w, 2], [o, 1]]);
  const v0 = val(S), bfc = {};
  const bf = (h, v) => bfc[h + '_' + v] ??= (() => { const m = Math.min(S[h], S[v]), a = S.slice(), b = S.slice(); a[h] += m; a[v] -= m; b[h] -= m; b[v] += m; const up = val(a)[h] - v0[h], dn = v0[h] - val(b)[h]; return up > 1e-9 ? clamp(dn / up, 1, 30) : 1 })();
  return { n, S, post, ante, an, rest, val, lin, end, settle, v0, bf, q };
}

// ---------- пуш-фолд с реальными стеками: равновесие «олл-ин или пас» от BB назад к месту p
const nc = new Map();
function nash(T, p) {
  const key = JSON.stringify([T.S, T.q.sb, T.ante, T.q.icm && [T.q.left, T.q.avg, T.q.pays], T.q.oppIcm]); let c = nc.get(key);
  if (!c) { if (nc.size > 12) nc.clear(); const pot = T.post.slice(); nc.set(key, c = { W: T.val(T.end(pot, T.n - 1)), st: [], i: T.n - 1 }) }
  while (c.i > p) { c.i--; const r = stage(T, c.i, c.W); c.st[c.i] = r; c.W = r.W } return c.st[p];
}
function stage(T, i, Wn) {
  const { n, post, rest, val, lin, end, q } = T, J = [], sv = q.icm ? val : lin, cv = q.oppIcm ? sv : lin; // cv — как соперники оценивают свой колл
  const stE = end(post.map((x, k) => k === i ? rest[i] : x), i), Vs = sv(stE), Cs = cv(stE);
  for (let j = i + 1; j < n; j++) { const m = Math.min(rest[i], rest[j]), a = post.slice(); a[i] = m; a[j] = Math.max(m, 0); const w = end(a, i, j), l = end(a, j, i); J.push({ j, b: m, W: sv(w), L: sv(l), CW: cv(w)[j], CL: cv(l)[j], F: new Float64Array(169), G: new Float64Array(169), need: 0, q: new Float32Array(169) }) }
  const mm = Math.max(1e-9, ...J.map(x => x.b)); for (const x of J) x.b /= mm; // доля банка, которую закрывает этот колл
  for (const x of J) x.need = clamp((Cs[x.j] - x.CW) / Math.max(1e-12, x.CL - x.CW), 0, 1.01);
  const p = new Float32Array(169).fill(1), ev = new Float64Array(169), sF = new Float64Array(169), sG = new Float64Array(169), TT = 90;
  for (let t = 0; t < TT; t++) {
    const e = eqv(p), o = [...e.keys()].sort((a, b) => e[b] - e[a]), a = 2 / (t + 2), byNeed = J.slice().sort((x, y) => y.need - x.need);
    sF.fill(0); sG.fill(0); let k = 0;
    for (const x of byNeed) { while (k < 169 && e[o[k]] >= x.need) { const c = o[k++]; for (let h = 0; h < 169; h++) { const w = N[h * 169 + c]; sF[h] += w; sG[h] += w * Q[h * 169 + c] } } for (let h = 0; h < 169; h++) { x.F[h] += a * (sF[h] / 1225 - x.F[h]); x.G[h] += a * (sG[h] / 1225 - x.G[h]); x.q[h] += a * ((e[h] >= x.need ? 1 : 0) - x.q[h]) } }
    for (let h = 0; h < 169; h++) { let s = 1, v = Vs[i]; for (const x of J) { v += s * (x.G[h] * (x.W[i] - Vs[i]) + (x.F[h] - x.G[h]) * (x.L[i] - Vs[i])); s *= 1 - x.F[h] * x.b } ev[h] = v - Wn[i]; p[h] += 2 / (t + 3) * ((ev[h] > 0 ? 1 : 0) - p[h]) }
  }
  const W = Wn.map(() => 0); let pf = 0;
  for (let h = 0; h < 169; h++) { const w = CW[h] / 1326; pf += w * (1 - p[h]); if (!p[h]) continue; let s = w * p[h]; for (const x of J) { const g = s * x.G[h], l = s * (x.F[h] - x.G[h]); for (let k = 0; k < n; k++)W[k] += g * (x.W[k] - Vs[k]) + l * (x.L[k] - Vs[k]); s *= 1 - x.F[h] * x.b } for (let k = 0; k < n; k++)W[k] += w * p[h] * Vs[k] }
  for (let k = 0; k < n; k++)W[k] += pf * Wn[k];
  return { p, ev, W, call: J.map(x => ({ j: x.j, q: x.q })) };
}

// ---------- до флопа: из списка действий понять ситуацию и ответить
const kindOf = q => {
  const h = q.hero, A = q.acts, bef = [], beh = []; A.forEach((a, i) => { if (a && a.t !== 'f') (i < h ? bef : i > h ? beh : []).push({ p: i, ...a }) });
  const four = bef.find(a => a.t === '4' || a.t === '4j'), up = beh.filter(a => a.t === 'r' || a.t === 'j').pop();
  if (four) return { k: 'four', v: four.p, jam: four.t === '4j', size: four.size };
  if (up) return { k: 're', v: up.p, jam: up.t === 'j', size: up.size };
  const ag = bef.filter(a => a.t === 'r' || a.t === 'j'), last = ag[ag.length - 1];
  if (!last) { const L = bef.filter(a => a.t === 'l'); return L.length ? { k: 'limp', v: L[0].p, cnt: L.length } : { k: 'first' } }
  const cal = bef.filter(a => a.p > last.p && a.t === 'c');
  if (ag.some(a => a.t === 'j')) { // против кого играем: самый большой стек из вошедших на всё, остальные — в others
    const C = ag.filter(a => a.t === 'j' || a === last), V = C.reduce((a, b) => q.stacks[b.p] > q.stacks[a.p] ? b : a), op = ag[0];
    return { k: 'jam', v: V.p, others: [...C.filter(a => a !== V), ...cal].map(a => a.p), opener: op.t === 'r' && !C.includes(op) ? op : null, first: op.p };
  }
  if (ag.length > 1) return { k: 'cold', v: last.p, o: ag[0].p, size: last.size, osize: ag[0].size };
  return { k: 'raise', v: last.p, size: last.size, cal: cal.map(a => a.p) };
};
const setOf = s => { const o = new Float32Array(169); for (const t of s.split(' ')) { for (let h = 0; h < 169; h++) if (hn(h) === t) o[h] = 1 } return o };
const J40 = 'AA KK QQ JJ TT 99 AKs AKo AQs AQo AJs KQs', J60 = 'AA KK QQ JJ TT AKs AKo AQs', J99 = 'AA KK QQ JJ AKs AKo';
function openJam(T, v, eff, bf) { const n = T.n, hu = n === 2, idx = 9 - n + v; if (eff < 15) return nash(T, v).p; if (eff <= 27) { const p = freq(look((hu ? 'Ho' : 'o') + idx, Math.min(eff, 25), T.an, bf), 2); if (mass(p) > .02) return p } return setOf(eff <= 40 ? J40 : eff <= 60 ? J60 : J99) }
function pre(q) {
  const T = table(q), { n, S, post, an } = T, h = q.hero, K = kindOf(q), hu = n === 2, idx = p => 9 - n + p, H = hu ? 'H' : '', me = pn(h, n), out = { kind: K, me, notes: [], facts: [], why: [] };
  const v = K.v, eff = v === undefined ? 0 : Math.min(S[h], S[v]), vn = v === undefined ? '' : pn(v, n), hand = q.hand ?? 0;
  const put = (m, kinds, ev) => { out.kinds = kinds; out.mix = m; if (ev) out.ev = ev; };
  const M = f => { const m = new Float32Array(676); for (let i = 0; i < 169; i++)f(i, m, i * 4); return m };
  const pressure = b => { out.bf = b; if (b > 1.08) out.notes.push(`Проигранная фишка сейчас дороже выигранной примерно в ${ru(b, 1)} раза: сказываются выплаты.`) };
  out.pot = an + post[n - 1] + post[n - 2];

  // кто сколько вложил к моему ходу (с блайндами); my — моё вложение, если я уже ставил
  const invest = my => { const a = post.slice(); let cur = 1, up = 0; q.acts.forEach((x, p) => { if (p === h) { if (my) { a[p] = Math.min(T.rest[p], my); cur = Math.max(cur, my) } return } if (!x || x.t === 'f') return; let z = cur; if (x.t === 'j' || x.t === '4j') z = T.rest[p]; else if (x.t === 'l') z = 1; else if (x.t === 'r') z = x.size || (up ? half(cur * 3) : osz(idx(p), S[p], hu)); else if (x.t === '4') z = x.size || cur * 2.2; if ('rj4'.includes(x.t[0])) up = 1; a[p] = Math.max(a[p], Math.min(T.rest[p], z)); cur = Math.max(cur, a[p]) }); return a };
  // колл на весь стек: сравнить шансы с ценой, цену считать по выплатам. C — [{p, rg}], первый — главный соперник
  const allin = (C, put) => {
    const vp = C[0].p, my = put[h]; put = put.slice(); for (const c of C) if (c.all) put[c.p] = T.rest[c.p]; const m = Math.min(T.rest[h], Math.max(...C.map(c => put[c.p]))), a = put.slice(); a[h] = Math.max(my, m);
    C.forEach((c, i) => c.rg = widen(c.rg, q.jamK || 1)); const range = C[0].rg, V = (f, st) => f(st)[h], fold = f => C.reduce((x, c) => x + V(f, T.settle(put, C.map(d => [d.p, d === c ? 2 : 1]))), 0) / C.length;
    const all = f => V(f, T.settle(a, [[h, 9], ...C.map(c => [c.p, 1])])), non = f => V(f, T.settle(a, [[h, 0], ...C.map(c => [c.p, 1])]));
    const Vf = fold(T.val), Vw = all(T.val), Vl = non(T.val), lf = fold(T.lin), lw = all(T.lin), ll = non(T.lin); let e = eqv(range), need = clamp((Vf - Vl) / Math.max(1e-9, Vw - Vl), 0, 1), chip = clamp((lf - ll) / Math.max(1e-9, lw - ll), 0, 1), ev = Float64Array.from(e, x => x * (Vw - Vl) + Vl - Vf);
    if (C.length > 1) { const Ls = C.map(c => combos(c.rg)), cv = new Map(), res = R => { const k = R.join(); let v = cv.get(k); if (v === undefined) cv.set(k, v = V(T.val, T.settle(a, [[h, R[0]], ...C.map((c, i) => [c.p, R[i + 1]])]))); return v };
      e = new Float64Array(169); for (let i = 0; i < 169; i++) { let v = 0, n = 0; seed = 5 + i; e[i] = mc(COMB[i][0], [], Ls, i === hand ? 12000 : 260, R => { v += res(R); n++ }) || 0; ev[i] = n ? v / n - Vf : -1 } need = clamp(e[hand] - ev[hand] / Math.max(1e-9, Vw - Vl), 0, 1); chip = need }
    out.kinds = ['f', 'c']; out.mix = M((i, x, k) => { const p = clamp(ev[i] / Math.max(1e-9, Vw - Vl) / .012 + .5, 0, 1); x[k] = 1 - p; x[k + 1] = p }); out.ev = ev; out.evU = 'pr';
    out.need = need; out.chip = chip; out.eq = e[hand]; out.range = range; out.rangeWho = pn(vp, n); out.size = m; out.stake = 1; out.cost = Math.max(0, m - my); out.pot = an + put.reduce((x, y) => x + Math.min(y, m), 0);
    out.facts.push(['Нужно', Math.round(need * 100) + '%'], ['Шансы', Math.round(e[hand] * 100) + '%'], [`Олл-ин ${pn(vp, n)}`, Math.round(mass(range) * 100) + '% рук']);
    out.why.push(`Колл стоит ${ru(out.cost)} ББ. Чтобы он окупался, нужно выигрывать от ${Math.round(need * 100)}% раз, у тебя около ${Math.round(e[hand] * 100)}%.`);
    if (need - chip > .015) out.why.push(`Без учёта выплат хватило бы ${Math.round(chip * 100)}%: остальное — цена вылета.`);
    if (h < n - 1 && C.length === 1 && vp < h) out.notes.push('За тобой ещё есть игроки. Если рука на границе, лучше пас.');
  };

  if (K.k === 'first') {
    if (h === n - 1) { out.free = 1; out.answer = 'Банк твой'; out.why.push('Все сбросили до большого блайнда. Если кто-то вошёл в игру, нажми на его место вверху и укажи действие.'); return out }
    const bh = S.slice(h + 1), m = bh.length, eff1 = bh.reduce((a, x) => a + Math.min(S[h], x), 0) / m, bf = bh.reduce((a, _, i) => a + T.bf(h, h + 1 + i), 0) / m; out.eff = eff1; pressure(bf);
    if (S[h] < 15 || eff1 < 15) {
      const r = nash(T, h); put(M((i, x, k) => { x[k] = 1 - r.p[i]; x[k + 2] = r.p[i] }), ['f', 'r', 'j', 'l'], r.ev); out.evU = 'pr'; out.size = S[h]; out.mode = 'nash';
      out.why.push(`Стек ${ru(eff1)} ББ: обычный рейз почти привязывает к банку, поэтому выбор простой — олл-ин или пас.`);
      out.facts.push(['Играем', Math.round(mass(r.p) * 100) + '% рук'], ['В банке', ru(out.pot) + ' ББ'], ['Колл от BB', Math.round(mass(r.call[r.call.length - 1].q) * 100) + '% рук']);
    } else {
      const t = look(H + 'o' + idx(h), eff1, an, bf); out.size = osz(idx(h), eff1, hu); put(t.m, ['f', 'r', 'j', 'l'], t.ev); out.evU = 'bb'; const pl = 1 - mass(freq(t, 0));
      out.facts.push(['Играем', Math.round(pl * 100) + '% рук'], ['В банке', ru(out.pot) + ' ББ'], ['Позади', m + '']);
      out.why.push(`С места ${me} при таком стеке в игру входит примерно ${Math.round(pl * 100)}% рук. ${m <= 3 ? 'Позади мало соперников, блайнды и анте часто можно забрать сразу.' : `Позади ещё ${m}: чем их больше, тем сильнее нужна рука.`}`);
      if (hand !== undefined && t.m[hand * 4 + 1] > .5 && eff1 < 60 && h < n - 1) { const e = Math.min(S[h], S[n - 1]); if (e >= 15) { const w = look(`${H}t${idx(h)}8`, e <= 27 ? Math.min(e, 25) : Math.max(e, 30), an, T.bf(h, n - 1)).m, k = hand * 4; const y = [0, 1, 2, 3].reduce((a, b) => w[k + b] > w[k + a] ? b : a, 0); out.next = `Если BB ответит ${e <= 27 ? 'олл-ином' : 'повторным рейзом'}: ${['пас', 'колл', 'ещё рейз', 'олл-ин'][y]}.` } }
    }
  } else if (K.k === 'jam') {
    const bf = T.bf(h, v); out.bf = bf; const big = p => Math.min(S[p], Math.max(...S.filter((_, i) => i > p)));
    const rangeOf = p => { const t = q.acts[p].t; if (p === K.first) return openJam(T, p, big(p), T.bf(p, h)); if (K.opener && t !== 'c') { const t3 = look(`r${idx(K.first)}${idx(p)}`, Math.min(S[p], S[K.first]), an, 1), x = freq(t3, 2, 3); return mass(x) < .02 ? setOf(J60) : x } return widen(openJam(T, K.first, big(K.first), 1), K.opener ? .35 : .6) };
    allin([v, ...K.others].map(p => ({ p, rg: rangeOf(p), all: q.acts[p].t !== 'c' })), invest());
    if (K.others.length) out.notes.push('Уже вложились двое или больше: шансы и побочные банки посчитаны против всех сразу, диапазоны соперников приблизительны.');
    else if (eff > 27 && !K.opener) out.notes.push('Олл-ин с таким глубоким стеком — редкость, его диапазон взят приблизительно. Можно уточнить: уже или шире.');
  } else if (K.k === 'raise') {
    const sz = K.size || osz(idx(v), eff, hu), bf = T.bf(h, v); out.eff = eff;
    if (eff < 15 || sz > .33 * eff) { // привязан к банку: отвечаем олл-ином, он почти всегда уравняет
      allin([{ p: v, rg: eff < 15 ? nash(T, v).p : openJam(T, v, eff, 1), all: 1 }], invest()); out.kinds = ['f', 'j']; const m = out.mix; out.mix = M((i, x, k) => { x[k] = m[k]; x[k + 1] = m[k + 1] });
      out.why.unshift(eff < 15 ? 'У одного из вас меньше 15 ББ: такой рейз почти равен олл-ину. Отвечай олл-ином или пасом.' : 'Он вложил больше трети стека: такой рейз почти равен олл-ину. Отвечай олл-ином или пасом.');
    } else {
      pressure(bf); const s0 = osz(idx(v), eff, hu), w = clamp((sz - s0) / Math.max(.3, 3 - s0), 0, 1), A = look(`${H}r${idx(v)}${idx(h)}`, eff, an, bf), B = look(`${H}b${idx(v)}${idx(h)}`, eff, an, bf), m = new Float32Array(676), ev = new Float32Array(169);
      for (let i = 0; i < 676; i++)m[i] = A.m[i] * (1 - w) + B.m[i] * w; for (let i = 0; i < 169; i++)ev[i] = A.ev[i] * (1 - w) + B.ev[i] * w;
      const nc = K.cal.length, x = Math.max(0, sz - 3.2), rg = freq(look(H + 'o' + idx(v), Math.max(15, eff), an, 1), 1), er = eqv(rg); if (x || nc) for (let i = 0; i < 169; i++) { const k = i * 4, H1 = hs(i), good = H1.p || H1.s && (H1.a === 0 || H1.b - H1.a <= 2 || H1.b <= 4); ev[i] -= x * clamp(1.1 - 2 * er[i], -.2, .35) * (1 + .3 * w); if (nc) { ev[i] += good ? .12 * nc + (h === n - 1 ? .1 : 0) : -.15 * nc; if (m[k + 2] + m[k + 3] > 0 && ev[i] < .9 * nc) { const mv = (m[k + 2] + m[k + 3]) * .7; m[k + 1] += mv; m[k + 2] *= .3; m[k + 3] *= .3 } } if (ev[i] < 0) { m[k] = 1; m[k + 1] = m[k + 2] = m[k + 3] = 0 } else if (nc && good && m[k] > .5) { m[k] = 0; m[k + 1] = 1 - m[k + 2] - m[k + 3] } }
      put(m, ['f', 'c', 'r', 'j'], ev); out.evU = 'bb'; out.size = half(sz * (tmul(idx(v), idx(h), eff, hu) + nc)); if (out.size > .42 * eff) { for (let k = 0; k < 676; k += 4) { m[k + 3] += m[k + 2]; m[k + 2] = 0 } }
      const pot = an + invest().reduce((a, x) => a + Math.min(x, T.rest[h]), 0), pay = Math.max(0, Math.min(sz, T.rest[h]) - post[h]), need = pay / (pot + pay), e = er[hand]; out.pot = pot; out.vr = rg; out.odds = { pay, pot, need, eq: e };
      out.facts.push(['Доплатить', ru(pay) + ' ББ'], ['В банке', ru(pot) + ' ББ'], ['Он открывает', Math.round(mass(rg) * 100) + '% рук']);
      out.why.push(`Доплатить ${ru(pay)} ББ в банк ${ru(pot)} ББ: в чистом виде окупается от ${Math.round(need * 100)}% побед. Против рук, с которыми открывается ${vn}, у тебя около ${Math.round(e * 100)}%.`);
      out.why.push(h === n - 1 ? (hu ? 'После флопа ты ходишь первым, поэтому часть шансов не реализуется.' : 'Блайнд уже вложен, поэтому защищаться можно широко, но без позиции часть шансов теряется.') : h === n - 2 ? 'С малого блайнда ты всю раздачу ходишь первым: чаще перебивай или сбрасывай, чем просто уравнивай.' : 'Позади ещё есть игроки, они могут перебить.');
      if (nc) out.notes.push('Рейз уже уравняли. Это поправка к таблице на лишних игроков, а не точный расчёт.'); if (x > 0) out.notes.push('Рейз крупнее обычного: играем строже.');
    }
  } else if (K.k === 're') {
    const sz = out.open = q.myOpen || osz(idx(h), eff, hu), bf = T.bf(h, v); out.eff = eff;
    if (K.jam || eff <= 27) { const t = look(`${H}r${idx(h)}${idx(v)}`, Math.max(15, eff), an, T.bf(v, h)); let rg = eff <= 45 ? freq(t, 3) : new Float32Array(169); if (mass(rg) < .015) rg = freq(t, 2, 3); if (eff > 45) rg = setOf(J60); allin([{ p: v, rg, all: 1 }], invest(sz)); out.bf = bf; if (!K.jam) { out.kinds = ['f', 'j']; out.why.unshift('При таком стеке его повторный рейз привязывает вас обоих к банку: отвечай олл-ином или пасом.') } }
    else { pressure(bf); const t = look(`${H}t${idx(h)}${idx(v)}`, Math.max(30, eff), an, bf), r3 = K.size || half(sz * tmul(idx(h), idx(v), eff, hu)); put(t.m, ['f', 'c', 'r', 'j']); out.size = half(r3 * 2.3); if (out.size > .42 * eff) for (let k = 0; k < 676; k += 4) { t.m[k + 3] += t.m[k + 2]; t.m[k + 2] = 0 }
      const rg = freq(look(`${H}r${idx(h)}${idx(v)}`, eff, an, 1), 2, 3), iv = invest(sz), pay = r3 - sz, e = eqv(rg)[hand]; iv[v] = r3; const pot = an + iv.reduce((a, b) => a + b, 0); out.pot = pot; out.vr = rg; out.odds = { pay, pot, need: pay / (pot + pay), eq: e };
      out.facts.push(['Доплатить', ru(pay) + ' ББ'], ['В банке', ru(pot) + ' ББ'], ['Его 3-бет', Math.round(mass(rg) * 100) + '% рук']); out.why.push(`${vn} перебил твой рейз (это называют 3-бет) примерно до ${ru(r3)} ББ. Доплатить ${ru(pay)} в банк ${ru(pot)}: окупается от ${Math.round(100 * pay / (pot + pay))}%. Против его рук у тебя около ${Math.round(e * 100)}%.`) }
  } else if (K.k === 'four') {
    const o = osz(idx(v), eff, hu), my = half(o * tmul(idx(v), idx(h), eff, hu)), bf = T.bf(h, v), opn = freq(look(H + 'o' + idx(v), Math.max(15, eff), an, 1), 1), t = look(`${H}t${idx(v)}${idx(h)}`, Math.max(30, eff), an, T.bf(v, h)); out.eff = eff; const rg = opn.map((x, i) => x * (eff >= 55 && !K.jam ? t.m[i * 4 + 2] : t.m[i * 4 + 3] || 0)); const rr = mass(rg) < .008 ? setOf(J99) : rg;
    if (K.jam || eff < 55) { allin([{ p: v, rg: rr, all: 1 }], invest(my)); out.bf = bf; if (!K.jam) out.kinds = ['f', 'j'] }
    else { pressure(bf); const f = look(`${H}f${idx(v)}${idx(h)}`, Math.max(60, eff), an, bf); put(f.m, ['f', 'c', 'j', 'j']); out.facts.push(['Его 4-бет', ru(mass(rr) * 100) + '% рук'], ['Шансы', Math.round(eqv(rr)[hand] * 100) + '%']); out.why.push(`${vn} перебил твой 3-бет. С этим он показывает очень сильные руки, у тебя против них около ${Math.round(eqv(rr)[hand] * 100)}%.`) }
  } else if (K.k === 'cold') {
    const e2 = Math.min(S[v], S[K.o]), t = look(`r${idx(K.o)}${idx(v)}`, Math.max(15, e2), an, 1), rg = freq(t, 2, 3), bf = T.bf(h, v), osize = K.osize || osz(idx(K.o), e2), r3 = K.size || half(osize * tmul(idx(K.o), idx(v), e2)); out.eff = eff;
    if (eff <= 35 || r3 > .33 * eff) { allin([{ p: v, rg, all: 1 }], invest()); out.kinds = ['f', 'j']; out.why.unshift('Перед тобой рейз и повторный рейз. С этим стеком просто уравнивать нельзя: олл-ин или пас.') }
    else { pressure(bf); const e = eqv(rg), x = (bf - 1) * .12; put(M((i, m, k) => { const H1 = hs(i); m[k + (e[i] >= .53 + x ? 2 : e[i] >= .45 + x && (H1.p && H1.a <= 5 || H1.a === 0 && H1.b <= 2) ? 1 : 0)] = 1 }), ['f', 'c', half(r3 * 2.2) > .42 * eff ? 'j' : 'r', 'j']); out.size = half(r3 * 2.2); out.facts.push(['Его 3-бет', Math.round(mass(rg) * 100) + '% рук'], ['Шансы', Math.round(e[hand] * 100) + '%']); out.why.push(`Перед тобой рейз и повторный рейз. Против диапазона ${vn} у тебя около ${Math.round(e[hand] * 100)}%, а первый игрок ещё может ответить.`) }
    out.notes.push('Рейз и повторный рейз до тебя — приближённое правило, а не полный расчёт.');
  } else { // лимп
    const deep = Math.max(...S.map((x, p) => p > h || p < h && q.acts[p] && q.acts[p].t === 'l' ? Math.min(x, S[h]) : 0)); out.eff = deep; const bb = h === n - 1;
    if (bb && v === n - 2 && eff >= 15) { const bf = T.bf(h, v); pressure(bf); const t = look(H + 'l', eff, an, bf); out.size = eff <= 25 ? 3 : 3.5; put(t.m, ['k', 'r', 'j', 'j']); out.why.push('Малый блайнд просто доплатил. Можно смотреть флоп бесплатно, сильные руки и часть слабых выгоднее повысить.') }
    else { const eff = deep, e = Math.max(15, eff), o = look('o' + (bb ? 2 : clamp(idx(h) - 2, 1, 5)), e, an, T.bf(h, v)).m, own = look('o' + Math.min(5, idx(h)), e, an, 1).m; out.size = 3 + K.cnt + (h >= n - 2 ? 1 : 0); const sh = eff < 13;
      put(M((i, m, k) => { const H1 = hs(i); if (o[k] < .5) m[k + (sh ? 2 : 1)] = 1; else if (bb) m[k] = 1; else m[k + ((H1.p || H1.s && (H1.a === 0 || H1.b - H1.a <= 2) || own[k] < .5) && eff >= 25 ? 3 : 0)] = 1 }), [bb ? 'k' : 'f', 'r', 'j', 'l']);
      out.why.push('Перед тобой вошли минимальной ставкой (лимп). Сильные руки повышаем крупнее обычного, удобные для флопа смотрим дёшево.'); out.notes.push('Ответ на лимп — простое правило, а не расчёт.') }
    out.facts.push(['В банке', ru(an + invest().reduce((a, b) => a + b, 0)) + ' ББ'], ['Вошли', K.cnt + '']);
  }
  out.eff = out.eff || eff; if (q.hand !== undefined) { out.why.unshift(handText(hand)); if (out.next) out.why.push(out.next) }
  return out;
}
const RN = ['туз', 'король', 'дама', 'валет', 'десятка', 'девятка', 'восьмёрка', 'семёрка', 'шестёрка', 'пятёрка', 'четвёрка', 'тройка', 'двойка'];
function handText(h) {
  const x = hs(h), g = x.b - x.a; if (x.p) return x.a <= 4 ? 'Крупная пара: сильна уже без флопа.' : x.a <= 7 ? 'Средняя пара: часто лучшая до флопа, но боится старших карт на столе.' : 'Мелкая пара: сет (третья такая же карта) приходит на флопе примерно 1 раз из 8.';
  let t = x.a === 0 ? 'Туз мешает соперникам собрать сильную руку.' : x.b <= 4 ? 'Две крупные карты: легко собрать старшую пару.' : `Старшая карта — ${RN[x.a]}.`;
  if (x.s) t += ` Одна масть добавляет шанс на флеш${g <= 2 ? ', близкие карты — на стрит' : ''}.`; else if (x.b > 4 && g > 2) t += ' Вторая карта слабая и другой масти: рука часто попадает во вторую по силе.'; return t;
}

// ---------- старшинство рук: карта = ранг(0 = 2 … 12 = A)*4 + масть
const top = m => 31 - Math.clz32(m), pc = m => { let c = 0; while (m) { m &= m - 1; c++ } return c }, keep = (m, k) => { let c = pc(m); while (c-- > k) m &= m - 1; return m };
const ST = new Uint8Array(8192), PC = new Uint8Array(8192); for (let i = 0; i < 8192; i++) { PC[i] = pc(i); const m = (i << 1) | (i >> 12 & 1); for (let k = 13; k >= 4; k--) if ((m >> (k - 4) & 31) === 31) { ST[i] = k; break } }
const C24 = 16777216, sm = new Int32Array(4);
function ev7(c, len = c.length) {
  sm[0] = sm[1] = sm[2] = sm[3] = 0; let n1 = 0, n2 = 0, n3 = 0, n4 = 0; for (let i = 0; i < len; i++) { const r = 1 << (c[i] >> 2); sm[c[i] & 3] |= r; n4 |= n3 & r; n3 |= n2 & r; n2 |= n1 & r; n1 |= r }
  let fl = 0; for (let i = 0; i < 4; i++) if (PC[sm[i]] > 4) fl = sm[i]; if (fl && ST[fl]) return 8 * C24 + ST[fl];
  if (n4) { const q = top(n4); return 7 * C24 + (q << 13) + keep(n1 & ~(1 << q), 1) } if (n3) { const t = top(n3), r = n2 & ~(1 << t); if (r) return 6 * C24 + (t << 4) + top(r) }
  if (fl) return 5 * C24 + keep(fl, 5); if (ST[n1]) return 4 * C24 + ST[n1]; if (n3) { const t = top(n3); return 3 * C24 + (t << 13) + keep(n1 & ~(1 << t), 2) }
  if (n2) { if (n2 & (n2 - 1)) { const p = keep(n2, 2), a = top(p), b = top(p & ~(1 << a)); return 2 * C24 + (a << 17) + (b << 13) + keep(n1 & ~p, 1) } return C24 + (top(n2) << 13) + keep(n1 & ~n2, 3) } return keep(n1, 5);
}
let seed = 7; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
const combos = (p, dead) => { const L = []; for (let h = 0; h < 169; h++) if (p[h] > 1e-4) for (const c of COMB[h]) if (!dead || !dead.has(c[0]) && !dead.has(c[1])) L.push([c[0], c[1], p[h]]); return L };
// шансы против нескольких диапазонов розыгрышем
function mc(hero, bd, Ls, it, cb) {
  const cum = Ls.map(L => { let t = 0; return L.map(x => t += x[2]) }), use = new Uint8Array(52), a = [...bd, 0, 0, 0, 0, 0, 0, 0], nb = bd.length; let w = 0, n = 0, g = 0; if (Ls.some(L => !L.length)) return null;
  while (n < it && g++ < it * 8) {
    use.fill(0); use[hero[0]] = use[hero[1]] = 1; for (const c of bd) use[c] = 1; let bad = 0; const vs = [];
    for (let k = 0; k < Ls.length; k++) { const c = cum[k], u = rnd() * c[c.length - 1]; let l = 0, r = c.length - 1; while (l < r) { const m = l + r >> 1; c[m] > u ? r = m : l = m + 1 } const v = Ls[k][l]; if (use[v[0]] || use[v[1]]) { bad = 1; break } use[v[0]] = use[v[1]] = 1; vs.push(v) } if (bad) continue;
    for (let i = nb; i < 5;) { const c = rnd() * 52 | 0; if (!use[c]) { use[c] = 1; a[i++] = c } } a[5] = hero[0]; a[6] = hero[1]; const me = ev7(a, 7); if (cb) { const R = [me]; for (const v of vs) { a[5] = v[0]; a[6] = v[1]; R.push(ev7(a, 7)) } const o = [...new Set(R)].sort((x, y) => x - y); cb(R.map(x => o.indexOf(x))) } let win = 1, tie = 1; for (const v of vs) { a[5] = v[0]; a[6] = v[1]; const e = ev7(a, 7); if (e > me) { win = 0; break } if (e === me) tie++ } w += win / tie; n++
  } return n ? w / n : null;
}

// ---------- после флопа: диапазоны, с которыми вы дошли до флопа
// line: {type:'open'|'3bet'|'limp', agg:'me'|'he', v}
function reach(q, line) {
  const T = table(q), n = T.n, h = q.hero, v = line.v, hu = n === 2, H = hu ? 'H' : '', idx = p => 9 - n + p, eff = Math.min(T.rest[h], T.rest[v]), e = Math.max(15, eff), an = T.an, all = new Float32Array(169).fill(1);
  const a = line.agg === 'me' ? h : v, b = a === h ? v : h; let A, B, sz, post; const o = osz(idx(a), e, hu); let ag = a, cl = b;
  const mult = (x, y) => x.map((w, i) => w * y[i]);
  if (line.type === 'limp') { sz = 1; const wide = freq(look('o6', 40, 1, 1), 1); A = widen(wide, 1.15); B = b === n - 1 ? all.slice() : A.slice() }
  else if (line.type === 'open') { sz = line.size || o; A = freq(look(H + 'o' + idx(a), e, an, 1), 1); B = a < b ? freq(look(`${H}r${idx(a)}${idx(b)}`, e, an, 1), 1) : freq(look('r' + (hu ? '78' : '56'), e, an, 1), 1); if (mass(B) < .03) B = widen(freq(look('o4', e, an, 1), 1), .6) }
  else { // 3-бет: сделал a, открывался b
    const o3 = osz(idx(b), e, hu); if (b < a) { sz = line.size || half(o3 * tmul(idx(b), idx(a), e, hu)); A = freq(look(`${H}r${idx(b)}${idx(a)}`, e, an, 1), 2, 3); const op = freq(look(H + 'o' + idx(b), e, an, 1), 1); B = mult(op, freq(look(`${H}t${idx(b)}${idx(a)}`, Math.max(30, e), an, 1), 1)) } else { sz = line.size || half(o3 * 3); A = setOf(J40); B = widen(A, 1.6) }
    if (mass(A) < .015) A = setOf(J40); if (mass(B) < .015) B = widen(setOf(J40), 1.4)
  }
  sz = Math.min(sz, eff); const put = T.post.slice(); put[a] = put[b] = sz; const pot = T.an + put.reduce((x, y) => x + y, 0), ord = p => hu ? 1 - p : p >= n - 2 ? p - (n - 2) : p + 2;
  return { me: a === h ? A : B, he: a === h ? B : A, pot, stack: Math.max(0, eff - sz), ip: ord(h) > ord(v), bf: T.bf(h, v), size: sz };
}

// ---------- солвер после флопа: текущий круг ставок полностью, следующий — упрощённо, дальше вскрытие
const CAT = ['Старшая карта', 'Пара', 'Две пары', 'Сет или тройка', 'Стрит', 'Флеш', 'Фулл-хаус', 'Каре', 'Стрит-флеш'];
function build(pot, stack, path, deep) {
  // узел: {p игрок, acts:[{k,to}], ch:[], inv:[,]}; path — фактические действия круга [{k:'x'|'b'|'c', to}]
  const leaves = [];
  const mk = (p, inv, last, raises, checked, path) => {
    const P = pot + inv[0] + inv[1], me = inv[p], op = inv[1 - p], n = { p, inv, acts: [], ch: [], on: path }, add = (k, to) => n.acts.push({ k, to }), rest = stack - op;
    if (op > me) { add('f', 0); add('c', op); if (rest > 1e-6) { if (raises < 1 || path && path.length) { const r = op + .7 * (pot + 2 * op), to = Math.max(2 * op - me, r); if (to < .62 * stack) add('b', to); else add('b', stack) } if (raises >= 1 && rest < 3 * (pot + 2 * op) && !n.acts.some(a => a.to === stack)) add('b', stack) } }
    else { add('x', op); if (stack - me > 1e-6) { for (const f of deep ? [.33, .75] : [.66]) { const to = f * P; if (to < .67 * stack) add('b', to); else { add('b', stack); break } } if (deep && stack < 1.6 * P && !n.acts.some(a => a.to === stack)) add('b', stack) } }
    if (path && path.length) { const a = path[0], bet = a.k === 'b'; let i = -1; if (bet) { const to = Math.min(a.to, stack); n.acts.forEach((x, k) => { if (x.k === 'b' && (i < 0 || Math.abs(x.to - to) < Math.abs(n.acts[i].to - to))) i = k }); if (i < 0) { n.acts.push({ k: 'b', to }); i = n.acts.length - 1 } n.acts[i].to = to } else i = n.acts.findIndex(x => x.k === a.k); n.pi = i; }
    n.acts.forEach((a, i) => {
      const nx = path && path.length && i === n.pi ? path.slice(1) : null, iv = inv.slice(); let c;
      if (a.k === 'f') c = { end: 'f', win: 1 - p, inv: iv };
      else if (a.k === 'x') c = checked ? leaf(iv) : mk(1 - p, iv, p, raises, 1, nx);
      else if (a.k === 'c') { iv[p] = Math.min(op, stack); c = leaf(iv) }
      else { iv[p] = a.to; c = mk(1 - p, iv, p, raises + (op > me ? 1 : 0), 1, nx) }
      n.ch.push(c)
    }); return n;
  };
  const leaf = inv => { const l = { end: 's', inv }; leaves.push(l); return l };
  // первым ходит игрок 0 (без позиции); чек первого не закрывает круг
  const root = (() => { const r = mk(0, [0, 0], -1, 0, 0, path); return r })();
  return { root, leaves };
}
function solver({ board, r, pot, stack, bf, path, iters, onProgress }) {
  // r[p] = [[c1,c2,w]…], p: 0 без позиции, 1 в позиции
  const nb = board.length, H = r.map(L => L.length), c1 = r.map(L => Uint8Array.from(L, x => x[0])), c2 = r.map(L => Uint8Array.from(L, x => x[1])), w0 = r.map(L => { let t = 0; for (const x of L) t += x[2]; return Float32Array.from(L, x => x[2] / t) });
  const id = r.map(L => { const m = new Int16Array(2704).fill(-1); L.forEach((x, i) => m[x[0] * 52 + x[1]] = i); return m }), same = [0, 1].map(p => Int16Array.from(r[p], x => id[1 - p][x[0] * 52 + x[1]]));
  const deck = []; for (let c = 0; c < 52; c++) if (!board.includes(c)) deck.push(c);
  const L = x => x * (1 + (bf - 1) * x / Math.max(stack, 1e-6)), eps = .04, card = new Float64Array(52);
  const pay = (t, inv, w) => w === 1 ? pot + inv[1 - t] : w === 0 ? -L(inv[t]) : pot / 2;
  const prep = (n, d) => { const h = Math.max(H[0], H[1]); if (n.end) { n.val = new Float32Array(h); return } n.st = n.acts.map(() => new Float32Array(H[n.p])); n.rc = n.acts.map(() => new Float32Array(H[n.p])); n.val = new Float32Array(h); if (d) { n.R = n.acts.map(() => new Float32Array(H[n.p])); n.A = n.acts.map(() => new Float32Array(H[n.p])); n.E = n.acts.map(() => new Float64Array(H[n.p])); n.Z = new Float64Array(H[n.p]) } else n.R = {}; n.ch.forEach(c => prep(c, d)) };
  const tr = build(pot, stack, path, 1); prep(tr.root, 1);
  if (nb < 5) for (const l of tr.leaves) if (stack - l.inv[0] > .02 * pot) { const P = pot + 2 * l.inv[0], s = build(P, stack - l.inv[0], null, 0); prep(s.root, 0); const shift = (n) => { n.inv = [n.inv[0] + l.inv[0], n.inv[1] + l.inv[1]]; if (!n.end) n.ch.forEach(shift) }; shift(s.root); l.sub = s.root; l.rr = [new Float32Array(H[0]), new Float32Array(H[1])] }
  // порядок силы на полной доске
  const cache = new Map(), bt = [...board, 0, 0, 0, 0]; const order = (x, y) => { const k = x < y ? x * 52 + y : y * 52 + x; let o = cache.get(k); if (o) return o; const nn = nb + (x >= 0 ? 1 : 0) + (y >= 0 ? 1 : 0), a = [...board]; if (x >= 0) a.push(x); if (y >= 0) a.push(y); a.push(0, 0); o = [0, 1].map(p => { const s = new Int32Array(H[p]), ix = []; for (let i = 0; i < H[p]; i++) { const u = c1[p][i], v = c2[p][i]; if (u === x || u === y || v === x || v === y) continue; a[nn] = u; a[nn + 1] = v; s[i] = ev7(a, nn + 2); ix.push(i) } ix.sort((i, j) => s[i] - s[j]); return { s, ix: Uint16Array.from(ix) } }); cache.set(k, o); return o };
  let O, facAll, facSub, x1 = -1;
  function foldV(n, t, ro) { const o = 1 - t, v = n.val, a = pay(t, n.inv, n.win === t ? 1 : 0), C1 = c1[o], C2 = c2[o]; card.fill(0); let s = 0; for (let i = 0; i < H[o]; i++) { const x = ro[i]; if (x) { s += x; card[C1[i]] += x; card[C2[i]] += x } } const D1 = c1[t], D2 = c2[t], S = same[t]; for (let i = 0; i < H[t]; i++) { const e = S[i]; v[i] = a * (s - card[D1[i]] - card[D2[i]] + (e >= 0 ? ro[e] : 0)) } return v }
  function showV(n, t, ro, fac) {
    const o = 1 - t, v = n.val, W = pay(t, n.inv, 1) * fac, Ls = pay(t, n.inv, 0) * fac, Tn = pay(t, n.inv, 2) * fac, a = O[t], b = O[o], ai = a.ix, bi = b.ix, as = a.s, bs = b.s, C1 = c1[o], C2 = c2[o], D1 = c1[t], D2 = c2[t], S = same[t], la = ai.length, lb = bi.length; v.fill(0);
    card.fill(0); let s = 0; for (let i = 0; i < lb; i++) { const h = bi[i], x = ro[h]; s += x; card[C1[h]] += x; card[C2[h]] += x } for (let i = 0; i < la; i++) { const h = ai[i], e = S[h]; v[h] = Tn * (s - card[D1[h]] - card[D2[h]] + (e >= 0 ? ro[e] : 0)) }
    card.fill(0); s = 0; let k = 0; for (let i = 0; i < la; i++) { const h = ai[i], z = as[h]; while (k < lb && bs[bi[k]] < z) { const g = bi[k++], x = ro[g]; s += x; card[C1[g]] += x; card[C2[g]] += x } v[h] += (W - Tn) * (s - card[D1[h]] - card[D2[h]]) }
    card.fill(0); s = 0; k = lb - 1; for (let i = la - 1; i >= 0; i--) { const h = ai[i], z = as[h]; while (k >= 0 && bs[bi[k]] > z) { const g = bi[k--], x = ro[g]; s += x; card[C1[g]] += x; card[C2[g]] += x } v[h] += (Ls - Tn) * (s - card[D1[h]] - card[D2[h]]) } return v;
  }
  let it = 0;
  function walk(n, t, rt, ro, sub) {
    if (n.end === 'f') return foldV(n, t, ro);
    if (n.end) {
      if (sub || !n.sub) return showV(n, t, ro, sub ? facSub : facAll);
      // выходит следующая карта x1
      const o = 1 - t, a = n.rr[o], b = n.rr[t]; for (let i = 0; i < H[o]; i++)a[i] = c1[o][i] === x1 || c2[o][i] === x1 ? 0 : ro[i]; for (let i = 0; i < H[t]; i++)b[i] = c1[t][i] === x1 || c2[t][i] === x1 ? 0 : rt[i];
      const v = walk(n.sub, t, b, a, 1), f = (52 - nb) / (48 - nb), u = n.val; for (let i = 0; i < H[t]; i++)u[i] = b[i] || rt[i] && c1[t][i] !== x1 && c2[t][i] !== x1 ? v[i] * f : (c1[t][i] === x1 || c2[t][i] === x1 ? 0 : v[i] * f); return u;
    }
    const p = n.p, A = n.acts.length, h = H[p], st = n.st; let R = n.R; if (sub) { R = n.R[x1]; if (!R) R = n.R[x1] = n.acts.map(() => new Float32Array(h)) }
    for (let i = 0; i < h; i++) { let s = 0; for (let a = 0; a < A; a++) if (R[a][i] > 0) s += R[a][i]; for (let a = 0; a < A; a++)st[a][i] = s > 0 ? (R[a][i] > 0 ? R[a][i] / s : 0) : 1 / A }
    if (!sub && n.pi !== undefined) for (let a = 0; a < A; a++)for (let i = 0; i < h; i++)st[a][i] = st[a][i] * (1 - eps) + (a === n.pi ? eps : 0);
    const val = n.val;
    if (p !== t) { val.fill(0); for (let a = 0; a < A; a++) { const q = n.rc[a], s = st[a]; for (let i = 0; i < h; i++)q[i] = ro[i] * s[i]; const v = walk(n.ch[a], t, rt, q, sub); for (let i = 0; i < H[t]; i++)val[i] += v[i] } return val }
    const vs = []; for (let a = 0; a < A; a++) { const q = n.rc[a], s = st[a]; for (let i = 0; i < h; i++)q[i] = rt[i] * s[i]; vs.push(walk(n.ch[a], t, q, ro, sub)) }
    for (let i = 0; i < h; i++) { let v = 0; for (let a = 0; a < A; a++)v += st[a][i] * vs[a][i]; val[i] = v }
    const d = sub ? .98 : it / (it + 1); for (let a = 0; a < A; a++) { const r = R[a], v = vs[a]; for (let i = 0; i < h; i++)r[i] = r[i] * d + v[i] - val[i] }
    if (!sub) { const w = it; for (let a = 0; a < A; a++) { const S = n.A[a], s = st[a], E = n.E[a], v = vs[a]; for (let i = 0; i < h; i++) { S[i] += w * (rt[i] + 1e-7) * s[i]; E[i] += w * v[i] } } if (n.focus) { const o = 1 - t; card.fill(0); let s = 0; for (let i = 0; i < H[o]; i++) { s += ro[i]; card[c1[o][i]] += ro[i]; card[c2[o][i]] += ro[i] } for (let i = 0; i < h; i++) { const e = same[t][i]; n.Z[i] += w * (s - card[c1[t][i]] - card[c2[t][i]] + (e >= 0 ? ro[e] : 0)) } } }
    return val;
  }
  // узел решения героя — в конце path
  let node = tr.root; for (const _ of path) { if (node.end) break; node = node.ch[node.pi] } if (!node.end) node.focus = 1;
  seed = 17; const need = 5 - nb, D = deck.length; let bag = [];
  for (it = 1; it <= iters; it++) {
    if (need === 0) { O = order(-1, -1); facAll = facSub = 1 }
    else { if (!bag.length) { bag = deck.slice(); for (let i = bag.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0;[bag[i], bag[j]] = [bag[j], bag[i]] } } x1 = bag.pop(); if (need === 1) { O = order(x1, -1); facAll = D / (D - 4); facSub = 1 } else { let y; do y = deck[rnd() * D | 0]; while (y === x1); O = order(x1, y); facSub = (D - 1) / (D - 5); facAll = D / (D - 4) * facSub } }
    walk(tr.root, 0, w0[0], w0[1], 0); walk(tr.root, 1, w0[1], w0[0], 0);
  }
  const avg = (n, a, i) => { let s = 0; for (const x of n.A) s += x[i]; return s ? n.A[a][i] / s : 1 / n.acts.length };
  // с какими весами оба дошли до конца path
  const w = [Float32Array.from(r[0], x => x[2]), Float32Array.from(r[1], x => x[2])], v = w.map(x => x.slice()); { let n = tr.root; for (const _ of path) { if (n.end) break; for (let i = 0; i < H[n.p]; i++){ const f = avg(n, n.pi, i); w[n.p][i] *= .05 + .95 * f; v[n.p][i] *= f } n = n.ch[n.pi] } }
  return { node, avg, w, v, r, tr }; // w — с запасом 5% на неожиданную игру (для следующих улиц), v — ровно те веса, по которым посчитана выгода
}
const ITER = { 3: 1100, 4: 1100, 5: 500 };
const toCombos = (p, bd) => combos(p, new Set(bd));
// path из записи круга: my / his — вложено на этой улице, done — круг закрыт
function pathOf(ip, my, his, done) { const p = [], b = to => p.push({ k: 'b', to }), x = () => p.push({ k: 'x' }), c = () => p.push({ k: 'c' }), first = done && done.by ? done.by : null;
  if (done) { if (!done.by) { x(); x() } else { const oop = done.by === 'me' ? !ip : ip; if (!oop) x(); b(done.bet); if (done.raise) b(done.raise); c() } return p }
  if (ip) { if (my > 0) { x(); b(my); if (his > my) b(his) } else if (his > 0) b(his); else x() } else { if (my > 0) { b(my); if (his > my) b(his) } else if (his > 0) { x(); b(his) } } return p }
const pc2 = new Map();
function post(q) {
  // q: {hero:[c,c], board:[…], me, he (диапазоны 169), pot, stack, ip, bf, opp, my, his, hist:[{n, pot, stack, done}]}
  q = { ...q, his: Math.min(q.his, q.stack), my: Math.min(q.my, q.stack) }; const hero = q.hero.slice().sort((a, b) => b - a), bd = q.board, nb = bd.length, dead = new Set([...hero, ...bd]); let rm = toCombos(q.me, bd), rh = toCombos(q.he, bd);
  const norm = L => L.map(x => x[0] > x[1] ? x : [x[1], x[0], x[2]]); rm = norm(rm); rh = norm(rh);
  const bf = q.bf || 1, wm = q.ip ? 1 : 0, sig = [q.me, q.he].map(p => Array.from(p, x => x * 200 | 0).join()).join(';');
  // прошлые круги сужают диапазоны
  if (q.opp === 1) for (const s of q.hist || []) {
    const b = bd.slice(0, s.n), key = JSON.stringify([b, s, q.hist.slice(0, q.hist.indexOf(s)), q.ip, bf, sig, hero, q.hi]); let c = pc2.get(key);
    if (!c) { const live = L => L.filter(x => !b.includes(x[0]) && !b.includes(x[1])); const A = live(norm(rm)), B = live(norm(rh)), R0 = wm ? [B, A] : [A, B]; if (!A.length || !B.length) break; const z = solver({ board: b, r: R0, pot: s.pot, stack: s.stack, bf, path: pathOf(q.ip, 0, 0, s.done), iters: q.hi || ITER[s.n] * .5 | 0 }); c = [0, 1].map(p => { const mx = Math.max(...z.w[p]); return R0[p].map((x, i) => [x[0], x[1], z.w[p][i] / mx]).filter(x => x[2] > .004) }); if (pc2.size > 20) pc2.clear(); pc2.set(key, c) }
    rm = c[wm]; rh = c[1 - wm]; }
  const out = { cat: ev7([...hero, ...bd]) / C24 | 0, bcat: ev7(bd) / C24 | 0, draw: draws(hero, bd) }; out.name = CAT[out.cat];
  const toCall = Math.max(0, q.his - q.my), pot = q.pot; out.toCall = Math.min(toCall, q.stack - q.my); out.potNow = pot + q.my + q.his; out.need = toCall ? out.toCall / (out.potNow + out.toCall) : 0;
  if (!rm.some(x => x[0] === hero[0] && x[1] === hero[1])) rm.push([hero[0], hero[1], .02]);
  let rng = rh;
  if (q.opp === 1 && q.stack > 0) {
    const r = wm ? [rh, rm] : [rm, rh], z = solver({ board: bd, r, pot, stack: q.stack, bf, path: pathOf(q.ip, q.my, q.his), iters: q.iters || ITER[nb] }), n = z.node, i = rm.findIndex(x => x[0] === hero[0] && x[1] === hero[1]);
    rng = rh.map((x, k) => [x[0], x[1], z.v[1 - wm][k]]);
    if (!n.end && n.p === wm) { const base = L0(q.my, bf, q.stack); out.acts = n.acts.map((a, k) => ({ k: a.k, to: a.to, all: a.to >= q.stack - 1e-6 && a.k !== 'x' && a.k !== 'f', f: z.avg(n, k, i), ev: n.Z[i] ? n.E[k][i] / n.Z[i] + base : 0, pct: a.k === 'b' ? (a.to - q.his) / (out.potNow + toCall) : 0 })); if (q.deep) deepen(out, { z, n, wm, rm, rng, hero, bd, dead }) }
  }
  const live = rng.filter(x => !dead.has(x[0]) && !dead.has(x[1]) && x[2] > 1e-5); seed = 11; out.eq = mc(hero, bd, Array(q.opp).fill(live), 9000);
  // из чего состоит его диапазон
  const g = [0, 0, 0, 0]; let t = 0, ahead = 0; const my = ev7([...hero, ...bd]); for (const x of live) { const c = [x[0], x[1]]; t += x[2]; if (ev7([...c, ...bd]) > my) ahead += x[2]; g[group(c, bd, out.bcat)] += x[2] } out.comp = g.map(x => t ? x / t : 0); out.ahead = t ? ahead / t : 0; out.hw = t / 1326;
  if (out.eq === null) { out.err = 'Диапазон соперника пуст: выбери «Шире».'; return out }
  if (!out.acts) out.acts = rule(out, q); return out;
}
// к какой группе относится рука: 0 сильная, 1 пара, 2 дро, 3 слабая
const group = (c, bd, bcat) => { const k = ev7([...c, ...bd]) / C24 | 0; return k >= 2 && k > bcat && !(k === 2 && bcat === 1) ? 0 : k > bcat ? 1 : bd.length < 5 && draws(c, bd).outs >= 8 ? 2 : 3 }; // на спаренной доске «две пары» — это просто моя пара
// для тренажёра: как играет весь мой диапазон и что соперник делает в ответ на каждую ставку
function deepen(out, { z, n, wm, rm, rng, hero, bd, dead }) {
  const A = n.acts, F = A.map(() => 0), cls = [0, 1, 2, 3].map(() => ({ s: 0, f: A.map(() => 0) })), W = z.v[wm]; let t = 0;
  rm.forEach((x, i) => { const w = W[i], g = cls[group([x[0], x[1]], bd, out.bcat)]; t += w; g.s += w; A.forEach((_, k) => { const f = w * z.avg(n, k, i); F[k] += f; g.f[k] += f }) });
  const live = rng.map((x, i) => [x[0], x[1], x[2], i]).filter(x => !dead.has(x[0]) && !dead.has(x[1]) && x[2] > 1e-5);
  out.resp = A.map((a, k) => { const c = n.ch[k]; if (a.k !== 'b' || c.end || !live.length) return null; let s = 0, f = 0; const go = []; for (const [x, y, w, i] of live) { const p = z.avg(c, 0, i); s += w; f += w * p; if (w * (1 - p) > 1e-5) go.push([x, y, w * (1 - p)]) } return { fold: s ? f / s : 0, eq: go.length ? mc(hero, bd, [go], 4000) : null } });
  if (live.length) { let u = Math.random() * live.reduce((a, x) => a + x[2], 0); const x = live.find(x => (u -= x[2]) <= 0) || live[0]; out.sample = [x[0], x[1]] } // карты соперника, если играть раздачу дальше
  let e = 0, m = 0; const P = []; let q = 0; rm.forEach((x, i) => P.push(q += W[i])); for (let i = 0; i < 160; i++) { const u = (i + .5) / 160 * q, j = P.findIndex(v => v >= u), x = rm[j], L = rng.filter(y => y[2] > 1e-5 && y[0] !== x[0] && y[0] !== x[1] && y[1] !== x[0] && y[1] !== x[1]); if (!L.length) continue; const v = mc([x[0], x[1]], bd, [L], 60); if (v !== null) { e += v; m++ } }
  out.mine = { f: F.map(x => t ? x / t : 0), cls: cls.map(g => ({ s: t ? g.s / t : 0, f: g.f.map(x => g.s ? x / g.s : 0) })), eq: m ? e / m : .5 };
}
const L0 = (x, bf, s) => x * (1 + (bf - 1) * x / Math.max(s, 1e-6));
// несколько соперников: шансы против цены
function rule(o, q) { const e = o.eq, n = o.need * (1 + ((q.bf || 1) - 1) * .5), g = [0, .6, .48, .4, .35][q.opp] || .35, one = (k, f, x) => ({ k, f, ...x }), pot = o.potNow; o.rule = 1;
  if (o.toCall > 0) { if (q.his >= q.stack - 1e-6) return [one(e > n + .01 ? 'c' : 'f', 1)]; if (e >= g + .12 && o.cat > 0) return [one('b', .8, { to: Math.min(q.stack, q.his * 3), pct: .7, all: q.his * 3 >= q.stack }), one('c', .2)]; return [one(e > n + .03 || o.draw.outs >= 9 && e > n - .06 ? 'c' : 'f', 1)] }
  if (q.stack - q.my <= 1e-6) return [one('x', 1)]; if (e >= g && o.cat > 0) return [one('b', 1, { to: Math.min(q.stack, pot * .6), pct: .6 })]; return [one('x', 1)] }
function draws(he, bd) {
  const all = [...he, ...bd], cat = ev7(all) / C24 | 0, t = [], outs = new Set(); if (cat >= 4 || bd.length > 4) return { t, outs: 0 };
  for (let s = 0; s < 4; s++) if (all.filter(c => (c & 3) === s).length === 4 && he.some(c => (c & 3) === s)) { t.push('флеш-дро'); for (let r = 0; r < 13; r++) if (!all.includes(r * 4 + s)) outs.add(r * 4 + s) }
  let rs = 0; const m = c => c.reduce((a, x) => a | 1 << (x >> 2), 0), ma = m(all), mb = m(bd); for (let r = 0; r < 13; r++) { const q = ST[ma | 1 << r]; if (q && q !== ST[mb | 1 << r]) { rs++; for (let s = 0; s < 4; s++) if (!all.includes(r * 4 + s)) outs.add(r * 4 + s) } } if (rs > 1) t.push('двустороннее стрит-дро'); else if (rs) t.push('стрит-дро «в дырку»'); return { t, outs: outs.size };
}
// сводка по выплатам для экрана турнира
function press(q) { const T = table({ ...q, icm: 1 }), b = T.S.map((_, i) => i === q.hero ? null : T.bf(q.hero, i)); return { my: T.v0[q.hero], v: T.v0, bf: b } }
root.Engine = { init, pre, post, reach, press, icm, nash, table, widen, mass, hs, hn, hi, pn, osz, ev7, eqv, Q, N, look, freq, mc, combos, draws, solver, kindOf, ru, CW, COMB, setOf, R, CAT };
if (typeof module !== 'undefined') module.exports = root.Engine;
})(typeof self !== 'undefined' ? self : globalThis);

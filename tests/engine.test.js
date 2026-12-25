// Независимая проверка расчётного ядра. Запуск: node tests/engine.test.js [раздел]
// Разделы идут параллельно в отдельных потоках. Код выхода 1, если что-то не сошлось.
'use strict';
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const DOCS = path.join(__dirname, '..', 'docs');
const SECTIONS = ['cards', 'nash', 'icm', 'short', 'price', 'pre0', 'pre1', 'river', 'post', 'hist', 'coach'];

if (isMainThread) {
  const list = process.argv[2] ? [process.argv[2]] : SECTIONS.slice(), t0 = Date.now(); let bad = 0, ok = 0, live = 0;
  const next = () => {
    if (!list.length) { if (!live) { console.log(`\nпрошло ${ok}, упало ${bad}, ${((Date.now() - t0) / 1000).toFixed(1)} с`); process.exitCode = bad ? 1 : 0 } return }
    const s = list.shift(), out = []; live++;
    const w = new Worker(__filename, { workerData: s });
    w.on('message', m => { m.err ? bad++ : ok++; out.push(`${m.err ? 'ОШИБКА' : 'ok    '} [${s}] ${m.name} (${m.ms} мс)${m.err ? '\n         ' + m.err.replace(/\n/g, '\n         ') : ''}`) });
    w.on('error', e => { bad++; out.push(`ОШИБКА [${s}] поток упал: ${e.stack}`) });
    w.on('exit', () => { live--; console.log(out.join('\n')); next() });
  };
  for (let i = 0; i < 4; i++) next();
} else run(workerData);

function run(section) {
  const E = require(path.join(DOCS, 'engine.js')), b = fs.readFileSync(path.join(DOCS, 'eq.bin'));
  E.init(JSON.parse(fs.readFileSync(path.join(DOCS, 'data.json'))), b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const test = (name, f) => { const t = Date.now(); let err = null; try { f() } catch (e) { err = String(e.code === 'ERR_ASSERTION' ? e.message : e.stack).slice(0, 1200) } parentPort.postMessage({ name, err, ms: Date.now() - t }) };
  let sd = 12345; const R = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296 }, ri = n => R() * n | 0, pick = a => a[ri(a.length)];
  const HN = Array.from({ length: 169 }, (_, i) => E.hn(i)), H = s => { const i = HN.indexOf(s); assert(i >= 0, s); return i };
  const cards = s => s ? s.split(' ').map(x => '23456789TJQKA'.indexOf(x[0]) * 4 + 'shdc'.indexOf(x[1])) : [];
  const pays = [30, 20, 14, 10, 8, 6, 5, 4, 3], sum = a => a.reduce((x, y) => x + y, 0), near = (a, b, e, m = '') => assert(Math.abs(a - b) <= e, `${m}: получилось ${a}, должно быть ${b} ±${e}`);
  const base = { sb: .5, anteType: 'none', ante: 0, icm: false, left: 9, avg: 20, pays, oppIcm: false };
  if (section === 'coach') {
    const C = require(path.join(DOCS, 'coach.js')), bad = /NaN|undefined|null|Infinity|\[object/, flat = x => JSON.stringify(x, (k, v) => v === null ? undefined : v);
    for (const t of ['open', 'push', 'def', 're', 'jam', 'icm']) test('разбор: ' + t, () => { for (let i = 0; i < 25; i++) {
      const d = C.dealPre(t, i / 25), q = d.q, r = E.pre(q), x = C.pre(q, r), h = q.hand, L = C.mix(r, h), top = L[0][0], P = top !== 'f'; assert(!bad.test(flat(x)), flat(x)); assert(x.key.length > 30); near(sum(L.map(z => z[1])), 1, .05, 'частоты');
      const g = C.gradePre(q, r, h, top); assert.equal(g.lvl, 3); const f = C.gradePre(q, r, h, 'f'); if (P && f.cost !== null) assert(f.cost >= 0 && f.cost < q.stacks[q.hero], 'цена паса ' + f.cost);
      if (r.stake && Math.abs(r.eq - r.need) > .03) assert.equal(P, r.eq > r.need, 'ответ против цены'); if (x.vs && x.vs.g) near(sum(x.vs.g.map(z => z.s)), 1, 1e-6, 'состав рук');
      for (const w of x.what) assert.equal(w.diff, w.k !== top) } });
    test('цена ББ без выплат равна доле фишек', () => { const q = { ...base, n: 3, stacks: [10, 20, 30], hero: 0, acts: [null, null, null] }; near(C.unit(q), 100 / 60, 1e-9) });
    test('олл-ин: разбор сходится с выгодой движка', () => { const q = { ...base, n: 2, anteType: 'bb', ante: 1, stacks: [10, 10], hero: 0, acts: [null, null] }; for (const n of ['A5o', 'K9s', '87s', '55', '72o']) { const h = H(n), r = E.pre({ ...q, hand: h }), s = C.shove(q, h);
      // пас оставляет 9,5; все пасуют — 10 + блайнд 1 + анте 1; колл — на кону по 9: выигрыш 20, проигрыш 1
      near(s.fold * 12 + (1 - s.fold) * (s.eq * 20 + (1 - s.eq) * 1) - 9.5, C.gain(q, r, h), .03, n) } });
    test('после флопа: в повышавшего без позиции не ставят, цена ответа не отрицательна', () => { let n = 0; for (let i = 0; i < 400; i++) { const d = C.dealPost(.5); if (!d) continue; const a = d.a, L = E.reach({ ...a.q, acts: [] }, a.line), back = L.ip ? 'me' : 'he'; let lead = a.line.agg; for (const x of a.hist) { if (x.by) { assert(x.by === lead || x.by === back, 'ставка без позиции'); lead = x.by } else lead = null } if (a.his && L.ip) assert.notEqual(lead, 'me', 'ставка в меня без позиции'); assert(!a.board.some(c => a.hero.includes(c)) && new Set(a.board).size === a.board.length); n++ } assert(n > 380);
      const r = { potNow: 10, acts: [{ k: 'x', f: .9, ev: 5 }, { k: 'b', to: 3, f: .1, ev: 4.95 }, { k: 'b', to: 10, f: 0, ev: 2 }] }; assert.deepEqual([0, 1, 2].map(i => C.gradePost(r, i).lvl), [3, 3, 0]); near(C.gradePost(r, 2).cost, 3, 1e-9) });
    test('ривер: шансы против ставки сходятся с выгодой колла', () => { const q = { ...base, n: 6, anteType: 'bb', ante: 1, stacks: [40, 40, 40, 40, 40, 40], hero: 5, acts: [] }, L = E.reach(q, { type: 'open', agg: 'he', v: 3 });
      for (const [h, b, bet] of [['9s 8h', 'Ts 9d 4c 2h Kd', .5], ['5d 4d', '5s Jd 7s Ts Jc', 1], ['Ah 7c', 'Qh 7d 2s 3c Jd', .33], ['Kc Qh', 'Kh 9c 4c 3c Qs', .75]]) { const his = L.pot * bet, r = E.post({ hero: cards(h).sort((x, y) => y - x), board: cards(b), me: L.me, he: L.he, pot: L.pot, stack: L.stack, ip: L.ip, bf: 1, opp: 1, my: 0, his, hist: [], iters: 500 }), c = r.acts.find(x => x.k === 'c'); near(r.eq * (r.potNow + r.toCall) - r.toCall, c.ev, .03 * (r.potNow + r.toCall), h + ' на ' + b) } });
    test('раздача целиком: банк, карты и порядок ходов', () => { const how = {}; let n = 0, streets = 0; for (let i = 0; i < 26; i++) { const d = C.dealFull(.3), r = E.pre(d.q); assert(C.canPlay(d.q, r)); let st = C.begin(d.q, d.c, C.mix(r, d.q.hand)[0][0]), z = C.play(st, null, 12), g = 0; const P0 = C.lineOf(st), all = P0.pot + 2 * P0.stack;
      while (!z.end) { assert(g++ < 16, 'раздача не кончается'); st = z.st; const L = C.lineOf(st); assert.equal(st.turn, 'me'); if (st.his) assert(st.his > st.my); assert(L.stack > 0 && st.my <= L.stack + 1e-6 && st.his <= L.stack + 1e-6, 'ставка больше стека'); near(L.pot + 2 * L.stack, all, 1e-6, 'фишки'); assert(!bad.test(JSON.stringify(C.history(C.spotOf(st)))));
        const x = R(), call = st.his > st.my, a = call ? x < .15 ? { k: 'f' } : x < .8 || st.my || st.his >= L.stack - .1 ? { k: 'c' } : { k: 'b', to: Math.min(L.stack, st.his * 3) } : x < .5 ? { k: 'x' } : { k: 'b', to: x > .93 ? L.stack : Math.min(L.stack, L.pot * .6) }; z = C.play(st, a, 12) }
      const e = z.end, cs = [...z.st.c, ...z.st.v, ...e.board]; assert.equal(new Set(cs).size, cs.length, 'карта повторилась'); assert(e.pot <= all + 1e-6 && e.pot >= P0.pot - 1e-6, 'банк ' + e.pot); if (e.how === 'show') assert.equal(e.board.length, 5); const H = C.history(C.spotOf(z.st), e).rows; near(H[H.length - 1].pot, e.pot, 1e-6, 'история'); assert.equal(H.length, e.streets - 1); how[e.how] = (how[e.how] || 0) + 1; streets += H.length } assert(how.show && how.fold + (how.hefold || 0), JSON.stringify(how)) });
    test('граница и запись диапазона', () => { const m = new Float32Array(676), on = ['AA', 'KK', 'AKs', 'AQs', 'A5s', 'A4s', 'AKo']; for (let h = 0; h < 169; h++) m[h * 4 + (on.includes(HN[h]) ? 1 : 0)] = 1; const r = { kinds: ['f', 'c'], mix: m }; assert.equal(C.notation(r), 'KK+, AQs+, A5s–A4s, AKo'); assert.match(C.border(r, H('AJs')), /играют AQs\+ и A5s–A4s.*не хватает одной ступени/); assert.match(C.border(r, H('QQ')), /играют KK\+/) });
    return;
  }
  const acts = (n, o = {}) => Array.from({ length: n }, (_, i) => o[i] || null), eqs = (n, s) => Array(n).fill(s);
  const Pre = q => E.pre({ ...base, ...q, n: q.stacks.length, acts: acts(q.stacks.length, q.acts), hand: H(q.hand || 'AA') });
  const mix = (r, hand) => Object.fromEntries(r.kinds.map((k, i) => [k + (r.kinds.indexOf(k) < i ? '2' : ''), r.mix[H(hand) * 4 + i]]));

  // ---------- карты и ICM
  function rank5(c) { // простой оценщик пяти карт: [категория, старшинство…]
    const r = c.map(x => (x >> 2) + 2).sort((a, b) => b - a), cnt = {}; r.forEach(x => cnt[x] = (cnt[x] || 0) + 1);
    const g = Object.entries(cnt).map(([v, k]) => [k, +v]).sort((a, b) => b[0] - a[0] || b[1] - a[1]), v = g.map(x => x[1]), k = g.map(x => x[0]).join('');
    const fl = c.every(x => (x & 3) === (c[0] & 3)); let st = 0; if (k === '11111') { if (r[0] - r[4] === 4) st = r[0]; else if (r.join() === '14,5,4,3,2') st = 5 }
    return st && fl ? [8, st] : k === '41' ? [7, ...v] : k === '32' ? [6, ...v] : fl ? [5, ...r] : st ? [4, st] : k === '311' ? [3, ...v] : k === '221' ? [2, ...v] : k === '2111' ? [1, ...v] : [0, ...r];
  }
  function cmp(a, b) { for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return Math.sign((a[i] || 0) - (b[i] || 0)); return 0 }
  function best(c) { let m = null; const go = (i, p) => { if (p.length === 5) { const r = rank5(p); if (!m || cmp(r, m) > 0) m = r; return } if (i < c.length) { go(i + 1, [...p, c[i]]); go(i + 1, p) } }; go(0, []); return m }
  function deal(n) { const s = new Set(); while (s.size < n) s.add(ri(52)); return [...s] }
  function exactIcm(st, P) { const o = st.map(() => 0), go = (al, k, p) => { if (!al.length || k >= P.length) return; const t = sum(al.map(i => st[i])); for (const i of al) { const q = p * st[i] / t; o[i] += q * P[k]; go(al.filter(x => x !== i), k + 1, q) } }; go(st.map((_, i) => i), 0, 1); return o }
  function sCards() {
    test('ev7 против простого оценщика, случайные 5–7 карт', () => {
      for (let i = 0; i < 24000; i++) {
        const n = 5 + i % 3, d = deal(n + 2), bd = d.slice(4, n + 2), x = [d[0], d[1], ...bd], y = [d[2], d[3], ...bd], a = best(x), b = best(y), p = E.ev7(x), q = E.ev7(y);
        assert.strictEqual(p / 16777216 | 0, a[0], 'категория ' + x); assert.strictEqual(Math.sign(p - q), cmp(a, b), `сравнение ${x} / ${y}`)
      }
    });
    test('ev7: колесо, две тройки, кикеры, ничьи', () => {
      const e = s => E.ev7(cards(s)), gt = (a, b) => assert(e(a) > e(b), a + ' > ' + b), eq = (a, b) => assert.strictEqual(e(a), e(b), a + ' = ' + b), cat = s => e(s) / 16777216 | 0;
      assert.strictEqual(cat('As 2h 3d 4c 5s Kd Kh'), 4); gt('2s 3h 4d 5c 6s Kd Kh', 'As 2h 3d 4c 5s Kd Kh'); assert.strictEqual(cat('As 2s 3s 4s 5s Kd Kh'), 8); assert.notStrictEqual(cat('Qs Kh Ad 2c 3s 7d 8h'), 4);
      assert.strictEqual(cat('As Ah Ad Ks Kh Kd 2c'), 6); eq('As Ah Ad Ks Kh Kd 2c', 'As Ah Ad Ks Kh 3d 2c'); gt('Ks Kh Kd Qs Qh 2d 2c', 'Ks Kh Kd Js Jh 2d 2c');
      gt('As Kh Ad 9c 7s 3d 2h', 'As Qh Ad 9c 7s 3d 2h'); eq('As Kh Ad Qc 9s 3d 2h', 'As Kh Ad Qc 9s 4d 2h'); eq('As Ah Ks Kh Qs Qh 2d', 'As Ah Ks Kh Qs Jh 2d'); gt('7s 7h 7d 7c As 2d 2h', '7s 7h 7d 7c Ks Kd Kh')
    });
    test('таблица шансов: известные пары рук и свой розыгрыш', () => {
      const q = (a, b) => { const p = new Float32Array(169); p[H(b)] = 1; return E.eqv(p)[H(a)] };
      near(q('AA', 'KK'), .82, .01, 'AA-KK'); near(q('AKs', 'QQ'), .46, .012, 'AKs-QQ'); near(q('AKo', '22'), .47, .015, 'AKo-22');
      for (const [a, b] of [['72o', 'AKs'], ['T9s', 'A5o'], ['K2o', 'QJs'], ['88', 'AJo']]) { let w = 0, n = 0; while (n < 30000) { const x = pick(E.COMB[H(a)]), y = pick(E.COMB[H(b)]); if (x.some(c => y.includes(c))) continue; const u = new Set([...x, ...y]), bd = []; while (bd.length < 5) { const c = ri(52); if (!u.has(c)) { u.add(c); bd.push(c) } } const s = E.ev7([...x, ...bd]) - E.ev7([...y, ...bd]); w += s > 0 ? 1 : s < 0 ? 0 : .5; n++ } near(q(a, b), w / n, .015, a + '-' + b) }
    });
    test('icm: точная рекурсия Мальмута — Харвилла, 2–6 игроков', () => {
      for (let i = 0; i < 400; i++) { const n = 2 + i % 5, st = Array.from({ length: n }, () => Math.exp(R() * Math.log(300))), P = pick([[50, 30, 20], [100], [65, 35], pays, [40, 30, 20, 10]]), a = E.icm(st, 0, 0, P), x = exactIcm(st, P); a.forEach((v, j) => near(v, x[j], .02, `стеки ${st.map(z => z.toFixed(1))}, выплаты ${P}`)); near(sum(a), sum(P.slice(0, n)), .03, 'сумма') }
    });
    test('icm: крошечный стек и игроки вне стола — нет NaN и занижения', () => { const bad = []; for (const cnt of [1, 2, 4]) for (const s of [.05, .1, .3, .5, 1, 2]) for (const P of [[50, 30, 20], pays]) { const st = [s, 12, 9, 51, 18], a = E.icm(st, cnt, 20, P)[0], x = exactIcm([...st, ...eqs(cnt, 20)], P)[0]; if (!(Math.abs(a - x) < .02)) bad.push(`стек ${s}, ещё ${cnt} по 20, призов ${P.length}: ${a.toFixed(3)} вместо ${x.toFixed(3)}`) } assert(!bad.length, bad.join('; ')) });
    test('icm: cnt>0 и нулевой стек', () => {
      for (let i = 0; i < 40; i++) { const st = Array.from({ length: 2 + i % 3 }, () => 1 + R() * 60), cnt = 1 + i % 3, av = 5 + R() * 30, a = E.icm(st, cnt, av, [50, 30, 20]), x = exactIcm([...st, ...eqs(cnt, av)], [50, 30, 20]); a.forEach((v, j) => near(v, x[j], .02, `стеки ${st}, ещё ${cnt} по ${av}`)) }
      const z = E.icm([10, 20, 0], 0, 0, [50, 30, 20]); near(z[2], 20, 1e-6, 'вылетевший третий'); near(sum(z), 100, .03, 'сумма'); near(E.icm([10, 0, 5], 2, 10, [50, 30, 20])[1], 0, 1e-9, 'вне призов'); near(sum(E.icm([10, 0, 0], 0, 0, [50, 30, 20])), 100, 1e-6, 'двое вылетели')
    });
  }

  // ---------- пуш-фолд: своя оценка в фишках
  function matrix() {
    const Q = [], N = []; for (let j = 0; j < 169; j++) { const p = new Float32Array(169); p[j] = 1; const e = E.eqv(p); for (let i = 0; i < 169; i++) (Q[i] ??= [])[j] = e[i] }
    for (let i = 0; i < 169; i++) { N[i] = []; for (let j = 0; j < 169; j++) { let c = 0; for (const x of E.COMB[i]) for (const y of E.COMB[j]) if (!x.includes(y[0]) && !x.includes(y[1])) c++; N[i][j] = c / E.COMB[i].length } } return { Q, N }
  }
  const setup = q => { const n = q.stacks.length, an = q.stacks.map((s, i) => Math.min(s, q.anteType === 'each' ? q.ante : q.anteType === 'bb' && i === n - 1 ? q.ante : 0)), rest = q.stacks.map((s, i) => s - an[i]), po = rest.map((s, i) => Math.min(s, i === n - 1 ? 1 : i === n - 2 ? q.sb : 0)); return { n, an, rest, po } };
  function gains(q, M) { // выигрыш от лучшего отклонения для каждого места, в модели ядра: колл закрывает раздачу на долю своего размера
    const { n, an, rest, po } = setup(q), T = E.table({ ...q, n }), A = sum(an), P = sum(po), out = []; let W = rest.map((x, k) => x - po[k] + (k === n - 1 ? A + P : 0));
    for (let i = n - 2; i >= 0; i--) {
      const z = E.nash(T, i), J = []; for (let j = i + 1; j < n; j++) { const m = Math.min(rest[i], rest[j]), dead = A + P - po[i] - po[j]; J.push({ j, m, dead, q: z.call.find(c => c.j === j).q }) }
      const steal = rest[i] - po[i] + A + P, N2 = W.map(() => 0); let g = 0;
      for (let h = 0; h < 169; h++) {
        const w = E.CW[h] / 1326; const V = rest.map((x, k) => k === i ? steal : x - po[k]), acc = V.slice(), mm = Math.max(...J.map(x => x.m)); let s = 1, v = steal;
        for (const x of J) { let F = 0, G = 0; for (let c = 0; c < 169; c++) { const u = M.N[h][c] * x.q[c] / 1225; F += u; G += u * M.Q[h][c] } const wi = rest[i] + x.m + x.dead, li = rest[i] - x.m; v += s * (G * (wi - steal) + (F - G) * (li - steal)); for (let k = 0; k < n; k++)acc[k] += s * (k === i ? G * wi + (F - G) * li : k === x.j ? G * (rest[k] - x.m) + (F - G) * (rest[k] + x.m + x.dead) : F * V[k]) - s * F * V[k]; s *= 1 - F * x.m / mm }
        const d = v - W[i], p = z.p[h]; g += w * (Math.max(d, 0) - p * d); for (let k = 0; k < n; k++)N2[k] += w * (p * acc[k] + (1 - p) * W[k])
      }
      out.push([`пуш с места ${i}`, g]);
      for (const x of J) { let gc = 0; for (let c = 0; c < 169; c++) { let a = 0, e = 0; for (let h = 0; h < 169; h++) { const u = M.N[c][h] * z.p[h] / 1225; a += u; e += u * M.Q[c][h] } const d = e * (rest[x.j] + x.m + x.dead) + (a - e) * (rest[x.j] - x.m) - a * (rest[x.j] - po[x.j]); gc += E.CW[c] / 1326 * (Math.max(d, 0) - x.q[c] * d) } out.push([`колл места ${x.j} против ${i}`, gc]) }
      W = N2;
    } return out;
  }
  function sNash() {
    const M = matrix(), hu = (s, o = {}) => { const z = E.nash(E.table({ ...base, ...o, n: 2, stacks: [s, s] }), 0); return [E.mass(z.p), E.mass(z.call[0].q)] };
    test('один на один 10 ББ: опубликованные 58% / 37%; анте расширяет', () => { const a = hu(10), b = hu(10, { anteType: 'bb', ante: 1 }), c = hu(10, { anteType: 'each', ante: .1 }); near(a[0], .583, .02, 'пуш SB'); near(a[1], .374, .02, 'колл BB'); assert(b[0] > a[0] && b[1] > a[1] && c[0] > a[0] && c[1] > a[1]) });
    const chk = (cnt, nf, lo) => { for (let i = 0; i < cnt; i++) { const n = nf(i), at = ['none', 'bb', 'each'][i % 3], q = { ...base, stacks: Array.from({ length: n }, () => +(lo + R() * (18 - lo)).toFixed(1)), anteType: at, ante: at === 'bb' ? 1 : .125 }; for (const [w, g] of gains(q, M)) assert(g < .03, `${w}: отклонение приносит ${g.toFixed(3)} ББ, стеки ${q.stacks}, анте ${at}`) } };
    test('двое, случайные стеки: нет отклонения больше 0,03 ББ', () => chk(30, () => 2, 1.1)); test('3–9 игроков, случайные стеки: нет отклонения больше 0,03 ББ', () => chk(14, i => 3 + i % 7, 2.2));
    test('стек меньше блайнда и меньше анте: нет исключений и NaN', () => { for (const at of ['none', 'bb', 'each']) for (const s of [[.3, 10, 10], [10, .3, 10], [10, 10, .3], [.1, 10], [10, .1], [10, 1], [.05, .05, .05], [1, 1.5, 2]]) for (const icm of [false, true]) { const z = E.nash(E.table({ ...base, n: s.length, stacks: s, anteType: at, ante: at === 'each' ? .2 : 1, icm, left: s.length, oppIcm: icm }), 0); assert([...z.p, ...z.ev, ...z.W].every(Number.isFinite), `${at} ${s}`); assert([...z.p].every(x => x >= 0 && x <= 1.0001)); near(sum(z.W), icm ? sum(pays.slice(0, s.length)) : 100, .1, `сумма долей ${at} ${s}`) } });
  }

  // ---------- очень короткий стек позади
  // Независимый розыгрыш: олл-ин с места 0, каждый позади уравнивает своим диапазоном независимо, с побочными банками.
  function pots(put, live, score, ante) { const o = put.map(() => 0); let prev = 0; for (const l of [...new Set(put.filter(x => x > 0))].sort((a, b) => a - b)) { const p = (prev ? 0 : ante) + sum(put.map(x => Math.max(0, Math.min(x, l) - prev))), el = put.map((x, i) => i).filter(i => live[i] && put[i] >= l - 1e-9); if (el.length) { const m = Math.max(...el.map(i => score[i])), w = el.filter(i => score[i] === m); for (const i of w) o[i] += p / w.length } prev = l } return o }
  function pushEV(q, hand, ranges, it) {
    const { n, an, rest, po } = setup(q); let t = 0;
    for (let k = 0; k < it; k++) { const d = deal(2 * n + 5), hc = pick(E.COMB[H(hand)]); const used = new Set(hc), L = d.filter(c => !used.has(c)); while (L.length < 2 * (n - 1) + 5) { const c = ri(52); if (!used.has(c) && !L.includes(c)) L.push(c) } const bd = L.slice(0, 5), put = po.slice(), live = put.map(() => false), sc = put.map(() => 0); live[0] = true; put[0] = rest[0]; sc[0] = E.ev7([...hc, ...bd]);
      for (let j = 1; j < n; j++) { const c = [L[5 + 2 * (j - 1)], L[6 + 2 * (j - 1)]], a = 12 - (c[0] >> 2), b2 = 12 - (c[1] >> 2), h = E.hi(a, b2, a !== b2 && (c[0] & 3) === (c[1] & 3)); if (R() < ranges[j][h]) { live[j] = true; put[j] = Math.min(rest[0], rest[j]); sc[j] = E.ev7([...c, ...bd]) } }
      const mx = Math.max(...put.slice(1)); put[0] = Math.min(put[0], mx); t += pots(put, live, sc, sum(an))[0] - put[0] } return t / it;
  }
  function sShort() {
    for (const [st, x, ante] of [[eqs(4, 10), 1, 0], [eqs(9, 14), 2, 1]]) test(`за олл-ином есть стек ${x} ББ: он не делает прибыльным олл-ин с любыми картами (${st.length} игроков по ${st[0]} ББ, анте ${ante})`, () => {
      const n = st.length, b1 = { ...base, anteType: 'bb', ante }, eq = { ...b1, stacks: st }, s = st.slice(); s[1] = x; const q = { ...b1, stacks: s }, ref = E.nash(E.table({ ...eq, n }), 0), z = E.nash(E.table({ ...q, n }), 0), all = new Float32Array(169).fill(1), rg = st.map((_, j) => j === 1 ? all : j ? ref.call.find(c => c.j === j).q : null);
      const ev = pushEV(q, '72o', rg, 40000); assert(z.p[H('72o')] < .5, `ядро: 72o олл-ин ${(z.p[H('72o')] * 100).toFixed(0)}%, всего ${(E.mass(z.p) * 100).toFixed(0)}% рук (при равных стеках ${(E.mass(ref.p) * 100).toFixed(0)}%). Розыгрыш с побочными банками: 72o приносит ${ev.toFixed(2)} ББ`) });
    test('стек 0,3 ББ выигрывает от каждого не больше 0,3 ББ (побочный банк)', () => { const q = { ...base, stacks: [.3, 10, 10] }, z = E.nash(E.table({ ...q, n: 3 }), 0), ev = z.ev[H('AA')] * 20.3 / 100; assert(ev <= .6, `выгода олл-ина с AA ${ev.toFixed(2)} ББ, а максимум возможного выигрыша 0,60 ББ`) });
  }

  // ---------- цена колла
  function sPrice() {
    const need = q => Pre(q).need;
    test('цена колла: чистые шансы банка, разные стеки и анте', () => {
      for (let i = 0; i < 300; i++) { const n = 2 + ri(8), h = 1 + ri(n - 1), v = ri(h), at = pick(['none', 'bb', 'each']), q = { ...base, stacks: Array.from({ length: n }, () => +(2.5 + R() * 60).toFixed(1)), hero: h, acts: { [v]: { t: 'j' } }, anteType: at, ante: at === 'bb' ? 1 : .125 }, { an, rest, po } = setup(q), m = Math.min(rest[h], rest[v]), pot = sum(an) + sum(po) - po[h] - po[v] + 2 * m, pay = m - po[h], r = Pre(q); near(r.need, pay / pot, 1e-6, `стеки ${q.stacks}, герой ${h}, олл-ин ${v}, анте ${at}`); near(r.cost, pay, 1e-6, 'доплата') }
    });
    test('выплаты повышают цену; покрывающий платит меньше', () => {
      for (const s of [8, 15, 30]) { const q = { stacks: eqs(5, s), hero: 4, acts: { 3: { t: 'j' } } }; near(need(q), (s - 1) / (2 * s), 1e-6, 'равные стеки'); assert(need({ ...q, icm: true, left: 5 }) > need(q) + .02) }
      const a = Pre({ icm: true, left: 5, stacks: [20, 20, 20, 20, 40], hero: 4, acts: { 3: { t: 'j' } } }), b = Pre({ icm: true, left: 5, stacks: [20, 20, 20, 40, 20], hero: 4, acts: { 3: { t: 'j' } } }); assert(a.need > a.chip && b.need > b.chip); assert(a.need - a.chip < b.need - b.chip, `${a.need} ${b.need}`) });
    test('два олл-ина, последний короче: колл стоит по большей ставке', () => { const r = Pre({ stacks: [30, 30, 10, 30, 30, 30, 30, 30, 30], hero: 6, acts: { 0: { t: 'j' }, 2: { t: 'j' } }, hand: 'TT' }); near(r.cost, 30, .01, 'олл-ины 30 и 10 ББ, у героя 30, доплата') });
    test('рейз при стеке < 15 ББ: деньги уравнявших входят в банк', () => { const q = { stacks: eqs(9, 12), hero: 8 }, a = need({ ...q, acts: { 4: { t: 'r', size: 2 }, 5: { t: 'c' }, 6: { t: 'c' } } }); near(a, 11 / 28.5, .005, 'рейз 2 ББ и два колла, нужно') });
    test('рейз, колл, олл-ин: деньги уравнявшего входят в банк', () => near(need({ stacks: eqs(9, 20), hero: 8, acts: { 2: { t: 'r', size: 2 }, 4: { t: 'c' }, 6: { t: 'j' } } }), 19 / 44.5, .005, 'нужно'));
    test('лимперы перед рейзом входят в банк', () => near(Pre({ stacks: eqs(9, 40), hero: 8, acts: { 0: { t: 'l' }, 1: { t: 'l' }, 4: { t: 'r', size: 4 } } }).pot, 7.5, .01, 'два лимпа и рейз 4 ББ, банк'));
    test('рейз больше стека героя: лишнее возвращается', () => near(Pre({ stacks: [...eqs(8, 40), 16], hero: 8, acts: { 4: { t: 'r', size: 20 } } }).pot, 17.5, .01, 'у героя 16 ББ, рейз 20, банк'));
    test('олл-ин короче рейза открывшего: лишнее не достаётся герою', () => near(need({ stacks: [20, 20, 20, 1.5], hero: 3, acts: { 0: { t: 'r', size: 2.2 }, 1: { t: 'j' } } }), .5 / (1.5 * 3 + .5), .005, 'у героя на BB 1,5 ББ, рейз 2,2 и олл-ин, нужно'));
  }

  function sIcm() {
    test('пуш-фолд с выплатами: нет NaN, AA не пас', () => { const bad = []; for (let i = 0; i < 150; i++) { const n = 3 + i % 7, at = i % 2 ? 'bb' : 'each', s = Array.from({ length: n }, () => +(1.5 + R() * 25).toFixed(1)), left = n + 1 + i % 2, z = E.nash(E.table({ ...base, n, stacks: s, anteType: at, ante: at === 'bb' ? 1 : .125, icm: true, left }), 0); if (![...z.p, ...z.ev, ...z.W].every(Number.isFinite) || !(z.p[0] > .98)) bad.push(`стеки ${s}, анте ${at}, осталось ${left}: AA олл-ин ${z.p[0].toFixed(3)}`) } assert(!bad.length, `${bad.length} из 150, пример: ${bad[0]}`) });
  }

  // ---------- до флопа
  function sPre(seed) {
    if (seed === 1) {
      test('AA не пас против рейза любого размера', () => { const bad = []; for (const st of [16, 25, 40, 60, 100]) for (const s of [2, 3, 5, 8, 12, 15, 20, 30, 40, 60]) if (s <= st) { const m = mix(Pre({ stacks: eqs(9, st), hero: 8, acts: { 4: { t: 'r', size: s } } }), 'AA'); if (m.f > .02) bad.push(`стек ${st}, рейз ${s}: пас ${m.f.toFixed(2)}`) } assert(!bad.length, bad.join('; ')) });
      test('размер повторного рейза не больше стека', () => { const r = Pre({ stacks: eqs(9, 40), hero: 6, acts: { 0: { t: 'r', size: 3 }, 2: { t: 'r', size: 20 } } }); assert(mix(r, 'AA').r < .02 || r.size <= 40, `стек 40 ББ, рейз 3 и рейз 20: совет «рейз» до ${r.size} ББ`) });
      test('лимп от короткого стека не превращает 100 ББ в олл-ин', () => { const r = Pre({ stacks: [5, ...eqs(8, 100)], hero: 6, acts: { 0: { t: 'l' }, 1: { t: 'l' } } }); assert(mix(r, 'A9s').j < .5, 'лимперы 5 и 100 ББ, у героя и остальных 100 ББ: A9s — олл-ин на 100 ББ') });
      test('ранние места, равные стеки: AA в игре, 72o пас, K не хуже Q', () => { for (const st of [8, 12, 15, 20, 30, 50, 100, 200]) for (const at of ['none', 'bb', 'each']) for (const h of [0, 1, 2]) { const r = Pre({ stacks: eqs(9, st), hero: h, anteType: at, ante: at === 'bb' ? 1 : .125 }), w = `стек ${st}, место ${h}, анте ${at}`; assert(mix(r, 'AA').f < .02, 'AA ' + w); assert(mix(r, '72o').f > .98, '72o ' + w); for (const s of ['s', 'o']) for (const y of 'JT98765432') assert(mix(r, 'K' + y + s).f <= mix(r, 'Q' + y + s).f + .15 || r.evU === 'bb' && r.ev[H('K' + y + s)] > r.ev[H('Q' + y + s)] - .06, `K${y}${s} хуже Q${y}${s}: ${w}`) } });
    }
    test('перебор случайных ситуаций: исключения, NaN, тексты, частоты, размеры, AA', () => {
      sd = seed * 7919; const bad = {}, add = (k, q) => (bad[k] ??= []).push(q);
      for (let i = 0; i < 1500; i++) {
        const n = 2 + ri(8), hero = ri(n), st = Array.from({ length: n }, () => +Math.exp(R() * Math.log(200)).toFixed(1)), ac = {}, at = pick(['none', 'bb', 'each']); for (let j = 0; j < n; j++) if (j !== hero && R() < .35) { const t = pick(j < hero ? ['f', 'l', 'c', 'r', 'r', 'j', '4', '4j'] : ['f', 'r', 'j', 'c']); ac[j] = { t }; if (t === 'r' && R() < .5) ac[j].size = Math.min(st[j], pick([2, 2.5, 3, 5, 8])) }
        const q = { stacks: st, hero, acts: ac, hand: HN[ri(169)], anteType: at, ante: at === 'bb' ? 1 : .125, icm: R() < .3, left: n + pick([0, 1, 20]), oppIcm: R() < .5 }; let r; try { r = Pre(q) } catch (e) { add('исключение ' + e.message, q); continue } if (r.free) continue; const k = r.kind.k;
        if (/NaN|undefined|Infinity|null/.test([...r.facts.flat(), ...r.why, ...r.notes, r.next || ''].map(String).join(' '))) add('текст ' + k, q);
        for (let g = 0; g < 169; g++) { const m = [...r.mix.slice(g * 4, g * 4 + 4)]; if (!(Math.abs(sum(m) - 1) < .02) || !m.every(x => x > -1e-3)) { add('частоты ' + k, q); break } } if (r.ev && ![...r.ev].every(Number.isFinite)) add('выгода NaN ' + k, q);
        const ir = r.kinds.indexOf('r'); if (ir >= 0 && r.size > st[hero] + 1e-6 && HN.some((_, g) => r.mix[g * 4 + ir] > .02)) add('размер больше стека ' + k, q); if (r.kinds[0] === 'f' && r.mix[0] > .02 && !(q.icm && r.need > .6)) add('AA пас ' + k, q);
      } assert(!Object.keys(bad).length, Object.entries(bad).map(([k, v]) => `${k}: ${v.length} раз, пример ${JSON.stringify(v[0])}`).join('\n'));
    });
    if (seed === 2) test('reach: ставка, анте и остаток не больше стека', () => { for (const [at, an] of [['none', 0], ['bb', 1], ['each', .5]]) { const q = { ...base, n: 9, stacks: eqs(9, 40), hero: 6, acts: acts(9), anteType: at, ante: an }, r = E.reach(q, { type: 'open', agg: 'me', v: 8 }); assert(r.stack <= 40 - an - r.size + 1e-6, `анте ${at} ${an}: стек BB 40, рейз ${r.size}, осталось ${r.stack}, а должно ${40 - an - r.size}`) } });
  }

  // ---------- после флопа
  const okPost = (r, q, w) => { assert(!r.err, w + r.err); assert(r.eq >= 0 && r.eq <= 1, w + 'eq ' + r.eq); assert(Number.isFinite(r.need) && r.comp.every(Number.isFinite) && Number.isFinite(r.ahead), w + 'NaN'); near(sum(r.comp), 1, .001, w + 'состав'); near(sum(r.acts.map(a => a.f)), 1, .01, w + 'частоты'); for (const a of r.acts) { assert(a.f >= 0 && (a.ev === undefined || Number.isFinite(a.ev)), w + JSON.stringify(a)); if (a.k === 'b') assert(a.to <= q.stack + 1e-6 && a.to > q.his, w + 'ставка ' + a.to) } };
  function sRiver() {
    const go = (hero, me, he, o) => E.post({ hero: cards(hero), board: cards('Kh Kd 8c 5s 2d'), me: E.setOf(me), he: E.setOf(he), pot: 10, stack: 10, bf: 1, opp: 1, my: 0, his: 0, hist: [], iters: 1500, ...o }), bet = r => sum(r.acts.filter(a => a.k === 'b').map(a => a.f)), P = '88 QJs JTs QTs';
    for (const ip of [true, false]) test(`ривер, ставка в банк, герой ${ip ? 'в позиции' : 'без позиции'}: блеф 1/3, защита 1/2`, () => {
      let v = 0, bl = 0; for (const s of ['8s 8h', '8s 8d', '8h 8d']) v += bet(go(s, P, 'AA', { ip })); for (const t of ['QJ', 'JT', 'QT']) for (const s of 'shdc') bl += bet(go(`${t[0]}${s} ${t[1]}${s}`, P, 'AA', { ip })); near(v, 3, .05, 'ставки сильных'); near(bl / (bl + v), 1 / 3, .03, 'доля блефа'); const c = go('As Ah', 'AA', P, { ip, his: 10 }); near(c.acts.find(a => a.k === 'c').f, .5, .05, 'защита'); near(c.need, 1 / 3, 1e-9, 'цена'); near(go('8s 8h', P, 'AA', { ip }).acts.find(a => a.to === 10).ev, 15, .1, 'выгода сильной руки') });
    test('ставка соперника больше остатка: лишнее возвращается', () => { for (const opp of [1, 2]) near(go('As Ah', 'AA', P, { ip: true, his: 100, opp }).need, 1 / 3, .001, 'банк 10, стек 10, ставка 100, нужно') });
    test('стек 0: ставить нечего', () => { for (const opp of [1, 2]) { const r = go('As Ah', 'AA', 'QQ JJ', { ip: true, stack: 0, opp }); assert(!r.acts.some(a => a.k === 'b'), 'совет: ' + JSON.stringify(r.acts)) } });
  }
  const rg = 'AA KK QQ JJ TT 99 77 55 AKs AKo AQs AQo KQs KQo QJs JTs T9s 98s 87s 65s A5s A2s', BD = 'Ah 7d 2c 9s 4d', bd = n => cards(BD).slice(0, n), pq = o => ({ me: E.setOf(rg), he: E.setOf(rg), pot: 6, stack: 30, ip: true, bf: 1, opp: 1, my: 0, his: 0, hist: [], ...o });
  function sPost() {
    test('перебор: 3–5 карт, позиция, ставки, 1–4 соперника, рука вне диапазона, bf, малый стек', () => { for (const n of [3, 4, 5]) for (const ip of [true, false]) for (const opp of [1, 2, 3, 4]) for (const [my, his] of [[0, 0], [0, 4], [3, 11], [0, 30]]) { const h = pick(['As Kh', 'Ks Qh', '3s 8h', '9h 9d']), q = pq({ hero: cards(h), board: bd(n), ip, opp, my, his, bf: pick([1, 1.6]), iters: 40 }); okPost(E.post(q), q, `${h}, карт ${n}, ip ${ip}, opp ${opp}, ставки ${my}/${his}: `) } for (const stack of [.001, .01, .3]) for (const n of [3, 4, 5]) { const q = pq({ hero: cards('As Kh'), board: bd(n), stack, iters: 40 }); okPost(E.post(q), q, `стек ${stack}: `) } });
    test('лучшая возможная рука не сбрасывается; безнадёжная не платит олл-ин', () => { for (const ip of [true, false]) { assert(E.post(pq({ hero: cards('Ad As'), board: cards('Ah Ac 2c 9s 4d'), ip, his: 5 })).acts.find(a => a.k === 'f').f < .01); assert(E.post(pq({ hero: cards('6s 5s'), board: bd(5), ip, his: 30 })).acts.find(a => a.k === 'f').f > .95) } });
    test('пустой диапазон соперника: понятная ошибка', () => assert(E.post(pq({ hero: cards('As Kh'), board: bd(5), he: new Float32Array(169), iters: 20 })).err));
    for (const n of [3, 4]) test(`${n} карты на столе: время и ответ при обычной точности`, () => { const t = Date.now(), q = pq({ hero: cards('As Kh'), board: bd(n) }); okPost(E.post(q), q, ''); assert(Date.now() - t < 12000, 'время ' + (Date.now() - t)) });
  }
  function sHist() {
    const h1 = (by, bet, raise) => ({ n: 3, pot: 6, stack: 30, done: { by, bet, raise } });
    test('1–2 прошлых круга, обе позиции', () => { for (const ip of [true, false]) { let q = pq({ hero: cards('As Kh'), board: bd(4), ip, pot: 14, stack: 26, iters: 60, hist: [h1(ip ? 'me' : 'he', 4)] }); okPost(E.post(q), q, 'один круг: '); q = pq({ hero: cards('3s 8h'), board: bd(5), ip, pot: 14, stack: 26, iters: 100, his: ip ? 5 : 0, hist: [h1('he', 1, 4), { n: 4, pot: 14, stack: 26, done: { by: null } }] }); okPost(E.post(q), q, 'два круга: ') } });
    test('память прошлых кругов не путает диапазоны одинаковой ширины', () => { const f = he => E.post(pq({ hero: cards('As Kh'), board: bd(5), he: E.setOf(he), pot: 14, stack: 26, iters: 60, hist: [h1('me', 4)] })).eq; const a = f('KQs'), b = f('A2s'); assert(a > .9, 'KQs ' + a); assert(b < .1, `после KQs соперник A2s (две пары): шансы AK ${b.toFixed(2)}, должно быть 0`) });
  }
  const S = { cards: sCards, nash: sNash, icm: sIcm, short: sShort, price: sPrice, pre0: () => sPre(1), pre1: () => sPre(2), river: sRiver, post: sPost, hist: sHist }; S[section]();
}

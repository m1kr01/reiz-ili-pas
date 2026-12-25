// Тренер: превращает числа движка в разбор. Ни одной фразы без расчёта под ней.
(root => {
const E = root.Engine, { ru, hs, hn, CW, Q, N, pn, mass, look, freq, eqv } = E, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pc = x => Math.round(x * 100) + '%', bb = x => ru(x, Math.abs(x) < 1 ? 2 : 1) + ' ББ', sg = x => (x >= 0 ? '+' : '−') + bb(Math.abs(x));
const plural = (n, a, b, c) => { const d = n % 10, h = n % 100; return d === 1 && h !== 11 ? a : d > 1 && d < 5 && (h < 12 || h > 14) ? b : c };
// частоты руки: одинаковые действия складываем
const mix = (r, h) => { const o = {}; r.kinds.forEach((k, i) => { o[k] = (o[k] || 0) + r.mix[h * 4 + i] }); return Object.entries(o).filter(x => x[1] > .015).sort((a, b) => b[1] - a[1]) };
const plays = (r, h) => 1 - mix(r, h).reduce((a, x) => a + (x[0] === 'f' || x[0] === 'k' ? x[1] : 0), 0);
const VERB = { f: 'пас', c: 'колл', r: 'рейз', j: 'олл-ин', l: 'лимп', k: 'чек' };

// ---------- темы
const TOPICS = { open: 'Открытие рейзом', push: 'Олл-ин или пас', def: 'Против рейза', re: 'Против 3-бета', jam: 'Против олл-ина', icm: 'Баббл и выплаты', post: 'После флопа' };
const topicOf = r => { const k = r.kind.k; return k === 'first' ? r.mode === 'nash' ? 'push' : 'open' : k === 'raise' ? 'def' : k === 're' ? 're' : 'jam' };

// ---------- цена ответа в ББ
// сколько стоит один ББ моих фишек в единицах, в которых движок считает выгоду
const unit = q => { const T = E.table(q), h = q.hero, d = Math.min(1, q.stacks[h] / 2), a = q.stacks.slice(); a[h] -= d; const o = (q.n - 1); for (let i = 0; i < q.n; i++) if (i !== h) a[i] += d / o; return Math.max(1e-9, (T.v0[h] - T.val(a)[h]) / d) };
const gain = (q, r, h) => r.ev ? r.evU === 'pr' ? r.ev[h] / unit(q) : r.ev[h] : null;
function gradePre(q, r, h, k) {
  const L = mix(r, h), f = L.find(x => x[0] === k)?.[1] || 0, top = L[0][0], g = gain(q, r, h), P = x => x !== 'f' && x !== 'k'; let cost = null;
  if (f >= .3 || k === top) return { lvl: 3, cost: 0, f };
  if (g !== null && P(k) !== P(top)) cost = P(k) ? Math.max(0, -g) : Math.max(0, g);
  if (cost === null) return { lvl: f > .05 ? 2 : 1, cost: null, f, dir: k === 'c' || k === 'l' ? 'soft' : 'hard' };
  return { lvl: cost < .05 ? 3 : cost < .25 || f > .15 ? 2 : cost < 1 ? 1 : 0, cost, f, dir: P(k) ? 'loose' : 'tight' };
}
function gradePost(r, i) {
  const A = r.acts, a = A[i], best = Math.max(...A.map(x => x.ev)), cost = Math.max(0, best - a.ev), p = r.potNow; if (a.f >= .3 || cost < .015 * p) return { lvl: 3, cost: a.f >= .3 ? 0 : cost, f: a.f };
  const t = A.reduce((x, y) => y.f > x.f ? y : x), w = x => x.k === 'f' ? 0 : x.k === 'x' ? 1 : x.k === 'c' ? 2 : 3 + x.to / 1e3; return { lvl: cost < .06 * p ? 2 : cost < .2 * p ? 1 : 0, cost, f: a.f, dir: w(a) < w(t) ? 'tight' : 'loose' };
}

// ---------- граница диапазона
const FAM = ['тузы', 'короли', 'дамы', 'валеты', 'десятки', 'девятки', 'восьмёрки', 'семёрки', 'шестёрки', 'пятёрки', 'четвёрки', 'тройки'];
function family(h) { const x = hs(h), L = []; if (x.p) for (let a = 0; a < 13; a++) L.push(a * 14); else for (let b = x.a + 1; b < 13; b++) L.push(E.hi(x.a, b, x.s)); return { L, name: x.p ? 'Пары' : `${x.s ? 'Одномастные' : 'Разномастные'} ${FAM[x.a]}` } }
function runs(L, on) { const o = []; let i = 0; while (i < L.length) { if (!on(L[i])) { i++; continue } let j = i; while (j + 1 < L.length && on(L[j + 1])) j++; o.push(i === j ? hn(L[i]) : i === 0 ? hn(L[j]) + '+' : `${hn(L[i])}–${hn(L[j])}`); i = j + 1 } return o }
function border(r, h) {
  const { L, name } = family(h), on = x => plays(r, x) >= .5, R = runs(L, on), i = L.indexOf(h), me = on(h);
  if (!R.length) return `${name}: здесь не играет ни одна рука.`; if (L.every(on)) return L.length > 1 ? `${name}: здесь играют все.` : '';
  let t = `${name}: играют ${R.join(' и ')}.`;
  if (me) { let j = i; while (j + 1 < L.length && on(L[j + 1])) j++; t += j === L.length - 1 ? '' : j === i ? ` ${hn(h)} стоит ровно на границе.` : ` До границы запас ${j - i} ${plural(j - i, 'ступень', 'ступени', 'ступеней')}.` }
  else { let u = i; while (u >= 0 && !on(L[u])) u--; if (u >= 0) t += ` ${hn(h)} не хватает ${i - u === 1 ? 'одной ступени' : `${i - u} ${plural(i - u, 'ступени', 'ступеней', 'ступеней')}`}.`; if (L.slice(i + 1).some(on)) t += ' Младшие карты играют лучше средних: они собирают стрит.' }
  return t;
}
// весь диапазон короткой записью
function notation(r) { const on = x => plays(r, x) >= .5, o = runs(Array.from({ length: 13 }, (_, a) => a * 14), on); for (const s of [1, 0]) for (let a = 0; a < 12; a++) o.push(...runs(Array.from({ length: 12 - a }, (_, i) => E.hi(a, a + 1 + i, s)), on)); return o.join(', ') }

// ---------- состав рук соперника относительно моей
function against(h, p) {
  const B = [[], [], []], W = [0, 0, 0]; let t = 0; for (let j = 0; j < 169; j++) { const w = N[h * 169 + j] * p[j]; if (w < 1e-6) continue; const e = Q[h * 169 + j], g = e < .4 ? 0 : e <= .58 ? 1 : 2; t += w; W[g] += w; B[g].push([j, w]) }
  if (!t) return null; return ['Бьют тебя', 'Примерно поровну', 'Слабее тебя'].map((n, g) => ({ n, s: W[g] / t, ex: B[g].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 4).map(x => hn(x[0])).join(', ') }));
}

// ---------- если пойти олл-ином: все пасуют или кто-то уравнивает
function shove(q, h) {
  const r = E.nash(E.table(q), q.hero), one = x => { let s = 1, f = 0, g = 0; for (const c of r.call) { let F = 0, G = 0; for (let j = 0; j < 169; j++) { const w = N[x * 169 + j] * c.q[j]; F += w; G += w * Q[x * 169 + j] } F /= 1225; G /= 1225; f += s * F; g += s * G; s *= 1 - F } return { fold: s, eq: f ? g / f : 0 } };
  const me = one(h); let a = 0; for (let x = 0; x < 169; x++) a += CW[x] / 1326 * one(x).fold; return { ...me, avg: a };
}
// если открыться рейзом: по таблицам ответов
function steal(q, r) {
  const T = E.table(q), n = q.n, h = q.hero, H = n === 2 ? 'H' : ''; let fold = 1, no3 = 1; for (let j = h + 1; j < n; j++) { const e = Math.min(q.stacks[h], q.stacks[j]), t = look(`${H}r${9 - n + h}${9 - n + j}`, Math.max(15, e), T.an, T.bf(j, h)); fold *= 1 - mass(freq(t, 1, 2, 3)); no3 *= 1 - mass(freq(t, 2, 3)) }
  const risk = r.size - T.post[h]; return { fold, three: 1 - no3, risk, need: risk / (risk + r.pot) };
}

// ---------- что изменило бы ответ: движок заново решает соседние ситуации
function what(q, r, h) {
  const now = mix(r, h)[0][0], out = [], K = r.kind.k, seen = new Set();
  const add = (t, m) => { try { const z = JSON.parse(JSON.stringify(q)); if (m(z) === 0) return; const x = E.pre(z); if (x.free) return; const L = mix(x, h), k = L[0][0]; if (seen.has(t)) return; seen.add(t); out.push({ t, k, size: k === 'r' ? x.size : 0, edge: L[0][1] < .7, diff: k !== now }) } catch { } };
  const scale = to => z => { const f = to / z.stacks[z.hero]; z.stacks = z.stacks.map(x => +(x * f).toFixed(2)); z.avg *= f; if (z.stacks.some(x => x < 2)) return 0 }, st = q.stacks[q.hero];
  const lo = [8, 12, 20, 35, 60].filter(x => x <= st * .72).pop(), hi = [10, 14, 20, 35, 60].find(x => x >= st * 1.4);
  const swap = (z, a, b) => { const s = z.stacks;[s[a], s[b]] = [s[b], s[a]]; const x = z.acts;[x[a], x[b]] = [x[b], x[a]] };
  if (K === 'first') { if (q.hero > 0) add(`Ты на ${pn(q.hero - 1, q.n)}`, z => { swap(z, z.hero, z.hero - 1); z.hero-- }); if (q.hero < q.n - 2) add(`Ты на ${pn(q.hero + 1, q.n)}`, z => { swap(z, z.hero, z.hero + 1); z.hero++ }) }
  if (K === 'raise' || K === 'jam') { const v = r.kind.v, vb = K === 'jam' ? 'Олл-ин' : 'Рейз'; if (v > 0) add(`${vb} с ${pn(0, q.n)}`, z => swap(z, v, 0)); if (v < q.hero - 1) add(`${vb} с ${pn(q.hero - 1, q.n)}`, z => swap(z, v, z.hero - 1)) }
  if (r.stake) { add('Он ставит шире обычного', z => { z.jamK = 1.6 }); add('Он ставит только сильное', z => { z.jamK = .55 }) }
  if (lo) add(`Стеки меньше, у тебя ${lo} ББ`, scale(lo)); if (hi) add(`Стеки больше, у тебя ${hi} ББ`, scale(hi));
  if (q.icm && r.bf > 1.08) add('Без давления выплат', z => { z.icm = false }); else if (!q.icm) add('То же на баббле', z => { z.icm = true; z.left = 10; z.avg = z.stacks.reduce((a, b) => a + b, 0) / z.n });
  return out.sort((a, b) => b.diff - a.diff).slice(0, 5);
}

// ---------- разбор до флопа
function pre(q, r) {
  const h = q.hand, L = mix(r, h), top = L[0][0], g = gain(q, r, h), P = top !== 'f' && top !== 'k', vn = r.kind.v === undefined ? '' : pn(r.kind.v, q.n), W = what(q, r, h), rows = [], notes = []; let key = '', vs = null, thin = L[0][1] < .7 || g !== null && Math.abs(g) < .06;
  if (r.stake) {
    const need = r.need, chip = r.chip, e = r.eq, icm = need - chip > .015; rows.push(['Доплатить', bb(r.cost)], ['Банк с его ставкой', bb(r.pot)]); if (icm) rows.push(['Нужно по фишкам', pc(chip)], ['Нужно с учётом выплат', pc(need)]); else rows.push(['Нужно выигрывать', pc(need)]); rows.push(['Ты выигрываешь', pc(e)]);
    const d = Math.abs(Math.round(e * 100) - Math.round(need * 100)), pt = `${d} ${plural(d, 'пункт', 'пункта', 'пунктов')}`; if (Math.abs(e - need) < .012) thin = true;
    key = icm && e > chip && e < need && !P ? `По фишкам это выгодный колл, но вылет сейчас стоит дорого: планка поднимается с ${pc(chip)} до ${pc(need)}, а у тебя ${pc(e)}.` : P ? `Цена решает: нужно ${pc(need)}, а против его рук у тебя ${pc(e)}. Запас ${pt}.` : `${hs(h).p && hs(h).a < 7 || hs(h).a === 0 && hs(h).b < 4 ? `${hn(h)} выглядит сильно, но против его рук это` : 'Против его рук у тебя'} ${pc(e)} при цене ${pc(need)}. Не хватает ${pt}.`;
    if (d === 0) key = `Почти безразлично: нужно ${pc(need)}, у тебя ${pc(e)}.`; vs = { who: vn, w: mass(r.range), g: against(h, r.range) };
  } else if (r.mode === 'nash') {
    const s = shove(q, h), i = clamp(s.fold, 0, 1); rows.push(['Все сбросят', pc(i)], ['Тогда заберёшь сразу', '+' + bb(r.pot)], ['Если уравняют, шансы', pc(s.eq)]); if (Math.abs(s.fold - s.avg) > .025) rows.push(['Пасы, если у тебя другая рука', pc(s.avg)]);
    key = P ? i < .2 ? `Сбрасывают редко, всего в ${pc(i)} случаев. Но стек короткий, и блайнды с анте составляют заметную его часть: ${pc(s.eq)} шансов после колла хватает.` : s.eq < .45 ? `Здесь зарабатывают пасы: в ${pc(i)} случаев ты заберёшь ${bb(r.pot)} без вскрытия. Это перекрывает раздачи, где уравняют и у тебя только ${pc(s.eq)}.` : `Работает и то и другое: ${pc(i)} пасов сразу приносят банк, а после колла у тебя ещё ${pc(s.eq)}.` : `Пасов мало для такой руки: сбросят в ${pc(i)} случаев, а против рук, которые уравняют, у тебя ${pc(s.eq)}.`;
    if (s.fold - s.avg > .025) notes.push(`Твои карты мешают соперникам собрать руку для колла: пасов ${pc(s.fold)} вместо обычных ${pc(s.avg)}. Это называют блокером.`);
  } else if (r.kind.k === 'first') {
    const s = steal(q, r); rows.push(['Рейз рискует', bb(s.risk)], ['Чтобы забрать', bb(r.pot)], ['Хватит пасов', pc(s.need)], ['Все сбросят примерно', pc(s.fold)], ['Кто-то перебьёт', pc(s.three)]);
    const m = q.n - 1 - q.hero; key = top === 'l' ? `Рейз здесь перебьют примерно в ${pc(s.three)} случаев. Доплатить ${bb(1 - E.table(q).post[q.hero])} в банк ${bb(r.pot)} дешевле, а окупается это от ${pc((1 - E.table(q).post[q.hero]) / (r.pot + 1 - E.table(q).post[q.hero]))} побед.` : top === 'j' ? `На обычный рейз ответят перебивкой примерно в ${pc(s.three)} случаев, и руку придётся часто сбрасывать. Олл-ин сразу забирает пасы и лишает их этого ответа.` : P ? s.fold > s.need ? `Одних пасов почти хватает: все сбросят около ${pc(s.fold)}, а для кражи нужно ${pc(s.need)}. Всё, что рука выиграет после флопа, идёт сверху.` : `Только кражей рейз не окупается: сбросят около ${pc(s.fold)} при нужных ${pc(s.need)}. Остальное рука добирает после флопа, поэтому она должна хорошо в него попадать.` : `Позади ${m} ${plural(m, 'соперник', 'соперника', 'соперников')}, все вместе сбросят только в ${pc(s.fold)} случаев. ${hn(h)} слишком редко выигрывает, когда ей отвечают.`;
    const later = W.find(x => x.diff && /^Ты на/.test(x.t)); if (!P && later && later.k !== 'f') key += ` Уже на ${later.t.slice(6)} её играют.`;
  } else if (r.odds) {
    const { pay, pot, need, eq } = r.odds, oop = q.hero >= q.n - 2 && !(q.n === 2 && q.hero === 0) && r.kind.k !== 're' || r.kind.k === 're' && r.kind.v < q.n - 2; rows.push(['Доплатить', bb(pay)], ['Банк', bb(pot)], ['Окупается от', pc(need)], ['Твои шансы, если дойти до конца', pc(eq)]);
    key = !P ? eq >= need + .02 ? `Шансов по цене хватает: ${pc(eq)} против ${pc(need)}. Но это шансы, если дойти до конца, а впереди ещё ставки${oop ? ' и ходить тебе первым' : ''}. Рука часто сбросится раньше и своего не заберёт.` : `Против его рук у тебя ${pc(eq)}, а цена требует ${pc(need)}. Впереди ещё ставки, и часть этих шансов ты не заберёшь: придётся сбросить раньше.`
      : top === 'c' ? `Цена хорошая: нужно ${pc(need)}, у тебя ${pc(eq)}. ${L.find(x => x[0] === 'r' || x[0] === 'j') ? 'Часть раз такую руку можно и перебить.' : 'Перебивать незачем: слабые руки сбросят, а сильные ответят.'}`
        : eq >= .55 ? `Ты впереди его диапазона (${pc(eq)}), поэтому увеличивай банк сейчас, пока он платит слабее.` : `Рука не впереди (${pc(eq)}), ${top === 'j' ? 'олл-ин' : 'рейз'} работает за счёт его пасов: он открывает ${pc(mass(r.vr))} рук и продолжит только с частью из них.`;
    vs = { who: vn, w: mass(r.vr), g: against(h, r.vr) };
  } else key = r.why[1] || '';
  if (g !== null) rows.push([P ? 'Выгода против паса' : 'Игра вместо паса', sg(g)]);
  if (r.bf > 1.08 && !r.stake) notes.push(`Из-за выплат проигранная фишка дороже выигранной примерно в ${ru(r.bf, 1)} раза. Ответ это учитывает.`);
  if (thin) notes.push('Решение на границе: разница между вариантами почти нулевая, запоминать его как правило не стоит.');
  return { key, rows, vs, border: border(r, h), what: W, note: notation(r), notes: [...notes, ...r.notes.filter(x => !/^Проигранная/.test(x))], topic: topicOf(r) };
}

// ---------- разбор после флопа
const act = (a, call) => a.k === 'f' ? 'Пас' : a.k === 'c' ? 'Колл' : a.k === 'x' ? 'Чек' : a.all ? 'Олл-ин' : `${call ? 'Рейз до' : 'Ставка'} ${ru(a.to)}`;
function texture(bd) {
  const s = [0, 0, 0, 0], r = [...new Set(bd.map(c => c >> 2))].sort((a, b) => b - a); bd.forEach(c => s[c & 3]++); const m = Math.max(...s), T = []; if (r.length < bd.length) T.push('спаренная'); if (m >= 3) T.push('возможен готовый флеш'); else if (m === 2 && bd.length < 5) T.push('есть флеш-дро'); let c = 0; for (let k = 0; k < 9; k++) c = Math.max(c, r.filter(x => x >= k && x < k + 5).length); if (r.includes(12)) c = Math.max(c, r.filter(x => x < 4).length + 1); if (c >= 3) T.push('возможен стрит'); return T.length ? T.join(', ') : 'сухая: без флешей и стритов';
}
function post(a, r) {
  const A = r.acts, i = A.reduce((b, x, k) => x.f > A[b].f ? k : b, 0), b = A[i], call = r.toCall > 0, last = a.board.length === 5, M = r.mine, R = r.resp || [], rows = [], notes = [], bet = b.k === 'b', big = A.reduce((m, x, k) => R[k] && (m < 0 || x.ev > A[m].ev) ? k : m, -1); let key = '';
  const have = `${r.name.toLowerCase()}${r.cat && r.cat === r.bcat ? ' на столе, общая для всех' : ''}${r.draw.t.length ? ', ' + r.draw.t.join(', ') : ''}`;
  rows.push(['У тебя', have], ['Шансы против его рук', pc(r.eq)]); if (call) rows.push(['Нужно по цене', pc(r.need)]); else rows.push(['Он впереди сейчас', pc(r.ahead)]);
  if (r.draw.outs && !last) rows.push(['Карт, которые усиливают', `${r.draw.outs}, придёт ${pc(r.draw.outs / (50 - a.board.length))}`]);
  const rs = bet ? R[i] : big >= 0 ? R[big] : null, sz = bet ? b : A[big], risk = rs ? sz.to - a.my : 0, be = rs ? risk / (risk + r.potNow) : 0;
  if (rs) { const n = act(sz, call).toLowerCase(); rows.push([`На ${n} он сбросит`.replace('на ставка', 'на ставку').replace('На ставка', 'На ставку'), pc(rs.fold)], ['Чистому блефу хватило бы', pc(be)]); if (rs.eq !== null) rows.push(['Если ответит, твои шансы', pc(rs.eq)]) }
  if (b.k === 'f') key = r.eq < r.need ? `Цена требует ${pc(r.need)}, а у тебя ${pc(r.eq)} против рук, которыми он ставит. Колл теряет фишки.` : last ? `Это граница: ${pc(r.eq)} при цене ${pc(r.need)}. Разницы между пасом и коллом почти нет.` : `Шансы ${pc(r.eq)} выше цены ${pc(r.need)}, но только если больше не платить. Впереди ещё ставки, и до вскрытия рука доходит редко.`;
  else if (b.k === 'c') key = (r.eq >= r.need ? `Цена хорошая: нужно ${pc(r.need)}, у тебя ${pc(r.eq)}.` : `Прямых шансов ${pc(r.eq)} при цене ${pc(r.need)}, недостающее добираешь, когда рука усилится.`) + (rs && rs.eq !== null && rs.eq < .5 ? ` Рейз хуже: на него ответят руки, против которых у тебя только ${pc(rs.eq)}.` : '');
  else if (b.k === 'x') key = !rs || rs.eq === null ? `Чек: против его рук у тебя ${pc(r.eq)}.` : rs.eq < .5 ? `Ставка выгоняет слабых и оставляет сильных: после ответа у тебя было бы только ${pc(rs.eq)}. ${rs.fold < be ? `И сбрасывает он мало: ${pc(rs.fold)} при нужных ${pc(be)}.` : r.eq > .45 ? 'Чек сохраняет в игре руки слабее твоей.' : last ? `Пасов у него ${pc(rs.fold)}, а чек бесплатно сохраняет ${pc(r.eq)} побед на вскрытии.` : 'Дешевле посмотреть, что будет дальше.'}` : `Ставить тоже можно, но ставка выбьет ${pc(rs.fold)} его рук, а после ответа у тебя уже не ${pc(r.eq)}, а ${pc(rs.eq)}. ${last && r.ip ? 'Чек сразу ведёт к вскрытию без риска.' : 'Чек оставляет слабых в игре и даёт ему самому поставить.'}`;
  else if (rs && rs.eq !== null) key = rs.eq >= .5 ? `${call ? 'Рейз' : 'Ставка'} ради денег: он ответит с ${pc(1 - rs.fold)} рук, и против них ты выигрываешь ${pc(rs.eq)}.` : rs.fold > be ? `${call ? 'Рейз' : 'Ставка'} зарабатывает пасами: он сбросит ${pc(rs.fold)}, а даже чистому блефу хватило бы ${pc(be)}.` : `${call ? 'Рейз' : 'Ставка'} держится на двух частях: ${pc(rs.fold)} пасов сразу и ${pc(rs.eq)} побед, если он ответит. Поодиночке их мало, вместе хватает.`;
  else key = `У тебя ${pc(r.eq)} против его рук.`;
  const evs = A.map(x => x.ev).sort((x, y) => y - x); if (evs.length > 1 && evs[0] - evs[1] < .015 * r.potNow) key += ' Лучшие варианты здесь почти равны по выгоде.';
  if (M) {
    const n = Math.round(M.eq * 100), go = A.reduce((s, x, k) => s + (x.k === 'b' ? M.f[k] : 0), 0), fo = A.reduce((s, x, k) => s + (x.k === 'f' ? M.f[k] : 0), 0), his = r.comp[0], my = M.cls[0].s;
    notes.push(`Доска: ${texture(a.board)}. ${n >= 53 ? `Преимущество у тебя: все твои возможные руки вместе выигрывают ${n}%` : n <= 47 ? `Преимущество у него: все твои возможные руки вместе выигрывают только ${n}%` : `Силы примерно равны: все твои возможные руки вместе выигрывают ${n}%`}, сильных рук у тебя ${pc(my)}, у него ${pc(his)}.`);
    notes.push(call ? `Со всеми руками здесь сбрасывают ${pc(fo)}. Он рискует ${bb(r.toCall)} ради ${bb(r.potNow - r.toCall)}: если сбрасывать чаще ${pc(r.toCall / r.potNow)}, ему выгодно ставить с любыми картами.` : `Со всеми руками здесь ставят в ${pc(go)} случаев.`);
  }
  if (r.bf > 1.08) notes.push(`Из-за выплат проигранная фишка дороже выигранной в ${ru(r.bf)} раза, это учтено.`);
  if (!last) notes.push(a.board.length === 3 ? 'Флоп посчитан приближённо: следующая карта упрощена, ривер сведён к вскрытию.' : 'Тёрн посчитан приближённо: ставки на ривере упрощены.');
  const cls = M ? ['Сильные', 'Пары', 'Дро', 'Слабые'].map((t, g) => ({ t, s: M.cls[g].s, f: A.reduce((s, x, k) => s + (call ? x.k !== 'f' : x.k === 'b' ? 1 : 0) * M.cls[g].f[k], 0), his: r.comp[g] })).filter(x => x.s > .005 || x.his > .005) : [];
  return { key, rows, notes, cls, best: i, topic: 'post', mode: call ? 'продолжают' : 'ставят' };
}

// ---------- раздача вопросов
const pick = (...a) => a[Math.random() * a.length | 0], rr = (a, b) => a + Math.random() * (b - a), PAY = [30, 19, 13.5, 10, 8, 6.5, 5, 4.2, 3.8];
const combo = (h, dead) => { const L = E.COMB[h].filter(c => !dead || !dead.has(c[0]) && !dead.has(c[1])); return L.length ? L[Math.random() * L.length | 0].slice().sort((a, b) => b - a) : null };
const base = (n, d, bub) => ({ n, sb: .5, anteType: 'bb', ante: 1, icm: bub, left: bub ? 10 : 60, avg: d, pays: PAY, oppIcm: false, stacks: Array.from({ length: n }, () => Math.round(d * rr(.6, 1.55))), acts: Array(n).fill(null), jamK: 1, myOpen: null });
// hard 0…1: чем выше, тем ближе рука к границе решения
function dealPre(topic, hard, ctx) {
  for (let g = 0; ; g++) try {
    const own = !!ctx, t = topic === 'icm' ? pick('open', 'push', 'def', 'jam', 'jam') : topic, n = own ? ctx.n : pick(5, 6, 7, 8, 9), bub = topic === 'icm' || topic !== 'icm' && Math.random() < .12;
    const d = t === 'push' ? rr(6, 14) : t === 'jam' ? rr(7, 24) : t === 're' ? rr(20, 60) : rr(18, 60), q = own ? { ...ctx, acts: Array(n).fill(null), jamK: 1, myOpen: null } : base(n, d, bub), sit = n === 2 && t !== 're' ? 'first' : t;
    if (sit === 're') { q.hero = Math.random() * (n - 1) | 0; q.acts[q.hero + 1 + (Math.random() * (n - 1 - q.hero) | 0)] = { t: 'r' }; if (q.stacks[q.hero] < 17) { if (own && g > 12) topic = 'push'; continue } }
    else if (sit === 'def' || sit === 'jam') { q.hero = Math.random() < .35 ? n - 1 : 1 + (Math.random() * (n - 1) | 0); q.acts[Math.random() * q.hero | 0] = { t: sit === 'jam' ? 'j' : 'r' } }
    else q.hero = Math.random() * (n - 1) | 0;
    q.hand = 0; const r = E.pre(q); if (r.free) continue; if (!own && topic !== 'icm' && topicOf(r) !== topic) continue; if (topic === 'icm' && !own && !(r.bf > 1.12)) continue;
    // расстояние до границы — в долях всех рук, если их выстроить по выгоде; 3-бет получают только руки, которыми открывались
    const w = [], far = new Float64Array(169), s = .1 - .06 * hard; let tot = 0, own2 = null; if (r.ev) { let c = 0, z = 0; const o = [...Array(169).keys()].sort((x, y) => r.ev[y] - r.ev[x]); for (const h of o) { c += CW[h] / 1326; far[h] = c; if (r.ev[h] > 0) z = c } for (const h of o) far[h] = Math.abs(far[h] - z) } if (sit === 're') own2 = E.pre({ ...q, acts: Array(n).fill(null) });
    for (let h = 0; h < 169; h++) { const near = r.ev ? Math.exp(-far[h] / s) : mix(r, h)[0][1] < .97 ? 1 : .15; tot += CW[h] * (.012 * (1 - hard) + near) * (own2 ? plays(own2, h) ** 2 : 1); w.push(tot) }
    const x = Math.random() * tot; q.hand = w.findIndex(z => z > x); return { q, c: combo(q.hand) };
  } catch (e) { if (g > 60) throw e }
}
function dealPost(hard, ctx) {
  for (let g = 0; g < 80; g++) {
    const n = ctx ? ctx.n : pick(6, 7, 8, 9), q = ctx ? { ...ctx, acts: Array(n).fill(null) } : base(n, rr(22, 70), false), me = Math.random() < .5, bb = n - 1; q.icm = ctx ? q.icm : false; let a = Math.random() * (n - 1) | 0, b = Math.random() < .65 ? bb : a + 1 + (Math.random() * (n - 1 - a) | 0); if (b === a) continue;
    const three = Math.random() < .15 && Math.min(q.stacks[a], q.stacks[b]) > 35, op = three ? b : a, cl = three ? a : b; q.hero = me ? op : cl; const v = me ? cl : op, line = { type: three ? '3bet' : 'open', agg: me ? 'me' : 'he', v }; if (Math.min(q.stacks[a], q.stacks[b]) < 16) { if (ctx && g > 50) return null; continue }
    q.acts[a] = { t: 'r' }; q.acts[b] = { t: three ? 'r' : 'c' }; q.acts[q.hero] = null; const L = E.reach({ ...q, acts: [] }, line), nb = pick(3, 3, 4, 5), deck = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[deck[i], deck[j]] = [deck[j], deck[i]] } const board = deck.slice(0, nb), hist = []; let P = L.pot, S = L.stack, paid = 0, lead = line.agg; const back = L.ip ? 'me' : 'he'; // lead — кто ставил последним; без позиции в него не ставят, второй ход у back
    for (let s = 3; s < nb; s++) { const x = Math.random(); if (x < .45) { hist.push({}); lead = null } else { const by = lead && (lead === back || Math.random() < .75) ? lead : back, bet = Math.min(S, Math.round(P * pick(.33, .5, .7) * 10) / 10); hist.push({ by, bet }); P += 2 * bet; S -= bet; lead = by; if (by === 'he') paid = 1 } }
    if (S < .35 * P || S < 2) continue; let his = Math.random() < (lead === 'me' && back === 'me' ? 0 : .5) ? Math.round(P * pick(.33, .5, .75, 1) * 10) / 10 : 0; if (his > .8 * S) his = Math.round(S * 10) / 10;
    const dead = new Set(board), C = E.combos(L.me, dead), he = E.combos(L.he, dead); if (!C.length || !he.length) continue; let hero = null; for (let i = 0; i < 24; i++) { let t = C.reduce((s, x) => s + x[2], 0) * Math.random(), c = C[0]; for (const x of C) if ((t -= x[2]) <= 0) { c = x; break } const h2 = [c[0], c[1]], d2 = he.filter(x => !h2.includes(x[0]) && !h2.includes(x[1])), e = d2.length ? E.mc(h2, board, [d2], 300) : null; if (e === null) continue; const good = e > .28 && e < .86 || nb < 5 && E.draws(h2, board).outs >= 4; if (paid && e < .3) continue; if (good || Math.random() > .55 + .4 * hard) { hero = h2.sort((x, y) => y - x); break } }
    if (!hero) continue; return { a: { q: { ...q, hand: 0 }, line, opp: 1, k: 1, pot0: null, hist, hero, board, my: 0, his }, c: hero };
  }
  return null;
}
// ---------- раздача целиком: соперник с настоящими картами играет по расчёту
// st: {q, c — мои карты, v — его, line, hist, board, my, his — ставки улицы, first — кто поставил первым, bet — сколько, turn}
const r1 = x => Math.round(x * 10) / 10, swapBy = d => d.by ? { ...d, by: d.by === 'me' ? 'he' : 'me' } : d;
function lineOf(a) { const L = E.reach({ ...a.q, acts: [] }, a.line), hist = []; let pot = L.pot, stack = L.stack; for (const d of a.hist) { const p = Math.min(stack, d.raise || d.bet || 0); hist.push({ n: 3 + hist.length, pot, stack, done: d }); pot += 2 * p; stack = Math.max(0, stack - p) } return { ...L, pot0: L.pot, pot, stack, hist } }
const draw = (dead, n) => { const o = []; while (o.length < n) { const c = Math.random() * 52 | 0; if (!dead.includes(c)) { dead.push(c); o.push(c) } } return o };
// можно ли из этого вопроса до флопа играть дальше
const canPlay = (q, r) => { const k = r.kind.k; if (k !== 'first' && k !== 'raise' || r.mode === 'nash' || r.stake || r.kind.cal?.length) return false; const t = mix(r, q.hand)[0][0]; if (!'rcl'.includes(t)) return false; const v = k === 'raise' ? r.kind.v : null, s = q.stacks; return v !== null ? Math.min(s[v], s[q.hero]) >= 18 : s[q.hero] >= 18 && s.slice(q.hero + 1).some(x => x >= 18) };
// мой ход до флопа -> кто остался в банке, карты соперника и флоп
function begin(q0, c, k) {
  const q = JSON.parse(JSON.stringify(q0)), r = E.pre(q), n = q.n, h = q.hero, K = r.kind; let line; q.acts = Array(n).fill(null);
  if (K.k === 'first') {
    if (k === 'l') { line = { type: 'limp', agg: 'me', v: n - 1 }; q.acts[n - 1] = { t: 'x' } }
    else { const T = E.table(q), W = []; let t = 0; for (let j = h + 1; j < n; j++) { const e = Math.min(q.stacks[h], q.stacks[j]), w = e < 18 ? 0 : mass(freq(look(`${n === 2 ? 'H' : ''}r${9 - n + h}${9 - n + j}`, e, T.an, T.bf(j, h)), 1)) + 1e-4; W.push([j, t += w]) } const u = Math.random() * t, v = W.find(x => x[1] > u)[0]; line = { type: 'open', agg: 'me', v, size: r.size }; q.acts[v] = { t: 'c' } }
  } else if (k === 'c') { line = { type: 'open', agg: 'he', v: K.v }; q.acts[K.v] = { t: 'r' } } else { line = { type: '3bet', agg: 'me', v: K.v, size: r.size }; q.acts[K.v] = { t: 'c' } }
  const L = E.reach({ ...q, acts: [] }, line), C = E.combos(L.he, new Set(c)); let u = Math.random() * C.reduce((a, x) => a + x[2], 0); const x = C.find(x => (u -= x[2]) <= 0) || C[0], v = [x[0], x[1]].sort((a, b) => b - a);
  return { q, c, v, line, hist: [], board: draw([...c, ...v], 3), my: 0, his: 0, first: null, bet: 0, turn: L.ip ? 'he' : 'me' };
}
const resume = (a, c, v) => ({ q: a.q, c, v: v.slice().sort((x, y) => y - x), line: a.line, hist: a.hist, board: a.board, my: a.my, his: a.his, first: a.my ? 'me' : a.his ? 'he' : null, bet: a.my || a.his, turn: 'me' });
function finish(st, L, how) {
  const low = Math.min(st.my, st.his), pot = L.pot + 2 * low, board = [...st.board, ...draw([...st.c, ...st.v, ...st.board], 5 - st.board.length)], a = E.ev7([...st.c, ...board]), b = E.ev7([...st.v, ...board]);
  return { how, pot, streets: st.board.length, st: { my: st.my, his: st.his, first: st.first, bet: st.bet }, board: how === 'show' ? board : st.board, win: how === 'fold' ? 'he' : how === 'hefold' ? 'me' : a > b ? 'me' : a < b ? 'he' : 'tie', mine: E.CAT[a / 16777216 | 0], his: E.CAT[b / 16777216 | 0] };
}
// записать ход; вернуть итог, если раздача закончилась
function apply(st, who, a) {
  const L = lineOf(st), me = who === 'me', other = me ? 'he' : 'me', last = me === L.ip; if (a.k === 'f') return finish(st, L, me ? 'fold' : 'hefold');
  if (a.k === 'b') { const all = a.to >= L.stack - .06, to = all ? L.stack : r1(a.to); if (me) st.my = to; else st.his = to; if (!st.first) { st.first = who; st.bet = to } st.turn = other; return null }
  if (a.k === 'x' && !last) { st.turn = other; return null }
  const top = Math.max(st.my, st.his), d = a.k === 'x' ? {} : { by: st.first, bet: st.bet }; if (top > st.bet + 1e-9) d.raise = top;
  if (a.k === 'c' && (st.board.length === 5 || top >= L.stack - 1e-6)) { st.my = st.his = top; return finish(st, L, 'show') } if (st.board.length === 5) return finish(st, L, 'show');
  st.hist = [...st.hist, d]; st.board = [...st.board, ...draw([...st.c, ...st.v, ...st.board], 1)]; st.my = st.his = st.bet = 0; st.first = null; st.turn = L.ip ? 'he' : 'me'; return null;
}
// ход соперника: та же задача, решённая с его стороны и с его картами
function villain(st, it) {
  const L = lineOf(st), r = E.post({ hero: st.v, board: st.board, me: L.he, he: L.me, pot: L.pot, stack: L.stack, ip: !L.ip, bf: 1, opp: 1, my: st.his, his: st.my, hist: L.hist.map(x => ({ ...x, done: swapBy(x.done) })), iters: it || { 3: 260, 4: 260, 5: 300 }[st.board.length], hi: it || 220 });
  let A = r.acts || [{ k: st.my > st.his ? 'c' : 'x', f: 1 }]; if (st.his > 0) A = A.filter(a => a.k !== 'b'); let u = Math.random() * A.reduce((s, a) => s + a.f, 0); return A.find(a => (u -= a.f) <= 0) || A[0];
}
// довести до моего следующего решения или до конца
function play(st, a, it) { st = { ...st }; let e = a ? apply(st, 'me', a) : null; while (!e && st.turn === 'he') e = apply(st, 'he', villain(st, it)); return { st, end: e } }
const spotOf = st => ({ q: st.q, line: st.line, opp: 1, k: 1, pot0: null, hist: st.hist, hero: st.c, board: st.board, my: st.my, his: st.his });

// ---------- история раздачи по улицам
const STREET = ['Флоп', 'Тёрн', 'Ривер'];
function history(a, end) {
  const L = lineOf(a), l = a.line, n = a.q.n, me = `ты (${pn(a.q.hero, n)})`, he = pn(l.v, n), mine = l.agg === 'me', A = mine ? me : he, B = mine ? he : me, up = s => s[0].toUpperCase() + s.slice(1), ip = L.ip, out = [];
  out.push({ t: 'Префлоп', b: [], s: up(l.type === 'limp' ? `${me} доплатил до 1, ${he} чек` : l.type === 'open' ? `${A} рейз до ${ru(L.size)}, ${B} колл` : `${B} рейз, ${A} 3-бет до ${ru(L.size)}, ${B} колл`), pot: L.pot0 });
  const V = { b: ['ставишь', 'ставит'], r: ['повышаешь до', 'повышает до'], c: ['уравниваешь', 'уравнивает'] }, who = (w, v, n) => `${w === 'me' ? 'ты' : 'он'} ${V[v][w === 'me' ? 0 : 1]}${n ? ' ' + ru(n) : ''}`;
  const say = (d, open) => { if (!d.by) return open ? '' : 'оба чек'; const f = d.by, g = f === 'me' ? 'he' : 'me', late = f === 'me' ? ip : !ip; return `${late ? `${g === 'me' ? 'ты' : 'он'} чек, ` : ''}${who(f, 'b', d.bet)}${d.raise ? `, ${who(g, 'r', d.raise)}` : ''}${open ? '' : `, ${who(d.raise ? f : g, 'c')}`}` };
  L.hist.forEach((x, i) => out.push({ t: STREET[i], b: a.board.slice(i ? i + 2 : 0, i + 3), s: up(say(x.done)), pot: x.pot + 2 * (x.done.raise || x.done.bet || 0) }));
  if (end) { // чем закончилась последняя улица
    const i = (end.streets || a.board.length) - 3, st = end.st, top = Math.max(st.my, st.his), d = st.first ? { by: st.first, bet: st.bet, raise: top > st.bet + 1e-9 ? top : 0 } : {}, s = end.how === 'show' ? say(d) : `${say(d, 1) || (end.how === 'fold' && ip ? 'он чек' : '')}${d.by || end.how === 'fold' && ip ? ', ' : ''}${end.how === 'fold' ? 'ты сбрасываешь' : 'он сбрасывает'}`;
    out.push({ t: STREET[i], b: a.board.slice(i ? i + 2 : 0, i + 3), s: up(s), pot: end.pot }) }
  else { const i = a.board.length - 3, d = a.my ? { by: 'me', bet: a.my, raise: a.his > a.my ? a.his : 0 } : a.his ? { by: 'he', bet: a.his } : {}; out.push({ t: STREET[i], b: a.board.slice(i ? i + 2 : 0, i + 3), s: up(say(d, 1) || (ip ? 'он чек, твой ход' : 'ты ходишь первым')), pot: L.pot + a.my + a.his, now: 1 }) }
  return { rows: out, ip, stack: L.stack - a.my, me: mass(L.me), he: mass(L.he) };
}
// вопрос до флопа, из которого получится раздача
function dealFull(hard, ctx) { for (let g = 0; g < 60; g++) { const d = dealPre(Math.random() < .5 ? 'open' : 'def', hard, ctx); if (d.c && canPlay(d.q, E.pre(d.q))) return d } return null }
root.Coach = { canPlay, begin, resume, play, apply, spotOf, lineOf, history, dealFull, TOPICS, mix, plays, topicOf, unit, gain, gradePre, gradePost, border, notation, against, shove, steal, what, pre, post, act, texture, dealPre, dealPost, pc, bb, sg };
if (typeof module !== 'undefined') module.exports = root.Coach;
})(typeof self !== 'undefined' ? self : globalThis);

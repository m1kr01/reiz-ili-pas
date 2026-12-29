'use strict';
{
const E = window.Engine, C = window.Coach, $ = s => document.querySelector(s), ru = E.ru, app = $('#app'), dlg = $('#dlg');
const clone = x => JSON.parse(JSON.stringify(x)), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const num = v => { const x = parseFloat(String(v).replace(/[\s\u00a0]/g, '').replace(',', '.')); return isFinite(x) && x > 0 ? x : 0 };
const sp = x => Math.round(x).toString().replace(/\B(?=(\d{3})+$)/g, '\u00a0');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const plural = (n, a, b, c) => { const d = n % 10, h = n % 100; return d === 1 && h !== 11 ? a : d > 1 && d < 5 && (h < 12 || h > 14) ? b : c };

// ---------- состояние
const STRUCT = [100, 200, 300, 400, 600, 800, 1000, 1200, 1600, 2000, 3000, 4000, 5000, 6000, 8000, 10000, 12000, 16000, 20000, 30000, 40000, 60000, 80000, 100000];
const NEW = () => ({ cards: [null, null], acts: [], myOpen: null, jamK: 1, k: 1, fl: null });
const BASE = { bb: 1000, sb: null, anteT: 'bb', ante: null, left: 10, paid: 9, shape: 1, pays: null, icm: true, oppIcm: false, avg: 20000, total: 0, avgAt: 0, struct: null, lv: 0, skin: 'graf', clk: { on: false, next: 0, mins: 15, rest: 15 * 6e4, due: 0, every: 0, in: 0, len: 10, until: 0 }, n: 5, hero: 2, ppl: [], unit: 'bb', theme: 'auto', tab: 'hand', hand: NEW() };
const KEEP = ['bb', 'sb', 'anteT', 'ante', 'left', 'paid', 'shape', 'pays', 'icm', 'oppIcm', 'avg', 'total', 'n', 'hero', 'ppl', 'hand'];
let S = clone(BASE), LOG = [], SC = { n: 0, ok: 0, run: 0, best: 0, own: 0 }, UNDO = [], LIVE = null, TR = null, NX = null, TS = { n: 0, cost: 0, run: 0, best: 0, topic: 'mix', own: 0, top: {}, err: [] };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d } catch { return d } };
S = Object.assign(S, load('rp2', {})); LOG = load('rp2log', []); SC = Object.assign(SC, load('rp2sc', {})); LIVE = load('rp2live', null); TS = Object.assign(TS, { run: SC.run, best: SC.best, own: SC.own }, load('rp2tr', {})); S.clk = { ...clone(BASE.clk), ...S.clk };
const save = () => { try { localStorage.setItem('rp2', JSON.stringify(S)); localStorage.setItem('rp2log', JSON.stringify(LOG)); localStorage.setItem('rp2tr', JSON.stringify(TS)); localStorage.setItem('rp2live', JSON.stringify(LIVE)) } catch { toast('Телефон не дал сохранить данные') } };
const snap = () => clone(Object.fromEntries(KEEP.map(k => [k, S[k]])));
// отмена не трогает блайнды и табло; table = менялся состав стола
const mark = table => { UNDO.push(clone(Object.fromEntries((table ? ['hand', 'hero', 'left', 'avg', 'total', 'n', 'ppl'] : ['hand', 'hero']).map(k => [k, S[k]])))); if (UNDO.length > 40) UNDO.shift() };

const sbv = () => S.sb ?? S.bb / 2, antev = () => S.anteT === 'none' ? 0 : S.ante ?? (S.anteT === 'bb' ? S.bb : S.bb / 8);
const who = p => (p - S.hero + S.n) % S.n;                     // место -> человек (0 = я), стеки ходят вместе с людьми
// ---------- табло: фишек в турнире столько же, поэтому средний стек растёт, когда кто-то вылетает
const setAvg = v => { S.avg = Math.max(1, v); S.total = S.avg * S.left; S.avgAt = Date.now() };
const setLeft = (v, bust) => { const o = S.left; S.left = clamp(Math.round(v), 2, 5000); if (bust || Date.now() - S.avgAt > 12e4) S.avg = S.total / S.left; else S.total = S.avg * S.left; return o };
// ---------- уровни блайндов
// строка структуры: b — большой блайнд, s и a — малый и анте, если отличаются от обычных
const nice = x => { const p = 10 ** Math.max(0, Math.floor(Math.log10(x)) - 1); return Math.round(x / p) * p };
const nextBB = () => S.struct[S.lv + 1]?.b ?? nice(S.bb * 1.4);
function setLv(i) { i = Math.max(0, i); while (i >= S.struct.length) S.struct.push({ b: nice(S.struct[S.struct.length - 1].b * 1.4), s: null, a: null }); S.lv = i; const x = S.struct[i]; S.bb = x.b; S.sb = x.s; S.ante = x.a; S.clk.due = 0 }
const idle = () => !S.hand.cards.some(c => c !== null) && !S.hand.acts.some(Boolean);
const clkHead = () => onBreak() ? 'перерыв ' + mmss(S.clk.until - Date.now()) : S.clk.due ? `потом ${short(nextBB())}` : 'рост через ' + mmss(leftMs());
const onBreak = () => S.clk.on && S.clk.until > Date.now(), leftMs = () => S.clk.on ? Math.max(0, S.clk.next - Math.max(Date.now(), S.clk.until)) : S.clk.rest, clkText = () => onBreak() ? 'перерыв ' + mmss(S.clk.until - Date.now()) : S.clk.due ? 'ждут раздачи' : mmss(leftMs()), mmss = ms => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') };
function raise() { if (LIVE) return 0; let t = 0; while (S.clk.due > 0) { const d = S.clk.due - 1; setLv(S.lv + 1); S.clk.due = d; t = 1 } if (t) toast(`Новый уровень: ${short(sbv())}/${short(S.bb)}${S.anteT === 'none' ? '' : `, анте ${short(antev())}`}`); return t }
// новый уровень действует со следующей раздачи; если телефон забыли на часы, таймер встаёт на паузу
function tick() {
  if (LIVE) return; const c = S.clk, len = c.mins * 6e4, was = c.until;
  if (c.on && Date.now() >= c.next) {
    let k = 0; while (Date.now() >= c.next && k < 7) { k++; let from = c.next; if (c.every && --c.in <= 0) { c.in = c.every; from = c.until = c.next + c.len * 6e4 } c.next = from + len }
    if (k > 6) { Object.assign(c, { on: false, rest: len, until: 0 }); toast('Таймер уровней остановлен: прошло слишком много времени') } else { c.due += k; if (onBreak()) toast('Перерыв. Таймер продолжит сам'); else if (!idle()) toast('Уровень закончился: блайнды вырастут со следующей раздачи') }
    save(); if (idle()) raise(); go(); resheet();
  } else if (was && was <= Date.now()) { c.until = 0; save(); draw(); resheet() }
  document.querySelectorAll('[data-clk]').forEach(e => e.textContent = e.dataset.clk ? clkHead() : clkText());
}
const resheet = () => { if (sheet?.t === 'blinds' && document.activeElement?.tagName !== 'INPUT') drawSheet() };
const chips = p => S.ppl[who(p)] ?? S.avg, inBB = c => c / S.bb;
const SHAPES = [['Плавные', .55], ['Обычные', .9], ['Крутые', 1.35]];
const pays = () => { if (S.pays) { const t = S.pays.reduce((a, b) => a + b, 0) || 1; return S.pays.map(x => 100 * x / t) } const w = Array.from({ length: S.paid }, (_, i) => (i + 1) ** -SHAPES[S.shape][1]), t = w.reduce((a, b) => a + b, 0); return w.map(x => 100 * x / t) };
function fix() {
  if (!S.struct) { S.struct = (S.levels || STRUCT).map(b => ({ b, s: null, a: null })); delete S.levels; delete S.nxt; let i = S.struct.findIndex(x => x.b >= S.bb); if (i < 0) i = S.struct.length; if (S.struct[i]?.b !== S.bb) S.struct.splice(i, 0, { b: S.bb, s: null, a: null }); Object.assign(S.struct[i], { s: S.sb, a: S.ante }); S.lv = i }
  S.bb = Math.max(1, S.bb); S.left = clamp(Math.round(S.left), 2, 5000); S.n = clamp(S.n, 2, 9); if (S.left < S.n) S.n = S.left; S.paid = clamp(S.paid, 1, 60); S.hero = clamp(S.hero, 0, S.n - 1); S.ppl.length = S.n; S.avg = Math.max(1, S.avg); if (!S.total) S.total = S.avg * S.left;
  const A = S.hand.acts; A.length = S.n; for (let i = 0; i < S.n; i++) A[i] = i === S.hero ? null : A[i] || null;
}
// средний стек за другими столами: всё, чего нет за моим
const others = () => { const k = S.left - S.n; if (k <= 0) return S.avg; let t = S.total; for (let p = 0; p < S.n; p++) t -= chips(p); return clamp(t / k, S.avg * .3, S.avg * 2) };
const Qr = () => ({ n: S.n, stacks: Array.from({ length: S.n }, (_, p) => +inBB(chips(p)).toFixed(3)), sb: sbv() / S.bb, anteType: S.anteT, ante: antev() / S.bb, icm: S.icm, left: S.left, avg: inBB(others()), pays: pays(), oppIcm: S.oppIcm, hero: S.hero, acts: S.hand.acts, jamK: S.hand.jamK, myOpen: S.hand.myOpen });
const handIx = c => { const a = 12 - (c[0] >> 2), b = 12 - (c[1] >> 2); return E.hi(a, b, (c[0] & 3) === (c[1] & 3)) };
const full = () => S.hand.cards[0] !== null && S.hand.cards[1] !== null;

// ---------- связь с расчётом
function lane(kill) {
  let w, id = 0, cur = null; const P = {};
  // ошибка уже остановленного потока не должна ронять новый; если поток не загрузился, пробуем ещё раз
  const up = (again = 1) => { const me = w = new Worker('worker.js'); let live = 0; me.onmessage = e => { live = 1; const { id: i, r, err } = e.data, p = P[i]; if (i === cur) cur = null; delete P[i]; if (p) err ? p[1](Error(err)) : p[0](r) }; me.onerror = () => { if (me !== w) return; if (again && !live) { me.terminate(); up(0); for (const i in P) w.postMessage(P[i][2]) } else for (const i in P) { P[i][1](Error('Расчёт не запустился')); delete P[i] } } };
  up(); return (fn, a) => { if (kill && cur !== null) { w.terminate(); for (const i in P) delete P[i]; up() } return new Promise((ok, no) => { cur = ++id; const m = { id, fn, a }; P[id] = [ok, no, m]; w.postMessage(m) }) };
}
const fast = lane(false), slow = lane(true);
let PRE = null, PRESS = null, POST = null, INFO = null, errText = '', kPre = '', kPost = '';
function calc() {
  const q = { ...Qr(), hand: full() ? handIx(S.hand.cards) : 0 }, key = JSON.stringify(q);
  if (key !== kPre) { kPre = key; fast('pre', q).then(r => { if (key === kPre) { PRE = r; errText = ''; draw() } }).catch(e => { if (key === kPre) { PRE = null; errText = e.message; draw() } }); const pq = { ...q, acts: [], hand: 0, icm: true }; if (S.icm) fast('press', pq).then(r => { if (key === kPre) { PRESS = r; draw(); if (sheet?.t === 'left' && document.activeElement?.tagName !== 'INPUT') drawSheet() } }).catch(() => { }); else PRESS = null }
  const f = S.hand.fl; if (!f || !full()) { kPost = ''; POST = INFO = null; return }
  const a = { q, line: { type: f.type, agg: f.agg, v: f.v, size: f.size || undefined }, opp: f.opp, k: S.hand.k, pot0: f.pot0, hist: f.hist, hero: S.hand.cards, board: f.board, my: f.my, his: f.his }, k2 = JSON.stringify(a); if (k2 === kPost) return; kPost = k2; if (POST) POST.old = 1;
  const okk = fn => r => { if (k2 === kPost) { fn(r); draw() } }, bad = e => { console.error(e.message); if (k2 === kPost) { POST = { err: 'Не получилось посчитать. Проверь карты и ставки.' }; draw() } };
  fast('line', a).then(okk(r => INFO = r)).catch(bad);
  if (f.board.length < 3) return;
  if (f.opp > 1) return void slow('post', a).then(okk(r => POST = r)).catch(bad);
  slow('post', { ...a, iters: 120 }).then(r => { if (k2 !== kPost) return; POST = { ...r, rough: 1 }; draw(); return slow('post', a).then(okk(r => POST = r)) }).catch(bad);
}

// ---------- кусочки разметки
const RK = r => '23456789TJQKA'[r] === 'T' ? '10' : '23456789TJQKA'[r], SN = ['пики', 'червы', 'бубны', 'трефы'], suit = s => `<svg aria-hidden="true"><use href="#u${s}"/></svg>`;
const card = (c, cls = '', at = '') => c === null || c === undefined ? `<button class="card no ${cls}" ${at} aria-label="Выбрать карту">+</button>` : `<button class="card s${c & 3} ${cls}" ${at} aria-label="${RK(c >> 2)} ${SN[c & 3]}"><b>${RK(c >> 2)}</b>${suit(c & 3)}</button>`;
const still = (c, cls = '') => `<span class="card s${c & 3} ${cls}" role="img" aria-label="${RK(c >> 2)} ${SN[c & 3]}"><b>${RK(c >> 2)}</b>${suit(c & 3)}</span>`;
const rnd = c => { const st = S.bb >= 1000 ? 100 : S.bb >= 100 ? 10 : 1; return Math.round(c / st) * st };
const amt = bb => S.unit === 'bb' ? ru(bb) + '\u00a0ББ' : sp(rnd(bb * S.bb)), amt2 = bb => S.unit === 'bb' ? sp(rnd(bb * S.bb)) + ' фишек' : ru(bb) + ' ББ';
const stk = c => S.unit === 'bb' ? ru(inBB(c), inBB(c) < 20 ? 1 : 0) : c >= 1e6 ? ru(c / 1e6, 2) + 'М' : c >= 10000 ? ru(c / 1000, 1) + 'к' : sp(c);
const seg = (a, list, val, extra = '') => `<div class="seg" role="group">${list.map(([v, t]) => `<button data-a="${a}" data-v="${v}" aria-pressed="${String(v) === String(val)}" ${extra}>${t}</button>`).join('')}</div>`;
const sw = (a, on, label) => `<button class="sw" role="switch" aria-checked="${!!on}" data-a="${a}" aria-label="${label}"></button>`;
const VERB = { f: 'Пас', c: 'Колл', r: 'Рейз', j: 'Олл-ин', l: 'Лимп', k: 'Чек', x: 'Чек', b: 'Ставка' };
const pos = p => E.pn(p, S.n);
const stage = () => S.left <= S.paid ? S.left <= 9 ? 'Финалка' : 'В призах' : S.left === S.paid + 1 ? 'Баббл' : `До призов ${S.left - S.paid}`;

const avgBf = () => { const b = PRESS && S.icm ? PRESS.bf.filter(x => x !== null) : []; return b.length ? b.reduce((x, y) => x + y, 0) / b.length : 1 };
const ICO = { up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V5M5.500 11.500 12 5l6.500 6.500"/></svg>', sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400"/></svg>', moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/></svg>' };
const isDark = () => document.documentElement.dataset.theme === 'dark';
const flipBtn = () => `<button class="ic" data-a="flip" aria-label="${isDark() ? 'Включить светлую тему' : 'Включить тёмную тему'}">${isDark() ? ICO.sun : ICO.moon}</button>`, hd = t => `<div class="hd"><span>${t}</span>${flipBtn()}</div>`;
// всё, что меняется по ходу турнира, — в одном месте над столом
const cell2 = (id, l, v, less, more) => `<div class="cell"><button data-a="${id}" data-v="${id === 'st' ? 'left:-1' : -1}" aria-label="${less}">−</button><span><span class="lb">${l}</span><span class="num">${v}</span></span><button data-a="${id}" data-v="${id === 'st' ? 'left:1' : 1}" aria-label="${more}">+</button></div>`;
function vTop() {
  const an = S.anteT === 'none' ? 'без анте' : `анте ${short(antev())}`, my = S.ppl[0] ?? S.avg;
  return `<div class="top"><button class="lv" data-a="sh" data-v="blinds" aria-label="Структура блайндов"><b class="${(t => t.length > 13 ? 'xl' : t.length > 10 ? 'lg' : '')(sp(sbv()) + '/' + sp(S.bb))}">${sp(sbv())}/${sp(S.bb)}</b><span class="lb">${an} · ${(S.clk.on || S.clk.due) && !LIVE ? `<span data-clk="1">${clkHead()}</span>` : `потом ${short(nextBB())}`}</span></button><button class="up" data-a="lvl" data-v="1" ${LIVE ? 'disabled' : ''}>${ICO.up}<span>Поднять<br>блайнды</span></button>${flipBtn()}</div>
<div class="qs">${cell2('seats', 'За столом', S.n, 'За столом меньше', 'За столом больше')}${cell2('st', 'В турнире', S.left, 'В турнире меньше', 'В турнире больше')}
<label class="cell in"><span><span class="lb">Мой стек</span><input inputmode="decimal" data-i="mystack" value="${sp(my)}"></span><span class="bb">${ru(inBB(my), inBB(my) < 20 ? 1 : 0)} ББ</span></label><label class="cell in"><span><span class="lb">Средний стек</span><input inputmode="decimal" data-i="avg" value="${sp(S.avg)}"></span><span class="bb">${ru(inBB(S.avg), inBB(S.avg) < 20 ? 1 : 0)} ББ</span></label></div>`;
}
const short = x => x >= 1e6 ? ru(x / 1e6, 2) + 'М' : x >= 10000 ? ru(x / 1000, 1) + 'к' : Number.isInteger(x) ? sp(x) : ru(x, 1);
// стол: я всегда внизу, остальные по часовой стрелке; баттон — фишка, её можно двигать
const btnPos = n => n === 2 ? 0 : n - 3;
function ring(q, hero, acts, val, click, mid) {
  let ag = 0; const n = q.n, bp = btnPos(n), T = Array(n), at = p => { const t = 2 * Math.PI * ((p - hero + n) % n) / n; return [-Math.sin(t), Math.cos(t)] }, xy = ([x, y], dx = 0, dy = 0) => `left:calc(50% + ${(x * 41).toFixed(2)}% + ${dx}px);top:calc(50% + ${y.toFixed(3)}*(50% - 27px) + ${dy}px)`;
  for (let p = 0; p < n; p++) {
    const a = acts[p]; let t = '', c = ''; if (p === hero) t = 'я'; else if (!a || a.t === 'f') { const f = a || p < hero; t = f ? 'пас' : 'ждёт'; if (f) c = 'out' }
    else if (a.t === 'r') { t = (ag || p > hero ? '3-бет' : 'рейз') + (a.size ? ' ' + (S.unit === 'bb' ? ru(a.size) : short(rnd(a.size * S.bb))) : ''); c = 'r' } else if (a.t === 'j') { t = 'олл-ин'; c = 'j' } else if (a.t === 'c') { t = 'колл'; c = 'c' } else if (a.t === 'l') { t = 'лимп'; c = 'c' } else if (a.t === 'x') t = 'чек'; else if (0) { } else if (a.t === '4') { t = '4-бет'; c = 'r' } else if (a.t === '4j') { t = 'олл-ин'; c = 'j' }
    if (a && 'rj'.includes(a.t)) ag++; const [v, avg] = val(p);
    T[p] = `<${click ? 'button' : 'div'} class="seat ${p === hero ? 'me' : ''} ${c} ${avg ? 'avg' : ''}" style="${xy(at(p))}" ${click ? `data-a="seat" data-v="${p}"` : ''}><b>${E.pn(p, n)}</b><span class="num">${v}</span><i>${t}</i></${click ? 'button' : 'div'}>`;
  }
  const b = at(bp), d = xy(b, b[0] > .05 ? -31 : 31, b[1] > 0 ? -26 : 26); return `<div class="tbl"><div class="oval"></div>${T.join('')}<div class="mid">${mid}</div><${click ? 'button data-a="dealer" aria-label="Передвинуть баттон на следующего"' : 'div'} class="dbt" style="${d}"><span>D</span></${click ? 'button' : 'div'}></div>`;
}
// частоты руки: одинаковые действия складываем
function mixOf(r, h) { const o = {}; r.kinds.forEach((k, i) => { o[k] = (o[k] || 0) + r.mix[h * 4 + i] }); return Object.entries(o).filter(x => x[1] > .015).sort((a, b) => b[1] - a[1]) }
const bars = L => `<div class="mixes">${L.map(x => `<div class="mx1"><span>${x.t}</span><span class="trk"><i class="b-${x.k}" style="width:${Math.max(1, x.f * 100)}%"></i></span><span class="num">${Math.round(x.f * 100)}%</span></div>`).join('')}</div>`;
const facts = L => L.length ? `<div class="facts">${L.slice(0, 3).map(f => `<div><span class="lb">${f[0]}</span><span class="num">${String(f[1]).replace(/ рук$/, '')}</span></div>`).join('')}</div>` : '';
const isShove = (r, k) => k === 'j' || k === 'r' && r.eff && r.size >= r.eff * .95;
function preName(r, k) {
  if (k === 'r' && !isShove(r, k)) return ['Рейз', `до ${amt(r.size)}, это ${amt2(r.size)}`];
  if (k === 'c' && r.stake) return ['Колл', `на олл-ин: ещё ${amt(r.cost)}, это ${amt2(r.cost)}`];
  if (k === 'c') return ['Колл', 'уравнять и смотреть флоп']; if (k === 'l') return [r.kind.k === 'limp' ? 'Уравнять' : 'Лимп', 'доплатить до 1 ББ'];
  if (k === 'k') return ['Чек', 'флоп бесплатно']; if (k === 'f') return ['Пас', '']; const m = inBB(chips(S.hero)); return ['Олл-ин', `${amt(m)}, это ${amt2(m)}`];
}
function edge(r, h, k) { const L = mixOf(r, h); if (L[0][1] < .75) return 'На границе: оба решения близки'; if (!r.ev) return ''; const e = r.ev[h]; if (r.evU === 'bb') return Math.abs(e) < .06 ? 'На границе: разница почти нулевая' : k === 'f' ? '' : `выгоднее паса на ${ru(e, e < 1 ? 2 : 1)} ББ`; return '' }
const COL = { r: 'var(--r)', b: 'var(--r)', j: 'var(--j)', c: 'var(--c)', l: 'var(--c)', f: 'var(--panel)', k: 'var(--panel)' };
function grid(r, hand) {
  const used = new Set(); let o = ''; for (let h = 0; h < 169; h++) { const L = mixOf(r, h).sort((a, b) => 'jrclkf'.indexOf(a[0]) - 'jrclkf'.indexOf(b[0])); let p = 0; const play = 1 - (L.find(x => x[0] === 'f' || x[0] === 'k')?.[1] || 0); const tot = L.reduce((a, x) => a + x[1], 0); L.forEach(x => used.add(x[0])); const g = L.map(([k, f]) => { const q = p; p += 100 * f / tot; return `${COL[k]} ${q.toFixed(0)}% ${p.toFixed(0)}%` }); o += `<button data-a="cell" data-v="${h}" class="${play > .9 ? L.slice().sort((a, b) => b[1] - a[1])[0][0] === 'j' ? 'y' : 'p' : play > .3 ? 'q' : ''} ${h === hand ? 'on' : ''}" style="background:${L.length === 1 ? COL[L[0][0]] : `linear-gradient(90deg,${g})`}" aria-label="${E.hn(h)}: ${VERB[L.slice().sort((a, b) => b[1] - a[1])[0][0]]}">${E.hn(h).replace(/[so]$/, '')}</button>` }
  return `<div class="rng">${o}</div><div class="key">${['j', 'r', 'c', 'l', 'k', 'f'].filter(k => used.has(k)).map(k => `<span><i style="background:${k === 'f' || k === 'k' ? 'var(--mut)' : COL[k]}"></i>${VERB[k]}</span>`).join('')}</div>`;
}
const gridOf = p => { let o = ''; for (let h = 0; h < 169; h++) { const w = Math.round(p[h] * 100); o += `<button tabindex="-1" class="${w > 90 ? 'p' : w > 30 ? 'q' : ''}" style="background:linear-gradient(90deg,var(--r) ${w}%,var(--panel) ${w}%)">${E.hn(h).replace(/[so]$/, '')}</button>` } return `<div class="rng">${o}</div>` };

// ---------- экран раздачи
let cell = null, showRange = false, side = 'me';
const VB = k => ({ r: 'r', b: 'r', j: 'j', c: 'c', l: 'c' })[k] || 'f', verdict = (k, cards, t, d, cls = '') => `<section class="vb v-${k} ${cls}">${cards}<div class="say" aria-live="polite">${t ? `<div class="v">${t}</div>` : ''}${d ? `<p>${d}</p>` : ''}</div></section>`;
const curSt = () => S.hand.fl ? S.hand.fl.board.length - 2 : 0;
const streets = () => { const c = curSt(); return `<div class="st" role="group" aria-label="Улица">${['Префлоп', 'Флоп', 'Тёрн', 'Ривер'].map((t, i) => `<button data-a="str" data-v="${i}" class="${i < c ? 'dn' : ''}" ${i === c ? 'aria-current="step"' : ''}>${t}</button>`).join('')}</div>` };
function vMid() {
  const f = S.hand.fl, c = curSt(), m = avgBf(), pot = f ? POST?.potNow ?? INFO?.pot : PRE?.pot;
  return `<span class="pot">${pot ? 'Банк ' + amt(pot) : ''}</span><div class="board">${Array.from({ length: 5 }, (_, i) => f && i < f.board.length ? card(f.board[i], 'k', `data-a="bd" data-v="${i}"`) : `<button class="card no k" data-a="str" data-v="${Math.min(3, c + 1)}" aria-label="Открыть карты на столе">${!c && i < 3 || c && i === f.board.length ? '+' : ''}</button>`).join('')}</div><button class="lb" data-a="sh" data-v="left">${stage()}${S.icm && m > 1.02 ? `, риск ×${ru(m, 1)}` : ''}</button>`;
}
function vHand() {
  const H = S.hand, f = H.fl, got = full(), h = got ? handIx(H.cards) : null; let o = f ? '' : vTop();
  if (LIVE) o = `<div class="ban row"><span class="sm">Разбор раздачи из дневника</span><button class="lnk" data-a="back">Вернуться в турнир</button></div>` + o;
  o += ring({ n: S.n }, S.hero, H.acts, p => [stk(chips(p)), who(p) && S.ppl[who(p)] == null], 1, vMid()) + (f ? '' : `<div class="row tl"><button class="lnk sm" data-a="sh" data-v="stacks">Стеки всех игроков</button><button class="lnk sm" data-a="sh" data-v="moved">Другой стол</button></div>`) + streets();
  const cards = `<div class="cards">${H.cards.map((c, i) => card(c, '', `data-a="cards" data-v="${i}"`)).join('')}</div>`;
  if (f && got) return o + vPost(cards);
  const r = PRE; if (errText && !r) return o + verdict('n', cards, '', 'Не удалось загрузить таблицы. Открой приложение один раз с интернетом.');
  if (!r) return o + verdict('n', cards, '', 'Загружаю таблицы…');
  if (r.free) return o + verdict('n', cards, 'Банк твой', 'Все сбросили. Если кто-то вошёл, нажми на его место.');
  if (!got) o += verdict('n', cards, '', 'Выбери свои карты. Если соперник сделал ход, нажми на его место за столом.');
  else { const L = mixOf(r, h), k = L[0][0], [t, d] = preName(r, k), e = edge(r, h, k); o += verdict(isShove(r, k) ? 'j' : VB(k), cards, isShove(r, k) ? 'Олл-ин' : t, [d, e && d ? e[0].toUpperCase() + e.slice(1) : e].filter(Boolean).join('. ') || (r.evU === 'pr' ? 'Играть эту руку здесь невыгодно' : 'Рука слишком слабая для этого места')); if (L.length > 1) o += bars(L.map(([k, f]) => ({ k, f, t: preName(r, k)[0] + (k === 'r' && !isShove(r, k) ? ' ' + amt(r.size) : '') }))); o += facts(r.facts.filter(x => x[0] !== 'В банке')) }
  const kd = r.kind.k;
  if (kd === 're') o += `<div class="sec"><div class="row"><span>Мой рейз был до</span><div style="width:130px">${`<input class="fld" inputmode="decimal" data-i="myopen" value="${H.myOpen ? ru(H.myOpen) : ''}" placeholder="${ru(r.open || 2.2)}" aria-label="Размер моего рейза в ББ">`}</div></div></div>`;
  if (r.stake) o += `<div class="sec"><span class="sm mut">Как широко он ставит олл-ин</span>${seg('jamk', [[.6, 'Уже'], [1, 'Обычно'], [1.5, 'Шире'], [2.2, 'Очень широко']], H.jamK)}</div>`;
  if (got) o += `<div class="sec"><h2>Почему так</h2><div class="why">${r.why.map(x => `<p>${esc(x)}</p>`).join('')}${r.notes.map(x => `<p class="n sm">${esc(x)}</p>`).join('')}</div></div>`;
  const pl = (() => { let a = 0; for (let i = 0; i < 169; i++) { const m = mixOf(r, i); a += E.CW[i] * m.reduce((z, x) => z + (x[0] === 'f' || x[0] === 'k' ? 0 : x[1]), 0) } return Math.round(a / 13.26) })();
  const my = side === 'me' || !r.range; o += `<div class="sec"><div class="row"><h2>${my ? `Мои руки: ${pl}%` : `Олл-ин ${r.rangeWho}: ${Math.round(E.mass(r.range) * 100)}%`}</h2>${r.range ? `<button class="lnk" data-a="side">${my ? 'Показать его' : 'Показать мои'}</button>` : ''}</div>${my ? grid(r, h) : gridOf(r.range)}<p class="sm mut">${my && cell !== null ? `<b>${E.hn(cell)}</b>: ` + mixOf(r, cell).map(x => `${VERB[x[0]].toLowerCase()} ${Math.round(x[1] * 100)}%`).join(', ') : 'Выше диагонали одна масть, ниже разные. ' + (my ? 'Нажми на клетку, чтобы увидеть частоты.' : '')}</p></div>`;
  return o + foot(got);
}
const foot = got => `<div class="sec">${got ? `<button class="lnk" data-a="keep">Сохранить раздачу в дневник</button>` : ''}<p class="sm mut">Подсказки во время раздачи запрещены правилами турниров и онлайн-румов. Пользуйся между раздачами и дома.</p></div>`;
const STR = ['Флоп', 'Тёрн', 'Ривер'], street = f => f.board.length - 3;
const lineText = f => { const v = pos(f.v), t = f.type, me = f.agg === 'me'; return t === 'jam' ? `Олл-ин ${v}, я уравнял` : t === 'limp' ? `Лимп, соперник ${v}` : t === 'open' ? me ? `Мой рейз, ${v} уравнял` : `Рейз ${v}, я уравнял` : me ? `Мой 3-бет, ${v} уравнял` : `3-бет ${v}, я уравнял` };
function vPost(cards) {
  const f = S.hand.fl, r = POST, I = INFO, n = f.board.length; let o = '';
  if (!r || r.err) return o + verdict('n', cards, '', r ? esc(r.err) : 'Считаю…') + bets(f, I) + foot(1);
  const L = groups(r), b = L[0], end = r.stack - f.my <= 1e-6 || r.stack <= 1e-6; let title = '', sub = '';
  if (end) { title = Math.round(r.eq * 100) + '%'; sub = 'Все фишки в банке. Это шансы выиграть вскрытие.' }
  else { title = b.k === 'j' ? 'Олл-ин' : b.k === 'b' && r.toCall ? 'Рейз' : VERB[b.k]; if (b.k === 'b') sub = `${r.toCall ? 'до ' : ''}${amt(b.to)}, это ${amt2(b.to)}`; else if (b.k === 'j') sub = `${amt(b.to)}, это ${amt2(b.to)}`; else if (b.k === 'c') sub = `ещё ${amt(r.toCall)}, это ${amt2(r.toCall)}`; const ev = r.acts.filter(a => a.ev !== undefined && a.f > .02).map(a => a.ev), all = r.acts.filter(a => a.ev !== undefined).map(a => a.ev); if (b.f < .7) sub += (sub ? '. ' : '') + 'На границе, решения близки'; else if (all.length > 1 && ev.length) { const s = [...all].sort((x, y) => y - x); if (s[0] - s[1] > .15 * r.potNow && b.k !== 'f') sub += (sub ? '. ' : '') + 'Разница с другими вариантами большая' } }
  o += verdict(end ? 'n' : VB(b.k), cards, title, sub || esc(r.name), r.old ? 'busy' : '');
  if (!end) { const A = r.acts.filter(a => a.f > .015).sort((x, y) => y.f - x.f).slice(0, 4); if (A.length > 1) o += bars(A.map(a => ({ k: a.all ? 'j' : a.k, f: a.f, t: a.all && a.k === 'b' ? 'Олл-ин' : a.k === 'b' ? `${r.toCall ? 'Рейз' : 'Ставка'} ${amt(a.to)}` : VERB[a.k] }))) }
  o += facts([['Мои шансы', Math.round(r.eq * 100) + '%'], r.toCall ? ['Нужно', Math.round(r.need * 100) + '%'] : ['Он впереди', Math.round(r.ahead * 100) + '%'], ['В стеке', amt(r.stack)]]);
  o += bets(f, { ...r });
  o += `<div class="sec"><h2>Почему так</h2><div class="why">${postWhy(r, f, b, end).map(x => `<p>${x}</p>`).join('')}</div></div>`;
  const C = [['сильные', 'var(--r)'], ['пара', 'var(--j)'], ['дро', 'var(--c)'], ['слабые', 'var(--mut)']];
  o += `<div class="sec"><h2>Что у него может быть</h2><div class="comp">${r.comp.map((x, i) => `<i style="flex:${Math.max(x, .001)};background:${C[i][1]}"></i>`).join('')}</div><div class="key">${r.comp.map((x, i) => `<span><i style="background:${C[i][1]}"></i>${C[i][0]} ${Math.round(x * 100)}%</span>`).join('')}</div>${seg('k', [[.6, 'Играет узко'], [1, 'Обычно'], [1.5, 'Широко']], S.hand.k)}</div>`;
  return o + foot(1);
}
function groups(r) { const m = {}; for (const a of r.acts) { const k = a.all && a.k === 'b' ? 'j' : a.k, g = m[k] ??= { k, f: 0, to: 0, top: -1, ev: a.ev }; g.f += a.f; if (a.f > g.top) { g.top = a.f; g.to = a.to; g.ev = a.ev; g.pct = a.pct } } return Object.values(m).sort((a, b) => b.f - a.f) }
function postWhy(r, f, b, end) {
  const W = [], E1 = Math.round(r.eq * 100), last = f.board.length === 5; W.push(`У тебя: ${r.name.toLowerCase()}${r.cat && r.cat === r.bcat ? ', но она лежит на столе и общая для всех' : ''}${r.draw.t.length ? ` и ${r.draw.t.join(', ')}` : ''}.${r.draw.outs && !last ? ` Усиливают ${r.draw.outs} ${plural(r.draw.outs, 'карта', 'карты', 'карт')}: на следующей это около ${Math.round(100 * r.draw.outs / (50 - f.board.length))}%.` : ''}`);
  if (end) return W; const ev = k => r.acts.find(a => a.k === k)?.ev;
  if (r.toCall) { W.push(`Доплатить ${amt(r.toCall)} в банк ${amt(r.potNow)}: нужно выигрывать от ${Math.round(r.need * 100)}% раз, у тебя против его рук около ${E1}%.`);
    if (b.k === 'f' && r.eq > r.need) W.push('Шансов по цене хватает, но дальше придётся платить ещё, и часть побед ты не заберёшь. Поэтому пас.');
    if (b.k === 'c' && r.eq < r.need) W.push('Чистых шансов чуть меньше цены, но, когда рука соберётся, можно выиграть ещё.');
    if ((b.k === 'b' || b.k === 'j') && r.eq < .5) W.push('Это полублеф или блеф: рейз выигрывает, когда он сбрасывает. Против того, кто не умеет сбрасывать, лучше пас или колл.'); else if (b.k === 'b' || b.k === 'j') W.push('Ты впереди большинства рук, с которыми он продолжит, поэтому повышай ради денег.') }
  else { W.push(`Против его рук ты выигрываешь около ${E1}% раз${!last ? ', если досмотреть все карты' : ''}. Прямо сейчас он впереди в ${Math.round(r.ahead * 100)}% случаев.`);
    if (b.k === 'b' || b.k === 'j') W.push(r.eq > .55 ? 'Ставь ради денег: худшие руки заплатят, а дро не получат карту бесплатно.' : 'Это блеф или полублеф: ставка выигрывает, когда он сбрасывает. Против того, кто платит всегда, выбирай чек.');
    else W.push(r.eq > .6 ? 'Чек с сильной рукой: он сам поставит чаще, чем заплатит. Если ставит, продолжай.' : r.eq > .35 ? 'Рука средняя: от ставки уйдут слабые карты, а заплатят в основном сильные.' : 'Рука слабая, и он редко сбросит достаточно. Экономь фишки.') }
  const a = r.acts.filter(x => x.ev !== undefined && x.k !== 'f').sort((x, y) => y.ev - x.ev); if (a.length > 1 && a[0].ev - a[a.length - 1].ev > .05) W.push(`Ожидание: ${a.slice(0, 3).map(x => `${x.all && x.k === 'b' ? 'олл-ин' : x.k === 'b' ? (r.toCall ? 'рейз ' : 'ставка ') + ru(x.to) : VERB[x.k].toLowerCase()} ${x.ev >= 0 ? '+' : '−'}${ru(Math.abs(x.ev), 2)}`).join(', ')} ББ.`);
  if (r.bf > 1.08) W.push(`Из-за выплат проигранная фишка дороже выигранной в ${ru(r.bf)} раза, это учтено.`);
  if (f.opp > 1) W.push('Против нескольких соперников работает простое правило: шансы против цены. Блефуй редко.');
  if (r.rough) W.push('<span class="mut">Уточняю расчёт…</span>'); return W;
}
const near = (a, b) => Math.abs(a - b) < .06;
const SZ = [[1 / 3, '⅓'], [.5, '½'], [.75, '¾'], [1, 'Банк']], r1 = x => Math.round(x * 10) / 10;
function bets(f, I) {
  if (!I || I.stack <= 1e-6) return `<div class="sec"><button class="lnk" data-a="sh" data-v="line">${lineText(f)}</button></div>`; const P = I.pot, st = r1(I.stack), opts = SZ.map(([x, t]) => [Math.min(r1(P * x), st), t]).filter((x, i, a) => x[0] < st && (!i || x[0] !== a[i - 1][0]));
  const re = f.my > 0, custom = f.his > 0 && !opts.some(x => near(x[0], f.his)) && !near(f.his, st);
  return `<div class="sec"><div class="row"><h2>${re ? 'Он перебил мою ставку' : I.ip ? 'Он ходит первым' : 'Я хожу первым'}</h2><button class="lnk" data-a="rer">${re ? 'Отменить' : 'Он перебил меня'}</button></div>${re ? `<div class="f2"><label>Моя ставка, ББ<input class="fld" inputmode="decimal" data-i="my" value="${ru(f.my)}"></label><label>Его рейз до, ББ<input class="fld" inputmode="decimal" data-i="his" value="${ru(f.his)}"></label></div>`
    : `<div class="seg"><button data-a="his" data-v="0" aria-pressed="${!f.his}">${I.ip ? 'Чек' : 'Мой ход'}</button>${opts.map(x => `<button data-a="his" data-v="${x[0]}" aria-pressed="${near(x[0], f.his)}">${x[1]}</button>`).join('')}<button data-a="his" data-v="${st}" aria-pressed="${near(f.his, st)}">Олл-ин</button></div><div class="row"><span class="sm mut">${I.ip ? 'Его ставка' : 'Ставка после моего чека'}, ББ</span><div style="width:130px"><input class="fld" inputmode="decimal" data-i="his" value="${f.his ? ru(f.his) : ''}" placeholder="${custom ? '' : 'своя'}" aria-label="Ставка соперника в ББ"></div></div>`}
  <button class="lnk" data-a="sh" data-v="line">${lineText(f)}. Банк улицы ${amt(P)}, в стеке ${amt(st)}${f.opp > 1 ? `, соперников ${f.opp}` : ''}</button></div>`;
}

// ---------- нижняя кнопка: всегда следующий шаг
function barHtml() {
  if(S.tab==='train'&&studying)return '';
  if (S.tab === 'train' && TR && (TR.a !== undefined || TR.t === 'end')) { const g = TR.t !== 'end' && canGo(TR), main = TS.topic === 'full' || TR.st; if (!g) return `<div><button class="btn pri" data-a="deal">Следующая раздача</button></div>`; const w = TR.t === 'post' && step(TR).over ? 'Чем закончилось' : 'Играть дальше'; return `<div><button class="btn ${main ? '' : 'pri'}" data-a="deal">${main ? 'Новая' : 'Следующая'}</button><button class="btn ${main ? 'pri' : ''}" style="flex-grow:${main ? 2 : 1}" data-a="goon" ${TR.busy ? 'disabled' : ''}>${TR.busy ? 'Соперник думает…' : w}</button></div>` } if (S.tab !== 'hand') return ''; const f = S.hand.fl, r = PRE; let t = 'Выбрать карты', a = 'cards', dis = '';
  if (full()) { if (!f) { t = 'Флоп'; a = 'flop'; if (!r) dis = 'disabled' } else if (f.board.length < 5) { t = STR[f.board.length - 2]; a = 'next'; if (INFO && INFO.stack <= 1e-6) t += '' } else { t = 'След. раздача'; a = 'new' } }
  return `<div><button class="btn sq" data-a="undo" aria-label="Отменить последнее действие" ${UNDO.length ? '' : 'disabled'}><svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button>${a === 'new' ? '' : `<button class="btn" data-a="new">След. раздача</button>`}<button class="btn pri" data-a="${a}" ${dis}>${t}</button></div>`;
}

// ---------- экран турнира
function stepper(id, v, ph = '', a = '−', b = '+') { return `<div class="stp"><button data-a="st" data-v="${id}:-1" aria-label="Меньше">${a}</button><input class="fld" inputmode="decimal" data-i="${id}" value="${v}" placeholder="${ph}"><button data-a="st" data-v="${id}:1" aria-label="Больше">${b}</button></div>` }
const gBlinds = () => `<div class="grp"><div class="row"><h2>Структура</h2><span class="sm mut">нажми на номер, чтобы перейти</span></div><div class="lr h"><span>Ур.</span><span>Малый</span><span>Большой</span><span>${S.anteT === 'none' ? '' : 'Анте'}</span><span></span></div><div class="lvs">${S.struct.map((x, i) => { const at = `inputmode="decimal" data-k="${i}"`, an = S.anteT === 'bb' ? x.b : x.b / 8; return `<div class="lr ${i === S.lv ? 'cur' : i < S.lv ? 'old' : ''}"><button data-a="lset" data-v="${i}" aria-label="Перейти на уровень ${i + 1}">${i + 1}</button><input class="fld" ${at} data-i="ls" value="${sp1(x.s ?? x.b / 2)}" aria-label="Малый блайнд, уровень ${i + 1}"><input class="fld" ${at} data-i="lb" value="${sp1(x.b)}" aria-label="Большой блайнд, уровень ${i + 1}">${S.anteT === 'none' ? '<span></span>' : `<input class="fld" ${at} data-i="la" value="${sp1(x.a ?? an)}" aria-label="Анте, уровень ${i + 1}">`}<button class="x2" data-a="ldel" data-v="${i}" aria-label="Удалить уровень ${i + 1}">×</button></div>` }).join('')}</div><div class="f2"><button class="btn" data-a="ladd">Добавить уровень</button><button class="btn pri" data-a="lvl" data-v="1">Поднять блайнды</button></div></div>
<div class="grp"><div class="row"><h2>Повышать по таймеру</h2>${sw('clk', S.clk.on, 'Повышать блайнды по таймеру')}</div>${S.clk.on ? `<div class="f2"><label>До повышения, мин<input class="fld" inputmode="decimal" data-i="clkleft" value="${Math.ceil(leftMs() / 6e4)}"></label><label>Следующий уровень<span class="fld" style="display:grid;place-content:center;border-color:transparent">${short(nextBB())}</span></label></div><p class="sm mut">${S.clk.due ? 'Новые блайнды' : onBreak() ? 'Сейчас' : 'Осталось'} <span class="num" data-clk>${clkText()}</span>. Новый уровень включается со следующей раздачи. Если время разошлось с табло, впиши минуты заново.</p>${onBreak() ? '<button class="btn" data-a="brkend">Перерыв закончился</button>' : `<span class="sm mut">Перерыв сейчас, минут</span>${seg('brk', [5, 10, 15, 20, 30].map(x => [x, x]), '')}`}` : ''}<span class="sm mut">Длина уровня, минут</span>${seg('mins', [10, 12, 15, 20, 25, 30].map(x => [x, x]), S.clk.mins)}</div>
<div class="grp"><h2>Перерывы по расписанию</h2><span class="sm mut">Раз в сколько уровней</span>${seg('every', [[0, 'Нет'], [2, 2], [3, 3], [4, 4], [5, 5], [6, 6]], S.clk.every)}${S.clk.every ? `<span class="sm mut">Длина перерыва, минут</span>${seg('blen', [5, 10, 15, 20, 30].map(x => [x, x]), S.clk.len)}<span class="sm mut">Ближайший перерыв после этого уровня или позже</span>${seg('bin', Array.from({ length: S.clk.every }, (_, i) => [i + 1, i ? '+' + i : 'После этого']), S.clk.in)}` : ''}</div>
<div class="grp"><h2>Анте</h2>${seg('antet', [['bb', 'Платит BB'], ['each', 'Каждый'], ['none', 'Нет']], S.anteT)}${S.anteT === 'none' ? '' : `<p class="sm mut">${S.anteT === 'bb' ? `Большой блайнд отдаёт ${sp(S.bb)} блайнд и ${sp(antev())} анте, всего ${sp(S.bb + antev())}. ${S.ante === null ? 'Анте растёт вместе с блайндом.' : ''}` : 'Анте платит каждый за столом.'}</p>`}</div>`;
const sp1 = x => Number.isInteger(x) ? sp(x) : ru(x, 1);
const hint = () => { const t = Math.ceil(S.left / 9), k = Math.ceil(S.left / t); return S.left <= 27 && k !== S.n && k >= 2 ? `<button class="lnk" data-a="n" data-v="${k}">${t === 1 ? `За одним столом ${k}: поставить` : `Обычно это ${t} ${plural(t, 'стол', 'стола', 'столов')} по ${k}: поставить ${k}`}</button>` : '' };
const gAvg = () => `<div class="grp"><div class="row"><h2>Средний стек, фишек</h2><span class="sm mut num">${ru(inBB(S.avg))} ББ</span></div>${stepper('avg', sp(S.avg))}<p class="sm mut">Перепиши с табло. Когда кто-то вылетает, средний стек пересчитывается сам. Он подставляется всем, чей стек не указан.</p></div>`;
const gLeft = () => `<div class="grp"><div class="row"><h2>Игроков осталось</h2><span class="sm mut">${stage()}</span></div>${stepper('left', S.left)}${hint()}${PRESS && S.icm ? `<p class="sm mut">Проиграть фишку сейчас в среднем в ${ru(avgBf(), 1)} раза дороже, чем выиграть. Это «риск» в центре стола.</p>` : ''}</div><div class="grp"><h2>За моим столом</h2>${seg('n', [2, 3, 4, 5, 6, 7, 8, 9].map(x => [x, x]), S.n)}<p class="sm mut">Кто-то вылетел или подсел? Нажми на его место на экране раздачи.</p></div>
<div class="grp"><div class="row"><h2>Призовых мест</h2><span class="sm mut">баббл на ${S.paid + 1}</span></div>${stepper('paid', S.paid)}</div>`;
function vTour() {
  const P = pays(), b = PRESS && S.icm ? PRESS.bf : null;
  return `${hd('Турнир')}${gBlinds()}${gAvg()}${gLeft()}

<div class="grp"><div class="row"><h2>Учитывать выплаты</h2>${sw('icm', S.icm, 'Учитывать выплаты')}</div><p class="sm mut">Возле призов вылететь дороже, чем выиграть столько же фишек. Приложение переводит стеки в долю призового фонда (этот метод называют ICM) и советует осторожнее.</p>
${S.icm ? `${seg('shape', SHAPES.map((x, i) => [i, x[0]]), S.pays ? '' : S.shape)}<details><summary>Проценты по местам: ${P.slice(0, 3).map(x => Math.round(x)).join(' / ')}…</summary><div class="f2">${P.slice(0, 20).map((x, i) => `<label>${i + 1} место, %<input class="fld" inputmode="decimal" data-i="pay" data-k="${i}" value="${ru(x)}"></label>`).join('')}</div></details><div class="row"><span>Соперники тоже учитывают выплаты</span>${sw('opp', S.oppIcm, 'Соперники учитывают выплаты')}</div>` : ''}</div>
${b ? `<div class="grp"><h2>С кем опаснее играть на всё</h2><table class="tb"><tr><th>Место</th><th>Стек</th><th>Потеря дороже</th><th>Нужно вместо 50%</th></tr>${b.map((x, p) => x === null ? '' : `<tr><td>${pos(p)}</td><td class="num">${stk(chips(p))}</td><td class="num">×${ru(x, 2)}</td><td class="num">${Math.round(100 * x / (1 + x))}%</td></tr>`).join('')}</table></div>` : ''}
<div class="grp"><h2>Вид</h2>${seg('unit', [['bb', 'В блайндах'], ['ch', 'В фишках']], S.unit)}${seg('theme', [['auto', 'Как в телефоне'], ['dark', 'Тёмная'], ['light', 'Светлая']], S.theme)}<div class="sk">${[['graf', 'g', 'Графит'], ['dial', 'd', 'Циферблат']].map(([v, c, t]) => `<button data-a="skin" data-v="${v}" aria-pressed="${S.skin === v}"><i class="${c}"></i>${t}</button>`).join('')}</div></div>
<div class="grp"><details><summary>Откуда ответы и где они ошибаются</summary><p>До флопа при стеке от 15 ББ ответы взяты из таблиц: программа играла сама с собой, пока менять решения не стало невыгодно. Игра после флопа в этих таблицах упрощена, поэтому руки на границе могут отличаться от больших солверов.</p><p>При стеке меньше 15 ББ и на олл-инах всё считается прямо в телефоне по настоящим стекам, блайндам, анте и выплатам.</p><p>После флопа против одного соперника телефон решает текущий круг ставок с несколькими размерами, следующий упрощает, а дальше доводит до вскрытия. Ривер самый точный, флоп самый приблизительный. Против двух и больше работает простое правило.</p><p>Диапазоны соперников условные: живые игроки часто платят шире и блефуют реже.</p></details><p class="sm mut">Версия 3.3.0. Подсказки во время раздачи запрещены правилами турниров и онлайн-румов.</p></div>`;
}

// ---------- тренажёр: темы, упор на слабые места, повтор ошибок, разбор от coach.js
const TP = C.TOPICS, tst = t => TS.top[t] ??= { n: 0, ok: 0, cost: 0, r: .55, tight: 0, loose: 0 };
let coachLane = null; const coach = a => (coachLane ??= lane(true))('train', a);
// тема: чем хуже получается, тем чаще; каждая третья раздача — старая ошибка, если подошёл срок
function ask() {
  const own = TS.own ? { ...Qr(), acts: [], myOpen: null } : null, T = TS.topic, ripe = TS.err.filter(x => x.due <= TS.n + 1 && (T === 'mix' || T === x.t)); if (ripe.length && Math.random() < .5) { const x = ripe[Math.random() * ripe.length | 0]; return { topic: x.t, hard: 0, spot: x.s, id: x.id } }
  let t = T; if (t === 'mix') { const L = Object.keys(TP).map(k => [k, .25 + 2 * (1 - tst(k).r)]); let u = Math.random() * L.reduce((a, x) => a + x[1], 0); t = L.find(x => (u -= x[1]) <= 0)?.[0] || 'open' } return { topic: t, hard: clamp((tst(t).r - .45) / .5, 0, 1), ctx: own };
}
const sig = () => TS.topic + TS.own + (TS.own ? JSON.stringify(Qr()) : '');
const fetchQ = () => { const q = ask(), k = sig(); return { k, p: coach(q).then(z => ({ ...z, id: q.id, topic: z.x.topic, icm: z.t === 'pre' && z.q.icm && z.r.bf > 1.12 })) } };
let dealNo = 0;
async function deal() {
  const me = ++dealNo; TR = { wait: 1 }; draw(); if (!NX || NX.k !== sig()) NX = fetchQ(); const cur = NX;
  try { const z = await cur.p; if (me !== dealNo) return; TR = { ...z, at: Date.now() } } catch (e) { console.warn(e); if (me !== dealNo) return; TR = { err: 1 } } NX = null; if (S.tab === 'train' && !studying) { draw(); scrollTo(0, 0) } if (!TR.err && !(TS.topic === 'full' && TR.go)) ahead();
}
const ahead = () => { NX = fetchQ(); NX.p.catch(() => { NX = null }) };
// ---------- раздача дальше: мой ход, если он не обрывает её по ошибке, иначе верный
const SN3 = ['Флоп', 'Тёрн', 'Ривер'], stName = z => z.t === 'post' ? SN3[z.spot.board.length - 3] : 'Префлоп';
function step(z) {
  if (z.t === 'post') { let a = z.r.acts[z.a], fix = 0; if (a.k === 'f' && z.g.lvl < 2) { a = z.r.acts[z.x.best]; fix = a.k !== 'f' } return { act: { k: a.k, to: a.to }, fix, over: a.k === 'f' } }
  const top = C.mix(z.r, z.q.hand)[0][0], ok = 'rcl'.includes(z.a); return { k: ok ? z.a : top, fix: !ok };
}
const nextStep = z => { const w = step(z); return coach({ go: z.t === 'post' ? { st: z.st, spot: z.spot, c: z.c, v: z.r.sample, act: w.act } : { pre: { q: z.q, c: z.c }, k: w.k } }).then(x => ({ ...x, log: z.log, fix: w.fix })) };
const canGo = z => z.a !== undefined && z.go && (z.t !== 'post' || !step(z).over || TS.topic === 'full' || z.st);
async function goOn() {
  const z = TR, me = ++dealNo; if (!z.next) { NX = null; z.next = nextStep(z) } TR = { ...z, busy: 1 }; draw();
  try { const x = await z.next; if (me !== dealNo) return; TR = { ...x, topic: 'post', at: Date.now() } } catch (e) { console.warn(e); if (me !== dealNo) return; TR = { err: 1 } } if (S.tab === 'train' && !studying) { draw(); scrollTo(0, 0) } if (TR.t === 'end') ahead();
}
const histHtml = h => `<div class="hst">${h.rows.map(x => `<div class="${x.now ? 'now' : ''}"><b>${x.t}${x.b.length ? `<span class="hc">${x.b.map(c => RK(c >> 2) + suit(c & 3)).join(' ')}</span>` : ''}</b><span>${esc(x.s)}</span><span class="num">${ru(x.pot)}</span></div>`).join('')}</div>`;
// итог: вскрытие, банк и все мои решения с ценой
function endHtml(z) {
  const e = z.end, how = e.how, win = e.win, t = how === 'fold' ? 'Ты сбросил' : how === 'hefold' ? 'Он сбросил' : win === 'me' ? 'Банк твой' : win === 'he' ? 'Банк его' : 'Банк пополам', P = E.pn(z.spot.line.v, z.q.n), L = z.log || [], sum = L.reduce((a, x) => a + (x.cost || 0), 0), bad = L.filter(x => x.lvl < 2).length;
  return `<div class="res"><b>${t}</b><span>банк ${ru(e.pot || 0)} ББ</span></div><div class="shw"><div><span class="lb">У тебя${how === 'show' ? ': ' + e.mine.toLowerCase() : ''}</span><div class="cards">${z.c.map(c => still(c)).join('')}</div></div><div><span class="lb">У ${P}${how === 'show' ? ': ' + e.his.toLowerCase() : ''}</span><div class="cards">${z.v.map(c => still(c)).join('')}</div></div></div>
<p class="keyt">${bad ? `Ошибок: ${bad}. Вместе они стоят ${ru(sum, sum < 1 ? 2 : 1)} ББ, это и есть настоящий итог раздачи.` : 'Все решения верные.'} ${win === 'he' && how === 'show' && !bad ? 'Банк ушёл из-за карт, а не из-за игры: на дистанции такие решения приносят прибыль.' : win === 'me' && bad ? 'Банк достался тебе, но с такими ошибками на дистанции он уходит сопернику.' : ''}</p>
<div class="sec"><h2>Твои решения</h2><table class="tb cal"><tr><th>Улица</th><th>Твой ход</th><th>Лучший</th><th>Цена</th></tr>${L.map(x => `<tr><td>${x.s}</td><td>${x.m}</td><td>${x.b}</td><td class="num l${x.lvl}">${x.cost === null ? '?' : x.cost < .005 ? '0' : '−' + ru(x.cost, x.cost < 1 ? 2 : 1)}</td></tr>`).join('')}</table></div><div class="sec"><h2>Как прошла раздача</h2>${histHtml(z.h)}</div>`;
}
function answer(k) {
  if (TR.a !== undefined) return; const post = TR.t === 'post', g = TR.g = post ? C.gradePost(TR.r, +k) : C.gradePre(TR.q, TR.r, TR.q.hand, k); TR.a = post ? +k : k; const ok = g.lvl >= 2; TS.n++; TS.cost += g.cost || 0; TS.run = ok ? TS.run + 1 : 0; TS.best = Math.max(TS.best, TS.run);
  for (const t of TR.icm ? [TR.topic, 'icm'] : [TR.topic]) { const x = tst(t); x.n++; x.ok += ok; x.cost += g.cost || 0; x.r += .15 * (ok - x.r); if (!ok && g.dir) x[g.dir === 'tight' || g.dir === 'soft' ? 'tight' : 'loose']++ }
  // ошибка вернётся через несколько раздач; два верных ответа подряд — и она забыта
  const i = TS.err.findIndex(x => x.id === TR.id); if (TR.id && i >= 0) { const x = TS.err[i]; if (!ok) Object.assign(x, { due: TS.n + 5, w: 0 }); else if (x.w) { TS.err.splice(i, 1); TR.done = 1 } else Object.assign(x, { w: 1, due: TS.n + 15 }) }
  else if (!ok) { TS.err.unshift({ id: Date.now(), t: TR.topic, due: TS.n + 5, w: 0, s: post ? { a: TR.spot, c: TR.c } : { q: TR.q, c: TR.c } }); TS.err.length = Math.min(TS.err.length, 40) }
  const nm = post ? j => C.act(TR.r.acts[j], TR.r.toCall > 0) : k => k === 'r' ? `Рейз до ${ru(TR.r.size)}` : VERB[k]; TR.log = [...(TR.log || []), { s: stName(TR), m: nm(TR.a), b: nm(post ? TR.x.best : C.mix(TR.r, TR.q.hand)[0][0]), cost: g.lvl === 3 ? 0 : g.cost, lvl: g.lvl }];
  // пока читается разбор, ход соперника и следующая улица уже считаются
  if ((TS.topic === 'full' || TR.st) && canGo(TR)) { NX = null; TR.next = nextStep(TR); TR.next.catch(() => { }) } else if (TS.topic === 'full') ahead();
  save(); draw(); scrollTo(0, 0);
}
const cs = L => `<span class="cards">${L.map(c => still(c, 'k')).join('')}</span>`;
function story(z) {
  const { q } = z, post = z.t === 'post', K = z.r.kind, P = p => E.pn(p, q.n); if (!post) { const v = K.v === undefined ? '' : P(K.v); return K.k === 'first' ? q.hero ? 'Все до тебя сбросили.' : 'Ты ходишь первым.' : K.k === 'jam' ? `${v} поставил олл-ин.` : K.k === 'raise' ? `${v} сделал рейз.` : `Ты сделал рейз, ${v} перебил.` }
  const r = z.r, a = z.spot; return r.toCall ? a.my ? `Он повысил до ${ru(a.his)} ББ. Доплатить ${ru(r.toCall)}.` : a.his >= r.stack - .06 ? `Он ставит олл-ин: ${ru(a.his)} ББ.` : `Он ставит ${ru(a.his)} ББ.` : r.ip ? 'Он сказал чек.' : 'Твой ход.';
}
const LV = ['Дорогая ошибка', 'Ошибка', 'Почти', 'Верно'];
const D=window.Study, record=load('rp2study',{stats:{},review:[]});
let lesson=null, studying=false;
const studyNav=()=>`<div class="studyNav">${['Раздачи','Математика'].map((t,i)=>`<button data-a="study" data-v="${i}" aria-pressed="${studying===!!i}">${t}</button>`).join('')}</div>`;
const reviewDue=()=>record.review.filter(x=>x.due<=Date.now()).sort((a,b)=>a.due-b.due);
function startLesson(k,i){
 const n=record.stats[k]?.seq||0;
 lesson={...D.make(k,i??n),index:0,results:[],repeat:i!==undefined};
 if(i===undefined){
  const stats=record.stats[k]??={n:0,ok:0,seq:0};
  stats.seq++;
 }
 studying=true;
 draw();scrollTo(0,0);
}
function studyMenu(){
 const due=reviewDue(), items=Object.entries(D.names);
 const ordered=items.slice().sort(([a],[b])=>{
  const score=k=>{const s=record.stats[k];return s?.n?(s.ok+1)/(s.n+2):0};
  return score(a)-score(b);
 });
 const pick=due[0]?.k||ordered[0][0];
 return `<section class="study syllabus"><div class="sec"><span class="lb">${due.length?'На повтор сегодня · '+due.length:'Следующая тренировка'}</span>
 <button class="btn pri" data-a="recommend" data-v="${pick}">${due.length?'Повторить':'Начать'} · ${D.names[pick][0]}</button>
 <p class="sm mut">${record.review.length?'На повторе '+record.review.length+'. Ошибки и задачи с подсказкой вернутся через день, затем через три.':'Введи ответ сам. Справа — доля верных шагов без подсказки.'}</p></div>
 <div class="sec"><h2>Все темы</h2><div>${items.map(([k,[title,desc]])=>{
  const s=record.stats[k];
  return `<button class="tpc" data-a="lesson" data-v="${k}"><span><b>${title}</b><span class="sm mut">${desc}${s?.n?' · '+s.ok+' из '+s.n:''}</span></span><span class="num">${s?.n?Math.round(s.ok*100/s.n)+'%':'›'}</span></button>`;
 }).join('')}</div></div>
 ${record.review.length?`<div class="sec"><h2>Мои ошибки</h2>${record.review.map((x,j)=>`<button class="tpc" data-a="retryStudy" data-v="${j}">${D.names[x.k][0]}<span class="mut sm">${x.due<=Date.now()?'Пора повторить':new Date(x.due).toLocaleDateString('ru-RU')} ›</span></button>`).join('')}</div>`:''}</section>`;
}
function renderStudy(){
 if(!lesson)return studyMenu();
 const l=lesson,s=l.steps[l.index],r=l.results[l.index],last=l.index===l.steps.length-1;
 const cards=(a,t)=>a.length?`<div><span class="lb">${t}</span><div class="studyCards">${a.map(c=>still(c,'k')).join('')}</div></div>`:'';
 const show=x=>typeof x==='number'?D.fmt(x):x;
 const choices=typeof s.value==='string';
 return `<section class="study assignment"><div class="brief">
 <div class="row"><button class="lnk" data-a="study" data-v="1">‹ Все темы</button><span class="mut sm">${l.repeat?'Повтор · ':''}Шаг ${l.index+1} из ${l.steps.length}</span></div>
 <h2>${l.title||D.names[l.k][0]}</h2><div class="segments">${l.steps.map((_,j)=>`<i class="${l.results[j]?l.results[j].ok?'right':'miss':j===l.index?'now':''}"></i>`).join('')}</div>
 ${l.hero.length?`<div class="studyDeal">${cards(l.hero,'У тебя')}${cards(l.opp,'Соперник')}${cards(l.board,'На столе')}</div>`:''}
 <p>${l.intro}</p>
 ${l.index?`<details><summary>Ответы · ${l.steps.slice(0,l.index).map(x=>show(x.value)+' '+x.unit).join(" · ")}</summary>${l.steps.slice(0,l.index).map(x=>`<p><b>${x.q}</b><br>${x.why}</p>`).join('')}</details>`:''}
 </div><div class="exercise"><h2>${s.q}</h2>
 ${r?`<div aria-live="polite"><div class="studyResult ${r.ok?'right':'miss'}">${r.ok?'Верно':r.skip?'Решение':r.correct?'С подсказкой':'Разберём'} · ${show(s.value)} ${s.unit==='карт'?plural(s.value,'карта','карты','карт'):s.unit}</div>
 ${!r.correct&&!r.skip?`<p>Твой ответ — ${show(r.v)} ${s.unit}. ${r.error||''}</p>`:''}</div>
 <p>${s.why}</p><div class="lessonNote"><b>На что смотреть</b><p>${s.trap}</p></div>
 ${last&&!l.custom?`<p class="mut sm">Самостоятельно — ${l.results.filter(x=>x.ok).length} из ${l.steps.length}. ${l.status}</p>`:''}
 <button class="btn pri" data-a="studyNext">${last?l.custom?'К раздаче':'Ещё задача':'Дальше'}</button>
 ${last&&!l.custom?'<button class="lnk" data-a="study" data-v="1">Выбрать тему</button>':''}`:
 `${choices?`<div class="row">${['Пас','Равны','Колл'].map(a=>`<button class="btn" data-a="solve" data-v="${a}">${a}</button>`).join('')}</div>`:
 `<div class="row">${s.value<0||s.q.includes('знак')?'<button class="btn sq" data-a="negative">±</button>':''}<label class="studyInput"><input id="studyValue" aria-label="Ответ" inputmode="decimal" autocomplete="off" enterkeyhint="done" maxlength="10" value="${esc(l.draft||'')}">${s.unit}</label><button class="btn pri" data-a="solve">Проверить</button></div>
 <span class="mut sm">${s.unit==='%'?'Можно округлить до целого процента.':s.unit==='ББ'?'Округли до десятых ББ.':'Введи целое число.'}</span>`}
 ${l.hint?`<p class="lessonNote">${s.hint}</p>`:''}
 <div class="row">${l.hint?'':'<button class="lnk" data-a="studyHint">Подсказка</button>'}<button class="lnk" data-a="solve" data-v="skip">Показать решение</button></div>`}</div></section>`;
}
function solveStudy(a){
 const l=lesson;
 if(!l||l.results[l.index])return;
 const s=l.steps[l.index], skip=a==='skip', raw=(l.draft||'').trim().replace(',','.');
 if(!a&&!/^-?(?:\d+\.?\d*|\.\d+)$/.test(raw))return toast('Введи число');
 const v=a||Number(raw), tol=s.unit==='%'?.500001:s.unit==='ББ'?.050001:0;
 const correct=v===s.value||Math.abs(v-s.value)<=tol,ok=correct&&!l.hint;
 l.results.push({v,skip,correct,ok,error:s.errors.find(([x])=>Math.abs(v-x)<=tol)?.[1]});
 if(!l.custom){
  const stat=record.stats[l.k];stat.n++;if(ok)stat.ok++;
  const queue=record.review,old=queue.find(x=>x.k===l.k&&x.i===l.i),day=86400000;
  if(!ok){
   const item=old||{k:l.k,i:l.i};
   Object.assign(item,{due:Date.now()+day,pass:0});
   if(!old)queue.push(item);
   l.status='Добавлено в повтор на завтра.';
  }else if(old&&l.results.length===l.steps.length&&l.results.every(x=>x.ok)){
   if(old.due>Date.now())l.status='Досрочная тренировка. Дата повтора сохранена.';
   else if(old.pass){queue.splice(queue.indexOf(old),1);l.status='Два успешных повтора. Ошибка закрыта.'}
   else{old.pass=1;old.due=Date.now()+3*day;l.status='Закрепи ещё раз через три дня.'}
  }
  l.status??='';
  try{localStorage.setItem('rp2study',JSON.stringify(record))}catch{toast('Не удалось сохранить прогресс')}
 }
 draw();scrollTo(0,0);
}
// Keep the answer row in the visible area when the software keyboard opens.
function revealStudyInput(){
 const el=document.activeElement, view=window.visualViewport;
 if(!view)return;
 const space=Math.max(0,innerHeight-view.height);
 app.style.setProperty('--keyboard-space',space+'px');
 if(el?.id!=='studyValue'||space<90)return;
 const rect=el.closest('.row').getBoundingClientRect();
 const delta=rect.bottom-view.offsetTop-view.height+18;
 if(delta>0)window.scrollBy(0,delta);
}
window.visualViewport?.addEventListener('resize',revealStudyInput);
document.addEventListener('focusin',()=>requestAnimationFrame(revealStudyInput));
document.addEventListener('input',e=>{if(e.target.id==='studyValue')lesson.draft=e.target.value});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='studyValue'){e.target.blur();solveStudy()}});
// Упражнение до или после выбора хода не меняет статистику самой раздачи.
function handExercise(z){
 const {r,c,spot}=z,post=z.t==='post';
 const raw=post?r.potNow:r.odds?.pot??r.pot;
 if(!(raw>0))return null;
 const p=+raw.toFixed(2);
 const cost=post?r.toCall:r.odds?.pay??(r.stake&&Math.abs(r.chip-r.cost/(raw+r.cost))<.001?r.cost:0);
 const base={custom:true,index:0,results:[],hero:c,board:post?spot.board:[],opp:[]};
 if(cost>0){
  const pay=+cost.toFixed(2), total=p+pay;
  return {...base,title:'Цена колла',
   intro:`Банк со ставкой соперника ${D.fmt(p)} ББ. Доплатить ${D.fmt(pay)} ББ. Считай по этим числам без будущих ставок и выплат.`,
   steps:[D.price(p,pay),D.step('На сколько ББ изменится EV колла, если эквити вырастет на 5 процентных пунктов?',total*.05,'ББ',
    'Стоимость колла не меняется. Меняется только твоя доля итогового банка.',
    `Итоговый банк ${D.fmt(total)} ББ. Каждый пункт эквити стоит ${D.fmt(total*.01)} ББ. Пять пунктов дают ${D.fmt(total)} × 0,05 ≈ ${D.fmt(total*.05)} ББ.`,
    'Если ты переоценил частоту блефов и завысил эквити на эти пять пунктов, столько же придётся вычесть. Небольшой перевес может исчезнуть.') ]};
 }
 if(!post&&r.kind.k!=='first')return null;
 const risk=+(p*.75).toFixed(2);
 return {...base,title:'Цена блефа',
  intro:`В банке ${D.fmt(p)} ББ. Мысленный эксперимент для этого банка. Допустим, ты рискуешь ещё ${D.fmt(risk)} ББ и сдаёшься при любом ответе. Игнорируй ограничения стека и выплаты.`,
  steps:[D.step('Как часто все должны сбросить, чтобы ставка вышла в ноль?',100*risk/(p+risk),'%',
   'Риск раздели на сумму риска и награды.',
   `Риск ${D.fmt(risk)} ББ ради ${D.fmt(p)} ББ. Порог ${D.fmt(risk)} / ${D.fmt(p+risk)} = ${D.pct(risk/(p+risk))}.`,
   'Это ориентир для чистого блефа, а не совет по размеру ставки. В реальной раздаче часть банков можно выиграть после колла.'),
   D.step('Если осталось двое и каждый независимо сбрасывает в 60% случаев, как часто банк достанется сразу?',36,'%',
    'Нужны два паса одновременно.',
    'Вероятность обоих пасов равна 0,6 × 0,6 = 36%. Одна и та же ставка против двоих здесь уже не окупается одними пасами.',
    'Независимость задана для упражнения. На практике второй соперник видит ход первого, а доступные карты связаны.') ]};
}
function practiceLink(z){
 const ex=handExercise(z);
 return ex?`<button class="lnk" data-a="handMath">${ex.title} · посчитать самому</button>`:'';
}
function compareActions(z){
 const {r,q,a,x}=z;
 let reason,detail;
 if(z.t==='post'){
  const chosen=r.acts[a],alt=r.acts.map((v,i)=>({...v,i})).filter(v=>v.i!==a).sort((a,b)=>b.ev-a.ev)[0];
  if(!alt)return '';
  const gap=chosen.ev-alt.ev;
  reason=`${C.act(chosen,r.toCall>0)} — ${D.fmt(chosen.ev)} ББ, ${C.act(alt,r.toCall>0).toLowerCase()} — ${D.fmt(alt.ev)} ББ. ${Math.abs(gap)<.015*r.potNow?'Разница мала для точности модели. Не заучивай один размер ставки.':'По оценке движка твой ход '+(gap>0?'выигрывает':'уступает')+' примерно '+D.fmt(Math.abs(gap))+' ББ в этом сравнении.'}`;
  const j=chosen.k==='b'?a:alt.k==='b'?alt.i:null, resp=r.resp?.[j];
  if(resp){
   const risk=r.acts[j].to-z.spot.my;
   detail=`При ставке до ${D.fmt(r.acts[j].to)} ББ ты рискуешь ещё ${D.fmt(risk)}. Чтобы окупиться одними пасами, нужно ${D.pct(risk/(risk+r.potNow))} пасов. Модель ждёт ${D.pct(resp.fold)}. ${resp.eq==null?'':`Против оставшихся рук эквити ${D.pct(resp.eq)}. Сравни с ${D.pct(r.eq)} до ставки. В ответ могут и повысить.`}`;
  }else if(r.toCall){
   detail=`Цена колла ${D.pct(r.need)}, эквити ${D.pct(r.eq)}. Если сразу открыть карты, колл по фишкам даёт около ${D.fmt(r.eq*(r.potNow+r.toCall)-r.toCall)} ББ. ${z.spot.board.length<5?'Будущие ставки могут лишить тебя части этой доли или позволить добрать.':'На ривере новых карт уже не будет.'} Давление выплат в эту формулу не входит.`;
  }else return '';
 }else{
  const mix=C.mix(r,q.hand), other=mix.find(([m])=>m!==a),changed=x.what?.find(v=>v.diff);
  reason=`С ${E.hn(q.hand)} модель выбирает твой ход «${VERB[a]}» ${z.g.f?'с частотой '+D.pct(z.g.f):'реже чем в 2% случаев'}. ${other?'Альтернатива «'+VERB[other[0]]+'» встречается в '+D.pct(other[1])+' случаев.':''} Частота хода не равна шансу выиграть банк.`;
  detail=changed?`Измени одно условие — «${changed.t}». Теперь чаще всего играют «${VERB[changed.k]}». ${changed.edge?'Это пограничная рука, есть несколько линий.':'Сравни с исходной ситуацией и запомни, какое условие меняет выбор.'}`:
   `${r.kind.k==='first'?'Чтобы забрать банк без борьбы, нужно, чтобы каждый из них сбросил. Чем больше игроков, тем реже это происходит.':'Учитывай, кто уже проявил силу. Диапазон после повышения обычно сильнее диапазона первого входа.'} ${z.g.cost===null?'Точной разницы в ББ между этими линиями в таблице нет.':''}`;
 }
 return `<details class="lessonNote"><summary>Почему не иначе?</summary><p>${esc(reason)}</p><p>${esc(detail)}</p></details>${practiceLink(z)}`;
}
function vTrain() {
  if(studying)return hd('Тренажёр')+studyNav()+renderStudy();
  const all = TS.topic === 'mix', acc = TS.n ? Math.round(100 * Object.entries(TS.top).reduce((a, [k, x]) => a + (k === 'icm' ? 0 : x.ok), 0) / TS.n) : 0;
  let o = `${hd('Тренажёр')}${studyNav()}<button class="tsel" data-a="sh" data-v="topics"><span><span class="lb">Тема${TS.own ? ', стеки моего турнира' : ''}</span><b>${all ? 'Всё подряд, упор на слабое' : TS.topic === 'full' ? 'Раздача целиком' : TP[TS.topic]}</b></span><span class="tr"><span class="lb">Верно</span><span class="num">${TS.n ? acc + '%' : '–'}</span></span><span class="tr"><span class="lb">Подряд</span><span class="num">${TS.run}</span></span></button>`;
  if (!TR || TR.wait) return o + `<p class="mut" style="margin-top:20px">${TS.topic === 'post' ? 'Считаю раздачу после флопа, первая может занять несколько секунд…' : 'Раздаю…'}</p>`; if (TR.err) return o + `<p style="margin-top:20px">Не получилось раздать. Проверь настройки турнира или выбери другую тему.</p><button class="btn pri" style="width:100%;margin-top:14px" data-a="deal">Попробовать ещё раз</button>`;
  const { q, r, x } = TR, over = TR.t === 'end', post = TR.t === 'post' || over, a = TR.spot, done = TR.a !== undefined, mid = over ? `<span class="pot">Банк ${ru(TR.end.pot || 0)} ББ</span><div class="board">${(TR.end.board || a.board).map(c => still(c, 'k')).join('')}</div>` : post ? `<span class="pot">Банк ${ru(r.potNow)} ББ</span><div class="board">${a.board.map(c => still(c, 'k')).join('')}</div><span class="lb" style="text-decoration:none">В стеке ${ru(r.stack - a.my)} ББ</span>` : `<span class="pot">Банк ${ru(r.pot)} ББ</span><span class="lb" style="text-decoration:none">${q.icm ? `Осталось ${q.left}, призов ${q.pays.length}` : 'До призов далеко'}</span>`;
  o += '<div class="practice"><div class="situation">' + ring(q, q.hero, post ? q.acts.map((z, p) => p === q.hero ? null : p === a.line.v ? z : { t: 'f' }) : q.acts, p => [ru(q.stacks[p], q.stacks[p] < 20 ? 1 : 0), 0], 0, mid);
  if (over) return o + '</div><div>' + endHtml(TR) + '</div></div>';
  if (post) o += histHtml(TR.h);
  o += '</div><div class="response">';
  const cards = `<div class="cards">${TR.c.map(c => still(c)).join('')}</div>`, L = post ? null : C.mix(r, q.hand), nm = k => k === 'r' ? `Рейз до ${ru(r.size)}` : VERB[k];
  if (!done) {
    o += verdict('n', cards, '', `${TR.id ? '<span class="tagr">Повтор: здесь была ошибка</span>' : TR.fix ? '<span class="tagr">Играем дальше так, как было верно</span>' : ''}<b class="ask">${story(TR)}</b>${post ? r.ip ? 'Ты в позиции: ходишь вторым.' : 'Ты без позиции: ходишь первым.' : ''} Что делаешь?`);
    const B = post ? r.acts.map((x, i) => [i, x.all && x.k === 'b' ? 'j' : x.k, C.act(x, r.toCall > 0), x.k === 'b' && !x.all ? `${Math.round(x.pct * 100)}% банка` : x.k === 'c' ? `${ru(r.toCall)} ББ` : x.k === 'b' ? `${ru(x.to)} ББ` : '']) : (() => { const u = [...new Set(r.kinds)].filter(k => { for (let i = 0; i < 169; i++) if (C.mix(r, i).some(x => x[0] === k)) return 1 }); if (!u.includes('f') && !u.includes('k')) u.unshift('f'); return u.map(k => [k, k, nm(k), k === 'r' ? 'ББ' : '']) })();
    return o + `<div class="ans">${B.map(([v, k, t, d]) => `<button class="b-${k}" data-a="ans" data-v="${v}">${t}${d ? `<small>${d}</small>` : ''}</button>`).join('')}</div>${practiceLink(TR)}</div></div>`;
  }
  const g = TR.g, b = post ? r.acts[x.best] : null, top = post ? b.all && b.k === 'b' ? 'j' : b.k : L[0][0], title = post ? b.k === 'b' && !b.all ? r.toCall ? 'Рейз' : 'Ставка' : C.act(b) : VERB[top], sub = post ? b.k === 'b' ? `${r.toCall ? 'до ' : ''}${ru(b.to)} ББ` : '' : top === 'r' ? `до ${ru(r.size)} ББ` : top === 'j' ? `${ru(q.stacks[q.hero])} ББ` : '';
  const mine = post ? C.act(r.acts[TR.a], r.toCall > 0).toLowerCase() : nm(TR.a).toLowerCase(), price = g.cost === null ? 'другой способ игры, точной цены нет' : g.cost >= .005 ? `это −${ru(g.cost, g.cost < 1 ? 2 : 1)} ББ` : '';
  o += `<div class="res l${g.lvl}"><b>${LV[g.lvl]}</b><span>${g.lvl === 3 && !price ? `Твой ответ: ${mine}` : `Твой ответ: ${mine}${price ? ', ' + price : ''}`}${TR.done ? '. Ошибка закрыта' : ''}</span></div>`;
  o += verdict(VB(top), cards, title, [sub, post ? '' : E.hn(q.hand)].filter(Boolean).join(', '));
  o += `<p class="keyt">${esc(x.key)}</p>${compareActions(TR)}`;
  o += bars(post ? r.acts.map((z, i) => ({ k: z.all && z.k === 'b' ? 'j' : z.k, f: z.f, t: C.act(z, r.toCall > 0) })).filter(z => z.f > .015).sort((p, q) => q.f - p.f) : L.map(([k, f]) => ({ k, f, t: nm(k) })));
  const tb = R => `<table class="tb cal">${R.map(z => `<tr><td>${esc(z[0])}</td><td class="num">${esc(z[1])}</td></tr>`).join('')}</table>`;
  o += `<div class="sec"><h2>Расчёт</h2>${tb(x.rows)}</div>`;
  if (post) { const e = r.acts.map(z => z.ev), m = Math.max(...e); o += `<div class="sec"><h2>Сколько приносит каждый ход</h2>${tb(r.acts.map(z => [C.act(z, r.toCall > 0), z.ev >= m - 1e-9 ? `${ru(z.ev, 2)} ББ` : `${ru(z.ev, 2)} (−${ru(m - z.ev, 2)})`]))}</div>`;
    if (x.cls.length) o += `<div class="sec"><h2>Как здесь играют все твои руки</h2><table class="tb cal"><tr><th>Группа</th><th>У тебя</th><th>У него</th><th>${x.mode[0].toUpperCase() + x.mode.slice(1)}</th></tr>${x.cls.map(z => `<tr><td>${z.t}</td>${[z.s, z.his, z.f].map((v, i) => `<td class="num">${i === 2 && z.s < .005 ? '–' : C.pc(v)}</td>`).join('')}</tr>`).join('')}</table></div>` }
  if (x.vs?.g) { const D = ['var(--bad)', 'var(--line)', 'var(--good)']; o += `<div class="sec"><h2>Рука против диапазона ${x.vs.who}, ${C.pc(x.vs.w)} рук</h2><div class="comp">${x.vs.g.map((z, i) => `<i style="flex:${Math.max(z.s, .001)};background:${D[i]}"></i>`).join('')}</div>${x.vs.g.filter(z => z.s > .005).map(z => `<div class="vsr"><i style="background:${D[x.vs.g.indexOf(z)]}"></i><span>${z.n}<br><span class="sm mut">${z.ex}</span></span><span class="num">${C.pc(z.s)}</span></div>`).join('')}</div>` }
  if (x.what?.length) o += `<div class="sec"><h2>${x.what.some(z => z.diff) ? 'Когда ответ меняется' : 'В соседних ситуациях ответ тот же'}</h2><table class="tb cal">${x.what.map(z => `<tr class="${z.diff ? 'df' : ''}"><td>${z.t}</td><td>${VERB[z.k]}${z.edge ? ', на границе' : ''}</td></tr>`).join('')}</table></div>`;
  if (!post) o += `<div class="sec"><h2>Граница диапазона</h2>${x.border ? `<p>${esc(x.border)}</p>` : ''}${grid(r, q.hand)}<p class="sm mut">${cell !== null ? `<b>${E.hn(cell)}</b>: ${C.mix(r, cell).map(z => `${VERB[z[0]].toLowerCase()} ${Math.round(z[1] * 100)}%`).join(', ')}` : 'Выше диагонали одна масть (s), ниже разные (o). Нажми на клетку, чтобы увидеть частоты.'}</p><details><summary>Весь диапазон списком</summary><p>${esc(x.note) || 'Здесь не играет ни одна рука.'}</p></details></div>`;
  if (x.notes.length) o += `<div class="sec"><h2>Ещё важно</h2><div class="why">${x.notes.map(z => `<p>${esc(z)}</p>`).join('')}</div></div>`;
  return o + `<div class="sec"><button class="lnk" data-a="lab">Открыть раздачу в разборе и поменять условия</button></div></div></div>`;
}
function topicSheet() {
  const row = (k, t, d, x) => `<button class="tpc" data-a="topic" data-v="${k}" aria-pressed="${TS.topic === k}"><span><b>${t}</b><span class="sm mut">${d}</span></span><span class="num">${x && x.n ? Math.round(100 * x.ok / x.n) + '%' : ''}</span></button>`;
  const say = x => { if (!x || !x.n) return 'ещё не было'; const b = x.tight >= 3 && x.tight > 1.7 * x.loose ? ', чаще играешь слишком осторожно' : x.loose >= 3 && x.loose > 1.7 * x.tight ? ', чаще играешь слишком смело' : ''; return `${x.n} ${plural(x.n, 'раздача', 'раздачи', 'раздач')}, потери ${ru(100 * x.cost / x.n, 0)} ББ на 100${b}` };
  return head('Что тренируем') + `<div>${row('full', 'Раздача целиком', 'от префлопа до вскрытия, соперник отвечает по расчёту')}${row('mix', 'Всё подряд', 'слабые темы и старые ошибки попадаются чаще')}${Object.entries(TP).map(([k, t]) => row(k, t, say(TS.top[k]), TS.top[k])).join('')}</div><div class="row"><span>Стеки и выплаты моего турнира</span>${sw('town', TS.own, 'Стеки и выплаты моего турнира')}</div><p class="sm mut">${TS.err.length ? `В очереди на повтор: ${TS.err.length} ${plural(TS.err.length, 'ошибка', 'ошибки', 'ошибок')}. ` : ''}Рекорд подряд: ${TS.best}. Потери показывают, сколько больших блайндов стоят твои ошибки.</p>${TS.n ? '<button class="lnk" data-a="rst">Сбросить статистику</button>' : ''}`;
}
// та же раздача на главном экране: можно менять стеки, места и размеры; турнир сохраняется
function lab() {
  const z = TR, q = z.q, n = q.n; if (!LIVE) LIVE = snap(); const B = S.bb; Object.assign(S, { n, hero: q.hero, left: Math.max(q.left, n), icm: q.icm, oppIcm: q.oppIcm, sb: null, anteT: q.anteType, ante: q.anteType === 'none' ? null : q.ante * B, avg: q.avg * B, paid: q.pays.length, pays: q.pays.slice(), ppl: [] }); S.total = S.avg * S.left; if (q.sb !== .5) S.sb = q.sb * B; for (let p = 0; p < n; p++) S.ppl[(p - q.hero + n) % n] = q.stacks[p] * B;
  const a = z.spot; S.hand = { ...NEW(), cards: z.c.slice(), acts: q.acts.map(x => x && { ...x }), fl: a ? { v: a.line.v, type: a.line.type, agg: a.line.agg, opp: 1, size: a.line.size || null, pot0: null, board: a.board.slice(), my: a.my, his: a.his, hist: clone(a.hist) } : null }; UNDO = []; POST = INFO = null; S.tab = 'hand'; go(); scrollTo(0, 0);
}
// ---------- дневник
const vLog = () => `${hd('Дневник')}${LOG.length ? LOG.map((x, i) => `<button class="it" data-a="open" data-v="${i}"><span class="cards">${x.s.hand.cards.map(c => still(c, 'k')).join('')}</span><span><b style="font-weight:600">${esc(x.t)}</b><br><span class="sm mut">${esc(x.d)}</span></span><span class="sm mut">${new Date(x.at).toLocaleDateString('ru', { day: 'numeric', month: 'short' })}</span></button>`).join('') + '<p class="sm mut" style="margin-top:12px">Нажми на раздачу, чтобы разобрать её заново. Твой турнир при этом сохранится.</p>' : '<p class="mut">Пока пусто. На экране раздачи нажми «Сохранить раздачу в дневник», чтобы разобрать её дома.</p>'}`;

// ---------- шторки
let sheet = null, pick = null;
const head = t => `<div class="row"><h2>${t}</h2><button class="x" data-a="close">Готово</button></div>`;
let sheetLater = 0;
function drawSheet() {
  if (!sheet) { if (dlg.open) dlg.close(); return } const ae = document.activeElement; if (dlg.open && dlg.dataset.t === sheet.t && ae?.matches?.('input') && dlg.contains(ae)) { sheetLater = 1; return } sheetLater = 0; const fresh = !dlg.open || dlg.dataset.t !== sheet.t, ly = dlg.querySelector('.lvs')?.scrollTop; let o = '';
  if (sheet.t === 'topics') o = topicSheet();
  if (sheet.t === 'blinds') o = head('Блайнды и анте') + `<div>${gBlinds()}</div>`;
  if (sheet.t === 'stacks') o = head('Стеки игроков') + `<p class="sm mut">В фишках, примерно. Стек остаётся за человеком, когда баттон двигается.</p><div style="display:grid;gap:6px">${Array.from({ length: S.n }, (_, k) => { const p = (S.hero + k) % S.n, c = chips(p); return `<div class="pl"><b>${k ? pos(p) : 'Я, ' + pos(p)}</b><button data-a="sk" data-v="${k}:-1" aria-label="Меньше на блайнд">−</button><input class="fld" inputmode="decimal" data-i="skn" data-k="${k}" value="${S.ppl[k] == null ? '' : sp(c)}" placeholder="${sp(c)}" aria-label="Стек ${pos(p)}"><button data-a="sk" data-v="${k}:1" aria-label="Больше на блайнд">+</button><span class="num">${ru(inBB(c), 1)} ББ</span></div>` }).join('')}</div><button class="btn" data-a="skavg">Всем соперникам средний</button>`;
  if (sheet.t === 'left') o = head('С табло турнира') + `<div>${gAvg()}${gLeft()}</div>`;
  if (sheet.t === 'seat') o = sSeat(sheet.p); if (sheet.t === 'pick') o = sPick(); if (sheet.t === 'line') o = sLine(); if (sheet.t === 'moved') o = head('Другой стол') + `<div><p class="sm mut">Если тебя пересадили: очисти стеки соседей и укажи своё место.</p><div class="grp"><h2>Сколько человек за столом</h2>${seg('n', [2, 3, 4, 5, 6, 7, 8, 9].map(x => [x, x]), S.n)}</div><div class="grp"><h2>Где я сижу</h2>${seg('mpos', Array.from({ length: S.n }, (_, p) => [p, pos(p)]), S.hero)}<button class="btn" data-a="moved">Очистить стеки соседей</button></div></div>`; if (sheet.t === 'end') o = sEnd();
  const y = dlg.scrollTop; dlg.innerHTML = `<div class="sh" tabindex="-1" autofocus>${o}</div>`; dlg.setAttribute('aria-label', 'Настройка'); if (!dlg.open) dlg.showModal(); dlg.dataset.t = sheet.t; dlg.scrollTop = fresh ? 0 : y; const lv = dlg.querySelector('.lvs'); if (lv) lv.scrollTop = fresh ? Math.max(0, lv.querySelector('.cur')?.offsetTop - lv.offsetTop - 96) : ly;
}
function sSeat(p) {
  const A = S.hand.acts, a = A[p], h = S.hero, me = p === h, bef = A.slice(0, Math.min(p, h)).filter(Boolean), up = bef.some(x => 'rj'.includes(x.t)), jam = bef.some(x => x.t === 'j'), upH = A.slice(0, h).some(x => x && 'rj'.includes(x.t)), b = (t, l, c = '') => `<button class="${c}" data-a="act" data-v="${t}" aria-pressed="${(a ? a.t : 'f') === t}">${l}</button>`;
  let o = head(me ? `Я, ${pos(p)}` : pos(p)); const c = chips(p), ph = who(p) && S.ppl[who(p)] == null;
  if (!me && p < h) { const r3 = up && !jam; o += `<div class="acts">${b('f', 'Пас')}${up ? b('c', 'Колл', 'b-c') : b('l', 'Лимп', 'b-c')}${jam ? '' : b('r', r3 ? '3-бет' : 'Рейз', 'b-r')}${b('j', 'Олл-ин', 'b-j')}</div>`;
    if (a?.t === 'r') { const base = r3 ? (A.slice(0, p).find(x => x?.t === 'r')?.size || 2.2) : 1, L = (r3 ? [2.5, 3, 3.5, 4] : [2, 2.2, 2.5, 3, 4]).map(x => r1(x * base)); o += `<div class="grp" style="padding:0;border:0"><span class="sm mut">До скольки поднял, ББ</span>${seg('size', L.map(x => [x, ru(x)]), a.size || '')}<input class="fld" inputmode="decimal" data-i="size" value="${a.size ? ru(a.size) : ''}" placeholder="обычный размер"></div>` }
    if (a && (a.t === 'r' || a.t[0] === '4')) o += `<div class="grp" style="padding:0;border:0"><span class="sm mut">Если я ответил 3-бетом, а он перебил снова</span><div class="acts">${b('4', '4-бет', 'b-r')}${b('4j', 'Олл-ин', 'b-j')}</div></div>` }
  else if (!me) o += upH ? `<p class="mut">Он ходит после меня. Его ход укажи, если рейз начинал ты.</p>` : `<span class="sm mut">Ответ на мой рейз</span><div class="acts">${b('f', 'Ещё не ходил', '')}${b('c', 'Колл', 'b-c')}${b('r', '3-бет', 'b-r')}${b('j', 'Олл-ин', 'b-j')}</div>${a?.t === 'r' ? `<div class="grp" style="padding:0;border:0"><span class="sm mut">До скольки, ББ</span><input class="fld" inputmode="decimal" data-i="size" value="${a.size ? ru(a.size) : ''}" placeholder="обычный размер"></div>` : ''}`;
  o += `<div class="grp" style="padding:0;border:0"><div class="row"><h2 style="font-size:15px">Стек${ph ? ', средний' : ''}</h2>${ph ? '' : `<button class="lnk" style="min-height:30px" data-a="stkavg">Поставить средний</button>`}</div><div class="f2"><label>Фишек<input class="fld" inputmode="decimal" data-i="stack" value="${sp(c)}"></label><label>В блайндах<input class="fld" inputmode="decimal" data-i="stackbb" value="${ru(inBB(c))}"></label></div>${seg('stkto', [5, 8, 10, 12, 15, 20, 30, 40].map(x => [x, x]), r1(inBB(c)))}</div>`;
  o += `<div class="acts">${me || S.n < 3 ? '' : `<button data-a="bust" data-v="1">Выбыл</button><button data-a="bust" data-v="0">Пересадили</button>`}${S.n < 9 ? `<button class="${me ? 'wide' : ''}" data-a="join">Подсел после ${me ? 'меня' : 'него'}</button>` : ''}${me ? '' : `<button class="${S.n < 9 ? '' : 'wide'}" data-a="mepos">Я сижу здесь</button>`}</div>`; return o;
}
// выбор карт: номинал, потом масть; для своих карт масти можно не указывать
function sPick() {
  const { slots, i } = pick, cur = slots[i], my = pick.t === 'hand', used = new Set([...slots.filter((c, j) => c !== null && j !== i), ...pick.dead]), r = pick.r ?? (cur !== null ? cur >> 2 : null), both = my && slots.every(c => c !== null);
  return head(my ? 'Мои карты' : pick.name) + `<div class="cards">${slots.map((c, j) => card(c, j === i ? 'on' : '', `data-a="slot" data-v="${j}"`)).join('')}</div>
<div class="keys">${[...Array(13).keys()].map(k => 12 - k).map(k => `<button data-a="rank" data-v="${k}" class="${pick.r === k ? 'on' : ''}">${RK(k)}</button>`).join('')}</div>
<div class="suits">${[0, 1, 2, 3].map(s => `<button class="s${s}" data-a="suit" data-v="${s}" aria-label="${SN[s]}" ${r === null || used.has(r * 4 + s) ? 'disabled' : ''}>${suit(s)}</button>`).join('')}</div>
${my ? both && slots[0] >> 2 !== slots[1] >> 2 ? `<div class="acts"><button data-a="so" data-v="0" aria-pressed="${(slots[0] & 3) !== (slots[1] & 3)}">Разные масти</button><button data-a="so" data-v="1" aria-pressed="${(slots[0] & 3) === (slots[1] & 3)}">Одна масть</button></div>` : '<p class="sm mut">Быстро: два номинала подряд, потом «одна масть» или «разные».</p>' : '<p class="sm mut">Номинал, потом масть. Дальше выберется следующая карта.</p>'}`;
}
function sLine() {
  const f = S.hand.fl, h = S.hero, two = f.v < h, L = two ? [['open:he', 'Он рейз, я колл'], ['3bet:me', 'Я 3-бет, он колл'], ['limp:he', 'Лимп']] : [['open:me', 'Я рейз, он колл'], ['3bet:he', 'Он 3-бет, я колл'], ['limp:me', 'Лимп']]; L.push(['jam:he', 'Он олл-ин, я колл']);
  return head('Как дошли до флопа') + `<div class="grp" style="padding:0;border:0"><span class="sm mut">Соперник</span>${seg('lv', Array.from({ length: S.n }, (_, p) => [p, pos(p)]).filter(x => x[0] !== h), f.v)}</div><div class="grp" style="padding:0;border:0"><span class="sm mut">Кто повышал до флопа</span>${seg('lt', L, f.type + ':' + f.agg)}</div><div class="grp" style="padding:0;border:0"><span class="sm mut">Сколько соперников в раздаче</span>${seg('lo', [1, 2, 3, 4].filter(x => x < S.n).map(x => [x, x]), f.opp)}</div><div class="grp" style="padding:0;border:0"><span class="sm mut">Банк на флопе, ББ</span><input class="fld" inputmode="decimal" data-i="pot0" value="${f.pot0 ? ru(f.pot0) : ''}" placeholder="${INFO && !f.hist.length ? 'сам: ' + ru(INFO.pot) : 'посчитать самому'}"></div>`;
}
function sEnd() {
  const f = S.hand.fl, I = INFO, P = I ? I.pot : 1, d = sheet.d, st = I ? I.stack : 99, sz = Math.min(d.raise || d.bet || r1(P / 2), r1(st)); const o = SZ.slice(0, 4).map(([x, t]) => [Math.min(r1(P * x), r1(st)), t]).filter((x, i, a) => !i || x[0] !== a[i - 1][0]);
  return head(`Чем закончился ${STR[street(f)].toLowerCase()}`) + `<div class="acts"><button class="wide" data-a="ed" data-v="" aria-pressed="${!d.by}">Оба сделали чек</button><button data-a="ed" data-v="me" aria-pressed="${d.by === 'me'}">Я поставил, он уравнял</button><button data-a="ed" data-v="he" aria-pressed="${d.by === 'he'}">Он поставил, я уравнял</button></div>${d.by ? `<div class="grp" style="padding:0;border:0"><span class="sm mut">Сколько в итоге вложил каждый, ББ</span>${seg('es', o, sz)}<input class="fld" inputmode="decimal" data-i="es" value="${ru(sz)}" aria-label="Вложил каждый"></div>` : ''}<button class="btn pri" data-a="deal2">Дальше: ${STR[street(f) + 1].toLowerCase()}</button>`;
}
function openPick(t, slots, i, dead, name, done) { pick = { t, slots: slots.slice(), i, dead, name, done, r: null, fresh: 1 }; sheet = { t: 'pick' }; drawSheet() }
const freeSuit = (r, bad, pref) => pref.find(s => !bad.has(r * 4 + s));
function setSlot(c) { const p = pick; p.slots[p.i] = c; p.r = null; const nx = p.slots.findIndex(x => x === null); if (nx >= 0) { p.i = nx; drawSheet() } else finish() }
function finish() { const p = pick; if (p.slots.some(x => x === null)) { p.done(null); return } p.done(p.slots) }
const pickHand = i => openPick('hand', S.hand.cards, S.hand.cards[i] === null ? S.hand.cards.indexOf(null) : i, S.hand.fl ? S.hand.fl.board : [], '', s => { if (s) { mark(); S.hand.cards = s; cell = null } close(); show() });
const show = () => setTimeout(() => app.querySelector('.vb')?.scrollIntoView({ block: 'nearest' }), 120);
const close = () => { sheet = pick = null; drawSheet(); go() };

// ---------- действия
function defLine() {
  const r = PRE, h = S.hero, A = S.hand.acts, K = r.kind; if (r.free) return { v: h - 1, type: 'limp', agg: 'he', opp: 1, size: null, pot0: null, board: [], my: 0, his: 0, hist: [] };
  const k = mixOf(r, handIx(S.hand.cards))[0][0], callers = A.map((a, p) => a && a.t === 'c' ? p : -1).filter(p => p >= 0), bh = callers.filter(p => p > h); let v = K.v, type = 'open', agg = 'he', opp = 1, size = null;
  if (K.k === 'first') { v = bh[0] ?? (h === S.n - 1 ? h - 1 : S.n - 1); agg = 'me'; opp = Math.max(1, bh.length); if (k === 'l') type = 'limp'; else size = isShove(r, k) ? 999 : r.size && r.size < 10 ? r.size : null }
  else if (K.k === 'limp') { if (bh.length || k === 'r') agg = 'me'; else type = 'limp'; opp = K.cnt; if (type === 'open') size = r.size; else agg = v < h ? 'he' : 'me' }
  else if (K.k === 'raise') { size = K.size || null; opp = 1 + K.cal.length; if (k === 'r') { type = '3bet'; agg = 'me'; opp = 1; size = r.size } }
  else if (K.k === 're') { type = '3bet'; size = K.size || null } else if (K.k === 'four') { type = '3bet'; agg = 'me' } else if (K.k === 'cold') { type = v < h ? 'open' : '3bet'; size = K.size || null }
  if (K.k === 'jam' || K.jam) { type = 'jam'; agg = 'he'; opp = 1 + (K.others?.length || 0) }
  return { v, type, agg, opp: Math.min(4, opp), size, pot0: null, board: [], my: 0, his: 0, hist: [] };
}
function newHand() { mark(); const up = raise(); S.hero = (S.hero - 1 + S.n) % S.n; S.hand = NEW(); cell = null; side = 'me'; go(); scrollTo(0, 0); if (up) toast(`Новый уровень: ${short(sbv())}/${short(S.bb)}`) }
const ACT = {
  tab(v) { S.tab = v; $('#toast').hidden = true; if (v === 'train' && !TR) deal(); go(); scrollTo(0, 0) }, sh(v) { sheet = { t: v }; drawSheet() }, close() { if (sheet?.t === 'pick') finish(); else if (sheet?.t === 'end') close(); else close() },
  seat(v) { sheet = { t: 'seat', p: +v }; drawSheet() }, cards(v) { pickHand(+v || 0) }, new: newHand,
  undo() { const u = UNDO.pop(); if (u) { Object.assign(S, u); sheet = null; go() } },
  act(t) { mark(); const A = S.hand.acts, p = sheet.p; A[p] = t === 'f' ? null : { t }; if (p < S.hero) { // один и тот же кон не может закончиться раньше, чем начался
      let up = 0; for (let i = 0; i < S.hero; i++) { const a = A[i]; if (!a) continue; if (a.t === 'l' && up) a.t = 'c'; if (a.t === 'c' && !up) a.t = 'l'; if ('rj'.includes(a.t)) up = 1 } if (up) for (let i = S.hero + 1; i < S.n; i++)A[i] = null } else if (t === 'r' || t === 'j') for (let i = S.hero + 1; i < S.n; i++) if (i !== p && A[i] && A[i].t !== 'c') A[i] = null;
    S.hand.fl = null; POST = INFO = null; if (t === 'r') { go(); drawSheet() } else { close(); show() } },
  // люди сидят по кругу: ppl[0] — я, дальше по ходу. Большой блайнд не перескакивает через живого игрока
  bust(v, quiet) { const p = sheet.p, n = S.n, h = S.hero; if (p === h || n < 3) return; mark(1); const nm = pos(p), fresh = idle() && p === n - 1; S.ppl.splice(who(p), 1); S.n = n - 1; S.hero = fresh ? (h - 1 + n - 1) % (n - 1) : h > p ? h - 1 : h; const a = S.hand.acts; a.splice(p, 1); if (fresh) S.hand.acts = []; S.hand.fl = null; if (+v) setLeft(S.left - 1, 1); close(); if (!quiet) toast(`${nm} ${+v ? 'выбыл' : 'пересел'}. Осталось ${S.left}, за столом ${S.n}, ты на ${pos(S.hero)}`) },
  join(quiet) { const p = sheet.p, n = S.n; if (n > 8) return; mark(1); const i = p === n - 1 ? 0 : p + 1; S.ppl.length = n; S.ppl.splice(who(p) + 1, 0, null); S.n = n + 1; if (S.left < S.n) { S.left = S.n; S.total = S.avg * S.left } if (S.hero >= i) S.hero++; S.hand.acts.splice(i, 0, null); S.hand.fl = null; if (quiet) { sheet = null; return go() } go(); sheet = { t: 'seat', p: i }; drawSheet(); toast(`Новый игрок на ${pos(i)}, ты на ${pos(S.hero)}. Укажи его стек`) },
  moved() { mark(1); S.ppl = [S.ppl[0] ?? null]; S.hand = NEW(); sheet = { t: 'moved' }; go(); drawSheet(); toast('Готово: у новых соседей средний стек') }, mpos(v) { S.hero = +v; go(); drawSheet() },
  brk(v) { const c = S.clk, l = leftMs(); c.until = Date.now() + v * 6e4; c.next = c.until + l; re(); toast(`Перерыв ${v} минут, таймер продолжит сам`) }, brkend() { const c = S.clk, l = leftMs(); c.until = 0; c.next = Date.now() + l; re() }, every(v) { S.clk.every = S.clk.in = +v; re() }, blen(v) { S.clk.len = +v; re() }, bin(v) { S.clk.in = +v; re() },
  clk() { const c = S.clk; if (c.on) { c.rest = leftMs(); c.on = false; c.until = 0 } else { c.on = true; c.next = Date.now() + (c.rest || c.mins * 6e4) } re() }, mins(v) { const c = S.clk; if (!c.on || leftMs() > v * 6e4) { c.rest = v * 6e4; c.next = Math.max(Date.now(), c.until) + c.rest } c.mins = +v; re() },
  size(v) { mark(); S.hand.acts[sheet.p].size = +v; close() }, jamk(v) { S.hand.jamK = +v; go() }, k(v) { S.hand.k = +v; go() },
  stkto(v) { S.ppl[who(sheet.p)] = +v * S.bb; go(); drawSheet() }, stkavg() { S.ppl[who(sheet.p)] = null; go(); drawSheet() },
  mepos() { mark(); const p = sheet.p; S.hero = p; S.hand.acts = []; S.hand.fl = null; close() },
  slot(v) { pick.i = +v; pick.r = null; drawSheet() },
  rank(v) { const p = pick, r = +v; if (p.t === 'hand') { if (p.r !== null) p.i = 1 - p.i; const o = p.slots[1 - p.i], bad = new Set([...p.dead, ...(o === null ? [] : [o])]), s = freeSuit(r, bad, o === null ? [0, 1, 2, 3] : [1, 0, 2, 3].filter(x => x !== (o & 3)).concat(o & 3)); if (s === undefined) return toast('Все такие карты уже на столе'); if (p.fresh && p.i === 0) p.slots[1] = null; p.fresh = 0; p.slots[p.i] = r * 4 + s; p.r = r; if (p.slots[0] !== null && p.slots[1] !== null && p.slots[0] >> 2 === p.slots[1] >> 2) return finish(); drawSheet() } else { p.r = r; drawSheet() } },
  suit(v) { const p = pick, cur = p.slots[p.i], r = p.r ?? cur >> 2, c = r * 4 + +v; if (p.t === 'hand' && p.slots[1 - p.i] !== null && p.i === 0 && p.r !== null) { p.slots[0] = c; return finish() } setSlot(c) },
  so(v) { const s = pick.slots, bad = new Set(pick.dead), r = [s[0] >> 2, s[1] >> 2]; const f = +v ? [0, 1, 2, 3].map(x => [x, x]) : [0, 1, 2, 3].flatMap(x => [0, 1, 2, 3].filter(y => y !== x).map(y => [x, y])); if ((+v === 1) !== ((s[0] & 3) === (s[1] & 3))) { const x = f.find(x => !bad.has(r[0] * 4 + x[0]) && !bad.has(r[1] * 4 + x[1])); if (!x) return toast('Такие карты уже на столе'); pick.slots = [r[0] * 4 + x[0], r[1] * 4 + x[1]] } finish() },
  str(v) { v = +v; const c = curSt(), f = S.hand.fl; if (v === c) return; if (v > c) { if (!full()) { toast('Сначала выбери свои карты'); return pickHand(0) } if (v > c + 1) return toast(`Сначала ${STR[c].toLowerCase()}`); return c ? ACT.next() : ACT.flop() } mark(); if (!v) S.hand.fl = null; else { f.board = f.board.slice(0, v + 2); f.hist = f.hist.slice(0, v - 1); f.my = f.his = 0 } POST = INFO = null; go() },
  // баттон: нажатие — на следующего, перетаскивание — на любого
  dealer(v) { if (dragged) { dragged = 0; return } const n = S.n, b = btnPos(n), k = v === undefined ? ((b - S.hero + n) % n + 1) % n : v; mark(); S.hero = (b - k + n) % n; S.hand.acts = []; S.hand.fl = null; POST = INFO = null; go() },
  seats(v) { const n = S.n; if (+v > 0) { if (n > 8) return toast('Больше 9 мест не бывает'); sheet = { p: (S.hero - 1 + n) % n }; const h = S.hand; ACT.join(1) } else { if (n < 3) return toast('Меньше двух играть нельзя'); let k = n - 1; while (k > 1 && S.ppl[k] != null) k--; if (S.ppl[k] != null) k = n - 1; sheet = { p: (S.hero + k) % n }; ACT.bust(0, 1) } },
  lvl(v) { if (LIVE) return; const o = S.lv, c = clone(S.clk); setLv(S.lv + +v); if (+v > 0 && S.clk.on && !onBreak()) S.clk.next = Date.now() + S.clk.mins * 6e4; re(); if (sheet) return; toast(`Блайнды ${short(sbv())}/${short(S.bb)}`, ['Вернуть', () => { setLv(o); S.clk = c; re() }]) },
  lset(v) { setLv(+v); re() }, ldel(v) { const i = +v; if (S.struct.length < 2) return; S.struct.splice(i, 1); setLv(i < S.lv ? S.lv - 1 : Math.min(S.lv, S.struct.length - 1)); re() }, ladd() { const l = S.struct[S.struct.length - 1]; S.struct.push({ b: nice(l.b * 1.4), s: null, a: null }); re(); const e = dlg.querySelector('.lvs'); if (e) e.scrollTop = 1e5 },
  sk(v) { const [k, d] = v.split(':').map(Number); S.ppl[k] = Math.max(Math.round(S.bb / 10), Math.round((S.ppl[k] ?? S.avg) + d * S.bb)); re() }, skavg() { S.ppl = [S.ppl[0]]; re() },
  flip() { S.theme = isDark() ? 'light' : 'dark'; theme(); re() }, skin(v) { S.skin = v; theme(); re() },
  flop() { if (!PRE) return; const f = defLine(); openPick('board', [null, null, null], 0, S.hand.cards, 'Флоп', s => { if (s) { mark(); f.board = s; S.hand.fl = f; POST = INFO = null; scrollTo(0, 0) } close() }) },
  bd(v) { const f = S.hand.fl; openPick('board', f.board, +v, S.hand.cards, 'Карты на столе', s => { if (s) { mark(); f.board = s } close() }) },
  next() { const f = S.hand.fl; if (INFO && INFO.stack <= 1e-6) return pickNext({}); const x = Math.max(f.my, f.his); sheet = { t: 'end', d: x ? { by: 'he', bet: x } : {} }; drawSheet() },
  ed(v) { const d = sheet.d, z = d.bet; sheet.d = v ? { by: v, bet: z || r1((INFO?.pot || 4) / 2) } : {}; drawSheet() }, es(v) { sheet.d.bet = +v; drawSheet() }, deal2() { pickNext(sheet.d) },
  his(v) { mark(); S.hand.fl.his = +v; go() }, rer() { mark(); const f = S.hand.fl; if (f.my) { f.my = f.his = 0 } else { f.my = f.his || r1((INFO?.pot || 4) / 2); f.his = Math.min(r1(f.my * 3), r1(INFO?.stack || 99)); if (f.his <= f.my) { f.my = f.his = 0; toast('Стека не хватает на рейз') } } go() },
  lv(v) { const f = S.hand.fl; f.v = +v; f.agg = +v < S.hero ? 'he' : 'me'; if (f.type === '3bet') f.agg = f.agg === 'he' ? 'me' : 'he'; f.size = null; go(); drawSheet() }, lt(v) { const f = S.hand.fl;[f.type, f.agg] = v.split(':'); f.size = null; go(); drawSheet() }, lo(v) { S.hand.fl.opp = +v; go(); drawSheet() },
  cell(v) { cell = +v; draw() }, side() { side = side === 'me' ? 'he' : 'me'; draw() },
  antet(v) { S.anteT = v; S.struct.forEach(x => x.a = null); S.ante = null; re() }, n(v) { mark(1); const o = S.n, d = S.hero - o; S.n = +v; if (S.left < S.n) S.left = S.n; S.hero = clamp(S.n + d, 0, S.n - 1); S.hand.acts = []; S.hand.fl = null; re() }, shape(v) { S.shape = +v; S.pays = null; re() }, icm() { S.icm = !S.icm; re() }, opp() { S.oppIcm = !S.oppIcm; re() }, unit(v) { S.unit = v; re() }, theme(v) { S.theme = v; theme(); re() },
  st(v) { const [id, d] = v.split(':'), up = +d > 0; if (id === 'left') { setLeft(S.left + +d); if (S.left < S.n) { S.hand.acts = []; S.hand.fl = null } } if (id === 'paid') { S.paid = clamp(S.paid + +d, 1, 60); S.pays = null } if (id === 'avg') setAvg(Math.max(S.bb, S.avg + d * S.bb)); re() },
  study(v){studying=!!+v;lesson=null;draw();scrollTo(0,0)},
  recommend(){const due=reviewDue()[0];if(due)return startLesson(due.k,due.i);startLesson($('#app [data-a=recommend]').dataset.v)},
  lesson(k){startLesson(k)},retryStudy(j){const x=record.review[j];startLesson(x.k,x.i)},
  studyHint(){lesson.hint=true;draw()},solve:solveStudy,
  negative(){const el=$('#studyValue');el.value=el.value.startsWith('-')?el.value.slice(1):'-'+el.value;lesson.draft=el.value;el.focus()},
  studyNext(){
   if(lesson.index+1===lesson.steps.length)return lesson.custom?ACT.study('0'):startLesson(lesson.k);
   lesson.index++;lesson.draft='';lesson.hint=false;draw();scrollTo(0,0);
  },
  handMath(){
   lesson=handExercise(TR);studying=!!lesson;
   draw();scrollTo(0,0);
  },
  deal() { cell = null; deal() }, ans: answer, goon: goOn, topic(v) { TS.topic = v; save(); close(); deal() }, town() { TS.own = +!TS.own; save(); drawSheet(); deal() }, lab, rst() { TS = { ...TS, n: 0, cost: 0, run: 0, best: 0, top: {}, err: [] }; save(); re() },
  keep() { const f = S.hand.fl, r = PRE, h = handIx(S.hand.cards); if (!r) return; const pr = f && POST && !POST.err ? VERB[groups(POST)[0].k === 'j' ? 'j' : groups(POST)[0].k] : r.free ? 'Банк' : preName(r, mixOf(r, h)[0][0])[0]; LOG.unshift({ at: Date.now(), s: snap(), t: `${E.hn(h)} на ${pos(S.hero)}, ${ru(inBB(chips(S.hero)))} ББ`, d: `${f ? STR[street(f)] : 'До флопа'}: ${pr.toLowerCase()}. ${S.left} ${plural(S.left, 'игрок', 'игрока', 'игроков')}` }); LOG.length = Math.min(LOG.length, 200); save(); toast('Сохранено в дневник') },
  open(v) { const x = LOG[+v]; if (!LIVE) LIVE = snap(); Object.assign(S, clone(x.s)); UNDO = []; POST = INFO = null; S.tab = 'hand'; go(); scrollTo(0, 0) }, back() { Object.assign(S, LIVE); LIVE = null; UNDO = []; POST = INFO = null; go() }
};
function pickNext(d) { const f = S.hand.fl, n = f.board.length, done = d.by ? { by: d.by, bet: d.bet } : {}; if (f.my && f.his > f.my && d.by === 'he') Object.assign(done, { by: 'me', bet: f.my, raise: Math.max(d.bet, f.his) }); openPick('board', [null], 0, [...S.hand.cards, ...f.board], STR[n - 2], s => { if (s) { mark(); f.hist.push(done); f.board = [...f.board, s[0]]; f.my = f.his = 0; POST = null; INFO = null; scrollTo(0, 0) } close() }) }
const re = () => { go(); if (sheet) drawSheet() };
const INP = {
  lb: (v, el) => { const x = S.struct[+el.dataset.k]; if (num(v)) { x.b = num(v); x.s = x.a = null; setLv(S.lv) } }, ls: (v, el) => { const x = S.struct[+el.dataset.k]; x.s = num(v) && num(v) !== x.b / 2 ? num(v) : null; setLv(S.lv) }, la: (v, el) => { const x = S.struct[+el.dataset.k], d = S.anteT === 'bb' ? x.b : x.b / 8; x.a = num(v) && num(v) !== d ? num(v) : null; setLv(S.lv) },
  mystack: v => { if (num(v)) S.ppl[0] = Math.round(num(v)) }, skn: (v, el) => S.ppl[+el.dataset.k] = Math.round(num(v)) || null, clkleft: v => { S.clk.until = 0; S.clk.next = Date.now() + clamp(num(v), .05, 600) * 6e4 }, left: v => { if (num(v) >= 2) setLeft(num(v)) }, paid: v => { if (num(v)) { S.paid = clamp(Math.round(num(v)), 1, 60); S.pays = null } }, avg: v => { if (num(v)) setAvg(num(v)) },
  pay: (v, el) => { const P = pays().map(r1); P[+el.dataset.k] = num(v); if (P.some(x => x > 0)) S.pays = P }, stack: v => { if (num(v)) S.ppl[who(sheet.p)] = Math.round(num(v)) }, stackbb: v => { if (num(v)) S.ppl[who(sheet.p)] = Math.round(num(v) * S.bb) }, size: v => { const a = S.hand.acts[sheet.p]; if (a) a.size = num(v) > 1 ? num(v) : undefined }, myopen: v => S.hand.myOpen = num(v) > 1 ? num(v) : null,
  my: v => { const f = S.hand.fl; if (num(v)) f.my = Math.min(num(v), INFO?.stack || 999) }, his: v => { S.hand.fl.his = Math.min(num(v), INFO ? r1(INFO.stack) : 999) }, pot0: v => S.hand.fl.pot0 = num(v) || null, es: v => { if (num(v)) sheet.d.bet = Math.min(num(v), INFO?.stack || 999) }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { if (document.activeElement?.matches?.('input') && document.activeElement !== b) document.activeElement.blur(); ACT[b.dataset.a]?.(b.dataset.v) } else if (e.target === dlg) ACT.close() });
document.addEventListener('change', e => { const f = INP[e.target.dataset.i]; if (!f) return; f(e.target.value, e.target); const fl = S.hand.fl; if (fl && fl.my && fl.his <= fl.my) { fl.his = Math.min(r1(fl.my * 2), INFO?.stack || 999); if (fl.his <= fl.my) fl.my = 0; toast('Его рейз должен быть больше моей ставки') } setTimeout(re) });
document.addEventListener('focusin', e => { if (e.target.matches('.fld')) setTimeout(() => e.target.select?.(), 0) });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.fld')) e.target.blur() });
let drag = null, dragged = 0;
app.addEventListener('pointerdown', e => { const b = e.target.closest('.dbt[data-a]'); if (b) { drag = { b, x: e.clientX, y: e.clientY, on: 0 }; b.setPointerCapture(e.pointerId) } });
app.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.on && Math.hypot(dx, dy) > 8) { drag.on = 1; drag.b.classList.add('drag') } if (drag.on) drag.b.style.transform = `translate(${dx}px,${dy}px)` });
const drop = e => { if (!drag) return; const d = drag; drag = null; if (!d.on) return; dragged = 1; setTimeout(() => dragged = 0, 60); let best = null, m = 1e9; if (e.type === 'pointerup') app.querySelectorAll('.seat').forEach((s, p) => { const r = s.getBoundingClientRect(), z = Math.hypot(r.x + r.width / 2 - e.clientX, r.y + r.height / 2 - e.clientY); if (z < m) { m = z; best = p } }); if (best === null || m > 90) return draw(); dragged = 0; ACT.dealer((best - S.hero + S.n) % S.n); dragged = 1 };
app.addEventListener('pointerup', drop); app.addEventListener('pointercancel', drop);
dlg.addEventListener('cancel', e => { e.preventDefault(); ACT.close() });
let tt; function toast(t, b) { const el = $('#toast'); el.textContent = ''; const s = document.createElement('span'); s.textContent = t; el.append(s); if (b) { const x = document.createElement('button'); x.textContent = b[0]; x.onclick = () => { el.hidden = true; b[1]() }; el.append(x) } el.hidden = false; clearTimeout(tt); tt = setTimeout(() => el.hidden = true, b ? 5000 : 2800) }

// ---------- отрисовка
function draw() {
  const a = document.activeElement; if (drag || a && app.contains(a) && a.matches('input')) { drawLater = 1; return } drawLater = 0; const open = !!app.querySelector('details[open]');
  app.classList.toggle('training', S.tab==='train'); const ly = app.querySelector('.lvs')?.scrollTop; app.innerHTML = { hand: vHand, tour: vTour, train: vTrain, log: vLog }[S.tab](); if (open) app.querySelector('details')?.setAttribute('open', ''); const lv = app.querySelector('.lvs'); if (lv) lv.scrollTop = ly ?? Math.max(0, lv.querySelector('.cur').offsetTop - lv.offsetTop - 96); const bar = barHtml(); app.classList.toggle('nobar', !bar); $('#bar').innerHTML = bar; $('#bar').hidden = !bar;
  document.querySelectorAll('nav button').forEach(b => b.dataset.v === S.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
}
let drawLater = 0; document.addEventListener('focusout', () => setTimeout(() => { if (drawLater) draw(); if (sheetLater && sheet) drawSheet() }, 30));
function go() { fix(); save(); draw(); calc() }
const mq = matchMedia('(prefers-color-scheme:light)'); function theme() { const l = S.theme === 'light' || S.theme === 'auto' && mq.matches; document.documentElement.dataset.theme = l ? 'light' : 'dark'; for (const k of ['graf', 'dial']) $('#sk-' + k).media = k === S.skin ? 'all' : 'not all'; $('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() } mq.addEventListener('change', theme);
theme(); if (S.tab === 'train') deal(); go(); tick(); setInterval(tick, 1000); document.addEventListener('visibilitychange', () => document.hidden || tick());
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').then(() => navigator.storage?.persist?.()).catch(() => { });
}

// node tests/ui.js [папка для снимков] — прогон экрана в невидимом Chrome (размер телефона) + работа без интернета
const http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '../docs'), out = process.argv[2], part = process.argv[3];

var pp; try { pp = require('puppeteer-core') } catch { pp = require('/opt/homebrew/lib/node_modules/puppeteer-core') }
var T = { html: 'text/html', js: 'text/javascript', json: 'application/json', woff2: 'font/woff2', png: 'image/png', webmanifest: 'application/manifest+json' };
var srv = http.createServer((q, s) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f === '/') f = '/index.html'; fs.readFile(root + f, (e, b) => { if (e) { s.writeHead(404); return s.end() } s.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'application/octet-stream' }); s.end(b) }) });
async function main() {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${srv.address().port}/`;
  const b = await pp.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true }), p = await b.newPage(), er = [], ok = (c, m) => { if (!c) { er.push(m); console.log('НЕ ТАК:', m) } };
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  p.on('pageerror', e => er.push('pageerror ' + e.message)); p.on('console', m => m.type() === 'error' && er.push('console ' + m.text()));
  const W = ms => new Promise(r => setTimeout(r, ms)), c = async (s, i = 0) => { const n = await p.evaluate((s, i) => { const e = document.querySelectorAll(s)[i]; if (!e || e.disabled) return 0; e.click(); return 1 }, s, i); ok(n, 'нет кнопки ' + s) }, a = (x, v) => c(`[data-a="${x}"]${v === undefined ? '' : `[data-v="${v}"]`}`), txt = s => p.evaluate(s => document.querySelector(s)?.innerText || '', s);
  const shot = async (n, fp) => { if (out) await W(260), await p.screenshot({ path: `${out}/${n}.png`, fullPage: !!fp }) }, look = async n => { const t = await p.evaluate(() => document.body.innerText + document.querySelector('#dlg').innerText); ok(!/NaN|undefined|null|Infinity|\[object/.test(t), n + ': мусор в тексте ' + (t.match(/.{0,30}(NaN|undefined|null|Infinity|\[object).{0,30}/) || [''])[0]); const w = await p.evaluate(() => document.documentElement.scrollWidth); ok(w <= 390, n + ': ширина ' + w) };
  const set = (sel, v) => p.evaluate((s, v) => { const e = document.querySelector(s); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })) }, sel, v), solved = () => p.waitForFunction(() => document.querySelector('.say .v') && !/Считаю|Уточняю/.test(document.body.innerText), { timeout: 20000 });
  await p.goto(url); await p.waitForSelector('.rng', { timeout: 15000 }); await W(200); await look('старт'); await shot('01-start');
  if (part === 'flow') {
  await a('cards', 0); await a('rank', 12); await a('rank', 11); await look('карты'); await shot('02-pick'); await a('so', 0); await W(150); ok(/Рейз|Олл-ин/.test(await txt('.say .v')), 'AK: ' + await txt('.say .v')); await look('AK'); await shot('03-pre', 1); await shot('03-fold');
  await a('seat', 1); await shot('04-seat'); await a('act', 'r'); await shot('04b-seat'); await a('close'); await W(200); await look('рейз до меня'); await shot('05-vsraise');
  await a('flop'); for (const [r, s] of [[12, 2], [5, 0], [0, 3]]) { await a('rank', r); await a('suit', s) } await solved(); await look('флоп'); await shot('06-flop', 1); await shot('06-flop-top');
  await a('next'); await a('ed', 'he'); await look('конец флопа'); await shot('07-end'); await a('deal2'); await a('rank', 7); await a('suit', 1); await solved(); await look('тёрн'); await a('his', await p.evaluate(() => document.querySelectorAll('[data-a=his]')[2].dataset.v)); await solved(); await look('тёрн, ставка'); await shot('08-turn');
  await a('rer'); await solved(); await look('перебил'); await a('rer'); await solved(); await a('sh', 'line'); await look('линия'); await shot('09-line'); await a('close'); await a('next'); await a('deal2'); await a('rank', 2); await a('suit', 3); await solved(); await look('ривер'); await shot('10-river');
  await a('keep'); await a('undo'); await W(100); await a('new'); await W(150); await look('новая');
  } else {
  // тузы никогда не пас, все места и ситуации не ломаются
  await a('cards', 0); await a('rank', 12); await a('rank', 12); await W(100); let cnt = 0;
  for (const n of [2, 6, 9]) { await a('tab', 'tour'); await set('[data-i=left]', '12'); await W(50); await a('n', n); await a('tab', 'hand'); for (const st of [3, 9, 18, 45, 120]) for (let h = 0; h < n; h += n > 5 ? 2 : 1) { if (!await p.evaluate(h => document.querySelectorAll('.seat')[h].classList.contains('me'), h)) { await a('seat', h); await a('mepos') } await a('seat', h); await set('#dlg [data-i=stack]', String(st)); await W(20); await a('close'); for (const t of ['', 'r', 'j', 'l', 're']) { const v = t === 're' ? h + 1 : h - 1; if (t && (v < 0 || v >= n)) continue; if (t) { await a('seat', v); await a('act', t === 're' ? 'j' : t); if (t === 'r') await a('close') } await W(60); const x = await txt('.say .v'); ok(x && x !== 'Пас', `AA пас: n${n} место${h} стек${st} ${t} «${x}»`); await look(`n${n} h${h} ${st} ${t}`); cnt++; if (t) { await a('seat', v); await a('act', 'f') } } } }
  console.log('ситуаций', cnt); }
  if (part === 'flow') {
  await a('tab', 'tour'); await W(200); await look('турнир'); await shot('11-tour', 1); await a('tab', 'log'); await look('дневник'); await shot('12-log'); await a('open', 0); await solved(); await a('back'); await a('tab', 'train'); await p.waitForSelector('[data-a=ans]'); await shot('13-train'); for (let i = 0; i < 25; i++) { await c('[data-a=ans]', i % 2); await look('тренажёр'); if (!i) await shot('14-train', 1); await a('deal'); await p.waitForSelector('[data-a=ans]:not([disabled])') }
  await a('tab', 'tour'); await a('theme', 'light'); await a('tab', 'hand'); await W(200); await shot('15-light');
  await p.setViewport({ width: 360, height: 640, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await W(150); ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 360, 'узкий экран'); await shot('16-small');
  }
  // без интернета: сервер выключен
  await p.evaluate(() => navigator.serviceWorker.ready); await W(700); srv.closeAllConnections(); await new Promise(r => srv.close(r)); await p.goto(url).catch(e => er.push('без интернета не открылось ' + e.message)); await p.waitForSelector('.say', { timeout: 8000 }); await W(600); ok(!/Загружаю|Не удалось/.test(await txt('.say')), 'без интернета нет таблиц'); console.log('без интернета:', (await txt('.say')).slice(0, 60)); 
  await b.close(); console.log(part, er.length ? 'ОШИБКИ:\n' + [...new Set(er)].slice(0, 25).join('\n') : 'всё в порядке'); process.exit(er.length ? 1 : 0);
}
process.on('unhandledRejection', e => { console.error(e); process.exit(2) });
if (!part) { const { spawn } = require('child_process'); let bad = 0, n = 2; for (const x of ['flow', 'sweep']) spawn(process.execPath, [__filename, out || '', x], { stdio: 'inherit' }).on('exit', c => { bad |= c; if (!--n) process.exit(bad) }) } else main();

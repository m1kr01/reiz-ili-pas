// node tests/study-ui.js [папка для снимков] — прогон экрана в невидимом Chrome (размер телефона) + работа без интернета
const http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '../docs'), out = process.argv[2], part = process.argv[3];

var pp; try { pp = require('puppeteer-core') } catch { pp = require('/opt/homebrew/lib/node_modules/puppeteer-core') }
var T = { html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', woff2: 'font/woff2', png: 'image/png', webmanifest: 'application/manifest+json' };
var srv = http.createServer((q, s) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f === '/') f = '/index.html'; fs.readFile(root + f, (e, b) => { if (e) { s.writeHead(404); return s.end() } s.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'application/octet-stream' }); s.end(b) }) });
async function main() {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${srv.address().port}/`;
  const b = await pp.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true }), p = await b.newPage(), er = [], ok = (c, m) => { if (!c) { er.push(m); console.log('НЕ ТАК:', m) } };
  const assert=require('node:assert/strict');
  const click=async(a,v)=>{const sel='[data-a="'+a+'"]'+(v===undefined?'':'[data-v="'+v+'"]');await p.$eval(sel,b=>b.scrollIntoView({block:'center'}));await p.click(sel)};
  const check=async name=>{
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&!/NaN|undefined|Infinity/.test(document.body.innerText)),name);
   if(out)await p.screenshot({path:out+'/'+name+'.png'});
  };
  p.on('pageerror',e=>{console.error(e);er.push(e.message)});
  try{
   await p.setViewport({width:375,height:812,isMobile:true,hasTouch:true});
   await p.goto(url);await p.waitForSelector('.rng');
   await p.evaluate(()=>navigator.serviceWorker.ready);
   await p.setOfflineMode(true);await p.reload();await p.waitForSelector('.rng');
   await click('tab','train');await p.waitForSelector('[data-a=ans]');
   await click('ans');await p.waitForSelector('.lessonNote');await check('compare');
   await click('study',1);await check('menu');await click('recommend');await check('task');
   await p.type('#studyValue','17');
   const resize=async(width,height)=>p.setViewport({width,height,isMobile:true,hasTouch:true});
   await resize(728,690);await check('open');
   assert(await p.evaluate(()=>document.querySelector('.exercise').offsetLeft>document.querySelector('.brief').offsetLeft));
   await resize(350,740);await check('closed');
   assert.equal(await p.$eval('#studyValue',el=>el.value),'17');
   await click('solve');await check('reply');
   assert((await p.evaluate(()=>document.body.innerText)).includes('дважды'));
   await click('studyNext');await p.type('#studyValue','31,9');await p.keyboard.press('Enter');
   assert(await p.$('.studyResult.right'));
   await click('studyNext');await click('studyHint');await click('solve','skip');
   await click('study',1);await click('retryStudy',0);
   assert((await p.evaluate(()=>document.body.innerText)).includes('Повтор'));
   await click('study',1);await click('flip');await p.setViewport({width:320,height:640,isMobile:true,hasTouch:true});
   for(const k of ['chance','clean','equity','range','price','bluff','implied','bubble']){
    await click('lesson',k);await check(k);
    const n=await p.$$eval('.segments i',a=>a.length);
    for(let i=0;i<n;i++){
     if(await p.$('#studyValue'))await click('solve','skip');else await click('solve','Пас');
     assert(await p.$('.studyResult'));if(i+1<n)await click('studyNext');
    }
    await click('study',1);
   }
   await p.setViewport({width:1280,height:850});await p.waitForSelector('[data-a=study]');await click('study',1);await click('lesson','clean');await check('desktop');
   await click('study',0);await p.waitForSelector('[data-a=ans]');
   await click('sh','topics');await click('topic','post');await p.waitForSelector('[data-a=ans]');
   await click('handMath');await click('solve','skip');await click('studyNext');await click('solve','skip');await click('studyNext');
   assert(await p.$('[data-a=ans]'));await click('ans');
   await p.waitForSelector('.keyt');await check('post');
   await click('handMath');await click('solve','skip');await click('studyNext');await click('solve','skip');await click('studyNext');assert(await p.$('.keyt'));
   await p.reload();await p.waitForSelector('[data-a=study]');await click('study',1);
   assert.equal((await p.$$('[data-a=retryStudy]')).length,9);
   for(const days of [2,6]){
    await p.evaluate(days=>{const time=performance.timeOrigin+days*86400000;Date.now=()=>time},days);
    await click('study',1);await click('retryStudy',0);
    for(const n of ['15','32','54']){
     await p.type('#studyValue',n);await click('solve');assert(await p.$('.studyResult.right'));
     if(n!=='54')await click('studyNext');
    }
    await click('study',1);
   }
   assert.equal((await p.$$('[data-a=retryStudy]')).length,8);
   assert.deepEqual(er,[]); console.log('study UI offline OK');
  }finally{await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>srv.close());

import http.server,threading,functools,os
from playwright.sync_api import sync_playwright
os.chdir('/home/claude/p/site')
H=functools.partial(http.server.SimpleHTTPRequestHandler)
H.log_message=lambda *a:None
s=http.server.ThreadingHTTPServer(('127.0.0.1',8123),http.server.SimpleHTTPRequestHandler);threading.Thread(target=s.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':390,'height':780},device_scale_factor=1.5);er=[]
    pg.on('pageerror',lambda e:er.append(str(e)));pg.route('**/fonts.g*/**',lambda r:r.abort())
    pg.goto('http://127.0.0.1:8123/');pg.wait_for_selector('.mx button',timeout=8000)
    pg.screenshot(path='/tmp/a.png',full_page=True)
    print(pg.inner_text('#why'));print('W',pg.evaluate('document.documentElement.scrollWidth'))
    # all situations smoke
    r=pg.evaluate('''()=>{let n=0;const c=s=>document.querySelector(s);for(const np of [3,7,9]){c(`#np [data-v="${np}"]`).click();for(const st of [0,2,3,5,7,9]){c('#stk').value=st;c('#stk').dispatchEvent(new Event('input'));for(const i of [...document.querySelectorAll('#tbl .seat')].map(x=>x.dataset.i)){c(`#tbl .seat[data-i="${i}"]`).click();for(const s of ['first','raise','jam','re','limp']){const b=c(`#sit [data-v=${s}]`);if(b.disabled)continue;b.click();const t=c('#tbl .vd')?.textContent;if(!t||/undef|NaN/.test(t+c('#why').textContent))console.log('BAD',np,st,i,s,t);n++}}}}return n}''');print('spots',r)
    pg.click('nav [data-t=post]');pg.wait_for_timeout(300);pg.screenshot(path='/tmp/b.png',full_page=True);print(pg.inner_text('#pv'),pg.inner_text('#eq'),pg.inner_text('#pw'))
    pg.click('nav [data-t=tr]');pg.click('#ta button');pg.wait_for_timeout(200);pg.screenshot(path='/tmp/c.png',full_page=True)
    for i in range(40):pg.click('#next');pg.click('#ta button:last-child')
    print('W',pg.evaluate('document.documentElement.scrollWidth'),pg.inner_text('#sc'));print('ERR',er)

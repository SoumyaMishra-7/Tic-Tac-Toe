/* Optional browser integration tests: npm install --no-save playwright && npx playwright install chromium
 * Run: node --test tests/browser.test.cjs
 * The online transport is mocked deterministically; public PeerJS connectivity is not tested here.
 */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'); const fs=require('node:fs'); const http=require('node:http');
const {chromium}=require('playwright');
const mockPeer=`
(() => {
  const channel = new BroadcastChannel('xo-peer-test');
  class Events { constructor(){this.listeners={}} on(t,f){(this.listeners[t]??=[]).push(f);return this} emit(t,v){for(const f of this.listeners[t]||[])f(v)} }
  class Conn extends Events {
    constructor(owner,id,target){super();this.owner=owner;this.id=id;this.target=target;this.open=false}
    send(data){if(!this.open)throw Error('closed');channel.postMessage({to:this.target,from:this.owner.id,id:this.id,kind:'data',data})}
    close(){if(this.open){this.open=false;channel.postMessage({to:this.target,from:this.owner.id,id:this.id,kind:'close'});this.emit('close')}}
  }
  class Peer extends Events {
    constructor(id){super();this.id=id||crypto.randomUUID();this.conns={};this.handle=(e)=>{const m=e.data;if(m.to!==this.id)return;
      if(m.kind==='connect'){const c=new Conn(this,m.id,m.from);this.conns[m.id]=c;this.emit('connection',c);c.open=true;channel.postMessage({to:m.from,from:this.id,id:m.id,kind:'ack'});c.emit('open')}
      else{const c=this.conns[m.id];if(!c)return;if(m.kind==='ack'){c.open=true;c.emit('open')}else if(m.kind==='data')c.emit('data',m.data);else if(m.kind==='close'){c.open=false;c.emit('close')}}
    };channel.addEventListener('message',this.handle);setTimeout(()=>this.emit('open',this.id),10)}
    connect(target){const id=crypto.randomUUID();const c=new Conn(this,id,target);this.conns[id]=c;channel.postMessage({to:target,from:this.id,id,kind:'connect'});return c}
    destroy(){channel.removeEventListener('message',this.handle);Object.values(this.conns).forEach(c=>c.close())}
  }
  window.Peer=Peer;
})();
`;
test('browser: AI lock, stale timer cancellation, local rounds, replay and online synchronization',async()=>{
  const root=path.resolve(__dirname,'..');
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const name=url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(!['index.html','classic-arena-v3.css','engine.js','script.js'].includes(name)){res.writeHead(404);res.end();return;}
    res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html');
    res.end(fs.readFileSync(path.join(root,name)));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  let browser;
  try {
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
    const context=await browser.newContext({viewport:{width:1440,height:900},permissions:['clipboard-read','clipboard-write']});
    await context.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js',r=>r.fulfill({contentType:'text/javascript',body:mockPeer}));
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    const cell=(p,i)=>p.locator('[data-cell="'+i+'"]');
    const count=p=>p.locator('.cell.occupied').count();
    const waitCount=(p,n)=>p.waitForFunction(n=>document.querySelectorAll('.cell.occupied').length===n,n);
    await page.goto(base);
    await page.locator('[data-mode="system"]').click();await page.locator('#startGame').click();
    await cell(page,0).click();
    assert.equal(await cell(page,1).isDisabled(),true);
    await cell(page,1).evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true})));
    assert.equal(await count(page),1);
    await waitCount(page,2);assert.equal(await page.locator('.cell.mark-o').count(),1);
    await page.locator('#undo').click();assert.equal(await count(page),0);
    await cell(page,4).click();await page.locator('#newRound').click();await page.waitForTimeout(550);assert.equal(await count(page),0);
    await page.locator('#exitToMenu').click();await page.locator('[data-mode="system"]').click();await page.locator('[data-mark="O"]').click();await page.locator('#startGame').click();await waitCount(page,1);assert.equal(await page.locator('.cell.mark-x').count(),1);
    await page.locator('#hint').click();assert.equal(await page.locator('.cell.hinted').count(),1);
    await page.locator('#exitToMenu').click();await page.locator('[data-mode="friend"]').click();
    await page.locator('#friendX').fill('Alex');await page.locator('#friendO').fill('Sam');await page.locator('#startGame').click();
    for(const i of [0,3,1,4,2])await cell(page,i).click();
    assert.equal(await page.locator('#xScore').textContent(),'1');assert.equal(await page.locator('.winning').count(),3);
    await page.locator('#shareMatch').click();
    const shared=await page.evaluate(()=>navigator.clipboard.readText());assert.match(shared,/#board=/);
    const replay=await context.newPage();await replay.goto(shared);assert.equal(await count(replay),5);assert.equal(await cell(replay,6).isDisabled(),true);
    await replay.locator('#newRound').click();assert.equal(await count(replay),0);await replay.close();
    await page.locator('#exitToMenu').click();await page.locator('[data-mode="online"]').click();await page.locator('#onlineName').fill('Host');await page.locator('#startGame').click();
    await page.waitForFunction(()=>!document.getElementById('copyInvite').disabled);
    await page.locator('#copyInvite').click();
    const invite=await page.evaluate(()=>navigator.clipboard.readText());assert.match(invite,/#room=/);
    const guest=await context.newPage();guest.on('pageerror',e=>errors.push(e.message));await guest.goto(invite);
    await guest.locator('#onlineName').fill('Guest');await guest.locator('#joinRoom').click();
    await page.waitForFunction(()=>document.querySelector('#roomStatus').textContent.includes('Connected'));
    await guest.waitForFunction(()=>document.querySelector('#roomStatus').textContent.includes('Connected'));
    assert.equal(await cell(guest,0).isDisabled(),true);
    await cell(page,0).click();await waitCount(guest,1);assert.equal(await cell(page,1).isDisabled(),true);
    await cell(guest,3).click();await waitCount(page,2);await waitCount(guest,2);
    for(const [p,i,n] of [[page,1,3],[guest,4,4],[page,2,5]]){await cell(p,i).click();await waitCount(page,n);await waitCount(guest,n);}
    assert.equal(await page.locator('#xScore').textContent(),'1');assert.equal(await guest.locator('#xScore').textContent(),'1');
    await page.locator('#newRound').click();await waitCount(guest,0);assert.equal(await guest.locator('#xScore').textContent(),'1');
    await guest.locator('#leaveRoom').click();await page.waitForFunction(()=>document.querySelector('#roomStatus').textContent.includes('disconnected'));assert.equal(await cell(page,0).isDisabled(),true);
    await page.locator('#leaveRoom').click();
    await page.locator('[data-mode="system"]').click();await page.locator('#startGame').click();
    await page.setViewportSize({width:390,height:844});await page.waitForTimeout(100);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.equal(await page.locator('#board').isVisible(),true);
    assert.deepEqual(errors,[]);
    if(process.env.SCREENSHOT_DIR) {
      await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'xo-mobile.png'),fullPage:true});
      await page.setViewportSize({width:1440,height:900});await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'xo-desktop.png'),fullPage:true});
    }
  } finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
});

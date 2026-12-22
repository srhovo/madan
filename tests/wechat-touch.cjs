'use strict';
// Chromium 真实触摸事件、权限内真实剪贴板。只替代唤起外部微信的一步。
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict'), fs = require('node:fs');
const html = fs.readFileSync(process.argv[2] || 'index.html','utf8');
const before = process.argv[3] && fs.readFileSync(process.argv[3],'utf8');
const output = process.argv[4];
const url = 'https://madan.test/';
async function check(browser,width,simple) {
  const page = await browser.newPage({viewport:{width,height:width===320?568:812},hasTouch:true,isMobile:true,userAgent:width<768?'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36':undefined,locale:'zh-CN'});
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:url});
  const cdp = await page.context().newCDPSession(page);
  const touch = (type,p) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[p]:[]});
  const wait = ms=>page.waitForTimeout(ms);
  const loc = s=>page.locator(s);
  const stats = ()=>page.evaluate(()=>[orderCalculator.history.length,window.jumps]);
  const place = async s=>{
    if (s==='#floatingCalculateBtn') await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    else await loc(s).evaluate(b=>b.scrollIntoView({block:'center',behavior:'instant'}));
    await wait(370);
    const b = await loc(s).boundingBox();
    assert.ok(b && b.y>=0 && b.y+b.height<=await page.evaluate(()=>innerHeight+1),s+' '+JSON.stringify(b));
    return {x:b.x+b.width/2,y:b.y+b.height/2};
  };
  const hold = async s=>{
    const pt = await place(s);
    await touch('touchStart',pt);
    await wait(625);
    assert.ok(await loc('#wechatModal').evaluate(n=>n.classList.contains('active')),'按住 625 ms 后未打开');
    await touch('touchEnd');
    await wait(270);
    assert.ok(await loc('#wechatModal').isVisible());
    assert.ok(await loc('#wechatModal .app-modal__panel').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  };
  let source = before || html;
  await page.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html;charset=utf-8',body:source}):r.abort());
  const init = async ()=>{
    await page.goto(url);
    await page.waitForFunction(()=>window.orderCalculator?.enhancedExtractor);
    await wait(300);
    if ((await loc('html').evaluate(n=>n.classList.contains('layout-simple')))!==simple) await loc('#diyLayoutBtn').tap();
    await wait(230);
    await page.evaluate(()=>{window.jumps=0;orderCalculator.orderFlow.openWechatAfterCopy=()=>window.jumps++;});
  };
  const box = ()=>page.evaluate(()=>['calculateBtn','floatingCalculateBtn'].map(id=>{
    const el=document.getElementById(id);return [el.offsetWidth,el.offsetHeight];
  }));
  const main = '#calculateBtn', floating = '#floatingCalculateBtn';
  try {
    let dimension;
    if(before){await init();dimension=await box();source=html;}
    await init();
    if(before)assert.deepEqual(await box(),dimension);
    await loc('#totalPrice').fill('180');
    await loc('#totalPrice').blur();
    await wait(290);
    for(const operation of ['move','cancel','scroll']){
      const pt=await place(main);
      await touch('touchStart',pt);
      if(operation==='move') await touch('touchMove',{x:pt.x+17,y:pt.y});
      if(operation==='scroll') await page.evaluate(()=>window.scrollBy({top:-85,behavior:'instant'}));
      if(operation==='cancel') await touch('touchCancel');
      await wait(580);
      if(operation!=='cancel')await touch('touchEnd');
      await wait(90);
      assert.ok(!await loc('#wechatModal').isVisible(),operation);
      assert.deepEqual(await stats(),[0,0],operation);
    }
    await hold(main);
    assert.deepEqual(await stats(),[0,0]);
    assert.ok(!await loc('#wechatChooserRow').isVisible());
    if(output)await page.screenshot({path:output+'/'+width+'-panel.png'});
    await loc('#wechatOnce').tap();
    await wait(380);
    assert.deepEqual(await stats(),[1,0]);
    const contents = await page.evaluate(()=>navigator.clipboard.readText());
    assert.equal(contents,await loc('#orderOutput').textContent());
    assert.match(contents,/总价：180/);
    const activeButton = width<=768?floating:main;
    await hold(activeButton);
    assert.deepEqual(await stats(),[1,0]);
    await loc('#wechatReopen').tap();
    await wait(350);
    assert.deepEqual(await stats(),[1,1]);
    await page.evaluate(()=>navigator.clipboard.writeText('测试'));
    await hold(activeButton);
    await loc('#wechatRecopy').tap();
    await wait(340);
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),contents);
    assert.deepEqual(await stats(),[1,1]);
    await hold(activeButton);
    await loc('#wechatModes label').last().tap();
    await wait(180);
    assert.equal((await loc(main).textContent()).trim(),'保存并复制');
    await page.keyboard.press('Escape');
    await wait(310);
    assert.ok(!await loc('#wechatModal').isVisible());
    await init();
    assert.equal((await loc(floating).textContent()).trim(),'保存并复制');
    await loc('#totalPrice').fill('200');
    await loc('#totalPrice').blur();
    await place(activeButton);
    await loc(activeButton).tap();
    await wait(370);
    assert.deepEqual(await stats(),[2,0]);
    await hold(main);
    await loc('#wechatModes label').first().tap();
    await loc('[data-modal-close="wechatModal"]').tap();
    await wait(350);
    await loc(main).tap();
    await wait(310);
    assert.deepEqual(await stats(),[3,1]);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,simple?'精简':'完整',await box(),'长按/取消/剪贴板/重开/重载');
  } finally {await page.close();}
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  // 保持页面前台，使真实剪贴板 API 可用。
  try{for(const [w,s] of [[390,false],[320,true],[360,false],[430,true],[768,false],[1024,true]])await check(b,w,s);}
  finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

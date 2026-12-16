// 通过触摸事件切换布局、还原昵称和解锁，检查实际命中区域和刷新后的持久化。
'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const html = fs.readFileSync(process.argv[2] || 'index.html','utf8');
const cases = [['paiDan','下雪'], ['peiPei','小澈 弯月 琉璃 星星 月夜 小施 暮雪 听风'], ['boss','']];
async function test(browser,width,height,android) {
  const p = await browser.newPage({
    viewport:{width,height},isMobile:true,hasTouch:true,locale:'zh-CN',
    ...(android ? {userAgent:'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36'} : {})
  });
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(9000);
  await p.route('**/*',r=>r.request().url()==='https://sample.invalid/'
      ? r.fulfill({contentType:'text/html; charset=utf-8',body:html}) : r.abort());
  const at = s=>p.locator(s);
  const tap = async s=>{
    await at(s).evaluate(el=>el.scrollIntoView({block:'center'}));
    await at(s).tap();
  };
  const wait = async ()=>{
    await p.waitForFunction(()=>window.orderCalculator?.enhancedExtractor);
    await p.addStyleTag({content:'*{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
  };
  const simple = ()=>at('html').evaluate(el=>el.classList.contains('layout-simple'));
  const layout = async value=>{
    if(await simple()!==value) await tap('#diyLayoutBtn');
    assert.equal(await simple(),value);
  };
  const geometry = id=>at('.field-'+id).evaluate(el=>{
    const bounds=selector=>el.querySelector(selector).getBoundingClientRect();
    const b=el.getBoundingClientRect(),field=bounds('input'),clear=bounds('.name-clear'),lock=bounds('.lock-btn');
    return {width:field.width,clear:clear.width,lock:lock.width,top:field.top-b.top,
      inset:b.right-clear.right,full:b.right-field.right,gap:clear.left-field.right,
      overflow:el.scrollWidth-el.clientWidth};
  });
  try{
    await p.goto('https://sample.invalid/');await wait();await layout(false);
    const widths={};
    for(const [id,value] of cases){
      const sel='.field-'+id;
      await at('#'+id).fill(value);await at('#'+id).blur();
      const old=await geometry(id);
      await tap(sel+' .lock-btn');
      const locked=await geometry(id);
      assert.equal(locked.lock,44);assert.equal(locked.top,old.top);
      assert.equal(locked.width,old.width);widths[id]=old;
      assert.equal(await at(sel+' .lock-btn').getAttribute('aria-pressed'),'true');
      assert.equal(await at(sel+' .unlock-btn').isVisible(),false);
    }
    await layout(true);await p.reload();await wait();assert.ok(await simple());
    for(const [id,value] of cases){
      const sel='.field-'+id;
      const compact=await geometry(id);
      assert.equal(compact.lock,0);
      assert.ok(compact.width>widths[id].width && compact.clear>widths[id].clear,JSON.stringify({id,widths,compact}));
      assert.ok(compact.inset<1 && compact.overflow<2,JSON.stringify({id,compact}));
      assert.ok(id==='peiPei' ? compact.full<1 : compact.gap>=4);
      assert.equal(await at('#'+id).inputValue(),value);
      await at('#'+id).fill('临时修改');await at('#'+id).blur();
      await tap(sel+' .name-clear');assert.equal(await at('#'+id).inputValue(),value);
      await tap(sel+' .unlock-btn');
      assert.equal((await geometry(id)).lock,44);
      assert.equal(await at(sel+' .lock-btn').getAttribute('aria-pressed'),'false');
      await tap(sel+' .lock-btn');assert.equal((await geometry(id)).lock,0);
    }
    await layout(false);
    for(const [id,value] of cases){
      assert.equal((await geometry(id)).width,widths[id].width);
      await tap('.field-'+id+' .lock-btn');
      assert.equal(await at('#'+id).inputValue(),value);
    }
    await layout(true);
    for(const [id] of cases)assert.equal((await geometry(id)).lock,44);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,height,android?'Android UA':'Chromium','三组昵称、空值、长名单、还原、解锁、切换与刷新');
  }finally{await p.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  for(const args of [[320,568,false],[360,740,true],[390,844,false],[768,1024,false],[844,390,true]])
    await test(browser,...args);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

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
    const row=el.getBoundingClientRect(),field=bounds('input'),clear=bounds('.name-clear'),lock=bounds('.lock-btn');
    return {width:field.width,clear:clear.width,lock:[lock.x-row.x,lock.y-row.y,lock.width,lock.height],
      top:field.top-row.top,overflow:el.scrollWidth-el.clientWidth};
  });
  const check=async(id,locked,position)=>{
    const sel='.field-'+id;
    // 等输入、失焦和清空按钮的下一帧刷新完成，再比较稳定位置。
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const g=await geometry(id);
    assert.ok(g.width>0 && g.overflow<2,JSON.stringify({id,g}));
    assert.deepEqual(g.lock.slice(2),[44,44]);
    if(position)assert.deepEqual(g.lock,position,id+' 的锁定按钮移动');
    assert.equal(await at(sel+' .lock-btn').getAttribute('aria-pressed'),String(locked));
    assert.equal(await at(sel+' .name-clear').textContent(),locked?'还原':'清空');
    return g;
  };
  try{
    await p.goto('https://sample.invalid/');await wait();await layout(false);
    const widths={};
    for(const [id,value] of cases){
      const sel='.field-'+id;
      await at('#'+id).fill(value);await at('#'+id).blur();
      const old=await check(id,false);
      await tap(sel+' .lock-btn');
      const locked=await check(id,true,old.lock);
      // 还原按钮仅在输入偏离锁定值时出现，隐藏时输入框收回它的宽度。
      assert.equal(locked.top,old.top);
      assert.equal(locked.clear,0);
      assert.ok(Math.abs(locked.width-old.width-old.clear)<1);
      widths[id]=locked;
    }
    await layout(true);await p.reload();await wait();assert.ok(await simple());
    for(const [id,value] of cases){
      const sel='.field-'+id;
      const compact=await check(id,true);
      assert.equal(await at('#'+id).inputValue(),value);
      await at('#'+id).fill('临时修改');await at('#'+id).blur();
      const edited=await check(id,true,compact.lock);
      assert.ok(edited.clear>0 && edited.width<compact.width);
      await tap(sel+' .name-clear');assert.equal(await at('#'+id).inputValue(),value);
      assert.deepEqual(await check(id,true),compact);
      // 两种布局都用同一个按钮切换锁定和解锁。
      await tap(sel+' .lock-btn');
      await check(id,false,compact.lock);
      assert.equal(await at('#'+id).inputValue(),value);
      await tap(sel+' .lock-btn');
      assert.deepEqual(await check(id,true),compact);
    }
    await layout(false);
    for(const [id,value] of cases){
      assert.deepEqual(await check(id,true),widths[id]);
      await tap('.field-'+id+' .lock-btn');
      await check(id,false,widths[id].lock);
      assert.equal(await at('#'+id).inputValue(),value);
    }
    await layout(true);
    for(const [id] of cases)await check(id,false);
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

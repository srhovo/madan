// 可选真实渲染检查，使用隔离的 Chromium 触控模拟。无需连接线上站点。
'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const html = fs.readFileSync(process.argv[2] || 'index.html','utf8');
async function test(browser,width,height) {
  const p = await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,locale:'zh-CN'});
  try {
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>r.request().url()==='https://sample.invalid/'
      ? r.fulfill({contentType:'text/html; charset=utf-8',body:html}) : r.abort());
    await p.goto('https://sample.invalid/');
    await p.waitForFunction(()=>window.orderCalculator?.enhancedExtractor);
    await p.addStyleTag({content:'*{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
    p.setDefaultTimeout(6000);
    const at = q=>p.locator(q);
    const tap = q=>at(q).tap();
    await at('#totalPrice').fill('100');
    await at('#totalPrice').blur();
    await tap('#extractTriggerBtn');
    await tap('#chainModeBtn');
    await at('#extractInput').fill('1. 云北 20:00\n2. 小风 蓝色\n3. 1阿南\n4. 928H');
    await at('#confirmCorrectionBtn').waitFor();
    const bounds = await at('.nr-panel').evaluate(el=>{
      const rect = el.getBoundingClientRect();
      const list = el.querySelector('.nr-list');
      const buttons = [...el.querySelectorAll('button')].filter(b=>b.offsetWidth);
      return [rect.top>=0,rect.bottom<=innerHeight+1,el.scrollWidth<=el.clientWidth+1,
        list.clientHeight>=60,list.scrollWidth<=list.clientWidth+1,buttons.every(b=>b.offsetHeight>=44)];
    });
    assert.ok(bounds.every(Boolean), JSON.stringify({width,height,bounds}));
    await tap('article[data-index="1"] [data-act="suggest"]');
    await tap('#confirmCorrectionBtn');
    await tap('#applyToPeipeiBtn');
    await tap('#reviewBack');
    assert.equal(await at('article[data-index]').count(),1);
    await tap('article[data-index="2"] .nr-edit');
    assert.ok(await at('.nr-edit').evaluate(e=>e===document.activeElement&&e.clientHeight>=42));
    await at('.nr-edit').fill('阿南');
    await tap('#confirmCorrectionBtn');
    assert.equal(await at('#extractOutput').inputValue(),'云北 小风 阿南 928H');
    await tap('#applyToPeipeiBtn');
    await p.waitForFunction(()=>document.querySelector('#dockTotal').textContent==='400');
    assert.equal(await at('#peiPei').inputValue(),'云北 小风 阿南 928H');
    await p.reload();
    await p.waitForFunction(()=>window.orderCalculator?.enhancedExtractor);
    assert.deepEqual(await p.evaluate(()=>['小风','阿南','云北','928H'].map(n=>
      window.orderCalculator.enhancedExtractor.isNameConfirmed(n))),[true,true,false,false]);
    await tap('#extractTriggerBtn');
    await tap('#chainModeBtn');
    await at('#extractInput').fill(Array.from({length:104},(_,i)=>(i+1)+'. 昵称'+i+' 蓝色').join('\n'));
    await at('article[data-index="103"]').waitFor({state:'attached'});
    await tap('article[data-index="103"] [data-act="remove"]');
    await tap('#confirmCorrectionBtn');
    assert.equal(await at('#extractCountValue').textContent(),'103');
    await tap('#applyToPeipeiBtn');
    await tap('#reviewProceed');
    await p.waitForFunction(()=>document.querySelector('#peiPei').value.split(/\s+/).length===103);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,height,'触控、局部复核、回填、总价、重载、长名单末项');
  } finally { await p.close(); }
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try { for(const [w,h] of [[320,568],[390,844],[768,1024],[844,390]]) await test(b,w,h); }
  finally { await b.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});

// Chromium 模拟触控和键盘占用的可视区域。仅载入本地 HTML，外部请求全部拦截。
'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const html = fs.readFileSync(process.argv[2] || 'index.html','utf8');
const viewports = [[390,844],[320,568],[360,740],[375,667],[430,932],[768,1024],[1280,900],
  [350,450],[568,320],[640,360],[844,390],[932,430]];

async function run(browser) {
  const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN'});
  const errors = [];
  p.on('pageerror', e=>errors.push(e.message));
  await p.route('**/*', r=>r.request().url()==='https://sample.invalid/'
    ? r.fulfill({contentType:'text/html; charset=utf-8',body:html}) : r.abort());
  await p.addInitScript(() => {
    const idle = window.requestIdleCallback.bind(window);
    window.requestIdleCallback = (fn, opts) => opts?.timeout === 2000 ? 0 : idle(fn,opts);
  });
  p.setDefaultTimeout(9000);
  await p.goto('https://sample.invalid/');
  await p.waitForFunction(()=>window.orderCalculator?.enhancedExtractor);
  await p.addStyleTag({content:'*{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
  const at = selector => p.locator(selector);
  const tap = selector => at(selector).tap();
  const txt = selector => at(selector).textContent();
  const rect = selector => at(selector).boundingBox();
  const open = async () => { await tap('#durationCalcBtn'); await at('#durationCalcModal.active').waitFor(); };
  const close = async () => { await tap('#durationCalcCloseBtn'); await at('#durationCalcModal.active').waitFor({state:'hidden'}); };
  const pressed = async key => {
    const buttons = at('#dcFillOptions [aria-pressed=true]');
    assert.equal(await buttons.count(), 1);
    assert.equal(await buttons.getAttribute('data-format'), key);
  };
  assert.equal(await p.evaluate(()=>!!window.orderCalculator.durationCalculatorFeature),false);
  await at('#type').fill('练习');
  await at('#type').blur();
  await open();
  await p.waitForTimeout(150);
  assert.equal(await at('#durationCalcModal').getAttribute('aria-labelledby'),'dcTitle');
  assert.ok(await at('#dcFillTypeBtn').isDisabled());
  await tap('#dcStartH');
  await p.keyboard.type('23300042');
  assert.equal(await txt('#dcStandard'),'1h+1局');
  assert.ok(await at('#dcNextDayHint').isVisible());
  await tap('[data-format=time] strong');
  await pressed('time');
  await at('#dcEndM').fill('30');
  await pressed('time');
  await at('#dcEndM').fill('42');
  await pressed('time');
  await at('#dcTotalGames').fill('5');
  await tap('#dcAllWinBtn');
  assert.equal(await at('#dcSettleGames').inputValue(),'5');
  await tap('#dcFillTypeBtn');
  await at('#durationCalcModal.active').waitFor({state:'hidden'});
  await p.waitForTimeout(450);
  assert.equal(await at('#type').inputValue(),'练习 + 1h12min');
  assert.equal(await at('#duration').inputValue(),'1h12min');
  await open();
  await pressed('time');
  await tap('[data-format=games]');
  await tap('#dcFillTypeBtn');
  await p.waitForTimeout(400);
  assert.equal(await at('#type').inputValue(),'练习 + 1h12min + 4局');
  assert.equal(await at('#duration').inputValue(),'4局');
  await open();
  await tap('#dcResetBtn');
  await tap('#dcStartH');
  await p.keyboard.type('09');
  await p.keyboard.press('Backspace');
  assert.equal(await at('#dcStartH').inputValue(),'');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'dcStartH');
  await p.keyboard.type('9');
  await p.keyboard.press('Enter');
  assert.equal(await at('#dcStartH').inputValue(),'09');
  await tap('#dcResetBtn');
  await close();
  console.log('首次冷启动、连续输入、回退、同值单选、全达标、反复开关与连续回填通过');
  for (const [width,height] of viewports) {
    await p.setViewportSize({width,height});
    await tap('#extractTriggerBtn');
    await at('#extractModal.active').waitFor();
    const reference = await rect('#extractModal .extract-content');
    await tap('#extractModal .modal-exit-btn');
    await open();
    await p.waitForTimeout(70);
    const check = async label => {
      const panel = await rect('#durationCalcContent');
      for (const prop of ['width','height','x','y']) {
        assert.ok(Math.abs(panel[prop]-reference[prop])<1, [width,height,label,prop,panel[prop],reference[prop]].join(' '));
      }
      const footer = await rect('#dcFillTypeBtn');
      assert.ok(footer.y>=panel.y && footer.y+footer.height<=Math.min(panel.y+panel.height,height) && footer.height>=48);
      const stats = await at('#durationCalcContent').evaluate(el=>{
        const body = el.querySelector('.duration-calc-body');
        const scroll = body.scrollHeight - body.clientHeight;
        const overflow = [...el.querySelectorAll('button,summary,.dc-field,.dc-fields,.dc-output,.dc-label')].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.id||n.className);
        const small = [...el.querySelectorAll('button,input,summary')].filter(n=>n.offsetHeight<44||n.offsetWidth<44).map(n=>n.id||n.dataset.format);
        return {scroll,overflow,small};
      });
      assert.deepEqual(stats.overflow,[], '横向溢出 ' + width);
      assert.deepEqual(stats.small,[], '小触控区域 ' + width);
      if (label!=='expanded' && width!==350) assert.ok(stats.scroll<=1, '意外滚动 ' + [width,label,stats.scroll]);
      return footer.y;
    };
    const y = await check('empty');
    await tap('#dcStartH');
    await p.keyboard.type('23300042');
    await at('#dcEndM').blur();
    await pressed('standard');
    assert.equal(await check('filled'),y);
    await tap('.dc-more');
    assert.ok(await at('.dc-rules-body').isVisible());
    await p.waitForFunction(()=>document.getElementById('dcLogic').textContent.includes('1h+1局'));
    assert.match(await txt('#dcLogic'), /未指定局数/);
    assert.equal(await check('expanded'),y);
    await tap('.dc-more');
    await tap('#dcResetBtn');
    assert.ok(await at('#dcFillTypeBtn').isDisabled());
    assert.equal(await check('reset'),y);
    await close();
    console.log(width + '×' + height,'尺寸、触控与固定底栏通过');
  }
  await p.setViewportSize({width:390,height:844});
  await open();
  await tap('#dcSettleGames');
  // 模拟只改变 visualViewport 的 WebView。布局视口仍是 390×844。
  await p.evaluate(() => {
    Object.defineProperties(visualViewport, {height:{value:295,configurable:true}, offsetTop:{value:70,configurable:true}});
    visualViewport.dispatchEvent(new Event('resize'));
  });
  const field = await rect('#dcSettleGames'), submit = await rect('#dcFillTypeBtn');
  assert.ok(field.y >= (await rect('.dc-head')).y + (await rect('.dc-head')).height-1);
  assert.ok(field.y+field.height<=submit.y && submit.y+submit.height<=365);
  await p.evaluate(() => {
    delete visualViewport.height;
    delete visualViewport.offsetTop;
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await close();
  const simple = () => at('html').evaluate(el=>el.classList.contains('layout-simple'));
  for (const layout of [true,false]) {
    if (await simple() !== layout) await tap('#diyLayoutBtn');
    assert.equal(await simple(),layout);
    const before = await at('#type').inputValue();
    await open();
    if (await at('#dcResetBtn').isEnabled()) await tap('#dcResetBtn');
    await tap('#dcStartH');
    await p.keyboard.type('23000030');
    await at('#dcTotalGames').fill('5');
    await tap('#dcAllWinBtn');
    await tap('.dc-more');
    await p.waitForFunction(()=>document.getElementById('dcLogic').textContent.includes('已满足'));
    await tap('#dcFillTypeBtn');
    await p.waitForTimeout(400);
    assert.equal(await at('#type').inputValue(),before+' + 1.5h');
    assert.equal(await at('#duration').inputValue(),'1.5h');
  }
  console.log('完整和精简布局的标准结算同步回填通过');
  assert.deepEqual(errors,[]);
  console.log('键盘占用可视区域时焦点和底栏可见，页面无未捕获错误');
}
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {await run(browser);} finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

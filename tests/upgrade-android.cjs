'use strict';
// 用上一正式版或旧安装包中的 HTML 创建订单，保持同一个 WebView 来源，再载入正式发布文件。
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const version=require('../package.json').version;
async function migrate(browser,baseline) {
 const url='https://localhost/';
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'zh-CN',serviceWorkers:'block'});
 const page=await context.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 let active=fs.readFileSync(baseline);
 await page.route('**/*',r=>r.request().url()===url ? r.fulfill({body:active,contentType:'text/html;charset=utf-8'}) : r.abort());
 const ready=()=>page.waitForFunction(()=>window.orderCalculator?.orderFlow && document.getElementById('boss'),null,{timeout:10000});
 try {
  await page.goto(url);await ready();
  const origin=await page.title();
  const before=await page.evaluate(()=>{
    const app=window.orderCalculator;
    const ok=app.savePriceMemory([{serviceType:'升级保留',unitPrice:37,settleType:'round'}]);
    app.lockedPaiDan='小雪';app.saveLockedData();
    for(const [k,v] of Object.entries({boss:'旧版老板',paiDan:'小雪',peiPei:'小澈 弯月',totalPrice:'100',discount:'8',note:'迁移核对'})){
      const n=document.getElementById(k);n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));
    }
    app.orderFlow.commitOrder({showSuccess:false,recordBoss:false});
    return {ok,order:app.history[0]};
  });
  assert.equal(before.ok,true);
  assert.equal(before.order.discountedPrice,160);
  active=fs.readFileSync('index.html');
  await page.reload();await ready();
  await page.locator('#deskVersion').waitFor({state:'attached'});
  assert.equal(await page.locator('#deskVersion').textContent(),version);
  assert.equal(await page.locator('#paiDan').inputValue(),'小雪');
  const result=await page.evaluate(()=>[orderCalculator.history,orderCalculator.priceMemory]);
  assert.equal(result[0].length,1);assert.equal(result[0][0].boss,'旧版老板');
  assert.equal(result[0][0].discountedPrice,160);
  assert.ok(result[1].some(i=>i.serviceType==='升级保留'&&Number(i.unitPrice)===37));
  await page.locator('#historyBtn').click();
  await page.locator('.history-item-edit').click();
  await page.waitForFunction(()=>document.getElementById('boss').value==='旧版老板',null,{timeout:4000});
  assert.equal(await page.locator('#dockTotal').textContent(),'160');
  assert.equal(await page.locator('#note').inputValue(),'迁移核对');
  assert.deepEqual(errors,[]);
  console.log('PASS',origin,'→',version,'历史回填、总价、备注、锁定派单和单价记忆');
 } finally {await context.close()}
}
(async()=>{
 if(!process.argv[2])throw Error('请传入旧版 index.html 路径');
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{for (const file of process.argv.slice(2))await migrate(b,file)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

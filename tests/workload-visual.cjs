// 同进程逐像素对比常用面板。截图只留摘要，数据由 workload 创建。
'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const seed=require('./workload.cjs');
const [base,next='index.html']=process.argv.slice(2);
if(!base)throw Error('请提供上一版路径');
async function render(browser,width,file){
 const p=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Singapore'});
 const errors=[], images={};
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(8000);
 try{
  await p.route('**/*',r=>r.request().url()==='https://sample.invalid/'?
   r.fulfill({body:fs.readFileSync(file,'utf8'),contentType:'text/html; charset=utf-8'}):r.abort());
  await p.goto('https://sample.invalid/');
  await p.waitForFunction(()=>window.orderCalculator?.historyFeature);
  await p.addStyleTag({content:'*{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}'});
  await p.addScriptTag({content:'window.seed='+seed.toString()});
  await p.evaluate(async()=>{
   const app=window.orderCalculator;
   await app.ensureLazyFeature('dataPortabilityFeature');
   Date.now=()=>1760000000000;
   window.demo=window.seed(app,12,2);
   window.demo.preview();window.demo.history();
  });
  const snap=async(id,selector='#'+id)=>{
   const loc=p.locator(selector);
   await loc.waitFor({state:'visible'});
   const buf=await loc.screenshot({animations:'disabled'});
   images[id]=crypto.createHash('sha256').update(buf).digest('hex');
  };
  await snap('feePanel');
  // 手机端的预览、历史和备份现在分别在工作台弹层中，先打开对应面板。
  const tap=id=>p.locator('#'+id).tap();
  await tap('floatingMoreBtn');
  await snap('orderOutput');
  await tap('sheetClose');
  await tap('historyBtn');
  // 列表比屏幕长，截取工作台实际可见的窗口，另核对全部记录顺序。
  const history=async(id,count)=>{
    assert.deepEqual(await p.locator('#historyList .history-item-content strong').allTextContents(),
      Array.from({length:count},(_,i)=>'甲 乙 - 测试'+i));
    assert.doesNotMatch(await p.locator('#historyList').textContent(),/NaN/);
    await p.locator('#sheetBody').evaluate((el,end)=>{el.scrollTop=end?el.scrollHeight:0},count>5);
    await snap(id,'#sheetBody');
  };
  await history('historyList',5);
  await p.locator('.history-load-more').tap();
  assert.equal(await p.locator('.history-item').count(),10);
  await history('historyMore',10);
  await tap('sheetClose');
  await p.evaluate(()=>window.orderCalculator.bossMemoryFeature.showBossSuggestions('测'));
  await snap('bossSuggestList');
  await p.evaluate(()=>{
   const app=window.orderCalculator;
   app.bossMemoryFeature.hideBossSuggestions();
   app.serviceSuggestionFeature.renderServiceRuleSuggestions('排位');
   window.demo.layout();
  });
  await snap('typeSuggestList');
  await p.evaluate(()=>{
   const app=window.orderCalculator;
   app.serviceSuggestionFeature.hideTypeSuggestions();
   app.desk.open('data',true);
   window.demo.backup();
  });
  await snap('dpPreview');
  await p.evaluate(()=>{
   const a=window.orderCalculator;
   a.desk.close();
   a.hiddenModules=a.layoutFeature.getLayoutSchemes()[1].hiddenModules;
   a.layoutFeature.applyLayoutVisibility();
   window.scrollTo(0,0);
  });
  await p.waitForFunction(()=>document.documentElement.classList.contains('layout-simple') && window.scrollY===0);
  await p.evaluate(()=>document.fonts.ready);
  await p.waitForTimeout(1000);
  images.simple=crypto.createHash('sha256').update(await p.screenshot()).digest('hex');
  assert.deepEqual(errors,[]);
  return images;
 }finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  for(const width of [320,390,768]){
   const before=await render(b,width,base),after=await render(b,width,next);
   const failures=Object.keys(before).filter(k=>before[k]!==after[k]);
   console.log(width,Object.keys(before).length,'截图差异',failures);
   assert.deepEqual(failures,[]);
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

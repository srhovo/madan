'use strict';
// 在同一测试域名切换两份页面，另开一个干净的会话验证备份。永不访问真实账户或剪贴板。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {chromium} = require('playwright');
const version = require('../package.json').version;
const html = fs.readFileSync('index.html','utf8');
const previous = process.argv[2] ? fs.readFileSync(process.argv[2],'utf8') : html;
const url = 'https://test.invalid/madan/';
const errors = [], traffic = [];
let browser, page, active, downloaded;
const el = selector => page.locator(selector);
const id = key => el('#'+key);
const click = async selector => {await el(selector).first().click();};
const tap = key => click('#'+key);
const text = key => id(key).textContent();
const read = key => id(key).inputValue();
const wait = (fn,arg) => page.waitForFunction(fn,arg,{timeout:5000});
const ready = () => wait(()=>window.orderCalculator?._initialized);
const count = n => wait(n=>orderCalculator.history.length===n,n);
const check = (key,value) => wait(([key,value])=>document.getElementById(key).value===value,[key,value]);
const fill = async values => {
 for(const [key,value] of Object.entries(values)){
   await id(key).fill(value);
   await id(key).blur();
 }
};
const data = async () => {
 await tap('manageBtn');await tap('dataPortabilityBtn');
 await wait(()=>!!orderCalculator.dataPortabilityFeature&&document.querySelector('.dp-module-toggle'));
};
async function start(source,width=390,height=844){
 if(page)await page.context().close();
 active = source;
 const context = await browser.newContext({viewport:{width,height},isMobile:width<=768,hasTouch:true,locale:'zh-CN',
   reducedMotion:'reduce',acceptDownloads:true,serviceWorkers:'block'});
 page = await context.newPage();
 page.setDefaultTimeout(5000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{
   // 正式版的匿名统计由测试会话本地应答。
   if (r.request().url()==='https://madan.pages.dev/api/track' && r.request().method()==='POST')
     return r.fulfill({status:204,headers:{'access-control-allow-origin':'*'}});
   if(r.request().url()===url) return r.fulfill({body:active,contentType:'text/html; charset=utf-8'});
   traffic.push(r.request().url());return r.abort();
 });
 await page.addInitScript(()=>{
   window.copies=[];
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.copies.push(s)}});
   localStorage.setItem('pw_madan01_lockedBoss','"独立验收资料"');
 });
 await page.goto(url);await ready();
}
async function reload(){
 active=html;
 await page.reload();await ready();
 assert.ok((await page.title()).includes(version));
 assert.equal(await page.evaluate(()=>localStorage.getItem('pw_madan01_lockedBoss')),'"独立验收资料"');
}
async function buildOrder(){
 await tap('manageBtn');await tap('goWechat');
 await click('input[name="wechatMode"][value="stay"]');
 await click('[data-modal-close="wechatModal"]');
 await tap('manageBtn');await tap('namesSetting');await tap('namesNew');
 await fill({savedNamesAddInput:'小澈'});await tap('savedNamesAddBtn');
 await click('[data-modal-close="savedNamesModal"]');
 await tap('ratioPicker');await tap('createRate');
 await fill({customGroupRatio:'10',customPlatformRatio:'10',customEarningRatio:'80'});
 await tap('saveUseRatioBtn');
 await tap('pickPrice');await click('#pmTabs [data-tab="range"]');await tap('pmRangeToggleBtn');
 await fill({pmRangeAlias:'低星',pmRangeMinStar:'0',pmRangeMaxStar:'20',pmRangeCarryRound:'18'});
 await tap('pmRangeSaveBtn');await el('#pmRangeList').getByText(/0-20星/).first().waitFor();
 await tap('sheetClose');await tap('pickBoss');await tap('bossNew');
 await fill({bossNameInput:'小鱼',bossPaiDanInput:'阿雪',bossDiscountInput:'8'});
 await tap('addBossBtn');await click('.boss-memory-info');
 await fill({peiPei:'小澈 弯月',type:'1h+2局19星包c'});
 await check('totalPrice','90');await fill({surcharge:'50%',discountOverlay:'9',note:'订单 A'});
 await check('totalPrice','135');
 await wait(()=>document.getElementById('dockTotal').textContent==='194.4');
 assert.equal(await text('dockEach'),'77.76');
 await tap('lockPeiPeiBtn');await tap('lockPaiDanBtn');
 const output=await text('orderOutput');
 await tap('floatingCalculateBtn');await count(1);
 assert.deepEqual(await page.evaluate(()=>window.copies),[output]);
 await fill({boss:'锁定老板'});await tap('lockBossBtn');
 await tap('diyLayoutBtn');
 return output;
}
async function upgrade(){
 await start(previous);
 const saved=await buildOrder();
 await reload();
 await check('boss','锁定老板');await check('peiPei','小澈 弯月');await check('paiDan','阿雪');
 assert.equal(await id('duration').isVisible(),false);
 assert.match(await text('rateCurrent'),/80%/);
 await tap('diyLayoutBtn');
 await fill({type:'1h+2局19星包c'});await check('totalPrice','90');await check('autoUnitPrice','18');
 await tap('floatingClearAllBtn');
 await tap('historyBtn');await click('.history-item-edit');
 if(await id('confirmYes').isVisible())await tap('confirmYes');
 await check('boss','小鱼');
 await wait(saved=>document.getElementById('orderOutput').textContent===saved,saved);
 await fill({note:'订单 B'});await tap('floatingCalculateBtn');
 await wait(()=>window.copies.length===1);
 assert.equal(await page.evaluate(()=>orderCalculator.history.length),1);
 assert.match(await page.evaluate(()=>window.copies[0]),/订单 B/);
 await tap('floatingClearAllBtn');await check('boss','锁定老板');
 await tap('mode2Btn');await fill({type:'满天星',autoUnitPrice:'86',giftQuantity:'2',surcharge:'15'});
 await wait(()=>document.getElementById('dockEach').textContent==='105.4');
 await tap('floatingCalculateBtn');await count(2);await reload();
 assert.deepEqual(await page.evaluate(()=>orderCalculator.history.map(o=>[o.mode,o.discountedPrice])),[[2,344],[1,194.4]]);
 console.log('PASS',previous===html?'刷新保留资料':'从旧版升级','区间计价、折扣、比例、姓名锁定、历史修改和扣卡费');
}
async function exportAll(){
 await data();await click('#dpTabs [data-tab="export"]');
 const boxes=el('.dp-module-toggle');
 assert.equal(await boxes.count(),8);
 for(const input of await boxes.all())await input.check();
 const pending=page.waitForEvent('download');
 await tap('dpExportBtn');
 const file=await pending;
 assert.match(file.suggestedFilename(),/\.json$/);
 downloaded=fs.readFileSync(await file.path(),'utf8');
 assert.equal(page.context().pages().length,1,'导出 JSON 只下载一份，不能另开页面展示备份原文');
 assert.equal(downloaded,await read('dpExportText'));
 assert.equal(downloaded,await page.evaluate(()=>window.copies.at(-1)));
 const {appVersion,modules:m}=JSON.parse(downloaded);
 assert.equal(appVersion,version);
 assert.equal(m.history.length,2);
 assert.equal(m.bossMemory[0].name,'小鱼');
 assert.equal(m.lockedFields.lockedBoss,'锁定老板');
 assert.equal(m.playableNames[0].name,'小澈');
 assert.ok(m.priceLibraries.libraries[0].rules.some(rule=>rule.prices.carry?.round===18));
 assert.equal(m.modeRatios.mode1.customRatios.length,1);
 assert.ok(m.recentBosses.some(b=>b.name==='小鱼'));
 assert.ok(m.nameLearningData);
 console.log('PASS 八个模块打包下载、复制、导出框内容一致');
}
async function restore(){
 await start(html,1024,768);await data();
 const file = async raw => {
   const choose=page.waitForEvent('filechooser');await tap('dpSelectFileBtn');
   await (await choose).setFiles({name:'data.json',mimeType:'application/json',buffer:Buffer.from(raw)});
   await check('dpImportText',raw);
 };
 const invalid=downloaded.replace('锁定老板','意外改动');
 assert.notEqual(invalid,downloaded);
 await file(invalid);assert.equal(await id('dpApplyImportBtn').isDisabled(),true);
 await count(0);await check('boss','');
 await file(downloaded);
 await el('#dpApplyImportBtn:enabled').waitFor();
 await tap('dpImportOverwrite');await tap('dpApplyImportBtn');await tap('confirmNo');
 await count(0);await check('boss','');
 await tap('dpApplyImportBtn');await tap('confirmYes');await count(2);await check('boss','锁定老板');
 await tap('dpUndoImportBtn');await tap('confirmNo');await count(2);
 await tap('dpUndoImportBtn');await tap('confirmYes');await count(0);
 await check('boss','');await check('paiDan','');await check('peiPei','');
 await tap('dpApplyImportBtn');await tap('confirmYes');await count(2);await reload();
 await check('boss','锁定老板');await check('peiPei','小澈 弯月');
 await tap('mode1Btn');await fill({type:'1h+2局19星包c'});await check('autoUnitPrice','18');await check('totalPrice','90');
 assert.match(await text('rateCurrent'),/80%/);
 assert.deepEqual(await page.evaluate(()=>orderCalculator.history.map(o=>o.discountedPrice)),[344,194.4]);
 console.log('PASS 损坏备份拦截、文件选择、取消覆盖、确认覆盖、取消撤销、确认撤销、再次导入和重启');
}
async function pendingImport(){
 await start(html);await data();
 const draft=JSON.stringify({modules:{bossMemory:[{name:'手填'}]}});
 await id('dpImportText').fill(draft);await tap('sheetClose');
 await page.waitForTimeout(620);
 assert.equal(await page.evaluate(()=>orderCalculator.dataPortabilityFeature.lastImport),null);
 assert.doesNotMatch(await text('successMessage'),/解析成功/);
 await data();await el('#dpApplyImportBtn:enabled').waitFor();
 await page.evaluate(()=>{
   const dp=orderCalculator.dataPortabilityFeature;
   dp.readFileText=()=>new Promise(done=>{window.finishRead=done});
 });
 await id('dpFileInput').setInputFiles({name:'old.json',mimeType:'application/json',buffer:Buffer.from(draft)});
 await wait(()=>!!window.finishRead);
 const newer=draft.replace('手填','新草稿');
 await id('dpImportText').fill(newer);
 await page.evaluate(raw=>window.finishRead(raw),draft);
 await el('#dpApplyImportBtn:enabled').waitFor();
 assert.equal(await read('dpImportText'),newer);
 await tap('dpApplyImportBtn');
 await wait(()=>orderCalculator.bossMemory.some(b=>b.name==='新草稿'));
 await reload();assert.deepEqual(await page.evaluate(()=>orderCalculator.bossMemory.map(b=>b.name)),['新草稿']);
 console.log('PASS 关闭后无迟到提示，重开可解析，读取文件期间手填优先，合并导入重启保留');
}
async function history(){
 await start(html,360,690);
 await tap('manageBtn');await tap('goWechat');await click('input[name="wechatMode"][value="stay"]');
 await click('[data-modal-close="wechatModal"]');
 for(let i=1;i<=12;i++){
   await fill({boss:'测试'+i,totalPrice:String(i*10)});await tap('floatingCalculateBtn');
   await wait(i=>window.copies.length===i,i);
 }
 await reload();await count(10);await tap('historyBtn');
 assert.equal(await el('.history-item').count(),5);
 await click('.history-load-more');assert.equal(await el('.history-item').count(),10);
 await click('.history-item-delete');await count(9);await click('.toast-undo-btn');await count(10);
 await tap('clearHistoryBtn');await count(0);await click('.toast-undo-btn');await count(10);
 await reload();
 assert.deepEqual(await page.evaluate(()=>orderCalculator.history.map(o=>o.boss)),Array.from({length:10},(_,i)=>'测试'+(12-i)));
 console.log('PASS 连续开 12 单、保留 10 单、分页、删除、清空、撤销和重启');
}
async function libraries(){
 await start(html,375,812);await tap('manageBtn');await tap('priceMemTabBtn');await tap('pmManage');
 const names=()=>page.evaluate(()=>orderCalculator.priceLibraries.libraries.map(l=>l.name));
 const initial=await names();
 assert.equal(initial.length,1);
 await fill({pmLibraryName:'测试甲'});await tap('pmLibraryCreateBtn');
 assert.deepEqual(await names(),[...initial,'测试甲']);
 await fill({pmLibraryName:'测试乙'});await tap('pmLibraryRenameBtn');
 assert.deepEqual(await names(),[...initial,'测试乙']);
 await fill({pmLibraryName:'测试丙'});await tap('pmLibraryCopyBtn');
 assert.deepEqual(await names(),[...initial,'测试乙','测试丙']);
 await tap('pmLibraryDeleteBtn');await tap('confirmNo');
 assert.equal((await names()).length,3);
 await tap('pmLibraryDeleteBtn');await tap('confirmYes');
 assert.deepEqual(await names(),[...initial,'测试乙']);
 await tap('pmUndoBtn');await reload();
 assert.deepEqual(await names(),[...initial,'测试乙','测试丙']);
 await tap('pickPrice');await tap('pmNew');
 await fill({pmServiceType:'娱乐',pmUnitPrice:'16',pmServiceAliases:'放松'});
 await tap('pmAddBtn');await el('#pmList .pm-item-info').first().waitFor();
 await fill({pmSearchInput:'放松'});await el('#pmList .pm-item-info').first().waitFor();
 await click('.pm-item-info');await check('autoUnitPrice','16');
 await fill({duration:'3局'});await check('totalPrice','48');
 console.log('PASS 价格库新建、改名、复制、取消、删除、撤销、刷新、别名搜索与回填');
}
async function landscape(){
 await start(html,844,390);
 await page.context().setOffline(true);
 await fill({boss:'横屏',peiPei:'甲 乙',type:'2局娱乐',totalPrice:'100',surcharge:'50%',discount:'8',discountOverlay:'9'});
 await wait(()=>document.getElementById('dockTotal').textContent==='216');
 const preview=await text('orderOutput');
 for(const [width,height] of [[844,390],[667,375],[568,320],[320,568],[390,844],[1024,600],[1440,900]]){
   await page.setViewportSize({width,height});
   await wait(mobile=>Boolean(document.getElementById('desktopReceipt').offsetWidth)!==mobile,width<=768);
   assert.equal(await text('orderOutput'),preview);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'页面横向溢出 '+width);
   if(width<=768){await tap('floatingMoreBtn');await id('sheetReceipt').waitFor();await tap('sheetClose')}
   await tap('manageBtn');
   for(const key of ['priceMemTabBtn','dataPortabilityBtn']){
     await tap(key);
     assert.ok(await id('sheetBody').evaluate(n=>n.scrollWidth<=n.clientWidth+1),key+' 横向溢出 '+width);
     await tap('sheetBack');
   }
   await tap('sheetClose');assert.equal(await read('boss'),'横屏');
 }
 await tap('durationCalcBtn');await id('durationCalcModal').waitFor();
 await fill({dcStartH:'23',dcStartM:'59',dcEndH:'0',dcEndM:'05'});assert.match(await text('dcMinutes'),/6/);
 console.log('PASS 加载后断网，手机横竖屏、桌面往返，草稿和金额不变，按需打开备份和时长');
}
async function external(){
 await start(html);
 await page.evaluate(()=>{
   window.jumps=[];
   orderCalculator.orderFlow.openWechatAfterCopy=()=>window.jumps.push('微信');
   window.open=(url,target,flags)=>window.jumps.push([url,target,flags]);
 });
 const contact=async key=>{
   if(!await id('deskHome').isVisible()) await tap('manageBtn');
   await tap('contactBtn');await tap(key);
 };
 await contact('wechatContactBtn');await contact('qqContactBtn');
 assert.deepEqual(await page.evaluate(()=>window.copies),['srhovo']);
 const [wx,qq]=await page.evaluate(()=>window.jumps);
 assert.equal(wx,'微信');assert.match(qq[0],/^https:\/\/qm\.qq\.com\/q\//);assert.equal(qq[2],'noopener');
 if(await id('deskHome').isVisible())await tap('sheetClose');
 await data();
 const files=[];
 await page.route('https://madan.pages.dev/memex/**',r=>{
   const key=new URL(r.request().url()).pathname.split('/').pop();
   files.push(key);
   const headers={'Access-Control-Allow-Origin':'*'};
   if(files.length===1) return r.fulfill({status:404,headers,body:''});
   const json=key==='index.json'?{clubs:[{file:'test.json',label:'样例'}]}:{modules:{bossMemory:[{name:'样例老板'}]}};
   return r.fulfill({headers,json});
 });
 await tap('dpSelectClubBtn');await el('#clubSelectModal').waitFor({state:'hidden'});
 assert.match(await text('successMessage'),/未配置/);
 await tap('dpSelectClubBtn');await click('.club-select-item');
 await el('#dpApplyImportBtn:enabled').waitFor();
 assert.match(await read('dpImportText'),/样例老板/);
 assert.deepEqual(await page.evaluate(()=>orderCalculator.bossMemory),[]);
 await tap('dpApplyImportBtn');await wait(()=>orderCalculator.bossMemory[0]?.name==='样例老板');
 assert.deepEqual(files,['index.json','index.json','test.json']);
 console.log('PASS 模拟微信、QQ 入口与 Club 清单 404、重试、选择、预览、确认导入');
}
async function tabs(){
 await start(html);
 await tap('manageBtn');await tap('goWechat');await click('input[name="wechatMode"][value="stay"]');
 await click('[data-modal-close="wechatModal"]');
 await fill({boss:'甲',totalPrice:'100'});await tap('floatingCalculateBtn');await count(1);
 await tap('floatingClearAllBtn');await tap('historyBtn');await click('.history-item-edit');
 await check('boss','甲');await fill({note:'旧页面的改动'});
 const other=await page.context().newPage();
 try {
   await other.route('**/*',r=>{
   // 正式版的匿名统计由测试会话本地应答。
   if (r.request().url()==='https://madan.pages.dev/api/track' && r.request().method()==='POST')
     return r.fulfill({status:204,headers:{'access-control-allow-origin':'*'}});
     if (r.request().url()===url)return r.fulfill({body:html,contentType:'text/html; charset=utf-8'});
     traffic.push(r.request().url());return r.abort();
   });
   other.on('pageerror',e=>errors.push(e.message));
   await other.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{}}}));
   await other.goto(url);await other.waitForFunction(()=>window.orderCalculator?._initialized);
   await other.locator('#boss').fill('乙');await other.locator('#totalPrice').fill('80');
   await other.locator('#floatingCalculateBtn').click();
   await other.waitForFunction(()=>orderCalculator.history.length===2);
   await page.bringToFront();await count(2);
   await tap('floatingCalculateBtn');
   await wait(()=>document.getElementById('successMessage').textContent.includes('历史已变化'));
   assert.equal(await read('note'),'旧页面的改动');
   assert.equal(await page.evaluate(()=>window.copies.length),1);
   await tap('editAsNew');await tap('floatingCalculateBtn');await count(3);
   await other.bringToFront();
   await other.waitForFunction(()=>orderCalculator.history.length===3);
   assert.deepEqual(await other.evaluate(()=>orderCalculator.history.map(o=>o.boss)),['甲','乙','甲']);
 }finally{await other.close()}
 await reload();
 assert.deepEqual(await page.evaluate(()=>orderCalculator.history.map(o=>o.discountedPrice)),[100,80,100]);
 console.log('PASS 两个标签页同时开单、原单冲突保护、保留草稿转新单、另一页同步与重启');
}
(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
   for(const test of [upgrade,exportAll,restore,pendingImport,history,libraries,landscape,external,tabs]){
     if(process.env.CASE && !process.env.CASE.split(',').includes(test.name)) continue;
     try{await test()}catch(error){
       console.error(test.name, String(error.stack).slice(0,700));
       console.error(await page.evaluate(()=>[document.getElementById('successMessage')?.innerText,document.getElementById('orderOutput')?.innerText,document.querySelector('.app-modal.active h2')?.textContent]));
       process.exitCode=1;
     }
   }
   assert.deepEqual(errors,[]);assert.deepEqual(traffic,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

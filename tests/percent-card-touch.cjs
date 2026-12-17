'use strict';
const {chromium}=require('playwright-core'), fs=require('node:fs'), assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||'index.html','utf8'), preview=html.includes('md_trial_fee55_');
const proofs=process.argv[3];
const url='https://madan.test/';
const base=process.argv[4]?fs.readFileSync(process.argv[4],'utf8'):null;
const storageTest=JSON.stringify([{mode:2,orderText:'生产隔离样本',totalPrice:221}]);
async function test(b,width,compact) {
 const p=await b.newPage({viewport:{width,height:850},hasTouch:true,isMobile:true,locale:'zh-CN'});
 const errors=[];
 p.setDefaultTimeout(5100);
 p.on('pageerror',e=>errors.push(e.message));
 const el=s=>p.locator(s).first(), read=s=>el(s).textContent(), get=s=>el(s).inputValue();
 const pause=ms=>p.waitForTimeout(ms);
 const fill=async(s,v)=>{await el(s).fill(v);await el(s).blur();await pause(140)};
 const align=async s=>{await el(s).evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));await pause(125)};
 const tap=async s=>{
   if (s.startsWith('#floating')) {
     await p.evaluate(()=>{document.activeElement?.blur();window.scrollTo({top:0,behavior:'instant'})});
     await pause(390);
   } else await align(s);
   await el(s).tap();
   await pause(240);
 };
 const amount=async (a,c)=>{
  assert.equal(await read('#dockTotal'),String(a));
  assert.equal(await read('#dockEach'),String(c));
  assert.equal(await read('#earnings'),String(c));
  assert.ok((await read('#orderOutput')).includes('\n到手：'+c+'\n'));
 };
 const box=async s=>el(s).evaluate(n=>[n.offsetWidth,n.offsetHeight]);
 const label=()=>read('[for=surcharge]');
 const checkHint=async(mode)=>{
  const hint=el('.field-surcharge .discount-inline-hint');
  assert.ok(await hint.isVisible(),mode+' 提示应在输入框为空时显示');
  assert.match(await hint.textContent(),mode==='扣卡费'?/每人.*金额/:/数字.*百分比.*关键词/);
  assert.equal(await get('#surcharge'),'');
  assert.ok(await el('#feePanel').isHidden());
 };
 const data=async()=>p.evaluate(()=>[window.orderCalculator.history.length,window.copies.length,window.jumps]);
 const screenshot=async name=>{if(proofs && [360,390,768].includes(width)){await align('#surcharge');await pause(240);
  await p.screenshot({path:proofs+'/'+width+'-'+(compact?'simple':'full')+'-'+name+'.png'})}};
 let source=base||html;
 await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html;charset=utf-8',body:source}):r.abort());
 async function init(){
  await p.goto(url);await p.waitForFunction(()=>window.orderCalculator?.enhancedExtractor);await pause(340);
  await p.evaluate(()=>{window.app=orderCalculator;window.copies=[];window.jumps=0;app.orderFlow.copyToClipboard=async t=>{copies.push(t);return true};app.orderFlow.openWechatAfterCopy=()=>jumps++})
  if((await el('html').evaluate(n=>n.classList.contains('layout-simple')))!==compact)await tap('#diyLayoutBtn');
 }
 try {
 let before;
 if(base){await init();before=await box('#surcharge');source=html}
 if(preview)await p.addInitScript(s=>localStorage.setItem('pw_ultimate_history',s),storageTest);
 await init();
 assert.deepEqual(await data(),[0,0,0]);
 const start=await box('#surcharge');if(before)assert.deepEqual(start,before);
 assert.ok(start[0]>50&&start[1]>=40);
 await checkHint('加价');await screenshot('empty');
 await tap('#mode2Btn');assert.equal(await label(),'扣卡费');
 assert.deepEqual(await box('#surcharge'),start);
 await checkHint('扣卡费');
 await fill('#totalPrice','172');await fill('#peiPei','下雪 小澈');
 await fill('#surcharge','15');await amount(344,105.4);
 assert.ok(await el('.field-surcharge .discount-inline-hint').isHidden());
 assert.equal(await get('#note'),'卡费15');
 await el('#note').focus();await p.keyboard.press('End');await p.keyboard.press('Backspace');
 assert.equal(await get('#note'),'卡费15');
 await p.keyboard.insertText('送花');await pause(140);
 assert.equal(await get('#note'),'卡费15 送花');
 await fill('#note','卡费15 送花');
 assert.equal(await get('#note'),'卡费15 送花');
 await fill('#surcharge','150');assert.equal(await read('#dockEach'),'—');
 const submit=compact&&width<=768?'#floatingCalculateBtn':'#calculateBtn', clear=compact&&width<=768?'#floatingClearAllBtn':'#clearAllBtn';
 await tap(submit);assert.deepEqual(await data(),[0,0,0]);
 await fill('#surcharge','15');await amount(344,105.4);
 await screenshot('gift');
 await tap(submit);assert.deepEqual(await data(),[1,1,1]);
 assert.equal(await p.evaluate(()=>copies[0]),await read('#orderOutput'));
 await tap(clear);await pause(300);
 assert.equal(await get('#note'),'');assert.equal(await get('#surcharge'),'');
 assert.equal(await read('#surchargeStatus'),'');
 await checkHint('扣卡费');await screenshot('cleared-gift');
 await tap('#mode1Btn');
 assert.equal(await label(),'加价（可选）');
 await p.evaluate(()=>{const store=app.priceLibraryStore;app.priceLibraries=store.normalizeData({schemaVersion:store.schemaVersion,activeLibraryId:'A',mergedLibraryIds:['A'],libraries:[{id:'A',name:'测试',items:[{serviceType:'排位',unitPrice:18,settleType:'round'},{serviceType:'教学',unitPrice:40,settleType:'hour'}]}]})});
 await fill('#type','2局排位+1h教学');await pause(350);await fill('#surcharge','５０％');await amount(114,85.5);
 await tap('[data-fee-key=p0]');await amount(94,70.5);
 await tap('[data-fee-key=p1]');await amount(96,72);
 await tap('[data-fee-key=all]');await amount(114,85.5);
 await tap('[data-fee-key=p0]');await screenshot('percent');
 await fill('#peiPei','下雪 小澈');await fill('#discount','0.8');await amount(150.4,56.4);
 assert.ok(!await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1));
 await tap(submit);assert.deepEqual(await data(),[2,2,2]);
 await tap(clear);await pause(300);assert.equal(await read('#surchargeStatus'),'');
 await checkHint('加价');
 await p.reload();await p.waitForFunction(()=>window.orderCalculator?.enhancedExtractor);await pause(350);
 assert.equal(await p.evaluate(()=>orderCalculator.history.length),2);
 if(!compact) {
  await tap('.history-item-edit');await amount(150.4,56.4);
  await tap('#editAsNew');
  await tap('.history-item[data-index="1"] .history-item-edit');await amount(344,105.4);
  assert.equal(await get('#surcharge'),'15');assert.equal(await get('#note'),'卡费15 送花');
  await tap('[data-target=surcharge]');await amount(344,120.4);
  assert.equal(await get('#note'),'送花');
  await checkHint('扣卡费');
 }
 if(preview)assert.equal(await p.evaluate(()=>localStorage.getItem('pw_ultimate_history')),storageTest);
 assert.deepEqual(errors,[]);
 console.log('PASS',width,compact?'simple':'full',start.join('x'),preview?'preview':'source');
 } catch(e) {console.error('FAIL',width,compact,e.message.slice(0,355),e.stack.split('\n').filter(l=>l.includes('touch.cjs')).slice(-2),await p.evaluate(()=>[document.querySelector('#orderOutput')?.textContent,document.querySelector('#surchargeStatus')?.textContent]));process.exitCode=1;}
 finally{await p.close()}
}
(async()=>{let b=await chromium.launch({executablePath:process.env.CHROME_PATH || '/usr/bin/chromium',args:['--no-sandbox']});
try {for (const width of [360,390,430,768,1024]) await Promise.all([test(b,width,false),test(b,width,true)])}
finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

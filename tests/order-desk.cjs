'use strict';
// Real page with a fresh test origin for each scenario. Block all external requests.
const engine=process.env.TEST_BROWSER||'chromium';
const { [engine]: browserType }=require('playwright');
const binary={ chromium:process.env.CHROME_PATH, webkit:process.env.WEBKIT_PATH, firefox:process.env.FIREFOX_PATH }[engine];
const fs=require('node:fs'), assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||'index.html','utf8'), errors=[], network=[];
const url='https://test.invalid/madan/';
let page, browser, tutorialOpened=false;
const el=s=>page.locator(s), id=s=>el('#'+s);
const wait=ms=>page.waitForTimeout(ms);
const click=async s=>{await el(s).first().click();await wait(85)};
const tap=s=>click('#'+s);
const close=()=>tap('sheetClose');
const txt=s=>id(s).textContent();
const val=s=>id(s).inputValue();
const focus=()=>page.evaluate(()=>document.activeElement.id);
const is=async(s,visible=true)=>assert.equal(await id(s).isVisible(),visible,s);
const checkText=async (s,match)=>assert.match(await txt(s),match,s);
async function fill(values){
 for(const [k,v] of Object.entries(values)){
   await id(k).fill(v);
   await id(k).blur();
 }
 await wait(200);
}
async function init(width,height,android=false){
 if(page)await page.close();
 tutorialOpened=false;
 const mobile=width<=768;
 page=await browser.newPage({viewport:{width,height},isMobile:mobile&&engine!=='firefox',hasTouch:mobile,locale:'zh-CN',serviceWorkers:'block',reducedMotion:'reduce',
   ...(android?{userAgent:'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36'}:{})});
 page.setDefaultTimeout(4500);
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{
   // 正式版的匿名统计由测试会话本地应答。
   if (r.request().url()==='https://madan.pages.dev/api/track' && r.request().method()==='POST')
     return r.fulfill({status:204,headers:{'access-control-allow-origin':'*'}});
   if(r.request().url()===url)return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
   // Firefox 会主动取主屏图标。由本地文件应答，其他图片仍计为意外请求。
   if(r.request().url()==='https://madan.pages.dev/apple-touch-icon.png' && r.request().resourceType()==='image' && r.request().method()==='GET')
     return r.fulfill({path:'apple-touch-icon.png',contentType:'image/png'});
   // WebKit also routes locally generated in-memory scripts. Never allow a remote fetch.
   if(r.request().url().startsWith('blob:'+new URL(url).origin+'/'))return r.continue();
   // WebKit 把视频请求标为 other。只在模拟点击教程后拦截这两个地址，启动阶段不能预取。
   if(tutorialOpened && r.request().method()==='GET' &&
      (r.request().resourceType()==='media'||(engine==='webkit'&&r.request().resourceType()==='other')) &&
      /^https:\/\/cdn\.(jsdmirror\.com|jsdelivr\.net)\/gh\/srhovo\/tutorialvideo@[a-f0-9]{40}\/video\.mp4$/.test(r.request().url()))
     return r.abort();
   network.push(r.request().url());return r.abort();
 });
 await page.addInitScript(()=>{
   localStorage.setItem('pw_madan01_lockedBoss','"验收"');
   localStorage.setItem('pw_madan01_history','[{"boss":"原单"}]');
   localStorage.setItem('pw_madan01_hiddenModules','["duration","customRatioBtn"]');
   document.cookie='pw_madan01_lockedPaiDan=real; path=/';
   window.foreignStorage=[];
   for(const key of ['getItem','setItem','removeItem','clear']){
     const fn=Storage.prototype[key];
     Storage.prototype[key]=function(...args){
       if(key==='clear'||(!String(args[0]).startsWith('pw_ultimate_') && !(key==='getItem' && args[0]==='hiddenModules')))window.foreignStorage.push([key,args[0]]);
       return fn.apply(this,args);
     };
   }
   window.copies=[];
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>window.copies.push(t)},configurable:true});
 });
 await page.goto(url);
 await page.waitForFunction(()=>window.orderCalculator?._initialized);
 await wait(125);
 assert.equal(await val('boss'),'');assert.equal(await val('paiDan'),'');
 assert.equal(await page.evaluate(()=>orderCalculator.history.length),0);
 assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('[id]')].map(n=>n.id).filter((x,i,a)=>a.indexOf(x)!==i)),[]);
}
async function widthCheck(desc){
 const bad=await page.evaluate(()=>{
  const root=document.documentElement,nodes=[root,...document.querySelectorAll('#workspace,.desk-card,#floatingActionBar.show,#deskSheet.active .sheet-panel,#deskSheet.active #sheetBody,.app-modal.active,.desk-surface.active .sheet-panel,.desk-surface.active .sheet-body')];
  return nodes.filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>[e.id||e.className,e.scrollWidth,e.clientWidth]);
 });
 assert.deepEqual(bad,[],desc+' 横向溢出 '+JSON.stringify(bad));
}
async function reachable(ids){
 for(const key of ids){
  const loc=id(key);
  await loc.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
  const hit=await loc.evaluate(e=>{
    const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return e.contains(t)?'ok':t?.id||t?.className||'miss';
  });
  assert.equal(hit,'ok',key+' 被遮挡 '+hit);
 }
}
async function discountWidth(w){
 const check=()=>id('discount').evaluate(e=>[e,document.getElementById('discountOverlay')].map(input=>{
   const style=getComputedStyle(input,input.value?null:'::placeholder');
   const ctx=document.createElement('canvas').getContext('2d');
   ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
   const s=getComputedStyle(input);
   const available=input.getBoundingClientRect().width-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)-parseFloat(s.borderLeftWidth)-parseFloat(s.borderRightWidth);
   const needed=ctx.measureText(input.value||input.placeholder).width;
   return {id:input.id,needed,available};
 }));
 for(const data of await check())assert.ok(data.available>=data.needed,w+' 提示被裁切 '+JSON.stringify(data));
 await fill({discount:'0.85',discountOverlay:'0.95'});
 for(const data of await check())assert.ok(data.available>=data.needed,w+' 折扣数值被裁切 '+JSON.stringify(data));
 await fill({discount:'',discountOverlay:''});
}
// Keep compact-mode field hints readable without consuming an extra row on a phone.
async function checkFieldLayout(w,simple){
 const info=await page.evaluate(()=>{
   const box=e=>e.getBoundingClientRect(), byId=k=>document.getElementById(k);
   const inputs=['boss','paiDan','peiPei','discount','type','totalPrice','duration','surcharge','note'].map(byId);
   const starts=inputs.filter(n=>n.offsetWidth).map(n=>box(n).x+parseFloat(getComputedStyle(n).paddingLeft));
   const hint=document.querySelector('.service-example'),frame=box(byId('type'));
   const whole=[...hint.children].every(n=>{
     const r=box(n);
     return r.width>0&&r.left>=frame.left&&r.right<=frame.right&&r.top>=frame.top&&r.bottom<=frame.bottom;
   });
   const buttons=[...document.querySelectorAll('.quick-options [data-expand],#durationCalcBtn')].filter(n=>n.offsetWidth);
   const centers=buttons.map(n=>box(n).top+box(n).height/2);
   const flags=[...document.querySelectorAll('.optional-field>label')].filter(n=>getComputedStyle(n,'::after').content.includes('选填')).map(n=>n.htmlFor);
   return {starts,flags,whole,centers};
 });
 assert.ok(Math.max(...info.starts)-Math.min(...info.starts)<1,w+' 输入框起点不一致 '+info.starts);
 assert.ok(info.whole,w+' 服务类型示例显示不完整');
 assert.deepEqual(info.flags,simple?[]:['discount','discountOverlay','surcharge','note']);
 if(simple){
   assert.equal(info.centers.length,4);
   assert.ok(Math.max(...info.centers)-Math.min(...info.centers)<1,w+' 时长、加价、备注和计算没有排在同一行');
 }
}
async function fields(){
 await init(320,750,true);
 const example='例如：1.5h+2局星耀包c+1h23min鹅鸭杀';
 const hint=el('.service-example'),label=()=>el('label[for="type"]').textContent();
 const placeholders=()=>el('#primaryFieldsContainer :is(input,textarea)[placeholder]').evaluateAll(nodes=>nodes.map(n=>[n.id,n.placeholder]));
 const initial=await placeholders();
 assert.equal(await label(),'服务类型');assert.equal(await id('type').getAttribute('placeholder'),example);
 assert.equal(await hint.textContent(),example);
 for(const k of ['discount','discountOverlay','surcharge','note'])assert.equal(await id(k).getAttribute('aria-description'),'选填');
 await tap('type');assert.equal(await focus(),'type');
 const y=await id('totalPrice').evaluate(n=>n.offsetTop);
 await id('type').fill('星耀包c');assert.ok(!await hint.isVisible());
 assert.equal(await id('totalPrice').evaluate(n=>n.offsetTop),y);
 await click('.input-clear-btn[data-target="type"]');assert.ok(await hint.isVisible());
 await tap('diyLayoutBtn');assert.deepEqual(await placeholders(),initial);
 // Real touch dispatches blur before mouseup. An empty row must not move the next target.
 for(const key of ['duration','surcharge','note','duration']){
   await el('[data-expand="'+key+'"]').tap();
   assert.equal(await focus(),key);
 }
 await wait(260);await is('surcharge',false);await is('note',false);await is('duration');
 await id('duration').blur();await wait(260);await is('duration',false);
 await fill({totalPrice:'100'});await is('priceSource',false);
 await click('[data-expand="note"]');assert.equal(await focus(),'note');
 await fill({note:'试单'});await tap('diyLayoutBtn');await is('priceSource');
 await tap('diyLayoutBtn');assert.equal(await val('note'),'试单');await is('note');
 await tap('mode2Btn');assert.equal(await label(),'礼物');
 assert.equal(await id('type').getAttribute('placeholder'),'如 同心结+6满天星');assert.ok(!await hint.isVisible());
 await is('durationCalcBtn',false);await is('giftDiscountNote',false);
 await tap('discount');await is('giftDiscountNote',false);await fill({discount:'8'});
 await is('giftDiscountNote');assert.equal(await txt('dockTotal'),'100');
 await click('[data-expand="surcharge"]');assert.equal(await focus(),'surcharge');
 assert.equal(await id('surcharge').getAttribute('placeholder'),'填写每人扣款金额');
 await fill({surcharge:'99'});await is('feePanel');await checkText('surchargeStatus',/超出/);
 await tap('mode1Btn');assert.equal(await label(),'服务类型');assert.ok(await hint.isVisible());
 assert.equal(await id('type').getAttribute('placeholder'),example);
 assert.equal(await id('surcharge').getAttribute('placeholder'),'金额、百分比或关键词');
 await is('giftDiscountNote',false);await is('durationCalcBtn');
 await tap('pickPrice');await tap('pmNew');await is('pmServiceAliases');
 assert.equal(await el('#pmAliasesLabel .optional-caption').isVisible(),false);
 await close();await tap('diyLayoutBtn');await tap('pickPrice');
 if(!await id('pmServiceAliases').isVisible())await tap('pmNew');
 assert.ok(await el('#pmAliasesLabel .optional-caption').isVisible());
 assert.deepEqual(await page.evaluate(()=>window.foreignStorage),[]);
}
async function locks(){
 const names={boss:'下雪',paiDan:'风雪',peiPei:'小澈 弯月'};
 const controls={boss:'lockBossBtn',paiDan:'lockPaiDanBtn',peiPei:'lockPeiPeiBtn'};
 const restore=k=>'.name-clear[data-target="'+k+'"]';
 for(const [w,simple] of [[320,true],[390,false],[1024,true]]){
   await init(w,844,w===320);
   if(simple)await tap('diyLayoutBtn');
   await fill(names);
   const positions=()=>page.evaluate(()=>['lockBossBtn','lockPaiDanBtn','lockPeiPeiBtn','extractTriggerBtn','type'].map(k=>{
     const {x,y,width,height}=document.getElementById(k).getBoundingClientRect();
     return [x+scrollX,y+scrollY,width,height];
   }));
   const start=await positions();
   for(const [, ,width,height] of start.slice(0,3))assert.ok(width>=44&&height>=44);
   for(const [k,b] of Object.entries(controls)){
     assert.equal(await id(b).getAttribute('aria-pressed'),'false');await tap(b);
     assert.equal(await id(b).getAttribute('aria-pressed'),'true');
     assert.ok((await id(b).getAttribute('aria-description')).includes(names[k]));
     assert.equal(await el(restore(k)).isVisible(),false);
     assert.deepEqual(await positions(),start,w+' 锁定 '+k+' 后位置变化');
   }
   assert.equal(await el('.lock-info').count(),0);
   await fill({boss:'临时老板',paiDan:'临时派单',peiPei:'临时陪陪'});
   for(const k of Object.keys(controls)){
     assert.equal(await el(restore(k)).textContent(),'还原');await click(restore(k));
     assert.equal(await val(k),names[k]);
   }
   await fill({boss:'临时',paiDan:'临时',peiPei:'临时'});
   await tap(w<=768?'floatingClearAllBtn':'clearAllBtn');
   for(const k of Object.keys(controls))assert.equal(await val(k),names[k]);
   await page.reload();await page.waitForFunction(()=>window.orderCalculator?._initialized);await wait(150);
   for(const [k,b] of Object.entries(controls)){
     assert.equal(await val(k),names[k]);assert.equal(await id(b).getAttribute('aria-pressed'),'true');
     await tap(b);assert.equal(await id(b).getAttribute('aria-pressed'),'false');assert.equal(await val(k),names[k]);
     assert.equal(await el(restore(k)).textContent(),'清空');
   }
   assert.deepEqual(await positions(),start);
   await click(restore('boss'));await tap('lockBossBtn');await fill({boss:'临时'});
   await click(restore('boss'));assert.equal(await val('boss'),'');
   await widthCheck(w+' 锁定和还原');
   assert.deepEqual(await page.evaluate(()=>window.foreignStorage),[]);
 }
}


// A name's ordinal is its identity, even under a filter or after a draft edit.
const rosterField=n=>el(`#rosterRows input[aria-label="第${n}位陪陪"]`);
const rosterNumber=n=>el(`#rosterRows [aria-label="选中第${n}位的昵称"]`);
const rosterSelection=()=>page.evaluate(()=>{
 const e=document.activeElement;
 return [e.getAttribute('aria-label'),e.value?.slice(e.selectionStart,e.selectionEnd)];
});
async function roster(){
 await init(390,844,true);
 await is('peiPeiCount',false);
 assert.equal(await el('#rosterRows').count(),0);
 const original='  小澈  弯月、北极星，🌙晚风,下雪、阿呆  小澈 𝑺𝒆𝒆.海盐🍋   ';
 await fill({totalPrice:'50',peiPei:original});
 await is('peiPeiCount');await checkText('peiPeiCountValue',/^8$/);await checkText('dockTotal',/^400$/);
 const box=await id('peiPeiCount').boundingBox(), input=await id('peiPei').boundingBox();
 assert.ok(box.height>=44&&box.width>=44&&box.x+box.width<=input.x&&box.y===input.y);
 assert.equal(await page.evaluate(()=>window.chunkLoader.loaded.has('peiPeiRoster')),false);
 await tap('lockPeiPeiBtn');await tap('diyLayoutBtn');
 await id('peiPeiCount').tap();await is('sheetRoster');await is('rosterSearch');await wait(70);
 assert.equal(await focus(),'sheetClose');
 assert.equal(await el('#rosterRows input').count(),8);
 await id('rosterSearch').fill('xc');
 assert.equal(await el('#rosterRows input').count(),2);
 await rosterNumber(7).tap();
 assert.deepEqual(await rosterSelection(),['第7位陪陪','小澈']);
 await page.keyboard.insertText('冬雪');
 await rosterField(7).evaluate(e=>e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true})));
 assert.equal((await rosterSelection())[0],'第7位陪陪');
 await tap('rosterPrev');assert.deepEqual(await rosterSelection(),['第1位陪陪','小澈']);
 await tap('rosterNext');assert.deepEqual(await rosterSelection(),['第7位陪陪','冬雪']);
 await id('rosterSearch').fill('bEijixing');assert.equal(await el('#rosterRows input').count(),1);
 await id('rosterSearch').press('Enter');assert.deepEqual(await rosterSelection(),['第3位陪陪','北极星']);
 await page.keyboard.insertText('临时');
 await click('#rosterRows [aria-label="还原第3位"]');
 assert.equal(await rosterField(3).inputValue(),'北极星');
 await id('rosterSearch').fill('#8');await rosterField(8).tap();
 assert.equal((await rosterSelection())[0],'第8位陪陪');
 await rosterField(8).fill('𝑺𝒆𝒆.星✨');
 await id('rosterSearch').fill('冬雪');
 assert.equal(await rosterField(7).inputValue(),'冬雪');
 assert.equal(await val('peiPei'),original);
 await tap('sheetClose');await is('confirmModal');await tap('confirmNo');await is('sheetRoster');
 assert.equal(await rosterField(7).inputValue(),'冬雪');
 await tap('rosterApply');await is('deskSheet',false);
 const edited=original.replace('  小澈 𝑺𝒆𝒆.海盐🍋','  冬雪 𝑺𝒆𝒆.星✨');
 assert.equal(await val('peiPei'),edited);assert.equal(await txt('dockTotal'),'400');
 assert.ok((await txt('orderOutput')).includes('冬雪'));assert.ok((await txt('orderOutput')).includes('小澈'));
 assert.equal(await id('peiPei').evaluate(e=>e.selectionStart),edited.trimEnd().length);
 assert.equal(await el('#rosterRows input').count(),0);assert.equal(await val('rosterSearch'),'');
 await click('.name-clear[data-target="peiPei"]');assert.equal(await val('peiPei'),original.trim());
 await tap('peiPeiCount');await rosterField(6).fill('');await checkText('rosterApply',/7 人/);
 await tap('rosterApply');await is('confirmModal');await checkText('confirmMessage',/8 人.*7 人/);
 await tap('confirmNo');assert.equal(await val('peiPei'),original.trim());await is('sheetRoster');
 await tap('rosterApply');await tap('confirmYes');
 assert.equal(await val('peiPei'),original.trim().replace('、阿呆',''));
 assert.equal(await txt('dockTotal'),'350');assert.equal(await txt('peiPeiCountValue'),'7');
 await tap('peiPeiCount');await rosterField(2).fill('不要保存');await page.keyboard.press('Escape');
 await is('confirmModal');await tap('confirmYes');await is('deskSheet',false);
 assert.ok(!/不要保存/.test(await val('peiPei')));
 await tap('floatingClearAllBtn');assert.equal(await val('peiPei'),original.trim());
 assert.deepEqual(await page.evaluate(()=>[window.copies,orderCalculator.history,window.foreignStorage]),[[],[],[]]);
}
async function rosterLong(){
 await init(320,720,true);
 const names=Array.from({length:180},(_,i)=>'陪玩'+(i+1));
 names[149]='下雪❄️';names[101]='<b>原样</b>';
 await fill({peiPei:names.join(' '),totalPrice:'10'});
 await tap('mode2Btn');await fill({surcharge:'1'});
 const before=await txt('dockTotal');
 await reachable(['peiPeiCount','peiPei','extractTriggerBtn','lockPeiPeiBtn']);
 await id('peiPei').tap();assert.equal(await focus(),'peiPei');await is('deskSheet',false);
 await id('peiPeiCount').tap();await is('sheetRoster');
 assert.equal(await el('#rosterRows input').count(),48);
 await id('rosterRows').evaluate(e=>{e.scrollTop=e.scrollHeight});
 await page.waitForFunction(()=>document.querySelectorAll('#rosterRows input').length>48);
 await id('rosterSearch').fill('不存在的昵称');await is('rosterRows');
 assert.equal(await el('#rosterRows input').count(),0);
 await id('rosterSearch').fill('#102');
 assert.equal(await rosterField(102).inputValue(),'<b>原样</b>');assert.equal(await el('#rosterRows b').count(),0);
 await id('rosterSearch').fill('#150');await rosterNumber(150).tap();
 assert.deepEqual(await rosterSelection(),['第150位陪陪','下雪❄️']);
 await page.setViewportSize({width:320,height:330});await wait(140);
 await widthCheck('安卓小屏名单');await reachable(['rosterSearch','rosterApply']);
 await page.keyboard.insertText('新雪');
 await id('rosterApply').tap();await wait(170);await is('deskSheet',false);
 names[149]='新雪';assert.equal(await val('peiPei'),names.join(' '));
 assert.equal(await txt('dockTotal'),before);assert.equal(await val('surcharge'),'1');
 assert.equal(await id('peiPei').evaluate(e=>e.selectionStart),names.slice(0,150).join(' ').length);
 await page.setViewportSize({width:320,height:720});await tap('peiPeiCount');
 await id('rosterSearch').fill('#180');await rosterField(180).fill('落雪');
 await page.evaluate(()=>{orderCalculator.inputFlowFeature.setInputValue('peiPei','更新后的名单')});
 await tap('rosterApply');await is('sheetRoster');assert.equal(await val('peiPei'),'更新后的名单');
 await tap('sheetClose');await tap('confirmYes');
 await tap('peiPeiCount');await is('rosterSearch',false);await is('rosterPrev',false);await is('rosterNext',false);
 await rosterField(1).fill('小澈、弯月');
 await tap('rosterApply');await tap('confirmYes');await checkText('peiPeiCountValue',/^2$/);
 assert.equal(await txt('dockTotal'),'20');
 await tap('peiPeiCount');await rosterField(1).fill('');await rosterField(2).fill('');
 await tap('rosterApply');await tap('confirmYes');await is('peiPeiCount',false);
 assert.equal(await val('peiPei'),'');await checkText('dockTotal',/^10$/);
 assert.deepEqual(await page.evaluate(()=>window.foreignStorage),[]);
 await init(1024,800);
 await fill({peiPei:'轻雪 阿青 小澈'});
 await id('peiPeiCount').press('Enter');await is('sheetRoster');await is('rosterSearch',false);
 await rosterField(2).focus();
 await rosterField(2).press('End');await page.keyboard.insertText('青');
 await rosterField(2).press('Enter');assert.deepEqual(await rosterSelection(),['第3位陪陪','小澈']);
 await tap('rosterApply');assert.equal(await val('peiPei'),'轻雪 阿青青 小澈');
 await is('desktopReceipt');await widthCheck('桌面修改陪陪');
}

async function layouts(){
 for(const [w,h] of [[320,640],[360,800],[390,844],[430,932],[768,1024],[769,840],[1280,860]]){
   const mobile=w<=768;
   await init(w,h,[320,360,430].includes(w));
   await is('desktopReceipt',!mobile);await is('floatingActionBar',mobile);await is('duration');
   await widthCheck(w+' 完整');
   const pos=await page.evaluate(()=>['boss','type','totalPrice','floatingActionBar'].map(id=>Math.round(document.getElementById(id).getBoundingClientRect().top)));
   console.log(w,'老板、服务类型、总价、底栏上沿',pos);
   if(mobile&&w>=360)assert.ok(pos[2]+44<=pos[3]);
   await checkFieldLayout(w,false);await discountWidth(w);
   await reachable(['boss','lockBossBtn','paiDan','lockPaiDanBtn','peiPei','lockPeiPeiBtn','extractTriggerBtn','discount','discountOverlay','type','totalPrice','autoUnitPrice','duration','durationCalcBtn','surcharge','note']);
   await tap('diyLayoutBtn');
   for(const fld of ['discountOverlay','duration','surcharge','note'])await is(fld,false);
   await checkFieldLayout(w,true);
   await fill({boss:'甲',paiDan:'乙',peiPei:'丙 丁 戊 己 庚 辛 壬 癸 九 十 十一 十二',totalPrice:'100'});
   for(const fld of ['discountOverlay','duration','surcharge','note']){
     await click('[data-expand="'+fld+'"]');assert.equal(await focus(),fld);
     await fill({[fld]:fld==='duration'?'2局':fld==='note'?'测试备注':fld==='surcharge'?'50%':'9'});
   }
   await tap('diyLayoutBtn');await tap('diyLayoutBtn');
   for(const fld of ['discountOverlay','duration','surcharge','note'])await is(fld);
   await widthCheck(w+' 精简');
   await tap('lockPeiPeiBtn');await tap(mobile?'floatingClearAllBtn':'clearAllBtn');
   assert.match(await val('peiPei'),/十二/);assert.equal(await val('surcharge'),'');
   await is('feePanel',false);
   await tap('mode2Btn');await is('durationCalcBtn',false);await is('giftQuantity');
   await tap('manageBtn');await widthCheck(w+' 管理');
   await tap('priceMemTabBtn');await widthCheck(w+' 价格库');await tap('sheetBack');
   await tap('namesSetting');await tap('namesNew');await widthCheck(w+' 名字与学习');
   await reachable(['savedNamesSearchInput','savedNamesAddInput','namesCancel','savedNamesAddBtn']);
   await back();await tap('customRatioBtn');await widthCheck(w+' 自定义比例');await back();
   await tap('dataPortabilityBtn');await widthCheck(w+' 备份');await close();
   assert.deepEqual(await page.evaluate(()=>window.foreignStorage),[]);
 }
}
async function accounting(){
 await init(390,844);
 await tap('floatingMoreBtn');assert.equal(await focus(),'totalPrice');
 await id('totalPrice').fill('100');await id('totalPrice').press('Enter');
 assert.equal(await focus(),'boss');
 await id('boss').evaluate(e=>e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,isComposing:true})));
 assert.equal(await focus(),'boss');
 await fill({boss:'小鱼',paiDan:'阿雪',peiPei:'小澈 弯月',type:'2局娱乐',surcharge:'50%',discount:'8'});
 assert.equal(await txt('dockTotal'),'240');assert.equal(await txt('dockEach'),'90');
 await fill({discountOverlay:'9'});
 assert.equal(await txt('dockTotal'),'216');assert.equal(await txt('dockEach'),'81');
 await checkText('combinedDiscount',/7.2 折/);
 const output=await txt('orderOutput');
 const y=await page.evaluate(()=>scrollY);
 await tap('floatingMoreBtn');await is('sheetReceipt');await checkText('chargeBasis',/7.2 折/);
 assert.equal(await txt('orderOutput'),output);await close();
 assert.ok(Math.abs(y-await page.evaluate(()=>scrollY))<3,'详情关闭滚动位置');
 assert.equal(await page.evaluate(()=>orderCalculator.history.length),0);
 await tap('manageBtn');await tap('goWechat');
 await click('input[name="wechatMode"][value="stay"]');await click('[data-modal-close="wechatModal"]');await is('deskSheet',false);
 await tap('floatingCalculateBtn');await wait(150);
 assert.deepEqual(await page.evaluate(()=>window.copies),[output]);
 await tap('floatingClearAllBtn');await tap('historyBtn');await click('.history-item-content');
 assert.equal(await val('boss'),'');await click('.reuse-order');await wait(215);
 await is('historyEditBar',false);assert.equal(await txt('dockTotal'),'216');
 await tap('floatingClearAllBtn');await fill({boss:'当前草稿'});await tap('historyBtn');await click('.history-item-edit');
 await is('confirmModal');await tap('confirmNo');assert.equal(await val('boss'),'当前草稿');
 await click('.history-item-edit');await tap('confirmYes');await wait(200);
 await is('historyEditBar');assert.equal(await txt('dockTotal'),'216');
 await tap('floatingClearAllBtn');await tap('mode2Btn');
 await fill({peiPei:'小澈 弯月',boss:'小鱼',type:'满天星',discount:'8',autoUnitPrice:'86',giftQuantity:'2',surcharge:'15'});
 await checkText('giftDiscountNote',/172 × 2 人 = 344/);
 assert.equal(await txt('dockTotal'),'344');assert.equal(await txt('dockEach'),'105.4');
 await checkText('noteSource',/自动/);
 await fill({surcharge:'121'});await checkText('surchargeStatus',/超出/);
 await tap('floatingMoreBtn');assert.equal(await focus(),'surcharge');
 await tap('floatingCalculateBtn');await wait(160);
 assert.deepEqual(await page.evaluate(()=>[window.copies.length,orderCalculator.history.length]),[1,1]);
 await tap('mode1Btn');assert.equal(await val('surcharge'),'');await is('feePanel',false);
 assert.deepEqual(await page.evaluate(()=>window.foreignStorage),[]);
}
async function pricing(){
 await init(360,800,true);
 await fill({type:'2局娱乐+3局上分',autoUnitPrice:'30',surcharge:'50%'});
 assert.equal(await val('totalPrice'),'225');
 await el('#feeScope button').nth(1).click();await fill({peiPei:'甲 乙',discount:'8'});
 assert.equal(await val('totalPrice'),'180');assert.equal(await txt('dockTotal'),'288');assert.equal(await txt('dockEach'),'108');
 await tap('floatingClearAllBtn');await tap('mode2Btn');
 await fill({type:'同心结+6满天星'});await fill({autoUnitPrice:'30'});await tap('addPriceProject');
 await fill({autoUnitPrice:'10'});await tap('addPriceProject');await wait(200);
 await is('autoPricePanel',false);await checkText('giftComboNote',/2 种 · 共 7 个 · 合计 90 元/);
 assert.equal(await val('totalPrice'),'90');
 await fill({totalPrice:'95'});await is('giftComboNote',false);await checkText('priceSource',/手填总价/);
 await tap('floatingClearAllBtn');await is('giftComboNote',false);await is('autoPricePanel');
 await tap('pickPrice');await is('pmTabGift');await click('.pick-gift');
 await is('deskSheet',false);assert.ok(['30','10'].includes(await val('autoUnitPrice')));
}
// Suggestion rendering and updating the price are queued on separate animation frames.
const priced=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))));
async function starRanges(){
 await init(360,800,true);
 // 从空库通过真实表单建区间，覆盖存盘、重新载入、联想、触控回填和实际金额。
 await tap('pickPrice');await click('#pmTabs [data-tab="range"]');await tap('pmRangeToggleBtn');
 await fill({pmRangeAlias:'低星、入门',pmRangeMinStar:'0',pmRangeMaxStar:'20',
   pmRangeNormalRound:'12',pmRangeCarryRound:'18',pmRangeCarryHour:'60',pmRangeStarRound:'23'});
 await tap('pmRangeSaveBtn');await checkText('pmRangeList',/0-20星/);
 await tap('pmRangeToggleBtn');
 await fill({pmRangeMinStar:'21',pmRangeMaxStar:'40',pmRangeCarryHour:'72'});
 await tap('pmRangeSaveBtn');await checkText('pmRangeList',/21-40星/);await close();
 await page.reload();await page.waitForFunction(()=>window.orderCalculator?._initialized);
 const rows=el('#typeSuggestList.show [data-service-rule="true"]');
 const enter=async value=>{
   await id('type').fill(value);await priced();
   return rows.evaluateAll(nodes=>nodes.map(n=>n.dataset.type).sort());
 };
 const choose=async name=>{
   const item=rows.filter({hasText:name});
   assert.equal(await item.count(),1,name);
   await item.tap();await id('typeSuggestList').waitFor({state:'hidden'});await priced();
   await is('typeSuggestList',false);
 };
 const check=async (type,price,total,mode='round')=>{
   await priced();
   assert.deepEqual(await Promise.all(['type','autoUnitPrice','totalPrice'].map(val)),[type,price,total]);
   assert.equal(await el('#apMode'+(mode==='hour'?'Hour':'Round')+'.active').count(),1);
 };
 const target='1h+2局19星包c';
 assert.deepEqual(await enter(target),['19星包c']);
 await checkText('typeSuggestList',/0-20星/);
 assert.equal(await rows.first().getAttribute('data-unit-price'),'18');
 await choose('19星包c');await check(target,'18','90');
 assert.equal(await val('duration'),'1h+2局');
 assert.equal(await txt('dockTotal'),'90');
 assert.deepEqual(await page.evaluate(()=>orderCalculator.orderProjects.map(p=>[p.serviceRaw,p.priceSource,p.matchedVariant,p.billingQuantity])),[['19星包c','library','包c',5]]);
 await checkText('orderOutput',/19星包c/);
 const all=n=>['包星','包c','普排'].map(s=>n+'星'+s).sort();
 for(const n of ['0','1','9','19','20']){
   assert.deepEqual(await enter('1h+2局'+n+'星'),all(n));
   await check('1h+2局'+n+'星','','');
 }
 assert.deepEqual(await enter('1h+2局19'),all('19'));
 assert.deepEqual(await enter('1h+2局19星包'),['19星包c','19星包星']);
 await widthCheck('区间候选');
 await choose('19星包c');await check(target,'18','90');
 assert.deepEqual(await enter('1h+2局20星包c'),['20星包c']);
 await check('1h+2局20星包c','18','90');
 assert.deepEqual(await enter('1h+2局21星'),['21星包c']);
 await choose('21星包c');await check('1h+2局21星包c','72','120','hour');
 assert.deepEqual(await enter('1h+2局21星包星'),[]);
 await check('1h+2局21星包星','','','hour');
 await checkText('priceSubtotalNote',/没有设置「包星」价格/);
 assert.deepEqual(await enter('1h+2局41星包c'),[]);
 await check('1h+2局41星包c','','','hour');
 await checkText('priceSubtotalNote',/检查是否覆盖 41 星/);
 await tap('diyLayoutBtn');
 assert.deepEqual(await enter('１ｈ＋２局王者１９星包Ｃ'),['王者19星包c']);
 await choose('王者19星包c');await check('１ｈ＋２局王者19星包c','18','90');
 assert.deepEqual(await enter('1h19星包c'),['19星包c']);
 await check('1h19星包c','60','60','hour');
 await enter('1h19星包c+2局19星普');
 await choose('19星普排');await check('1h19星包c+2局19星普排','','84','hour');
 assert.deepEqual(await enter('2局19星普排+1h21星包'),['21星包c']);
 await page.keyboard.press('Enter');await wait(180);
 await check('2局19星普排+1h21星包c','','96','hour');
 await enter('');await enter(target);await fill({autoUnitPrice:'25'});
 await check(target,'25','125');
 await enter('2局19星包c');await check('2局19星包c','25','50');
 await choose('19星包c');await check('2局19星包c','18','36');
 await click('[data-expand="surcharge"]');
 await fill({surcharge:'50%',discount:'8',peiPei:'甲 乙'});
 assert.equal(await val('totalPrice'),'54');assert.equal(await txt('dockTotal'),'86.4');
 await tap('floatingClearAllBtn');await check('','','');
 await enter('19星包c');await choose('19星包c');await check('19星包c','18','');
 await tap('apModeHour');await wait(140);await check('19星包c','60','','hour');
 await tap('apModeRound');await wait(140);await check('19星包c','18','');
 await enter('1h+2局低星包c');await check('1h+2局低星包c','18','90');
 await enter(target);await check(target,'18','90');
 await fill({totalPrice:'113'});await check(target,'','113');
 await tap('floatingClearAllBtn');await check('','','');
 assert.deepEqual(await page.evaluate(()=>window.foreignStorage),[]);
}
async function rangeSources(){
 await init(390,844,true);
 // 重叠的区间可能来自复制的库，连规则 ID 都一样。用两套不同价格核对点击归属。
 await page.evaluate(()=>{
   const app=window.orderCalculator;
   app.priceLibraries=app.priceLibraryStore.normalizeData({activeLibraryId:'a',mergedLibraryIds:['a','b'],
     libraries:['常驻','赛季'].map((name,i)=>({
       name,id:i?'b':'a',rules:[{id:'shared',kind:'rankRange',rankType:'star',minStar:0,maxStar:20,
         rangeLabel:'0-20星',alias:'低星',prices:{carry:i?{round:25,hour:81}:{round:18,hour:60},
         normal:{round:13+i},starGuarantee:i?{hour:78}:{round:21}}}],
       surcharges:i?[]:[{id:'night',name:'夜场',enabled:true,keywords:['夜场'],prices:{round:5}}]
     }))
   });
 });
 const enter=async value=>{await id('type').fill(value);await priced()};
 const choose=async (library,price)=>{
   const row=el('#typeSuggestList.show [data-range-library="'+library+'"]');
   assert.equal(await row.count(),1);
   assert.equal(await row.getAttribute('data-unit-price'),price);
   await row.tap();await id('typeSuggestList').waitFor({state:'hidden'});await priced();
 };
 const check=async (price,total,library)=>{
   await priced();
   assert.equal(await val('autoUnitPrice'),price);
   assert.equal(await val('totalPrice'),total);
   assert.equal(await page.evaluate(()=>orderCalculator.orderProjects[0]?.libraryId),library);
 };
 await id('type').tap();await page.setViewportSize({width:390,height:335});
 for(const key of ['1h','+2局','19','星']){await page.keyboard.insertText(key);await wait(90)}
 await priced();
 const box=await id('typeSuggestList').boundingBox();
 assert.ok(box&&box.y+box.height<=335,'键盘弹出后候选超出可视区域 '+JSON.stringify(box));
 assert.ok((await id('type').boundingBox()).y>=0);
 await page.keyboard.insertText('包c');await priced();
 await checkText('typeSuggestList',/常驻/);await checkText('typeSuggestList',/赛季/);
 await check('18','90','a');
 await choose('b','25');await check('25','125','b');
 await page.setViewportSize({width:390,height:844});
 await tap('apModeHour');await wait(180);await check('81','135','b');
 await tap('apModeRound');await wait(180);await check('25','125','b');
 await enter('1h+2局18星包c');await check('18','90','a');
 await enter('1h+2局19星包c');await check('25','125','b');
 await tap('floatingClearAllBtn');
 await enter('1h+2局19星包c');await check('18','90','a');
 await choose('b','25');await enter('1h+2局19星包c+2局10星包c');
 assert.equal(await val('totalPrice'),'161');
 await choose('b','25');assert.equal(await val('totalPrice'),'175');
 await enter('1h+2局19星包星');await choose('b','78');await check('78','130','b');
 await tap('mode2Btn');assert.equal(await val('autoUnitPrice'),'');
 await tap('mode1Btn');await tap('floatingClearAllBtn');
 await enter('2局19星包c');await fill({autoUnitPrice:'30'});await check('30','60','a');
 await enter('2局18星包c');await check('18','36','a');
 await enter('2局19星包c');await check('30','60','a');
 await choose('a','18');await check('18','36','a');
 await fill({surcharge:'夜场@低星包c'});await check('18','46','a');
 await fill({surcharge:'夜场@19星包c'});await check('18','46','a');
 await tap('floatingClearAllBtn');
 await enter('2局19星包c');await choose('b','25');
 await page.evaluate(()=>{const app=orderCalculator;app.priceLibraries.mergedLibraryIds=['a'];app.priceMemoryFeature.refreshServicePriceMatchAfterLibraryChange()});
 await wait(210);await check('18','36','a');
 assert.deepEqual(await page.evaluate(()=>window.foreignStorage),[]);
}
async function libraries(){
 await init(390,844);
 await tap('pickBoss');await tap('bossNew');await fill({bossNameInput:'小鱼',bossPaiDanInput:'阿雪',bossDiscountInput:'8'});await tap('addBossBtn');
 await click('.boss-memory-info');assert.equal(await focus(),'peiPei');assert.equal(await val('paiDan'),'阿雪');assert.equal(await val('discount'),'0.8');
 await tap('pickPrice');await tap('pmNew');await fill({pmServiceType:'娱乐',pmUnitPrice:'30'});await tap('pmAddBtn');await click('.pm-item-info');
 assert.equal(await val('type'),'娱乐');assert.equal(await val('autoUnitPrice'),'30');
 await fill({type:'其他'});await tap('manageBtn');await tap('priceMemTabBtn');await click('.pm-item-info');
 await is('pmExactEditor');assert.equal(await val('type'),'其他');await tap('sheetBack');
 for(const key of ['namesSetting','customRatioBtn','goWechat','contactBtn']){
    await tap(key);assert.equal(await el('.app-modal.active').count(),2,key);
    await page.keyboard.press('Escape');await wait(120);
    await is('deskHome');assert.equal(await el('.app-modal.active').count(),1,key);
 }
 await close();await tap('ratioPicker');await tap('createRate');await is('customRatioModal');
 await fill({customGroupRatio:'10',customPlatformRatio:'10',customEarningRatio:'80'});
 await tap('saveUseRatioBtn');await wait(200);await checkText('rateCurrent',/陪 80%/);
 await tap('mode1Btn');await checkText('rateCurrent',/陪 80%/);
 await tap('ratioPicker');await click('button[data-choice="default"]');await checkText('rateCurrent',/陪 75%/);
}
async function helpers(){
 await init(390,844);
 await tap('durationCalcBtn');
 await fill({dcStartH:'23',dcStartM:'30',dcEndH:'00',dcEndM:'42'});
 await checkText('dcMinutes',/72/);await tap('dcFillTypeBtn');assert.ok((await val('type')).includes('1h'));
 await tap('extractTriggerBtn');await tap('atModeBtn');
 await fill({extractInput:'@小澈（歌）\n@弯月（歌牌）\n姐姐送低保'});await wait(390);
 await is('extractOutput');assert.match(await val('extractOutput'),/小澈/);await tap('applyToPeipeiBtn');
 await checkText('successMessage',/点人数可逐个编辑/);
 assert.match(await val('peiPei'),/弯月/);
 await tap('peiPeiCount');await is('sheetRoster');
 assert.equal(await rosterField(2).inputValue(),'弯月');
 await rosterField(2).fill('弯月月');await tap('rosterApply');
 assert.match(await val('peiPei'),/弯月月/);
}
async function messages(){
 await init(390,844);
 const message='#successMessage';
 const welcome=async()=>{
   await el(message+'.info.show').waitFor({timeout:1400});
   assert.equal(await txt('successMessage'),'欢迎使用❄️码单器');
   assert.equal(await id('successMessage').evaluate(n=>getComputedStyle(n).pointerEvents),'none');
 };
 await welcome();
 await tap('manageBtn');await is('deskHome');assert.equal(await el(message+'.show').count(),0);
 await close();
 assert.equal(await id('discount').getAttribute('placeholder'),'输入8/80/0.8均为8折');
 assert.equal(await id('totalPrice').getAttribute('placeholder'),'手填总价或按单价计算');
 const heading=()=>el('label[for="totalPrice"]').evaluate(n=>n.firstChild.textContent.trim());
 assert.equal(await heading(),'总价');
 await fill({totalPrice:'100'});
 for (const discount of ['8','80','0.8']){
   await fill({discount});
   assert.equal(await txt('dockTotal'),'80',discount);
 }
 await fill({peiPei:'甲 乙'});
 assert.equal(await heading(),'每人原价');
 assert.equal(await txt('dockTotal'),'160');
 await fill({peiPei:'',discount:''});assert.equal(await heading(),'总价');
 await tap('mode2Btn');assert.equal(await heading(),'总价');
 assert.equal(await el(message+'.show').filter({hasText:'欢迎使用'}).count(),0);
 await page.reload();await welcome();
 await el(message+'.show').waitFor({state:'detached',timeout:3300});
 await page.reload();await welcome();
 await page.evaluate(()=>orderCalculator.showError('错误优先'));
 await id('boss').focus();await page.keyboard.press('Tab');await wait(120);
 assert.equal(await el(message+'.error.show').textContent(),'错误优先');
}
const surface='.desk-surface.active:not(.sheet-covered)';
const back=()=>click(surface+' .sheet-head .sheet-back');
const exit=()=>click(surface+' .sheet-head [data-modal-close]');
async function management(){
 await init(390,844);await fill({boss:'草稿',totalPrice:'100'});
 await tap('manageBtn');
 const frame=()=>el(surface+' .sheet-head').boundingBox();
 const header=await frame();
 const sections={
   bossMemTabBtn:'老板记忆库',priceMemTabBtn:'单价记忆库',namesSetting:'名字与学习',customRatioBtn:'自定义比例',
   dataPortabilityBtn:'数据备份',goWechat:'微信跳转',helpIcon:'使用说明与教程',contactBtn:'定制与建议'
 };
 for (const [key,title] of Object.entries(sections)){
   await tap(key);
   assert.equal(await el('.app-modal.active:visible').count(),1,title);
   assert.equal(await el(surface+' .sheet-head h2').innerText(),title);
   assert.equal(await el(surface+' .sheet-head .sheet-back').getAttribute('aria-label'),'返回管理');
   assert.equal(await el(surface+' .sheet-head [data-modal-close]').count(),1,title);
   assert.deepEqual(await frame(),header,title);
   await back();await is('deskHome');assert.equal(await focus(),key);
   await tap(key);await page.mouse.click(6,6);await wait(100);await is('deskHome');
   await tap(key);await exit();await is('deskSheet',false);
   assert.equal(await el('.app-modal.active').count(),0);
   assert.equal(await val('boss'),'草稿');assert.equal(await val('totalPrice'),'100');
   await tap('manageBtn');
 }
 // Keyboard navigation activates exactly one neighbour, including the lazily initialized backup panel.
 for(const [button,tabs] of [['bossMemTabBtn','bossMemTabs'],['priceMemTabBtn','pmTabs'],['namesSetting','savedNamesTabs'],['dataPortabilityBtn','dpTabs']]){
   await tap(button);
   const row=el('#'+tabs+' [role=tab]');
   await row.first().click();await row.first().press('ArrowRight');await wait(100);
   assert.equal(await row.nth(1).getAttribute('aria-selected'),'true',tabs);
   await row.nth(1).press('Home');assert.equal(await row.first().getAttribute('aria-selected'),'true');
   await back();
 }
 await tap('helpIcon');tutorialOpened=true;
 await tap('tutorialVideoBtn');await is('tutorialVideoModal');
 await back();await is('instructions');assert.equal(await id('tutorialVideoPlayer').getAttribute('src'),null);
 tutorialOpened=false;
 await tap('wechatSettings');await is('wechatModal');
 await back();await is('instructions');await back();await is('deskHome');
 await tap('dataPortabilityBtn');
 // Closing before either network response must leave the import draft alone.
 await page.evaluate(()=>{
   const data=orderCalculator.dataPortabilityFeature;
   data.fetchClubList=()=>new Promise(done=>{window.finishList=done});
   data.fetchJson=()=>new Promise(done=>{window.finishFile=done});
   document.getElementById('dpImportText').value='未提交的草稿';
 });
 await tap('dpSelectClubBtn');await is('clubSelectModal');await back();await is('dataPortabilityPanel');
 await page.evaluate(()=>window.finishList([]));await wait(75);await is('clubSelectModal',false);
 await tap('dpSelectClubBtn');
 await page.evaluate(()=>window.finishList([{label:'示例',file:'demo.json',description:'本地测试'}]));
 await click('.club-select-item');await back();
 await page.evaluate(()=>window.finishFile({modules:{}}));await wait(75);
 assert.equal(await val('dpImportText'),'未提交的草稿');await is('dataPortabilityPanel');
 await back();await tap('customRatioBtn');await fill({customGroupRatio:'9'});
 await back();await is('confirmModal');await tap('confirmNo');
 assert.equal(await val('customGroupRatio'),'9');await exit();await is('confirmModal');await tap('confirmYes');
 await is('deskSheet',false);await is('customRatioModal',false);
 await tap('ratioPicker');await tap('createRate');assert.equal(await val('customGroupRatio'),'');
 await back();await is('ratioChoices');await close();
 await tap('pickBoss');await is('sheetBack',false);await close();
 await tap('pickPrice');await is('sheetBack',false);await close();
 assert.deepEqual(await page.evaluate(()=>window.foreignStorage),[]);
}
async function names(){
 await init(360,800,true);await fill({peiPei:'弯月'});
 await tap('manageBtn');await tap('namesSetting');await is('namesForm',false);
 await tap('namesNew');await fill({savedNamesAddInput:'小澈'});
 await click('#savedNamesTabs [data-tab="corrections"]');await is('namesNew',false);await is('namesForm',false);
 await click('#savedNamesTabs [data-tab="ignored"]');await is('namesNew',false);
 await click('#savedNamesTabs [data-tab="confirmed"]');await is('namesForm');
 await tap('namesNew');await is('namesForm',false);
 await back();await tap('namesSetting');assert.equal(await val('savedNamesAddInput'),'小澈');
 await tap('savedNamesAddBtn');await is('namesForm',false);
 await checkText('savedNamesList',/小澈/);
 await fill({savedNamesSearchInput:'其他'});assert.equal(await el('.saved-name-item').count(),0);
 await tap('savedNamesSearchClearBtn');await click('.saved-name-info');
 assert.equal(await val('peiPei'),'弯月');await is('confirmModal',false);
 await click('.saved-name-delete');await tap('confirmYes');assert.equal(await el('.saved-name-item').count(),0);
 await tap('undoLearningData');await checkText('savedNamesList',/小澈/);
 for (const cancel of ['button','esc','overlay']){
   await click('.saved-name-apply');await is('confirmAppend');
   if(cancel==='button')await tap('confirmNo');
   if(cancel==='esc')await page.keyboard.press('Escape');
   if(cancel==='overlay')await page.mouse.click(4,4);
   await wait(100);await is('confirmModal',false);await is('savedNamesModal');assert.equal(await val('peiPei'),'弯月');
 }
 await click('.saved-name-apply');await tap('confirmAppend');await is('deskSheet',false);
 assert.equal(await val('peiPei'),'弯月 小澈');
 await tap('manageBtn');await tap('namesSetting');await click('.saved-name-apply');await tap('confirmYes');
 assert.equal(await val('peiPei'),'小澈');await is('deskSheet',false);
 await tap('extractTriggerBtn');await tap('openSavedNamesBtn');await back();await is('extractModal');
 await page.evaluate(()=>{
   const app=orderCalculator;
   app.enhancedExtractor.data.confirmedNames=Array.from({length:118},(_,n)=>({name:'陪陪'+n,timestamp:100000+n}));
 });
 await tap('openSavedNamesBtn');
 assert.equal(await el('.saved-name-item').count(),100);
 await id('savedNamesList').evaluate(n=>{const body=n.closest('.sheet-body');body.scrollTop=body.scrollHeight});
 await page.waitForFunction(()=>document.querySelectorAll('.saved-name-item').length===118);
 await back();await is('extractModal');
 assert.deepEqual(await page.evaluate(()=>window.foreignStorage),[]);
}

(async()=>{
 browser=await browserType.launch({executablePath:binary||undefined});
 console.log(engine,browser.version());
 try{
   for(const f of [layouts,fields,locks,roster,rosterLong,accounting,pricing,starRanges,rangeSources,libraries,helpers,messages,management,names]){
     if(process.env.CASE && !process.env.CASE.split(',').includes(f.name))continue;
     try{await f();console.log('PASS',f.name)}catch(e){errors.push(f.name+' '+e.stack);console.error(f.name,e.message);}
   }
   assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});

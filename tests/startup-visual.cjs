'use strict';
// 同一浏览器、相同窗口依次打开两版。每次从空库或旧单价记录启动，保留布局和像素指纹。
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const engine=process.env.TEST_BROWSER||'chromium';
const browserType=require('playwright')[engine];
const executable={chromium:process.env.CHROME_PATH,webkit:process.env.WEBKIT_PATH,firefox:process.env.FIREFOX_PATH};
const [base,next='index.html']=process.argv.slice(2);
if(!base)throw Error('请提供上一版 HTML 路径');
const files=[base,next].map(file=>fs.readFileSync(file));
assert.ok(!files[0].equals(files[1]),'需要独立基线');
const cases=[[320,640],[360,740],[390,844],[430,932],[768,1024],[769,1024],[1280,800]];
const origin='https://test.invalid/';

async function capture(browser,file,width,height,restore) {
  const p=await browser.newPage({viewport:{width,height},locale:'zh-CN',timezoneId:'Asia/Shanghai',
    hasTouch:width<769,isMobile:width<769 && engine!=='firefox',reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  try{
    await p.route('**/*',r=>r.request().url()===origin?
      r.fulfill({body:file,contentType:'text/html; charset=utf-8'}):r.abort());
    await p.addInitScript(restore=>{
      Date.now=()=>1760000000000;
      if(!restore)return;
      const put=(k,v)=>localStorage.setItem('pw_ultimate_'+k,JSON.stringify(v));
      put('hiddenModules',['discountOverlay','priceSubtotalNote','autoPricePanel','durationSubtotalNote']);
      put('lockedBoss','原有老板');
      put('lockedPaiDan','七月');
      put('priceMemory',[
        {serviceType:'排位',unitPrice:30,settleType:'round',aliases:['双排'],lastUsed:10,createdAt:1},
        {serviceType:'聊天',unitPrice:30,settleType:'hour',lastUsed:15,createdAt:2}
      ]);
    },restore);
    await p.goto(origin);
    await p.waitForFunction(()=>window.orderCalculator?._initialized && !!document.getElementById('autoUnitPrice'));
    // 排除欢迎提示消失的时间差。独立测试检查所有页面错误。
    await p.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}#successMessage,#errorMessage{visibility:hidden!important}'});
    const frames=[];
    for(const mode of ['首屏','礼物','返回单子']){
      if(mode!=='首屏')await p.locator(mode==='礼物'?'#mode2Btn':'#mode1Btn').click();
      await p.evaluate(async()=>{
        await document.fonts.ready;
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      });
      const img=await p.screenshot({animations:'disabled',caret:'hide'});
      const view=await p.evaluate(()=>[...document.querySelectorAll('[data-layout-module],#dockTotal,#autoUnitPrice,#giftQuantity,#totalPrice')].map(el=>{
        const {top,left,width,height}=el.getBoundingClientRect();
        return [el.id,el.dataset.layoutModule,el.classList.contains('layout-hidden'),el.getAttribute('placeholder'),el.value,top,left,width,height];
      }));
      frames.push({mode,view,hash:createHash('sha256').update(img).digest('hex')});
    }
    assert.deepEqual(errors,[]);
    return frames;
  } finally {await p.close()}
}

(async()=>{
  const browser=await browserType.launch({executablePath:executable[engine]||undefined});
  try{
    // Linux Firefox 进程首次使用中文时，系统回退字体可能晚于 fonts.ready 可用。
    // 先在独立上下文里触发一次字体加载，避免只让第一张基线截图使用缺字方框。
    if(engine==='firefox')await capture(browser,files[0],320,640,false);
    for(const [width,height] of cases)for(const restore of [false,true]){
      const before=await capture(browser,files[0],width,height,restore);
      const after=await capture(browser,files[1],width,height,restore);
      for(const [i,frame] of after.entries()){
        const label=[engine,width,restore?'旧数据':'空库',frame.mode].join(' ');
        assert.deepEqual(frame.view,before[i].view,label+' 布局/字段状态');
        assert.equal(frame.hash,before[i].hash,label+' 截图');
      }
    }
    console.log('PASS',engine,cases.length*6,'组首屏、礼物与返回单子的布局及像素对照');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

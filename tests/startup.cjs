'use strict';
// Browser-side measurements. Fully local resources, no DNS, TLS, production requests or stored user data.
const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const base=process.argv[2], trial=process.argv[3]||'index.html';
if(!base)throw Error('需要提供基线 HTML 路径');
const files=[base,trial].map(file=>fs.readFileSync(file));
const runs=Number(process.argv[4]??30);
assert.ok(Number.isSafeInteger(runs)&&runs>0,'每个版本的测量次数应为正整数');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 const times=[[],[]], errors=[];
 try{
  const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN',serviceWorkers:'block'});
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(route.request().isNavigationRequest() && u.host==='test.invalid')
      return route.fulfill({contentType:'text/html; charset=utf-8',body:files[Number(u.pathname[1])]});
    return route.abort();
  });
  await p.addInitScript(()=>{
    localStorage.clear();
    window.addEventListener('DOMContentLoaded',()=>{
      queueMicrotask(()=>{
        // The browser drains microtasks between event listeners. Measure after all listeners.
        const ready=()=>{if(window.orderCalculator?._initialized){
          const n=document.getElementById('totalPrice');
          if(n && n.getBoundingClientRect().height>0 && !n.disabled)window.usable=performance.now();
        }};
        if(window.orderCalculator?._initialized)ready();else window.addEventListener('load',ready,{once:true});
      });
    });
  });
  for(let i=-3;i<runs;i++)for(const j of i%2?[1,0]:[0,1]){
    await p.context().clearCookies();
    await p.goto('https://test.invalid/'+j+'?sample='+i);
    const ms=await p.evaluate(()=>window.usable);
    assert.ok(ms>0,'金额框未就绪');
    if(i>=0)times[j].push(ms);
  }
  assert.deepEqual(errors,[]);
  for(let j=0;j<2;j++){
   const sorted=times[j].sort((x,y)=>x-y);
   const percentile=q=>sorted[Math.ceil(runs*q)-1].toFixed(1);
   console.log(j?'验收版':'基线',files[j].length,'bytes',runs,'次，P50',percentile(0.5),'ms，P90',percentile(0.9),'ms');
  }
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})

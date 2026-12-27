'use strict';
// 可选的 Chromium 性能与输出对照。单次只测同步工作，固定时钟消除样本评分漂移。
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const seed=require('./workload.cjs');
const [base,next='index.html']=process.argv.slice(2);
if(!base)throw Error('请传入基线 HTML');
const queries=process.argv.includes('--queries');
const warmups=queries?5:3, samples=queries?100:15;
const sizes=queries?[[240,1],[80,3]]:[[0,1],[40,1],[240,1],[80,3]];
const actions=queries?['排位','排位0号17','不存在的项目']:['query','boss','preview','history','backup','layout'];
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try {
  const pages=[], errors=[];
  for(const file of [base,next]){
   const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN'});
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>r.request().url()==='https://bench.invalid/'?
    r.fulfill({contentType:'text/html; charset=utf-8',body:fs.readFileSync(file,'utf8')}):r.abort());
   await p.goto('https://bench.invalid/');
   await p.waitForFunction(()=>window.orderCalculator?.historyFeature);
   await p.evaluate(async()=>{await window.orderCalculator.ensureLazyFeature('dataPortabilityFeature');Date.now=()=>1760000000000;});
   await p.addScriptTag({content:'window.seed = '+seed.toString()});
   pages.push(p);
  }
  console.log('Chromium',browser.version(),`${warmups} 次预热 + ${samples} 次交替测量，毫秒，基线中位/P90，候选中位/P90`);
  for(const [size,count] of sizes){
   for(const p of pages)await p.evaluate(([n,c])=>{
    const app=window.orderCalculator;
    window.runs=window.seed(app,n,c);
    app.serviceSuggestionFeature.invalidateSuggestionCache();
    app.serviceSuggestionFeature.renderServiceRuleSuggestions('排位');
   },[size,count]);
   for(const k of actions){
    if(k==='layout'&&!size)continue;
    const times=[[],[]];
    for(let i=0;i<warmups+samples;i++){
     const result=[];
     for(const j of i%2?[1,0]:[0,1]){
      const sample=await pages[j].evaluate(([key,queryOnly])=>{
       const fn=queryOnly?()=>window.runs.query(key):window.runs[key];
       const loops=['history','layout','boss'].includes(key)?5:1;
       let value;
       const start=performance.now();
       for(let l=0;l<loops;l++)value=fn();
       const ms=(performance.now()-start)/loops;
       const area={history:['historyList'],backup:['dpPreview'],preview:['orderOutput','dockTotal','dockEach','feePanel'],layout:['typeSuggestList']}[key]||[];
       // 新版历史的操作按钮有变更，逐条比对正文和顺序。
       const html=key==='history' ? [...document.querySelectorAll('#historyList .history-item-content')].map(e=>e.textContent)
        : area.map(id=>{
            const markup=document.getElementById(id).innerHTML;
            return id==='feePanel' ? markup.replace(/\n +/g,'\n') : markup;
          });
       if(key==='history'&&!html.length)throw Error('没有生成历史记录');
       return {ms,value,html};
      },[k,queries]);
      if(i>=warmups)times[j].push(sample.ms);
      result[j]=[sample.value,sample.html];
     }
     assert.deepEqual(result[1],result[0],k+' 输出不一致 '+size+'x'+count);
    }
    console.log(size+'x'+count,k,...times.flatMap(a=>{a.sort((a,b)=>a-b);return [a[Math.ceil(samples/2)-1],a[Math.ceil(samples*0.9)-1]].map(n=>n.toFixed(2))}));
   }
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});

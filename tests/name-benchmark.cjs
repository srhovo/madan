// 可选 Chromium 基准，不装入应用也不作为共享 CI 的耗时硬门槛。
// node tests/name-benchmark.cjs <旧版HTML> [候选HTML]。在另备 Playwright 的环境运行。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const file = process.argv[2];
if (!file) throw new Error('请提供基线 HTML 路径');
const files = [file, process.argv[3] || path.resolve(__dirname,'../index.html')];
async function main() {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const pages = [];
    const errors = [];
    for (const f of files) {
      const p = await b.newPage({ locale: 'zh-CN', viewport: {width:390,height:844}, isMobile:true,hasTouch:true });
      p.setDefaultTimeout(10000);
      p.on('pageerror', e => errors.push(e.message));
      await p.route('**/*',r => r.request().url()==='https://sample.invalid/'
        ? r.fulfill({contentType:'text/html; charset=utf-8', body:fs.readFileSync(f,'utf8')}) : r.abort());
      await p.goto('https://sample.invalid/');
      await p.waitForFunction(()=>window.orderCalculator?.enhancedExtractor);
      pages.push(p);
    }
    console.log('Chromium',b.version(),'每组交替先后，3 次预热 + 21 次正式，毫秒，warm/cold 为 30 行，first 为 1 行；均为合成接龙');
    for (const size of [0,169,1200]) {
      for (const p of pages) await p.evaluate(n=>{
        const x=window.orderCalculator.enhancedExtractor;
        x.data.confirmedNames=Array.from({length:n},(_,i)=>({name:'昵称'+i,timestamp:2000-i}));
        x.markLearningCollectionsDirty();
        if(x.getLearningIndexes().confirmedSet.size!==n)throw Error('样本量不符');
        window.lines=Array.from({length:30},(_,i)=>(i+1)+'. '+(i%2===0&&n?'昵称'+(n-1-i):'新人'+i)).join('\n');
      },size);
      for (const scenario of ['warm','cold','first']) {
      const results=[[],[]];
      for(let i=0;i<24;i++) {
        const pair=[];
        for(const j of i%2?[1,0]:[0,1]){
          const r=await pages[j].evaluate(scenario=>{
            const ex=window.orderCalculator.enhancedExtractor;
            if(scenario!=='warm') ex.invalidateLearningIndexes();
            const lines=scenario==='first'?'1. 昵称0':window.lines;
            const start=performance.now(), rows=ex.extractNamesModel(lines,'chain');
            return {ms:performance.now()-start, rows};
          },scenario);
          assert.equal(r.rows.length,scenario==='first'?1:30);
          pair[j]=r.rows;
          if(i>=3)results[j].push(r.ms);
        }
        assert.deepEqual(pair[1],pair[0]);
      }
      const summary=results.map(row=>{
        row.sort((a,b)=>a-b);
        return {median:+row[10].toFixed(2),p90:+row[18].toFixed(2)};
      });
      console.log(size,scenario,JSON.stringify(summary));
      }
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});

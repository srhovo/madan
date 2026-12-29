'use strict';
// node tests/startup.cjs /path/to/baseline.html [index.html] [30]
// 每轮都用全新浏览器上下文。回环地址传输本地 gzip 或直接打开本地文件，两版交替先跑。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const {pathToFileURL} = require('node:url');
const {gzipSync} = require('node:zlib');
const engine = process.env.TEST_BROWSER || 'chromium';
const executable = {chromium:process.env.CHROME_PATH, webkit:process.env.WEBKIT_PATH, firefox:process.env.FIREFOX_PATH};
assert.ok(Object.hasOwn(executable,engine),'TEST_BROWSER 应为 chromium、webkit 或 firefox');
const browserType = require('playwright')[engine];
const workload = require('./workload.cjs');
const [base, trial='index.html', repetitions='30'] = process.argv.slice(2);
if (!base) throw Error('需要提供基线 HTML 路径');
const files = [base,trial].map(file=>fs.readFileSync(file));
assert.ok(!files[0].equals(files[1]), '两份 HTML 完全相同，无法跨版本比较');
const compressed = files.map(f=>gzipSync(f));
const runs = Number(repetitions), warmup = 3;
const fromFile = process.env.FROM_FILE==='1';
const cpu = Number(process.env.CPU ?? 1), mbps = Number(process.env.MBPS ?? 0);
const size = Number(process.env.ITEMS ?? 0), count = Number(process.env.LIBRARIES ?? 1);
assert.ok(Number.isSafeInteger(runs) && runs>0 && Number.isFinite(cpu) && cpu>=1);
assert.ok(Number.isFinite(mbps) && mbps>=0 && Number.isSafeInteger(size) && size>=0);
assert.ok(Number.isInteger(count) && count>=1 && count<=6);
assert.ok(!fromFile || (!mbps && !size),'本地文件场景请使用空库且不设带宽');
assert.ok(engine==='chromium' || (cpu===1 && !mbps),'CPU 和网络限速需要 Chromium');
const options = {viewport:{width:390,height:844},isMobile:engine!=='firefox',hasTouch:true,locale:'zh-CN',serviceWorkers:'block'};
const server = http.createServer((req,res)=>{
  if (req.url==='/seed') return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html>');
  const route = /^\/app([01])\?/.exec(req.url);
  if(!route) return res.writeHead(404).end();
  const data = compressed[Number(route[1])];
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Encoding':'gzip',
    'Cache-Control':'no-store','Content-Length':data.length});
  res.end(data);
});

async function main(){
  const browser = await browserType.launch({executablePath:executable[engine]||undefined});
  try {
    if(!fromFile)await new Promise((resolve,reject)=>{
      server.on('error',reject);
      server.listen(0,'127.0.0.1',resolve);
    });
    const origin = fromFile ? null : 'http://127.0.0.1:'+server.address().port;
    const errors = [], samples = [[],[]];
    async function page(){
      const p = await browser.newPage(options);
      p.on('pageerror',e=>errors.push(e.message));
      await p.route(u=>/^https?:$/.test(u.protocol) && u.origin!==origin,r=>r.abort());
      return p;
    }
    // 一次性从旧版生成相同的本地数据，仅在测量前灌入，用来模拟有历史记录的用户。
    let fixture;
    if(size){
      const p=await page();
      await p.goto(origin+'/app0?prepare');
      await p.evaluate(async()=>{await orderCalculator.ensureLazyFeature('dataPortabilityFeature')});
      await p.addScriptTag({content:'window.seed='+workload.toString()});
      fixture=await p.evaluate(([n,c])=>{
        const a=orderCalculator;
        window.seed(a,n,c);
        if(!a.priceLibraryStore.persist(a.priceLibraries).ok)throw Error('写入合成价格库失败');
        a.historyFeature.save(a.history.slice(0,10));
        localStorage.setItem('pw_ultimate_bossMemory',JSON.stringify(a.bossMemory));
        return Object.entries(localStorage).filter(([k])=>!k.includes('analytics'));
      },[size,count]);
      await p.close();
    }
    const settings={engine,version:browser.version(),fromFile,cpu,mbps,latencyMs:mbps?60:0,size,count,runs,warmup,
      bytes:files.map(f=>f.length),gzipBytes:compressed.map(f=>f.length)};
    console.log(settings);
    for(let i=-warmup;i<runs;i++)for(const j of i%2?[1,0]:[0,1]){
      const p=await page();
      if(fixture){
        await p.goto(origin+'/seed');
        await p.evaluate(rows=>{for(const [k,v] of rows)localStorage.setItem(k,v)},fixture);
      }
      if(cpu>1 || mbps){
        const client=await p.context().newCDPSession(p);
        if(cpu>1)await client.send('Emulation.setCPUThrottlingRate',{rate:cpu});
        if(mbps)await client.send('Network.emulateNetworkConditions',{
          offline:false,latency:60,downloadThroughput:125000*mbps,uploadThroughput:-1
        });
      }
      await p.addInitScript(()=>{
        // 应用在 document 的 DOMContentLoaded 中初始化。事件传播到 window 时再检查。
        window.addEventListener('DOMContentLoaded',()=>{
          const app=window.orderCalculator, field=document.getElementById('totalPrice');
          if(!app?._initialized || !field || !document.getElementById('autoUnitPrice'))return;
          const result=window.startupMeasurement={ready:performance.now()};
          const nav=performance.getEntriesByType('navigation')[0];
          result.responseEnd=nav.responseEnd;
          result.init=result.ready-nav.domInteractive;
          result.items=app.priceMemory.length;
          result.libraries=app.priceLibraries?.libraries.length;
          // 两帧之间留给浏览器一次绘制机会。检查可见状态后，马上派发真实页面的输入事件。
          requestAnimationFrame(()=>requestAnimationFrame(()=>{
            const box=field.getBoundingClientRect();
            result.visible=!field.disabled && !field.readOnly && box.height>0 && box.width>0 &&
              box.top>=0 && box.bottom<=innerHeight && getComputedStyle(field).visibility==='visible';
            const total=document.getElementById('dockTotal');
            const obs=new MutationObserver(()=>{
              if(total.textContent!=='120')return;
              obs.disconnect();
              result.preview=performance.now()-result.field;
              requestAnimationFrame(()=>{
                const t=performance.now();
                const hits=app.serviceSuggestionFeature.getServiceRuleSuggestions('排位');
                result.search=performance.now()-t;
                result.hits=hits.length;
                result.fcp=performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
                result.done=true;
              });
            });
            obs.observe(total,{childList:true,characterData:true,subtree:true});
            result.field=performance.now();
            field.value='120';
            field.dispatchEvent(new Event('input',{bubbles:true}));
          }));
        },{once:true});
      });
      await p.goto(fromFile ? pathToFileURL(j ? trial : base).href : origin+'/app'+j+'?iteration='+i);
      await p.waitForFunction(()=>window.startupMeasurement?.done,null,{timeout:10000});
      const {visible,items,libraries,hits,done,...timing}=await p.evaluate(()=>window.startupMeasurement);
      assert.deepEqual(errors,[]);
      assert.ok(visible && done,'首屏金额框未就绪');
      assert.equal(items,size);
      assert.equal(libraries,size?count:1);
      assert.equal(hits>0,size>0,'首次查价命中异常');
      if(i>=0)samples[j].push(timing);
      await p.close();
    }
    if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify({settings,samples},null,2)+'\n');
    console.log('毫秒，分别为基线、候选的 P50 / P90');
    for(const key of ['responseEnd','fcp','init','ready','field','preview','search']){
      console.log(key,...samples.map(rows=>{
        const sorted=rows.map(row=>row[key]).sort((a,b)=>a-b);
        if(!sorted.every(Number.isFinite))return '未采集完整';
        return [.5,.9].map(q=>sorted[Math.ceil(runs*q)-1].toFixed(1)).join(' / ');
      }));
    }
  } finally {if(server.listening)server.close();await browser.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1});

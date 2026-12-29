// 隔离网络，验证播放器生命周期与故障切换。提供 TUTORIAL_FILE 时另用成片真实解码和拖动。
'use strict';
if(process.env.CASE && !process.env.CASE.split(',').includes('tutorial'))process.exit(0);
const fs=require('node:fs'), assert=require('node:assert/strict');
const browserName=process.env.TEST_BROWSER||'chromium';
const bin={chromium:process.env.CHROME_PATH,webkit:process.env.WEBKIT_PATH,firefox:process.env.FIREFOX_PATH}[browserName];
const html=fs.readFileSync('index.html','utf8'), root='https://test.invalid/';
const primary=html.match(/const TUTORIAL_VIDEO_URL = '([^']+)'/)[1];
assert.match(primary,/^https:\/\/cdn\.jsdmirror\.com\/gh\/srhovo\/tutorialvideo@[0-9a-f]{40}\/video\.mp4$/);
const mirror=primary.replace('cdn.jsdmirror.com','cdn.jsdelivr.net');
const el='#tutorialVideoPlayer',change='.tutorial-switch',back='#tutorialVideoModal .sheet-back';
const errors=[],traffic=[];
async function setup(browser,file){
 const page=await browser.newPage({viewport:{width:360,height:740},hasTouch:true,isMobile:browserName!=='firefox',locale:'zh-CN',reducedMotion:'reduce'});
 page.setDefaultTimeout(12500);
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{
  const url=r.request().url();
  if(url===root)return r.fulfill({body:html,contentType:'text/html; charset=utf-8'});
  if(url==='https://madan.pages.dev/apple-touch-icon.png' && r.request().resourceType()==='image' && r.request().method()==='GET')
    return r.fulfill({path:'apple-touch-icon.png',contentType:'image/png'});
  if(url.startsWith('blob:'))return r.continue();
  if(url==='https://madan.pages.dev/api/track')return r.fulfill({status:204,headers:{'access-control-allow-origin':'*'}});
  traffic.push(url);
  if(file && (url===primary||url===mirror)){
   const range=(r.request().headers().range||'').match(/^bytes=(\d+)-(\d*)$/);
   const a=range?+range[1]:0,b=range?Math.min(a+524287,Number(range[2]||file.length),file.length-1):file.length-1;
   return r.fulfill({status:range?206:200,headers:{'content-type':'video/mp4','accept-ranges':'bytes','access-control-allow-origin':'*',...(range?{'content-range':'bytes '+a+'-'+b+'/'+file.length}:{})},body:file.subarray(a,b+1)});
  }
  return r.abort();
 });
 await page.goto(root);await page.waitForFunction(()=>window.orderCalculator?._initialized);
 await page.click('#manageBtn');await page.click('#helpIcon');
 assert.equal(await page.getAttribute(el,'src'),null);assert.equal(traffic.length,0);
 return page;
}
async function simulation(browser){
 const p=await setup(browser);
 await p.evaluate(videoUrls=>{
  const v=document.querySelector('#tutorialVideoPlayer');
  window.media={pos:0,rate:1,paused:true,broken:false,tries:[],probes:0,cancelled:false};
  const m=window.media;
  window.emit=key=>{if(key==='loadedmetadata'||key==='playing')m.ready=true;v.dispatchEvent(new Event(key));};
  window.bad=()=>{m.broken=true;emit('error')};
  Object.defineProperties(v,{
    paused:{get:()=>m.paused},ended:{get:()=>false},error:{get:()=>m.broken?{code:2}:null},
    readyState:{get:()=>m.ready?3:0},duration:{get:()=>335},src:{get:()=>m.src,set:url=>{m.src=url;m.tries.push(url)}},
    playbackRate:{get:()=>m.rate,set:t=>m.rate=t},currentTime:{get:()=>m.pos,set:t=>m.pos=t}
  });
  v.load=()=>{m.broken=false;m.pos=0;m.rate=1;m.paused=true;m.ready=false};
  v.pause=()=>{m.paused=true;emit('pause')};
  v.play=async()=>{m.paused=false;emit('play');emit('waiting')};
  const old=window.setTimeout;
  window.setTimeout=(fn,t,...rest)=>old(fn,(t===2400||t===3000)?360:t,...rest);
  // 启动统计可能恰好发生在播放期间。仅对视频试读计数，其他请求交给隔离路由。
  const fetchRequest=window.fetch.bind(window);
  window.fetch=async(url,opts)=>{
    if(!videoUrls.includes(url))return fetchRequest(url,opts);
    m.probes++;m.target=url;m.range=opts.headers.Range;
    if(m.wait)return new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>{m.cancelled=true;reject(new Error('cancelled'))},{once:true}));
    const body=new Uint8Array(1024);body.set([102,116,121,112],4);
    return new Response(body,{status:m.invalid?200:206,headers:{'content-type':'video/mp4'}});
  };
 },[primary,mirror]);
 const open=()=>p.click('#tutorialVideoBtn');
 await open();
 await p.evaluate(()=>{emit('playing');media.pos=89;media.rate=1.5;bad();emit('loadedmetadata');emit('playing')});
 let m=await p.evaluate(()=>media);
 assert.deepEqual(m.tries,[primary,mirror]);assert.equal(m.pos,89);assert.equal(m.rate,1.5);
 await p.evaluate(()=>bad());assert.equal(await p.textContent(change),'重试');
 await p.click(change);await p.evaluate(()=>{emit('loadedmetadata');emit('playing')});
 assert.equal(await p.evaluate(()=>media.pos),89);
 await p.click(change);await p.evaluate(()=>{emit('loadedmetadata');emit('playing')});
 assert.equal(await p.evaluate(()=>media.rate),1.5);
 await p.click(back);assert.equal(await p.evaluate(()=>media.paused),true);
 await p.evaluate(()=>{media.tries=[];media.probes=0;media.cancelled=false;media.wait=true});
 await open();await p.waitForFunction(()=>media.probes>0);
 await p.click(back);assert.equal(await p.evaluate(()=>media.cancelled),true);
 await p.evaluate(()=>{media.tries=[];media.wait=false;media.probes=0});
 await open();await p.waitForFunction(()=>media.tries.length===2);
 m=await p.evaluate(()=>media);
 assert.equal(m.target,mirror);assert.equal(m.range,'bytes=0-1023');assert.deepEqual(m.tries,[primary,mirror]);
 await p.click(back);await p.evaluate(()=>{media.tries=[];media.probes=0;media.invalid=true});
 await open();await p.waitForFunction(()=>media.probes===1);await p.waitForTimeout(150);
 assert.deepEqual(await p.evaluate(()=>media.tries),[primary]);
 await p.evaluate(()=>{emit('playing');media.paused=true;emit('pause');emit('waiting')});await p.waitForTimeout(430);
 assert.equal(await p.evaluate(()=>media.probes),1);
 await p.click(back);assert.deepEqual(traffic,[]);await p.close();
 console.log('PASS 教程按需加载、失败切换、手动换线与重试、续播保速、慢线路试读、暂停与关闭清理');
}
async function decode(browser,file){
 const p=await setup(browser,file);await p.click('#tutorialVideoBtn');
 const playing=()=>p.waitForFunction(()=>{const v=document.querySelector('video');return !v.paused && v.currentTime>0.05 && v.readyState>=2});
 await playing();
 assert.ok(traffic.length>0 && traffic.every(x=>x===primary),traffic.join(' '));
 const info=await p.locator(el).evaluate(v=>[v.videoWidth,v.videoHeight,v.duration,v.getBoundingClientRect().height]);
 assert.ok(info[0]<info[1] && info[2]>180 && info[3]>455);
 await p.locator(el).evaluate(v=>{v.currentTime=85;v.playbackRate=1.5});
 await p.waitForFunction(()=>document.querySelector('video').currentTime>=85.1);
 await p.click(change);await playing();
 await p.waitForFunction(()=>{const v=document.querySelector('video');return v.currentTime>85 && v.playbackRate===1.5});
 assert.ok(traffic.includes(mirror));await p.click(back);
 assert.ok(await p.locator(el).evaluate(v=>v.paused&&!v.getAttribute('src')));
 await p.close();console.log('PASS 成片播放、拖动到 85 秒、1.5 倍续播和释放资源',info.slice(0,3));
}
(async()=>{
 const b=await require('playwright')[browserName].launch({executablePath:bin||undefined});
 try{await simulation(b);if(process.env.TUTORIAL_FILE)await decode(b,fs.readFileSync(process.env.TUTORIAL_FILE));assert.deepEqual(errors,[])}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

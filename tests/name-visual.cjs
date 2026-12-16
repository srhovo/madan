// 同一轮输入后取消复核，校验未改动的主页面与报单。比较同一进程、同一浏览器中的截图。
'use strict';
const baseline = process.argv[2];
if (!baseline) throw Error('请提供基线 HTML 路径');
const fs=require('node:fs'), {chromium}=require('playwright'), assert=require('node:assert/strict'),crypto=require('node:crypto');
async function main(){
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{
 for(const width of [320,390,768]){
  let both=[];
  for(const f of [baseline,'index.html']){
   const p=await b.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true,locale:'zh-CN'});
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>r.request().url()==='https://sample.invalid/' ?r.fulfill({contentType:'text/html; charset=utf-8',body:fs.readFileSync(f,'utf8')}):r.abort());
   await p.goto('https://sample.invalid/');await p.waitForFunction(()=>!!window.orderCalculator?.enhancedExtractor);
   await p.addStyleTag({content:'*{caret-color:transparent!important;animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
   p.setDefaultTimeout(6500);
   const digests=[];
   const snap=async()=>{await p.waitForTimeout(550);const buf=await p.screenshot({animations:'disabled'});digests.push(crypto.createHash('sha256').update(buf).digest('hex').slice(0,12))};
   await p.locator('#totalPrice').fill('100');await p.locator('#totalPrice').blur();
   await p.waitForFunction(()=>document.querySelector('#dockTotal').textContent.trim()==='100');
   await p.evaluate(()=>document.fonts.ready);
   await snap();
   await p.locator('#extractTriggerBtn').tap();await p.waitForTimeout(320);await p.locator('#chainModeBtn').tap();
   await p.locator('#extractInput').fill('1. 云北 20:00\n2. 小风 蓝色\n3. 1阿南\n4. 928H');
   await p.locator('#confirmCorrectionBtn').waitFor();
   if(f==='index.html'&&width===390&&process.env.REVIEW_CAPTURE)await p.screenshot({path:process.env.REVIEW_CAPTURE});
   await p.locator('#cancelCorrectionBtn').tap();await p.waitForTimeout(350);
   let name=await p.locator('#extractOutput').inputValue();
   await p.locator('#applyToPeipeiBtn').tap();
   if(await p.locator('#reviewProceed').isVisible())await p.locator('#reviewProceed').tap();
   await p.waitForTimeout(3500);
   let out=await p.evaluate(()=>[document.querySelector('#peiPei').value,document.querySelector('#dockTotal').textContent,document.querySelector('#orderOutput').textContent]);
   assert.equal(out[0],name);assert.equal(out[1],'400');assert.deepEqual(errors,[]);await snap();
   both.push({out,digests});await p.close();
  }
  console.log(width,both.map(x=>x.digests),JSON.stringify(both[0].out)===JSON.stringify(both[1].out));
  assert.deepEqual(both[1],both[0]);
 }
 }finally{await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
